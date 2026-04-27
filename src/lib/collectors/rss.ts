import Parser from "rss-parser";

import type { SourceItemCandidate } from "@/lib/types";

const parser = new Parser({
  timeout: 12_000,
});

function stripHtml(value: string | undefined): string {
  if (!value) return "";
  return value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function withMaxLength(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength - 3)}...`;
}

function sourcesForQuery(queryTerm: string): Array<{ source: string; url: string }> {
  const encoded = encodeURIComponent(queryTerm);
  return [
    {
      source: "google-news-rss",
      url: `https://news.google.com/rss/search?q=${encoded}&hl=zh-CN&gl=CN&ceid=CN:zh-Hans`,
    },
    {
      source: "arxiv-rss",
      url: `https://export.arxiv.org/api/query?search_query=all:${encoded}&start=0&max_results=10`,
    },
  ];
}

export async function collectFromRss(queryTerm: string): Promise<SourceItemCandidate[]> {
  const feeds = sourcesForQuery(queryTerm);
  const results = await Promise.allSettled(
    feeds.map(async (feed) => {
      const parsed = await parser.parseURL(feed.url);
      return { feed, parsed };
    })
  );

  const output: SourceItemCandidate[] = [];
  for (const result of results) {
    if (result.status === "rejected") {
      continue;
    }

    const { feed, parsed } = result.value;
    for (const item of parsed.items.slice(0, 12)) {
      const sourceId = item.guid ?? item.id ?? item.link;
      const title = stripHtml(item.title);
      if (!sourceId || !title) {
        continue;
      }

      const summary = stripHtml(
        item.contentSnippet ?? item.content ?? item.summary ?? item.title
      );

      output.push({
        source: feed.source,
        sourceId,
        queryTerm,
        title: withMaxLength(title, 160),
        summary: withMaxLength(summary || title, 400),
        url: item.link ?? parsed.link ?? "https://news.google.com",
        publishedAt: item.isoDate ?? item.pubDate ?? new Date().toISOString(),
        rawJson: item,
      });
    }
  }

  return output;
}
