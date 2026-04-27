import { listAlerts } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function AlertsPage() {
  const alerts = listAlerts(120);

  return (
    <div className="space-y-6">
      <section className="glass-card rounded-3xl p-6">
        <h1 className="text-2xl font-bold text-sky-950">告警中心</h1>
        <p className="mt-2 text-sm text-sky-900/80">
          热度达到阈值后，系统会同时尝试推送 Webhook 与邮件通知。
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
                {alert.title}
              </a>
              <span className="rounded-full bg-rose-100 px-2 py-1 text-xs font-semibold text-rose-700">
                热度 {alert.hotScore.toFixed(1)}
              </span>
            </div>
            <p className="mt-2 text-sm text-sky-900/80">{alert.reason}</p>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-sky-900/75">
              <span>主题：{alert.queryTerm}</span>
              <span>来源：{alert.source}</span>
              <span>状态：{alert.status}</span>
              <span>通知：{alert.notifications}</span>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
