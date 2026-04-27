import { listHotItems } from "@/lib/db";

export const dynamic = "force-dynamic";

function verdictStyle(verdict: string): string {
  if (verdict === "hot") return "bg-rose-100 text-rose-700";
  if (verdict === "noise") return "bg-slate-100 text-slate-700";
  return "bg-amber-100 text-amber-700";
}

export default function HotListPage() {
  const items = listHotItems(120);

  return (
    <div className="space-y-6">
      <section className="glass-card rounded-3xl p-6">
        <h1 className="text-2xl font-bold text-sky-950">热点列表</h1>
        <p className="mt-2 text-sm text-sky-900/80">
          综合 Twitter + 网页来源，按 DeepSeek 热度评分排序展示。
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
                  {item.title}
                </a>
                <p className="mt-2 text-sm text-sky-900/80">{item.summary}</p>
              </div>
              <span className={`rounded-full px-2 py-1 text-xs font-semibold ${verdictStyle(item.verdict)}`}>
                {item.verdict}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-sky-900/75">
              <span>主题：{item.queryTerm}</span>
              <span>来源：{item.source}</span>
              <span>热度：{item.hotScore.toFixed(1)}</span>
              <span>相关性：{item.relevanceScore.toFixed(2)}</span>
              <span>真实性风险：{item.authenticityRisk.toFixed(2)}</span>
            </div>
            <p className="mt-2 text-xs text-sky-700">AI 解释：{item.reason}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
