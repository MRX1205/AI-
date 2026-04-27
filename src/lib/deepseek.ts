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

function toAssessment(payload: Record<string, unknown>): DeepSeekAssessment {
  const relevance = Number(payload.relevanceScore);
  const risk = Number(payload.authenticityRisk);
  const hot = Number(payload.hotScore);
  const verdictRaw = String(payload.verdict ?? "watch").toLowerCase();

  const verdict: DeepSeekAssessment["verdict"] =
    verdictRaw === "hot" || verdictRaw === "noise" ? verdictRaw : "watch";

  return {
    relevanceScore: clamp(Number.isFinite(relevance) ? relevance : 0.5, 0, 1),
    authenticityRisk: clamp(Number.isFinite(risk) ? risk : 0.5, 0, 1),
    hotScore: clamp(Number.isFinite(hot) ? hot : 50, 0, 100),
    verdict,
    reason: String(payload.reason ?? "模型未提供解释"),
  };
}

export async function scoreWithDeepSeek(
  queryTerm: string,
  item: SourceItemCandidate
): Promise<DeepSeekAssessment> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    throw new Error("DEEPSEEK_API_KEY 未配置，无法执行热点识别");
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
            "你是热点识别器。输出严格 JSON：relevanceScore(0-1), authenticityRisk(0-1), hotScore(0-100), verdict(hot|watch|noise), reason(<=80字)。",
        },
        {
          role: "user",
          content: JSON.stringify(
            {
              queryTerm,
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

  return toAssessment(parseJsonContent(content));
}
