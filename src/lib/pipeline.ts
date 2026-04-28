import { collectFromTieredAccounts } from "@/lib/collectors/twitter";
import {
  createAlert,
  createMonitorRun,
  finishMonitorRun,
  insertNotificationLog,
  listEnabledWatchAccounts,
  listEnabledWatchKeywords,
  upsertHotItem,
  upsertSourceItem,
} from "@/lib/db";
import { scoreWithDeepSeek } from "@/lib/deepseek";
import { sendAlertNotifications } from "@/lib/notify";
import type {
  AccountTier,
  DeepSeekAssessment,
  RankMetrics,
  RunSummary,
  SourceItemCandidate,
} from "@/lib/types";

type CandidateWithDedup = SourceItemCandidate & { dedupGroupId: string };

const RANK_WEIGHTS = {
  value: 0.35,
  freshness: 0.2,
  confidence: 0.2,
  tier: 0.15,
  engagement: 0.15,
  riskPenalty: 0.15,
} as const;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toErrorMessage(prefix: string, error: unknown): string {
  if (error instanceof Error) {
    return `${prefix}: ${error.message}`;
  }
  return `${prefix}: 未知错误`;
}

function tierWeight(tier: AccountTier): number {
  if (tier === "L1") return 100;
  if (tier === "L2") return 72;
  return 48;
}

function engagementQuality(candidate: SourceItemCandidate): number {
  const raw =
    candidate.likeCount * 0.8 +
    candidate.replyCount * 2 +
    candidate.retweetCount * 2.2 +
    candidate.quoteCount * 2.4;
  return clamp(Math.log1p(Math.max(raw, 0)) * 13.5, 0, 100);
}

function freshnessScore(publishedAt: string): number {
  const published = new Date(publishedAt).getTime();
  if (!Number.isFinite(published)) return 40;
  const ageHours = (Date.now() - published) / (1000 * 60 * 60);
  return clamp(100 - ageHours * (100 / 72), 0, 100);
}

function calculateRankMetrics(
  candidate: SourceItemCandidate,
  assessment: DeepSeekAssessment,
  dedupGroupId: string
): RankMetrics {
  const fresh = freshnessScore(candidate.publishedAt);
  const engage = engagementQuality(candidate);
  const confidence = clamp(assessment.confidence, 0, 1) * 100;
  const riskPenalty = clamp(assessment.authenticityRisk, 0, 1) * 100;

  const rank =
    RANK_WEIGHTS.value * assessment.valueScore +
    RANK_WEIGHTS.freshness * fresh +
    RANK_WEIGHTS.confidence * confidence +
    RANK_WEIGHTS.tier * tierWeight(candidate.accountTier) +
    RANK_WEIGHTS.engagement * engage -
    RANK_WEIGHTS.riskPenalty * riskPenalty;

  return {
    rankScore: clamp(rank, 0, 100),
    freshnessScore: fresh,
    engagementQualityScore: engage,
    dedupGroupId,
    isDeduped: false,
  };
}

