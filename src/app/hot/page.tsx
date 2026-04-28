import { queryHotItems } from "@/lib/db";
import type { AccountTier, HotSortBy, SignalType, StoredHotItem } from "@/lib/types";

export const dynamic = "force-dynamic";

type HotPageSearchParams = {
  page?: string;
  sortBy?: HotSortBy;
  tier?: AccountTier | "all";
  signalType?: SignalType | "all";
  minValueScore?: string;
  minConfidence?: string;
  timeWindowHours?: string;
  queryTerm?: string;
  excludeRumor?: string;
};

const PAGE_SIZE = 10;

const SORT_OPTIONS: Array<{ value: HotSortBy; label: string }> = [
  { value: "rank", label: "高价值优先" },
  { value: "latest", label: "最新优先" },
  { value: "official", label: "官方优先" },
  { value: "discussion", label: "高讨论度" },
  { value: "confidence", label: "高可信优先" },
];

function verdictStyle(verdict: string): string {
  if (verdict === "hot") return "bg-rose-100 text-rose-700";
  if (verdict === "noise") return "bg-slate-100 text-slate-700";
  return "bg-amber-100 text-amber-700";
}

function tierStyle(tier: string): string {
  if (tier === "L1") return "bg-emerald-100 text-emerald-700";
  if (tier === "L2") return "bg-sky-100 text-sky-700";
  return "bg-violet-100 text-violet-700";
}

function formatPostTime(value: string): string {
  const time = new Date(value);
  if (Number.isNaN(time.getTime())) {
    return value;
  }
  return time.toLocaleString("zh-CN", { hour12: false });
}

function normalizeSearch(searchParams?: HotPageSearchParams) {
  const page = Number(searchParams?.page ?? "1");
  const sortBy = (searchParams?.sortBy ?? "rank") as HotSortBy;
  const tier = (searchParams?.tier ?? "all") as AccountTier | "all";
  const signalType = (searchParams?.signalType ?? "all") as SignalType | "all";
  const minValueScore = Number(searchParams?.minValueScore ?? "60");
  const minConfidence = Number(searchParams?.minConfidence ?? "0.6");
  const timeWindowHours = Number(searchParams?.timeWindowHours ?? "72");
  const queryTerm = searchParams?.queryTerm?.trim() ?? "";
  const excludeRumor = searchParams?.excludeRumor !== "false";

  return {
    page: Number.isFinite(page) && page > 0 ? Math.floor(page) : 1,
    sortBy,
    tier,
    signalType,
    minValueScore: Number.isFinite(minValueScore) ? minValueScore : 60,
    minConfidence: Number.isFinite(minConfidence) ? minConfidence : 0.6,
    timeWindowHours: Number.isFinite(timeWindowHours) ? timeWindowHours : 72,
    queryTerm,
    excludeRumor,
  };
}

function buildHref(
  base: string,
  params: ReturnType<typeof normalizeSearch> & { page?: number }
): string {
  const search = new URLSearchParams();
  search.set("page", String(params.page ?? 1));
  search.set("sortBy", params.sortBy);
  search.set("tier", params.tier);
  search.set("signalType", params.signalType);
  search.set("minValueScore", String(params.minValueScore));
  search.set("minConfidence", String(params.minConfidence));
  search.set("timeWindowHours", String(params.timeWindowHours));
  if (params.queryTerm) search.set("queryTerm", params.queryTerm);
  if (!params.excludeRumor) search.set("excludeRumor", "false");
  return `${base}?${search.toString()}`;
}

function visiblePages(current: number, total: number): number[] {
  const start = Math.max(1, current - 2);
  const end = Math.min(total, current + 2);
  const pages: number[] = [];
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  return pages;
}

