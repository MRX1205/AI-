import { getTwitterConfig } from "@/lib/config";
import type { AccountTier, SourceItemCandidate, WatchAccount } from "@/lib/types";

type TwitterTweet = {
  id?: string | number;
  text?: string;
  full_text?: string;
  createdAt?: string;
  created_at?: string;
  url?: string;
  author?: { userName?: string };
  userName?: string;
  favorite_count?: number;
  favoriteCount?: number;
  likeCount?: number;
  retweet_count?: number;
  retweetCount?: number;
  reply_count?: number;
  replyCount?: number;
  quote_count?: number;
  quoteCount?: number;
};

type TwitterTimelineResponse = {
  status?: string;
  tweets?: TwitterTweet[];
  data?: {
    tweets?: TwitterTweet[];
  };
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getTweetText(tweet: TwitterTweet): string {
  return String(tweet.full_text ?? tweet.text ?? "").trim();
}

function getMetric(tweet: TwitterTweet, key: "like" | "reply" | "retweet" | "quote"): number {
  if (key === "like") {
    return toNumber(tweet.likeCount ?? tweet.favoriteCount ?? tweet.favorite_count);
  }
  if (key === "reply") {
    return toNumber(tweet.replyCount ?? tweet.reply_count);
  }
  if (key === "retweet") {
    return toNumber(tweet.retweetCount ?? tweet.retweet_count);
  }
  return toNumber(tweet.quoteCount ?? tweet.quote_count);
}

function buildTweetUrl(tweet: TwitterTweet, fallbackUserName: string): string {
  if (tweet.url) {
    return tweet.url;
  }

  const username = tweet.author?.userName ?? tweet.userName ?? fallbackUserName;
  if (username && tweet.id) {
    return `https://x.com/${username}/status/${tweet.id}`;
  }
  return `https://x.com/${fallbackUserName}`;
}

function summarizeTweet(text: string): string {
  if (text.length <= 160) return text;
  return `${text.slice(0, 157)}...`;
}

function isAnnouncement(text: string): boolean {
  return /announce|launch|release|available|shipp|上线|发布|公告|更新|new feature/i.test(text);
}

function minLikesByTier(tier: AccountTier, text: string): number {
  if (tier === "L1") {
    return isAnnouncement(text) ? 5 : 20;
  }
  if (tier === "L2") return 50;
  return 120;
}

function isNoiseTweet(text: string): boolean {
  return /giveaway|airdrop|follow\s+and\s+rt|promo code|抽奖|转发抽奖|优惠码|领福利|求互关/i.test(text);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function calculateValueScore(args: {
  tier: AccountTier;
  queryTerm: string;
  text: string;
  likes: number;
  replies: number;
  retweets: number;
  quotes: number;
}): number {
  const tierBase = args.tier === "L1" ? 42 : args.tier === "L2" ? 30 : 18;
  const engagementRaw =
    args.likes * 1 + args.replies * 1.8 + args.retweets * 2.3 + args.quotes * 2.6;
  const engagementScore = Math.log1p(Math.max(engagementRaw, 0)) * 8.2;
  const relevanceScore = new RegExp(args.queryTerm, "i").test(args.text) ? 14 : 6;
  const noisePenalty = isNoiseTweet(args.text) ? 22 : 0;
  return clamp(tierBase + engagementScore + relevanceScore - noisePenalty, 0, 100);
}

function extractTweets(payload: TwitterTimelineResponse): TwitterTweet[] {
  if (Array.isArray(payload.tweets)) {
    return payload.tweets;
  }
  if (Array.isArray(payload.data?.tweets)) {
    return payload.data.tweets;
  }
  return [];
}

async function fetchAccountTweets(userName: string): Promise<TwitterTweet[]> {
  const { provider, baseUrl, keyName, apiKey } = getTwitterConfig();
  if (provider !== "twitterapi" && provider !== "blipbird") {
    throw new Error("X_DATA_PROVIDER 仅支持 twitterapi 或 blipbird");
  }
  if (!apiKey) {
    throw new Error(`${keyName} 未配置，无法抓取 X 信息`);
  }

  if (provider === "twitterapi" && new URL(baseUrl).hostname.replace(/\.$/, "") === "api.blipbird.com") {
    throw new Error("请设置 X_DATA_PROVIDER=blipbird 和 BLIPBIRD_API_KEY");
  }

  const query = new URLSearchParams({
    userName,
    includeReplies: "false",
  });

  let lastError = "";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(
      `${baseUrl}/twitter/user/last_tweets?${query.toString()}`,
      {
        headers: { "x-api-key": apiKey },
        cache: "no-store",
        redirect: "error",
      }
    );

    if (response.ok) {
      const payload = (await response.json()) as TwitterTimelineResponse;
      if (payload.status === "error" ||
          (provider === "blipbird" && !Array.isArray(payload.data?.tweets))) {
        throw new Error(`X 账号查询失败 @${userName}`);
      }
      return extractTweets(payload);
    }

    const text = await response.text();
    lastError = `X 账号拉取失败(${response.status}) @${userName}: ${text}`;
    if (response.status === 429 && attempt < 2) {
      await sleep(5500);
      continue;
    }
    break;
  }

  throw new Error(lastError || `X 账号拉取失败 @${userName}`);
}

export async function collectFromTieredAccounts(
  queryTerm: string,
  accounts: WatchAccount[]
): Promise<SourceItemCandidate[]> {
  const output: SourceItemCandidate[] = [];

  for (const account of accounts) {
    // Stagger account requests and keep the existing single-page limit.
    await sleep(1200);
    const tweets = await fetchAccountTweets(account.userName);
    for (const tweet of tweets.slice(0, 20)) {
      const text = getTweetText(tweet);
      if (!tweet.id || !text) {
        continue;
      }

      const likes = getMetric(tweet, "like");
      const replies = getMetric(tweet, "reply");
      const retweets = getMetric(tweet, "retweet");
      const quotes = getMetric(tweet, "quote");

      if (likes < minLikesByTier(account.tier, text)) {
        continue;
      }
      if (isNoiseTweet(text)) {
        continue;
      }

      const valueScore = calculateValueScore({
        tier: account.tier,
        queryTerm,
        text,
        likes,
        replies,
        retweets,
        quotes,
      });

      if (valueScore < 45) {
        continue;
      }

      output.push({
        source: "twitterapi",
        sourceId: String(tweet.id),
        queryTerm,
        accountTier: account.tier,
        accountUserName: account.userName,
        title: summarizeTweet(text),
        summary: text,
        url: buildTweetUrl(tweet, account.userName),
        publishedAt:
          String(tweet.createdAt ?? tweet.created_at ?? new Date().toISOString()),
        likeCount: likes,
        replyCount: replies,
        retweetCount: retweets,
        quoteCount: quotes,
        valueScore,
        rawJson: tweet,
      });
    }
  }

  return output;
}