function normalizeForDedup(value: string): string {
  return value
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[@#][\w_]+/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function dedupGroupId(queryTerm: string, text: string): string {
  const normalized = normalizeForDedup(text).slice(0, 80);
  return `${queryTerm.toLowerCase()}::${normalized}`;
}

function dedupeCandidates(candidates: SourceItemCandidate[]): CandidateWithDedup[] {
  const bestByGroup = new Map<string, CandidateWithDedup>();
  for (const candidate of candidates) {
    const groupId = dedupGroupId(candidate.queryTerm, `${candidate.title} ${candidate.summary}`);
    const current = bestByGroup.get(groupId);
    if (!current) {
      bestByGroup.set(groupId, { ...candidate, dedupGroupId: groupId });
      continue;
    }

    const currentScore =
      current.valueScore + tierWeight(current.accountTier) * 0.08 + current.likeCount * 0.02;
    const nextScore =
      candidate.valueScore + tierWeight(candidate.accountTier) * 0.08 + candidate.likeCount * 0.02;
    if (nextScore > currentScore) {
      bestByGroup.set(groupId, { ...candidate, dedupGroupId: groupId });
    }
  }
  return [...bestByGroup.values()];
}

function shouldKeepByAi(assessment: DeepSeekAssessment): boolean {
  const rumorPass =
    assessment.signalType !== "传闻" ||
    (assessment.confidence >= 0.78 && assessment.authenticityRisk <= 0.45);

  return (
    assessment.relevanceScore >= 0.5 &&
    assessment.confidence >= 0.55 &&
    assessment.authenticityRisk <= 0.7 &&
    rumorPass
  );
}

function shouldTriggerAlert(assessment: DeepSeekAssessment, rankScore: number): boolean {
  return (
    assessment.verdict === "hot" &&
    assessment.hotScore >= 72 &&
    assessment.valueScore >= 68 &&
    rankScore >= 66 &&
    assessment.relevanceScore >= 0.62 &&
    assessment.authenticityRisk <= 0.55 &&
    assessment.confidence >= 0.58
  );
}

export async function runMonitoringCycle(): Promise<RunSummary> {
  const startedAt = new Date().toISOString();
  const runId = createMonitorRun(startedAt);

  const summary: Omit<RunSummary, "completedAt"> = {
    runId,
    scanned: 0,
    collected: 0,
    analyzed: 0,
    newAlerts: 0,
    errors: [],
    startedAt,
  };

  try {
    const watches = listEnabledWatchKeywords();
    for (const watch of watches) {
      const accounts = listEnabledWatchAccounts(watch.term);
      if (accounts.length === 0) {
        continue;
      }

      let rawCandidates: SourceItemCandidate[] = [];
      try {
        rawCandidates = await collectFromTieredAccounts(watch.term, accounts);
      } catch (error) {
        summary.errors.push(toErrorMessage(`[${watch.term}] X采集失败`, error));
        continue;
      }

      summary.collected += rawCandidates.length;
      const dedupedCandidates = dedupeCandidates(rawCandidates);
      for (const candidate of dedupedCandidates) {
        const sourceResult = upsertSourceItem(candidate);
        if (!sourceResult.inserted) {
          continue;
        }

        summary.scanned += 1;

        let assessment: DeepSeekAssessment;
        try {
          assessment = await scoreWithDeepSeek(watch.term, candidate);
        } catch (error) {
          summary.errors.push(toErrorMessage(`[${watch.term}] DeepSeek 评分失败`, error));
          continue;
        }

        summary.analyzed += 1;
        if (!shouldKeepByAi(assessment)) {
          continue;
        }

        const rankMetrics = calculateRankMetrics(
          candidate,
          assessment,
          candidate.dedupGroupId
        );

        const hotItem = upsertHotItem(sourceResult.id, watch.term, assessment, rankMetrics);
        if (!shouldTriggerAlert(assessment, rankMetrics.rankScore)) {
          continue;
        }

        const alertId = createAlert(hotItem.id, watch.term);
        if (!alertId) {
          continue;
        }

        summary.newAlerts += 1;
        const notifications = await sendAlertNotifications({
          alertId,
          queryTerm: watch.term,
          title: assessment.titleZh || candidate.title,
          summary: assessment.summaryZh || candidate.summary,
          source: candidate.source,
          url: candidate.url,
          hotScore: assessment.hotScore,
          valueScore: assessment.valueScore,
          reason: assessment.reason,
        });

        for (const notification of notifications) {
          insertNotificationLog(
            alertId,
            notification.channel,
            notification.success,
            notification.response
          );
        }
      }
    }

    const completedAt = new Date().toISOString();
    const finalSummary: RunSummary = { ...summary, completedAt };
    finishMonitorRun(
      runId,
      summary.errors.length > 0 ? "partial_success" : "success",
      completedAt,
      JSON.stringify(finalSummary),
      null
    );
    return finalSummary;
  } catch (error) {
    const completedAt = new Date().toISOString();
    const message = toErrorMessage("监控执行失败", error);
    finishMonitorRun(runId, "failed", completedAt, null, message);
    throw error;
  }
}
