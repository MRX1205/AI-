import { appConfig } from "@/lib/config";
import type { SourceItemCandidate } from "@/lib/types";

type TwitterTweet = {
  id?: string | number;
  text?: string;
  createdAt?: string;
  url?: string;
  author?: {
    userName?: string;
  };
  userName?: string;
};

function buildTweetUrl(tweet: TwitterTweet): string {
  if (tweet.url) {
    return tweet.url;
  }

  const username = tweet.author?.userName ?? tweet.userName;
  if (username && tweet.id) {
    return `https://x.com/${username}/status/${tweet.id}`;
  }
  return "https://x.com";
}

function summarizeTweet(text: string): string {
  if (text.length <= 160) return text;
  return `${text.slice(0, 157)}...`;
}

export async function collectFromTwitter(queryTerm: string): Promise<SourceItemCandidate[]> {
  const apiKey = process.env.TWITTERAPI_IO_KEY;
  if (!apiKey) {
    throw new Error("TWITTERAPI_IO_KEY 未配置，无法抓取 Twitter(X) 热点");
  }

  const query = new URLSearchParams({
    query: queryTerm,
    queryType: "Latest",
  });

  const response = await fetch(
    `${appConfig.twitterBaseUrl}/twitter/tweet/advanced_search?${query.toString()}`,
    {
      headers: { "x-api-key": apiKey },
      cache: "no-store",
    }
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`TwitterAPI 抓取失败(${response.status}): ${text}`);
  }

  const data = (await response.json()) as { tweets?: TwitterTweet[] };
  const tweets = Array.isArray(data.tweets) ? data.tweets : [];

  return tweets
    .filter((tweet) => tweet.id && tweet.text)
    .slice(0, 20)
    .map((tweet) => {
      const text = tweet.text ?? "";
      return {
        source: "twitterapi",
        sourceId: String(tweet.id),
        queryTerm,
        title: summarizeTweet(text),
        summary: text,
        url: buildTweetUrl(tweet),
        publishedAt: tweet.createdAt ?? new Date().toISOString(),
        rawJson: tweet,
      };
    });
}
