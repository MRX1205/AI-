import {
  addWatchAccountAction,
  addWatchKeywordAction,
  deleteWatchAccountAction,
  deleteWatchKeywordAction,
} from "@/app/actions";
import { listWatchAccounts, listWatchKeywords } from "@/lib/db";

export const dynamic = "force-dynamic";

function tierBadgeClass(tier: string): string {
  if (tier === "L1") return "bg-emerald-100 text-emerald-700";
  if (tier === "L2") return "bg-sky-100 text-sky-700";
  return "bg-violet-100 text-violet-700";
}

export default function RulesPage() {
  const keywords = listWatchKeywords();
  const accounts = listWatchAccounts();

  return (
    <div className="space-y-6">
      <section className="glass-card rounded-3xl p-6">
        <h1 className="text-2xl font-bold text-sky-950">X 监控规则</h1>
        <p className="mt-2 text-sm text-sky-900/80">
          当前仅监控 X。优先级：官方账号（L1）&gt; 相关账号（L2）&gt; 大V（L3）。
        </p>

        <form action={addWatchKeywordAction} className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-4">
          <input
            type="text"
            name="term"
            placeholder="输入主题，例如：Claude"
            className="rounded-xl border border-sky-200 bg-white/80 px-3 py-2 text-sm outline-none focus:border-sky-400"
            required
          />
          <select
            name="type"
            className="rounded-xl border border-sky-200 bg-white/80 px-3 py-2 text-sm outline-none focus:border-sky-400"
            defaultValue="topic"
          >
            <option value="topic">主题监控</option>
            <option value="keyword">关键词监控</option>
          </select>
          <button
            type="submit"
            className="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-600"
          >
            新增主题
          </button>
        </form>
      </section>

      <section className="glass-card rounded-3xl p-6">
        <h2 className="text-lg font-semibold text-sky-950">主题列表</h2>
        <div className="mt-4 space-y-3">
          {keywords.length === 0 && <p className="text-sm text-sky-900/70">暂无主题</p>}
          {keywords.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/80 p-3"
            >
              <div>
                <p className="font-medium text-sky-950">{item.term}</p>
                <p className="text-xs text-sky-900/70">
                  类型：{item.type === "topic" ? "主题" : "关键词"} · 状态：
                  {item.enabled ? "启用" : "停用"}
                </p>
              </div>
              <form action={deleteWatchKeywordAction}>
                <input type="hidden" name="id" value={item.id} />
                <button
                  type="submit"
                  className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-100"
                >
                  删除
                </button>
              </form>
            </div>
          ))}
        </div>
      </section>

      <section className="glass-card rounded-3xl p-6">
        <h2 className="text-lg font-semibold text-sky-950">账号分层配置（L1/L2/L3）</h2>
        <p className="mt-2 text-sm text-sky-900/80">
          示例：监控 Claude 时先配置 `AnthropicAI` 为 L1，再补充 L2/L3。
        </p>
        <form action={addWatchAccountAction} className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-5">
          <input
            type="text"
            name="queryTerm"
            placeholder="主题，例如 Claude"
            className="rounded-xl border border-sky-200 bg-white/80 px-3 py-2 text-sm outline-none focus:border-sky-400"
            required
          />
          <input
            type="text"
            name="userName"
            placeholder="账号，例如 AnthropicAI"
            className="rounded-xl border border-sky-200 bg-white/80 px-3 py-2 text-sm outline-none focus:border-sky-400"
            required
          />
          <select
            name="tier"
            className="rounded-xl border border-sky-200 bg-white/80 px-3 py-2 text-sm outline-none focus:border-sky-400"
            defaultValue="L1"
          >
            <option value="L1">L1 官方</option>
            <option value="L2">L2 相关</option>
            <option value="L3">L3 大V</option>
          </select>
          <input
            type="text"
            name="note"
            placeholder="备注（可选）"
            className="rounded-xl border border-sky-200 bg-white/80 px-3 py-2 text-sm outline-none focus:border-sky-400"
          />
          <button
            type="submit"
            className="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-600"
          >
            新增账号
          </button>
        </form>

        <div className="mt-4 space-y-3">
          {accounts.length === 0 && <p className="text-sm text-sky-900/70">暂无账号配置</p>}
          {accounts.map((account) => (
            <div
              key={account.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/80 p-3"
            >
              <div>
                <p className="font-medium text-sky-950">
                  @{account.userName} · 主题 {account.queryTerm}
                </p>
                <p className="mt-1 flex items-center gap-2 text-xs text-sky-900/70">
                  <span className={`rounded-full px-2 py-0.5 font-semibold ${tierBadgeClass(account.tier)}`}>
                    {account.tier}
                  </span>
                  <span>{account.note || "无备注"}</span>
                </p>
              </div>
              <form action={deleteWatchAccountAction}>
                <input type="hidden" name="id" value={account.id} />
                <button
                  type="submit"
                  className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-100"
                >
                  删除
                </button>
              </form>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