function ItemCard({ item }: { item: StoredHotItem }) {
  return (
    <article className="glass-card rounded-2xl p-5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-md bg-orange-100 px-2 py-1 text-xs font-semibold text-orange-700">
          发布时间：{formatPostTime(item.publishedAt)}
        </span>
        <div className="flex gap-2">
          <span className={`rounded-full px-2 py-1 text-xs font-semibold ${tierStyle(item.accountTier)}`}>
            {item.accountTier}
          </span>
          <span className={`rounded-full px-2 py-1 text-xs font-semibold ${verdictStyle(item.verdict)}`}>
            {item.verdict}
          </span>
        </div>
      </div>

      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-lg font-semibold text-sky-950 hover:text-sky-700"
      >
        {item.titleZh || item.title}
      </a>
      <p className="mt-2 text-sm text-sky-900/80">{item.summaryZh || item.summary}</p>
      <p className="mt-2 text-xs text-sky-700">为什么重要：{item.whyImportantZh || item.reason}</p>

      <details className="mt-3 rounded-xl bg-white/70 p-3">
        <summary className="cursor-pointer text-xs font-semibold text-sky-700">
          查看原文内容（展开 / 折叠）
        </summary>
        <p className="mt-2 text-xs font-semibold text-sky-800">原文中文翻译</p>
        <p className="mt-1 whitespace-pre-wrap text-sm text-sky-900/85">
          {item.originalTextZh || item.summaryZh || "暂无翻译"}
        </p>
        <p className="mt-3 text-xs font-semibold text-slate-600">原文内容</p>
        <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{item.summary}</p>
      </details>

      <div className="mt-3 flex flex-wrap gap-3 text-xs text-sky-900/75">
        <span>主题：{item.queryTerm}</span>
        <span>账号：@{item.accountUserName}</span>
        <span>信号：{item.signalType}</span>
        <span>价值分：{item.valueScore.toFixed(1)}</span>
        <span>排序分：{item.rankScore.toFixed(1)}</span>
        <span>点赞：{item.likeCount}</span>
        <span>评论：{item.replyCount}</span>
        <span>转发：{item.retweetCount}</span>
        <span>可信度：{(item.confidence * 100).toFixed(0)}%</span>
      </div>
      <p className="mt-2 text-xs text-sky-700">风险提示：{item.riskNoteZh}</p>
    </article>
  );
}

