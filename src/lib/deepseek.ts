import { appConfig } from "@/lib/config";
import type { DeepSeekAssessment, SourceItemCandidate } from "@/lib/types";

type DeepSeekResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function parseJsonContent(content: string): Record<string, unknown> {
  const trimmed = content.trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/);
    if (!match) {
      throw new Error(`DeepSeek 返回内容不是 JSON: ${trimmed.slice(0, 120)}`);
    }
    return JSON.parse(match[0]) as Record<string, unknown>;
  }
}

function toAssessment(
  payload: Record<string, unknown>,
  candidateValueScore: number
): DeepSeekAssessment {
  const relevance = Number(payload.relevanceScore);
  const risk = Number(payload.authenticityRisk);
  const hot = Number(payload.hotScore);
  const llmValue = Number(payload.valueScore);
  const confidence = Number(payload.confidence);
  const verdictRaw = String(payload.verdict ?? "watch").toLowerCase();
  const signalRaw = String(payload.signalType ?? "观点");

  const verdict: DeepSeekAssessment["verdict"] =
    verdictRaw === "hot" || verdictRaw === "noise" ? verdictRaw : "watch";

  const signalType: DeepSeekAssessment["signalType"] =
    signalRaw === "发布" || signalRaw === "更新" || signalRaw === "传闻"
      ? signalRaw
      : "观点";

  const mergedValueScore =
    0.45 * clamp(Number.isFinite(llmValue) ? llmValue : 50, 0, 100) +
    0.55 * clamp(candidateValueScore, 0, 100);

  return {
    relevanceScore: clamp(Number.isFinite(relevance) ? relevance : 0.5, 0, 1),
    authenticityRisk: clamp(Number.isFinite(risk) ? risk : 0.5, 0, 1),
    hotScore: clamp(Number.isFinite(hot) ? hot : 50, 0, 100),
    valueScore: clamp(mergedValueScore, 0, 100),
    verdict,
    reason: String(payload.reason ?? "模型未提供解释"),
    titleZh: String(payload.titleZh ?? "未生成中文标题"),
    summaryZh: String(payload.summaryZh ?? "未生成中文摘要"),
    originalTextZh: String(payload.originalTextZh ?? payload.summaryZh ?? "未生成原文中文翻译"),
    whyImportantZh: String(payload.whyImportantZh ?? "未生成价值说明"),
    signalType,
    confidence: clamp(Number.isFinite(confidence) ? confidence : 0.5, 0, 1),
    riskNoteZh: String(payload.riskNoteZh ?? "无明显风险提示"),
  };
}

export async function scoreWithDeepSeek(
  queryTerm: string,
  item: SourceItemCandidate
): Promise<DeepSeekAssessment> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    throw new Error("DEEPSEEK_API_KEY 未配置，无法执行 X 高价值识别");
  }

  const endpoint = `${appConfig.deepseekBaseUrl}/chat/completions`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: appConfig.deepseekModel,
      response_format: { type: "json_object" },
      temperature: 0.1,
      messages: [
        {
          role: "system",
          content:
            "你是X(Twitter)高价值监控分析器。只返回JSON，不要markdown。字段必须包含：relevanceScore(0-1),authenticityRisk(0-1),hotScore(0-100),valueScore(0-100),verdict(hot|watch|noise),reason,titleZh,summaryZh,originalTextZh,whyImportantZh,signalType(发布|更新|观点|传闻),confidence(0-1),riskNoteZh。其中originalTextZh是对原文内容的完整中文翻译。输出全部中文（除枚举值）。",
        },
        {
          role: "user",
          content: JSON.stringify(
            {
              queryTerm,
              accountTier: item.accountTier,
              accountUserName: item.accountUserName,
              engagement: {
                likes: item.likeCount,
                replies: item.replyCount,
                retweets: item.retweetCount,
                quotes: item.quoteCount,
              },
              candidateValueScore: item.valueScore,
              title: item.title,
              summary: item.summary,
              source: item.source,
              url: item.url,
              publishedAt: item.publishedAt,
            },
            null,
            2
          ),
        },
      ],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`DeepSeek 调用失败(${response.status}): ${text}`);
  }

  const payload = (await response.json()) as DeepSeekResponse;
  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("DeepSeek 返回缺少 message.content");
  }

  return toAssessment(parseJsonContent(content), item.valueScore);
}
