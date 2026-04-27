import { addWatchKeywordAction, deleteWatchKeywordAction } from "@/app/actions";
import { listWatchKeywords } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function RulesPage() {
  const keywords = listWatchKeywords();

  return (
    <div className="space-y-6">
      <section className="glass-card rounded-3xl p-6">
        <h1 className="text-2xl font-bold text-sky-950">监控规则</h1>
        <p className="mt-2 text-sm text-sky-900/80">
          默认主题已内置：AI 编程、ChatGPT。你可以继续新增关键词或主题范围。
        </p>

        <form action={addWatchKeywordAction} className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-4">
          <input
            type="text"
            name="term"
            placeholder="输入关键词，例如：Claude API"
            className="rounded-xl border border-sky-200 bg-white/80 px-3 py-2 text-sm outline-none focus:border-sky-400"
            required
          />
          <select
            name="type"
            className="rounded-xl border border-sky-200 bg-white/80 px-3 py-2 text-sm outline-none focus:border-sky-400"
            defaultValue="keyword"
          >
            <option value="keyword">关键词监控</option>
            <option value="topic">主题监控</option>
          </select>
          <button
            type="submit"
            className="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-600"
          >
            新增规则
          </button>
        </form>
      </section>

      <section className="glass-card rounded-3xl p-6">
        <h2 className="text-lg font-semibold text-sky-950">当前规则列表</h2>
        <div className="mt-4 space-y-3">
          {keywords.length === 0 && <p className="text-sm text-sky-900/70">暂无规则</p>}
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
    </div>
  );
}
