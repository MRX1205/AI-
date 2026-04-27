import Link from "next/link";

import { runMonitorNowAction } from "@/app/actions";
import { appConfig } from "@/lib/config";
import { getDashboardStats, getLastMonitorRun, listAlerts, listHotItems } from "@/lib/db";

export const dynamic = "force-dynamic";

function formatDateTime(value: string | null): string {
  if (!value) return "-";
  return new Date(value).toLocaleString("zh-CN", { hour12: false });
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    success: "bg-emerald-100 text-emerald-700",
    partial_success: "bg-amber-100 text-amber-700",
    failed: "bg-rose-100 text-rose-700",
    running: "bg-sky-100 text-sky-700",
  };

  return (
    <span className={`rounded-full px-2 py-1 text-xs font-semibold ${styles[status] ?? "bg-slate-100 text-slate-700"}`}>
      {status}
    </span>
  );
}

export default function DashboardPage() {
  const stats = getDashboardStats();
  const hotItems = listHotItems(8);
  const alerts = listAlerts(6);
  const lastRun = getLastMonitorRun();

  return (
    <div className="space-y-6">
      <section className="glass-card rounded-3xl p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-sky-950 md:text-3xl">热点监控仪表盘</h1>
            <p className="mt-2 text-sm text-sky-900/80">
              模式：<strong>X-only 高价值监控</strong> · DeepSeek：
              <strong> {appConfig.deepseekModel}</strong> · 调度周期：
              <strong> {appConfig.monitorIntervalMinutes} 分钟</strong>
            </p>
          </div>
          <form action={runMonitorNowAction}>
            <button
              type="submit"
              className="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-[0_10px_24px_rgba(56,148,255,0.35)] transition hover:bg-sky-600"
            >
              立即执行一次采集
            </button>
          </form>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <div className="rounded-2xl bg-white/80 p-4">
            <p className="text-xs text-sky-900/70">启用关键词</p>
            <p className="mt-2 text-2xl font-bold text-sky-950">{stats.enabledKeywords}</p>
          </div>
          <div className="rounded-2xl bg-white/80 p-4">
            <p className="text-xs text-sky-900/70">启用主题</p>
            <p className="mt-2 text-2xl font-bold text-sky-950">{stats.enabledTopics}</p>
          </div>
          <div className="rounded-2xl bg-white/80 p-4">
            <p className="text-xs text-sky-900/70">累计热点</p>
            <p className="mt-2 text-2xl font-bold text-sky-950">{stats.totalHotItems}</p>
          </div>
          <div className="rounded-2xl bg-white/80 p-4">
            <p className="text-xs text-sky-900/70">监控账号</p>
            <p className="mt-2 text-2xl font-bold text-sky-950">{stats.watchedAccounts}</p>
          </div>
          <div className="rounded-2xl bg-white/80 p-4">
            <p className="text-xs text-sky-900/70">24h 告警</p>
            <p className="mt-2 text-2xl font-bold text-sky-950">{stats.alertsLast24h}</p>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <article className="glass-card rounded-3xl p-6">
          <h2 className="text-lg font-semibold text-sky-950">最近运行</h2>
          {lastRun ? (
            <div className="mt-4 space-y-2 text-sm">
              <p className="flex items-center gap-2">
                状态：<StatusBadge status={lastRun.status} />
              </p>
              <p className="text-sky-900/80">开始：{formatDateTime(lastRun.startedAt)}</p>
              <p className="text-sky-900/80">结束：{formatDateTime(lastRun.completedAt)}</p>
              <p className="text-sky-900/80 break-all">
                错误：{lastRun.errorMessage ?? "无"}
              </p>
            </div>
          ) : (
            <p className="mt-4 text-sm text-sky-900/70">尚未执行监控任务。</p>
          )}
        </article>

        <article className="glass-card rounded-3xl p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-sky-950">最近告警</h2>
            <Link href="/alerts" className="text-sm text-sky-700 hover:text-sky-900">
              查看全部
            </Link>
          </div>
          <ul className="mt-4 space-y-3">
            {alerts.length === 0 && <li className="text-sm text-sky-900/70">暂无告警</li>}
            {alerts.map((alert) => (
              <li key={alert.id} className="rounded-xl bg-white/80 p-3 text-sm">
                <p className="font-medium text-sky-950">{alert.title}</p>
                <p className="mt-1 text-xs text-sky-900/70">
                  {alert.queryTerm} · @{alert.accountUserName} · 价值{" "}
                  {alert.valueScore.toFixed(1)}
                </p>
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section className="glass-card rounded-3xl p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-sky-950">最新热点</h2>
          <Link href="/hot" className="text-sm text-sky-700 hover:text-sky-900">
            查看全部
          </Link>
        </div>
        <div className="space-y-3">
          {hotItems.length === 0 && <p className="text-sm text-sky-900/70">暂无热点数据</p>}
          {hotItems.map((item) => (
            <a
              key={item.id}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-xl bg-white/80 p-4 transition hover:bg-white"
            >
              <p className="font-medium text-sky-950">{item.titleZh || item.title}</p>
              <p className="mt-1 text-xs text-sky-900/70">
                {item.queryTerm} · @{item.accountUserName} · {item.accountTier} · 价值{" "}
                {item.valueScore.toFixed(1)}
              </p>
              <p className="mt-2 line-clamp-2 text-sm text-sky-900/80">
                {item.summaryZh || item.summary}
              </p>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