export default async function HotListPage({
  searchParams,
}: {
  searchParams?: Promise<HotPageSearchParams>;
}) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const normalized = normalizeSearch(resolvedSearchParams);
  const offset = (normalized.page - 1) * PAGE_SIZE;
  const page = queryHotItems({
    limit: PAGE_SIZE,
    offset,
    sortBy: normalized.sortBy,
    tier: normalized.tier,
    signalType: normalized.signalType,
    minValueScore: normalized.minValueScore,
    minConfidence: normalized.minConfidence,
    timeWindowHours: normalized.timeWindowHours,
    queryTerm: normalized.queryTerm || undefined,
    excludeRumor: normalized.excludeRumor,
  });

  const totalPages = Math.max(1, Math.ceil(page.total / PAGE_SIZE));
  const currentPage = Math.min(normalized.page, totalPages);
  const pages = visiblePages(currentPage, totalPages);

  return (
    <div className="space-y-6">
      <section className="glass-card rounded-3xl p-6">
        <h1 className="text-2xl font-bold text-sky-950">X 高价值热点</h1>
        <p className="mt-2 text-sm text-sky-900/80">
          三段式筛选 + 多因子排序。每页展示 10 条。当前 {currentPage}/{totalPages} 页，共{" "}
          {page.total} 条。
        </p>

        <form method="get" className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4 xl:grid-cols-8">
          <input type="hidden" name="page" value="1" />
          <select
            name="sortBy"
            defaultValue={normalized.sortBy}
            className="rounded-xl border border-sky-200 bg-white/80 px-3 py-2 text-sm"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            name="tier"
            defaultValue={normalized.tier}
            className="rounded-xl border border-sky-200 bg-white/80 px-3 py-2 text-sm"
          >
            <option value="all">全部层级</option>
            <option value="L1">仅 L1</option>
            <option value="L2">仅 L2</option>
            <option value="L3">仅 L3</option>
          </select>
          <select
            name="signalType"
            defaultValue={normalized.signalType}
            className="rounded-xl border border-sky-200 bg-white/80 px-3 py-2 text-sm"
          >
            <option value="all">全部信号</option>
            <option value="发布">发布</option>
            <option value="更新">更新</option>
            <option value="观点">观点</option>
            <option value="传闻">传闻</option>
          </select>
          <input
            type="number"
            name="minValueScore"
            min={0}
            max={100}
            defaultValue={normalized.minValueScore}
            className="rounded-xl border border-sky-200 bg-white/80 px-3 py-2 text-sm"
            placeholder="最小价值分"
          />
          <input
            type="number"
            name="minConfidence"
            min={0}
            max={1}
            step={0.01}
            defaultValue={normalized.minConfidence}
            className="rounded-xl border border-sky-200 bg-white/80 px-3 py-2 text-sm"
            placeholder="最小可信度"
          />
          <input
            type="number"
            name="timeWindowHours"
            min={1}
            max={720}
            defaultValue={normalized.timeWindowHours}
            className="rounded-xl border border-sky-200 bg-white/80 px-3 py-2 text-sm"
            placeholder="时间窗(小时)"
          />
          <input
            type="text"
            name="queryTerm"
            defaultValue={normalized.queryTerm}
            className="rounded-xl border border-sky-200 bg-white/80 px-3 py-2 text-sm"
            placeholder="主题筛选（可选）"
          />
          <select
            name="excludeRumor"
            defaultValue={normalized.excludeRumor ? "true" : "false"}
            className="rounded-xl border border-sky-200 bg-white/80 px-3 py-2 text-sm"
          >
            <option value="true">隐藏传闻</option>
            <option value="false">包含传闻</option>
          </select>
          <button
            type="submit"
            className="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-600 xl:col-span-2"
          >
            应用筛选
          </button>
        </form>

        <div className="mt-3 rounded-xl bg-sky-50/80 p-3 text-xs leading-6 text-sky-900/80">
          <p>
            参数说明：<strong>最小价值分</strong> 范围 0-100，默认 60（越高越严格）；
            <strong>最小可信度</strong> 范围 0-1，默认 0.6；<strong>时间窗</strong>
            默认 72（表示“最近 72 小时”）；默认隐藏传闻类信号以提升质量。
          </p>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href={buildHref("/hot", { ...normalized, sortBy: "latest", page: 1 })}
            className="rounded-lg bg-orange-100 px-3 py-1.5 text-xs font-semibold text-orange-700 transition hover:bg-orange-200"
          >
            按时间排序（最新在前）
          </a>
          <a
            href={buildHref("/hot", { ...normalized, sortBy: "rank", page: 1 })}
            className="rounded-lg bg-sky-100 px-3 py-1.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-200"
          >
            恢复高价值排序
          </a>
        </div>
      </section>

      <section className="space-y-3">
        {page.items.length === 0 && (
          <div className="glass-card rounded-2xl p-6 text-sm text-sky-900/70">
            当前筛选条件下暂无数据，请放宽阈值或先执行采集。
          </div>
        )}
        {page.items.map((item) => (
          <ItemCard key={item.id} item={item} />
        ))}
      </section>

      <section className="flex flex-wrap items-center justify-center gap-2">
        <a
          href={buildHref("/hot", { ...normalized, page: Math.max(1, currentPage - 1) })}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
            currentPage <= 1
              ? "pointer-events-none bg-slate-100 text-slate-400"
              : "bg-white/90 text-sky-700 hover:bg-white"
          }`}
        >
          上一页
        </a>
        {pages.map((pageNo) => (
          <a
            key={pageNo}
            href={buildHref("/hot", { ...normalized, page: pageNo })}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              pageNo === currentPage
                ? "bg-sky-500 text-white"
                : "bg-white/90 text-sky-700 hover:bg-white"
            }`}
          >
            {pageNo}
          </a>
        ))}
        <a
          href={buildHref("/hot", { ...normalized, page: Math.min(totalPages, currentPage + 1) })}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
            currentPage >= totalPages
              ? "pointer-events-none bg-slate-100 text-slate-400"
              : "bg-white/90 text-sky-700 hover:bg-white"
          }`}
        >
          下一页
        </a>
      </section>
    </div>
  );
}
