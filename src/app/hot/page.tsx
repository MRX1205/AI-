import { listHotItems } from "@/lib/db";

export const dynamic = "force-dynamic";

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

export default function HotListPage() {
  const items = listHotItems(120);

  return (
    <div className="space-y-6">
      <section className="glass-card rounded-3xl p-6">
        <h1 className="text-2xl font-bold text-sky-950">X 高价值热点</h1>
        <p className="mt-2 text-sm text-sky-900/80">
          仅保留通过账号分层与点赞阈值过滤的 X 信息，默认展示中文分析结果。
        </p>
      </section>

      <section className="space-y-3">
        {items.length === 0 && (
          <div className="glass-card rounded-2xl p-6 text-sm text-sky-900/70">
            暂无热点数据，请在仪表盘执行一次采集。
          </div>
        )}
        {items.map((item) => (
          <article key={item.id} className="glass-card rounded-2xl p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-4xl">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-lg font-semibold text-sky-950 hover:text-sky-700"
                >
                  {item.titleZh || item.title}
                </a>
                <p className="mt-2 text-sm text-sky-900/80">
                  {item.summaryZh || item.summary}
                </p>
                <p className="mt-2 text-xs text-sky-700">
                  为什么重要：{item.whyImportantZh || item.reason}
                </p>
              </div>
              <div className="flex gap-2">
                <span className={`rounded-full px-2 py-1 text-xs font-semibold ${tierStyle(item.accountTier)}`}>
                  {item.accountTier}
                </span>
                <span className={`rounded-full px-2 py-1 text-xs font-semibold ${verdictStyle(item.verdict)}`}>
                  {item.verdict}
                </span>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-sky-900/75">
              <span>主题：{item.queryTerm}</span>
              <span>账号：@{item.accountUserName}</span>
              <span>点赞：{item.likeCount}</span>
              <span>转发：{item.retweetCount}</span>
              <span>评论：{item.replyCount}</span>
              <span>价值分：{item.valueScore.toFixed(1)}</span>
              <span>热度：{item.hotScore.toFixed(1)}</span>
              <span>可信度：{(item.confidence * 100).toFixed(0)}%</span>
              <span>信号：{item.signalType}</span>
            </div>
            <p className="mt-2 text-xs text-sky-700">风险提示：{item.riskNoteZh}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
