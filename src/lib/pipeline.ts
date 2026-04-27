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
import type { DeepSeekAssessment, RunSummary } from "@/lib/types";

function shouldTriggerAlert(assessment: DeepSeekAssessment): boolean {
  return (
    assessment.verdict === "hot" &&
    assessment.hotScore >= 72 &&
    assessment.valueScore >= 68 &&
    assessment.relevanceScore >= 0.62 &&
    assessment.authenticityRisk <= 0.55 &&
    assessment.confidence >= 0.58
  );
}

function toErrorMessage(prefix: string, error: unknown): string {
  if (error instanceof Error) {
    return `${prefix}: ${error.message}`;
  }
  return `${prefix}: 未知错误`;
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

      let candidates = [];
      try {
        candidates = await collectFromTieredAccounts(watch.term, accounts);
      } catch (error) {
        summary.errors.push(toErrorMessage(`[${watch.term}] X采集失败`, error));
        continue;
      }

      summary.collected += candidates.length;
      for (const candidate of candidates) {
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
        const hotItem = upsertHotItem(sourceResult.id, watch.term, assessment);
        if (!shouldTriggerAlert(assessment)) {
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
