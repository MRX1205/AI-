import { listAlerts } from "@/lib/db";

export const dynamic = "force-dynamic";

function tierStyle(tier: string): string {
  if (tier === "L1") return "bg-emerald-100 text-emerald-700";
  if (tier === "L2") return "bg-sky-100 text-sky-700";
  return "bg-violet-100 text-violet-700";
}

export default function AlertsPage() {
  const alerts = listAlerts(120);

  return (
    <div className="space-y-6">
      <section className="glass-card rounded-3xl p-6">
        <h1 className="text-2xl font-bold text-sky-950">高价值告警中心</h1>
        <p className="mt-2 text-sm text-sky-900/80">
          仅当 X 内容通过价值过滤并达到告警阈值时，才会发送通知。
        </p>
      </section>

      <section className="space-y-3">
        {alerts.length === 0 && (
          <div className="glass-card rounded-2xl p-6 text-sm text-sky-900/70">暂无告警记录</div>
        )}
        {alerts.map((alert) => (
          <article key={alert.id} className="glass-card rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <a
                href={alert.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-lg font-semibold text-sky-950 hover:text-sky-700"
              >
                {alert.titleZh || alert.title}
              </a>
              <div className="flex gap-2">
                <span className={`rounded-full px-2 py-1 text-xs font-semibold ${tierStyle(alert.accountTier)}`}>
                  {alert.accountTier}
                </span>
                <span className="rounded-full bg-rose-100 px-2 py-1 text-xs font-semibold text-rose-700">
                  价值 {alert.valueScore.toFixed(1)}
                </span>
              </div>
            </div>
            <p className="mt-2 text-sm text-sky-900/80">{alert.summaryZh || alert.reason}</p>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-sky-900/75">
              <span>主题：{alert.queryTerm}</span>
              <span>账号：@{alert.accountUserName}</span>
              <span>点赞：{alert.likeCount}</span>
              <span>热度：{alert.hotScore.toFixed(1)}</span>
              <span>可信度：{(alert.confidence * 100).toFixed(0)}%</span>
              <span>通知：{alert.notifications}</span>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
