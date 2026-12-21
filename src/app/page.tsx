import Link from "next/link";

import { runMonitorNowAction } from "@/app/actions";
import { appConfig, getTwitterConfig } from "@/lib/config";
import {
  getDashboardStats,
  getLastMonitorRun,
  listRecentMonitorRuns,
  listWatchAccounts,
  listWatchKeywords,
} from "@/lib/db";

export const dynamic = "force-dynamic";

type RunSummaryPayload = {
  scanned?: number;
  collected?: number;
  analyzed?: number;
  newAlerts?: number;
  errors?: string[];
};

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

function parseSummaryJson(summaryJson: string | null): RunSummaryPayload | null {
  if (!summaryJson) return null;
  try {
    return JSON.parse(summaryJson) as RunSummaryPayload;
  } catch {
    return null;
  }
}

function envStatus(value: string | undefined): "ok" | "missing" {
  return value && value.trim().length > 0 ? "ok" : "missing";
}

function envBadge(status: "ok" | "missing"): string {
  return status === "ok"
    ? "bg-emerald-100 text-emerald-700"
    : "bg-rose-100 text-rose-700";
}

function safeRunMetric(value: number | undefined): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value ?? 0));
}

function percent(value: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, (value / total) * 100));
}

export default function DashboardPage() {
  const stats = getDashboardStats();
  const lastRun = getLastMonitorRun();
  const recentRuns = listRecentMonitorRuns(10).reverse();
  const topics = listWatchKeywords().filter((item) => item.type === "topic" && item.enabled);
  const watchAccounts = listWatchAccounts().filter((item) => item.enabled);
  const summary = parseSummaryJson(lastRun?.summaryJson ?? null);
  const runTrend = recentRuns.map((run) => {
    const parsed = parseSummaryJson(run.summaryJson);
    return {
      id: run.id,
      status: run.status,
      analyzed: safeRunMetric(parsed?.analyzed),
      newAlerts: safeRunMetric(parsed?.newAlerts),
      collected: safeRunMetric(parsed?.collected),
    };
  });

  const l1Count = watchAccounts.filter((item) => item.tier === "L1").length;
  const l2Count = watchAccounts.filter((item) => item.tier === "L2").length;
  const l3Count = watchAccounts.filter((item) => item.tier === "L3").length;
  const totalTierCount = Math.max(1, l1Count + l2Count + l3Count);
  const maxAnalyzed = Math.max(1, ...runTrend.map((item) => item.analyzed));
  const maxAlerts = Math.max(1, ...runTrend.map((item) => item.newAlerts));

  const deepseekStatus = envStatus(process.env.DEEPSEEK_API_KEY);
  const twitter = getTwitterConfig();
  const twitterStatus = envStatus(twitter.apiKey);
  const webhookStatus = envStatus(process.env.ALERT_WEBHOOK_URL);
  const smtpStatus =
    envStatus(process.env.SMTP_HOST) === "ok" &&
    envStatus(process.env.SMTP_USER) === "ok" &&
    envStatus(process.env.SMTP_PASS) === "ok" &&
    envStatus(process.env.SMTP_FROM) === "ok" &&
    envStatus(process.env.SMTP_TO) === "ok"
      ? "ok"
      : "missing";

  return (
    <div className="space-y-6">
      <section className="glass-card rounded-3xl p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-sky-950 md:text-3xl">系统仪表盘</h1>
            <p className="mt-2 text-sm text-sky-900/80">
              用于查看系统运行情况、配置健康度和监控覆盖范围；热点内容请在
              <Link href="/hot" className="mx-1 font-semibold text-sky-700 underline">
                热点列表
              </Link>
              查看。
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
            <p className="text-xs text-sky-900/70">启用主题</p>
            <p className="mt-2 text-2xl font-bold text-sky-950">{stats.enabledTopics}</p>
          </div>
          <div className="rounded-2xl bg-white/80 p-4">
            <p className="text-xs text-sky-900/70">监控账号</p>
            <p className="mt-2 text-2xl font-bold text-sky-950">{stats.watchedAccounts}</p>
          </div>
          <div className="rounded-2xl bg-white/80 p-4">
            <p className="text-xs text-sky-900/70">累计入库热点</p>
            <p className="mt-2 text-2xl font-bold text-sky-950">{stats.totalHotItems}</p>
          </div>
          <div className="rounded-2xl bg-white/80 p-4">
            <p className="text-xs text-sky-900/70">24h 告警</p>
            <p className="mt-2 text-2xl font-bold text-sky-950">{stats.alertsLast24h}</p>
          </div>
          <div className="rounded-2xl bg-white/80 p-4">
            <p className="text-xs text-sky-900/70">最近运行状态</p>
            <p className="mt-2">
              {lastRun ? <StatusBadge status={lastRun.status} /> : <span className="text-sm text-slate-500">暂无</span>}
            </p>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <article className="glass-card rounded-3xl p-6">
          <h2 className="text-lg font-semibold text-sky-950">系统运行状态</h2>
          {lastRun ? (
            <div className="mt-4 space-y-2 text-sm text-sky-900/85">
              <p className="flex items-center gap-2">
                状态：<StatusBadge status={lastRun.status} />
              </p>
              <p>开始：{formatDateTime(lastRun.startedAt)}</p>
              <p>结束：{formatDateTime(lastRun.completedAt)}</p>
              <p>扫描条数：{summary?.scanned ?? "-"}</p>
              <p>采集条数：{summary?.collected ?? "-"}</p>
              <p>分析条数：{summary?.analyzed ?? "-"}</p>
              <p>新告警：{summary?.newAlerts ?? "-"}</p>
              <p className="break-all">错误：{lastRun.errorMessage ?? "无"}</p>
            </div>
          ) : (
            <p className="mt-4 text-sm text-sky-900/70">尚未执行监控任务。</p>
          )}
        </article>

        <article className="glass-card rounded-3xl p-6">
          <h2 className="text-lg font-semibold text-sky-950">配置健康度</h2>
          <div className="mt-4 grid grid-cols-1 gap-3 text-sm">
            <div className="flex items-center justify-between rounded-xl bg-white/80 px-3 py-2">
              <span>DeepSeek API</span>
              <span className={`rounded-full px-2 py-1 text-xs font-semibold ${envBadge(deepseekStatus)}`}>
                {deepseekStatus === "ok" ? "已配置" : "未配置"}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-white/80 px-3 py-2">
              <span>{twitter.provider === "blipbird" ? "Blipbird" : "TwitterAPI"} Key</span>
              <span className={`rounded-full px-2 py-1 text-xs font-semibold ${envBadge(twitterStatus)}`}>
                {twitterStatus === "ok" ? "已配置" : "未配置"}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-white/80 px-3 py-2">
              <span>Webhook 通知</span>
              <span className={`rounded-full px-2 py-1 text-xs font-semibold ${envBadge(webhookStatus)}`}>
                {webhookStatus === "ok" ? "已配置" : "未配置"}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-white/80 px-3 py-2">
              <span>邮件通知（SMTP）</span>
              <span className={`rounded-full px-2 py-1 text-xs font-semibold ${envBadge(smtpStatus)}`}>
                {smtpStatus === "ok" ? "已配置" : "未配置"}
              </span>
            </div>
          </div>
          <p className="mt-4 text-xs text-sky-700">
            调度周期：每 {appConfig.monitorIntervalMinutes} 分钟执行一次。
          </p>
        </article>
      </section>

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <article className="glass-card rounded-3xl p-6">
          <h2 className="text-lg font-semibold text-sky-950">监控覆盖概览</h2>
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-emerald-100 px-2 py-1 font-semibold text-emerald-700">
              L1 官方：{l1Count}
            </span>
            <span className="rounded-full bg-sky-100 px-2 py-1 font-semibold text-sky-700">
              L2 相关：{l2Count}
            </span>
            <span className="rounded-full bg-violet-100 px-2 py-1 font-semibold text-violet-700">
              L3 大V：{l3Count}
            </span>
          </div>
          <ul className="mt-4 space-y-2 text-sm text-sky-900/80">
            {topics.length === 0 && <li>暂无启用主题</li>}
            {topics.map((topic) => (
              <li key={topic.id} className="rounded-xl bg-white/80 px-3 py-2">
                {topic.term}
              </li>
            ))}
          </ul>
          <div className="mt-4 space-y-2 text-xs text-sky-900/80">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span>L1 官方占比</span>
                <span>{percent(l1Count, totalTierCount).toFixed(0)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-emerald-400" style={{ width: `${percent(l1Count, totalTierCount)}%` }} />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span>L2 相关占比</span>
                <span>{percent(l2Count, totalTierCount).toFixed(0)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-sky-400" style={{ width: `${percent(l2Count, totalTierCount)}%` }} />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span>L3 大V占比</span>
                <span>{percent(l3Count, totalTierCount).toFixed(0)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-violet-400" style={{ width: `${percent(l3Count, totalTierCount)}%` }} />
              </div>
            </div>
          </div>
        </article>

        <article className="glass-card rounded-3xl p-6">
          <h2 className="text-lg font-semibold text-sky-950">快捷入口</h2>
          <div className="mt-4 grid grid-cols-1 gap-3 text-sm">
            <Link
              href="/rules"
              className="rounded-xl bg-white/85 px-4 py-3 font-semibold text-sky-800 transition hover:bg-white"
            >
              进入规则配置（主题 / 账号分层）
            </Link>
            <Link
              href="/hot"
              className="rounded-xl bg-white/85 px-4 py-3 font-semibold text-sky-800 transition hover:bg-white"
            >
              进入热点列表（筛选 / 排序 / 分页）
            </Link>
            <Link
              href="/alerts"
              className="rounded-xl bg-white/85 px-4 py-3 font-semibold text-sky-800 transition hover:bg-white"
            >
              进入告警中心（通知结果）
            </Link>
          </div>
        </article>
      </section>

      <section className="glass-card rounded-3xl p-6">
        <h2 className="text-lg font-semibold text-sky-950">最近运行趋势（可视化）</h2>
        <p className="mt-2 text-xs text-sky-900/75">
          蓝色柱表示分析条数，橙色柱表示新告警条数，用于快速观察系统吞吐和告警波动。
        </p>
        {runTrend.length === 0 ? (
          <p className="mt-4 text-sm text-sky-900/70">暂无运行历史。</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <div className="flex min-w-[560px] items-end gap-3">
              {runTrend.map((item) => (
                <div key={item.id} className="flex flex-1 flex-col items-center gap-1">
                  <div className="flex h-28 w-full items-end gap-1 rounded-lg bg-white/70 p-2">
                    <div
                      className="w-1/2 rounded-sm bg-sky-400"
                      style={{ height: `${(item.analyzed / maxAnalyzed) * 100}%` }}
                      title={`运行#${item.id} 分析 ${item.analyzed}`}
                    />
                    <div
                      className="w-1/2 rounded-sm bg-orange-400"
                      style={{ height: `${(item.newAlerts / maxAlerts) * 100}%` }}
                      title={`运行#${item.id} 告警 ${item.newAlerts}`}
                    />
                  </div>
                  <span className="text-[11px] text-slate-600">#{item.id}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-sky-900/75 md:grid-cols-3">
              {runTrend.slice(-3).map((item) => (
                <div key={`meta-${item.id}`} className="rounded-lg bg-white/75 px-3 py-2">
                  运行#{item.id}：采集 {item.collected} / 分析 {item.analyzed} / 告警 {item.newAlerts}（{item.status}）
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
