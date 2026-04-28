import fs from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";

import type {
  AccountTier,
  DashboardStats,
  DeepSeekAssessment,
  HotItemsPage,
  HotItemsQuery,
  HotSortBy,
  MonitorRunRecord,
  RankMetrics,
  SignalType,
  SourceItemCandidate,
  StoredAlert,
  StoredHotItem,
  WatchAccount,
  WatchKeyword,
  WatchType,
} from "@/lib/types";

declare global {
  var __hotMonitorDb: Database.Database | undefined;
}

const DEFAULT_TOPICS = ["AI 编程", "ChatGPT", "Claude"] as const;

const DEFAULT_X_ACCOUNTS: Array<{
  queryTerm: string;
  userName: string;
  tier: AccountTier;
  note: string;
}> = [
  { queryTerm: "Claude", userName: "AnthropicAI", tier: "L1", note: "Claude 官方账号" },
  { queryTerm: "Claude", userName: "alexalbert__", tier: "L2", note: "Anthropic 相关账号" },
  { queryTerm: "Claude", userName: "sama", tier: "L3", note: "AI 领域大V示例" },
  { queryTerm: "ChatGPT", userName: "OpenAI", tier: "L1", note: "ChatGPT 官方账号" },
];

function dbFilePath(): string {
  const dataDir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return path.join(dataDir, "hot-monitor.db");
}

function tableHasColumn(db: Database.Database, table: string, column: string): boolean {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return rows.some((row) => row.name === column);
}

function ensureColumn(
  db: Database.Database,
  table: string,
  column: string,
  definition: string
): void {
  if (tableHasColumn(db, table, column)) {
    return;
  }
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

function initializeSchema(db: Database.Database): void {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS watch_keywords (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      term TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('keyword', 'topic')),
      enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(term, type)
    );

    CREATE TABLE IF NOT EXISTS x_watch_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      query_term TEXT NOT NULL,
      user_name TEXT NOT NULL,
      tier TEXT NOT NULL CHECK(tier IN ('L1','L2','L3')),
      enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(query_term, user_name)
    );

    CREATE TABLE IF NOT EXISTS source_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      source_id TEXT NOT NULL,
      query_term TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      url TEXT NOT NULL,
      published_at TEXT NOT NULL,
      raw_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(source, source_id, query_term)
    );

    CREATE TABLE IF NOT EXISTS hot_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_item_id INTEGER NOT NULL UNIQUE,
      query_term TEXT NOT NULL,
      relevance_score REAL NOT NULL,
      authenticity_risk REAL NOT NULL,
      hot_score REAL NOT NULL,
      verdict TEXT NOT NULL,
      reason TEXT NOT NULL,
      is_alert INTEGER NOT NULL DEFAULT 0 CHECK(is_alert IN (0,1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(source_item_id) REFERENCES source_items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hot_item_id INTEGER NOT NULL UNIQUE,
      query_term TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(hot_item_id) REFERENCES hot_items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notification_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      alert_id INTEGER NOT NULL,
      channel TEXT NOT NULL,
      success INTEGER NOT NULL CHECK(success IN (0,1)),
      response TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(alert_id) REFERENCES alerts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS monitor_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      status TEXT NOT NULL,
      started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      completed_at TEXT,
      summary_json TEXT,
      error_message TEXT
    );
  `);

  ensureColumn(db, "source_items", "account_tier", "TEXT NOT NULL DEFAULT 'L3'");
  ensureColumn(db, "source_items", "account_user_name", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "source_items", "like_count", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "source_items", "reply_count", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "source_items", "retweet_count", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "source_items", "quote_count", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "source_items", "value_score", "REAL NOT NULL DEFAULT 0");

  ensureColumn(db, "hot_items", "value_score", "REAL NOT NULL DEFAULT 0");
  ensureColumn(db, "hot_items", "title_zh", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "hot_items", "summary_zh", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "hot_items", "original_text_zh", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "hot_items", "why_important_zh", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "hot_items", "signal_type", "TEXT NOT NULL DEFAULT '观点'");
  ensureColumn(db, "hot_items", "confidence", "REAL NOT NULL DEFAULT 0.5");
  ensureColumn(db, "hot_items", "risk_note_zh", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "hot_items", "rank_score", "REAL NOT NULL DEFAULT 0");
  ensureColumn(db, "hot_items", "freshness_score", "REAL NOT NULL DEFAULT 0");
  ensureColumn(db, "hot_items", "engagement_quality_score", "REAL NOT NULL DEFAULT 0");
  ensureColumn(db, "hot_items", "is_deduped", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "hot_items", "dedup_group_id", "TEXT NOT NULL DEFAULT ''");

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_hot_items_rank_score_created_at
      ON hot_items(rank_score DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_hot_items_query_term_rank_score
      ON hot_items(query_term, rank_score DESC);
    CREATE INDEX IF NOT EXISTS idx_source_items_account_tier_like_count
      ON source_items(account_tier, like_count DESC, published_at DESC);
  `);

  const insertTopic = db.prepare(
    `INSERT INTO watch_keywords (term, type, enabled)
     VALUES (?, 'topic', 1)
     ON CONFLICT(term, type) DO UPDATE SET enabled = 1`
  );
  for (const topic of DEFAULT_TOPICS) {
    insertTopic.run(topic);
  }

  const insertAccount = db.prepare(
    `INSERT INTO x_watch_accounts (query_term, user_name, tier, enabled, note)
     VALUES (@queryTerm, @userName, @tier, 1, @note)
     ON CONFLICT(query_term, user_name) DO UPDATE SET
      enabled = 1,
      tier = excluded.tier,
      note = excluded.note`
  );
  for (const account of DEFAULT_X_ACCOUNTS) {
    insertAccount.run(account);
  }
}

function getDb(): Database.Database {
  if (!global.__hotMonitorDb) {
    const db = new Database(dbFilePath());
    db.pragma("journal_mode = WAL");
    global.__hotMonitorDb = db;
  }
  initializeSchema(global.__hotMonitorDb);
  return global.__hotMonitorDb;
}

function mapWatchKeyword(row: {
  id: number;
  term: string;
  type: WatchType;
  enabled: number;
  created_at: string;
}): WatchKeyword {
  return {
    id: row.id,
    term: row.term,
    type: row.type,
    enabled: row.enabled === 1,
    createdAt: row.created_at,
  };
}

function mapWatchAccount(row: {
  id: number;
  query_term: string;
  user_name: string;
  tier: AccountTier;
  enabled: number;
  note: string;
  created_at: string;
}): WatchAccount {
  return {
    id: row.id,
    queryTerm: row.query_term,
    userName: row.user_name,
    tier: row.tier,
    enabled: row.enabled === 1,
    note: row.note,
    createdAt: row.created_at,
  };
}

export function listWatchKeywords(): WatchKeyword[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, term, type, enabled, created_at
       FROM watch_keywords
       ORDER BY type DESC, created_at ASC`
    )
    .all() as Array<{
    id: number;
    term: string;
    type: WatchType;
    enabled: number;
    created_at: string;
  }>;
  return rows.map(mapWatchKeyword);
}

export function listEnabledWatchKeywords(): WatchKeyword[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, term, type, enabled, created_at
       FROM watch_keywords
       WHERE enabled = 1
       ORDER BY created_at ASC`
    )
    .all() as Array<{
    id: number;
    term: string;
    type: WatchType;
    enabled: number;
    created_at: string;
  }>;
  return rows.map(mapWatchKeyword);
}

export function addWatchKeyword(term: string, type: WatchType): WatchKeyword {
  const normalized = term.trim();
  if (!normalized) {
    throw new Error("监控词不能为空");
  }

  const db = getDb();
  db.prepare(
    `INSERT INTO watch_keywords (term, type, enabled)
     VALUES (@term, @type, 1)
     ON CONFLICT(term, type) DO UPDATE SET enabled = 1`
  ).run({ term: normalized, type });

  const row = db
    .prepare(
      `SELECT id, term, type, enabled, created_at
       FROM watch_keywords
       WHERE term = ? AND type = ?`
    )
    .get(normalized, type) as {
    id: number;
    term: string;
    type: WatchType;
    enabled: number;
    created_at: string;
  };

  return mapWatchKeyword(row);
}

export function deleteWatchKeyword(id: number): void {
  if (!Number.isFinite(id)) {
    throw new Error("监控词 ID 无效");
  }
  const db = getDb();
  db.prepare("DELETE FROM watch_keywords WHERE id = ?").run(id);
}

function normalizeUserName(userName: string): string {
  return userName.trim().replace(/^@+/, "");
}

export function listWatchAccounts(queryTerm?: string): WatchAccount[] {
  const db = getDb();
  const withFilter = typeof queryTerm === "string" && queryTerm.trim().length > 0;
  const rows = withFilter
    ? (db
        .prepare(
          `SELECT id, query_term, user_name, tier, enabled, note, created_at
           FROM x_watch_accounts
           WHERE query_term = ?
           ORDER BY CASE tier WHEN 'L1' THEN 1 WHEN 'L2' THEN 2 ELSE 3 END, created_at ASC`
        )
        .all(queryTerm?.trim()) as Array<{
        id: number;
        query_term: string;
        user_name: string;
        tier: AccountTier;
        enabled: number;
        note: string;
        created_at: string;
      }>)
    : (db
        .prepare(
          `SELECT id, query_term, user_name, tier, enabled, note, created_at
           FROM x_watch_accounts
           ORDER BY query_term ASC,
            CASE tier WHEN 'L1' THEN 1 WHEN 'L2' THEN 2 ELSE 3 END,
            created_at ASC`
        )
        .all() as Array<{
        id: number;
        query_term: string;
        user_name: string;
        tier: AccountTier;
        enabled: number;
        note: string;
        created_at: string;
      }>);

  return rows.map(mapWatchAccount);
}

export function listEnabledWatchAccounts(queryTerm: string): WatchAccount[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, query_term, user_name, tier, enabled, note, created_at
       FROM x_watch_accounts
       WHERE enabled = 1 AND query_term = ?
       ORDER BY CASE tier WHEN 'L1' THEN 1 WHEN 'L2' THEN 2 ELSE 3 END, created_at ASC`
    )
    .all(queryTerm) as Array<{
    id: number;
    query_term: string;
    user_name: string;
    tier: AccountTier;
    enabled: number;
    note: string;
    created_at: string;
  }>;
  return rows.map(mapWatchAccount);
}

export function addWatchAccount(
  queryTerm: string,
  userName: string,
  tier: AccountTier,
  note = ""
): WatchAccount {
  const normalizedTerm = queryTerm.trim();
  const normalizedUserName = normalizeUserName(userName);
  if (!normalizedTerm) {
    throw new Error("主题不能为空");
  }
  if (!normalizedUserName) {
    throw new Error("账号不能为空");
  }

  const db = getDb();
  db.prepare(
    `INSERT INTO x_watch_accounts (query_term, user_name, tier, enabled, note)
     VALUES (@queryTerm, @userName, @tier, 1, @note)
     ON CONFLICT(query_term, user_name) DO UPDATE SET
      enabled = 1,
      tier = excluded.tier,
      note = excluded.note`
  ).run({
    queryTerm: normalizedTerm,
    userName: normalizedUserName,
    tier,
    note: note.trim(),
  });

  const row = db
    .prepare(
      `SELECT id, query_term, user_name, tier, enabled, note, created_at
       FROM x_watch_accounts
       WHERE query_term = ? AND user_name = ?`
    )
    .get(normalizedTerm, normalizedUserName) as {
    id: number;
    query_term: string;
    user_name: string;
    tier: AccountTier;
    enabled: number;
    note: string;
    created_at: string;
  };

  return mapWatchAccount(row);
}

export function deleteWatchAccount(id: number): void {
  if (!Number.isFinite(id)) {
    throw new Error("账号规则 ID 无效");
  }
  const db = getDb();
  db.prepare("DELETE FROM x_watch_accounts WHERE id = ?").run(id);
}

export function upsertSourceItem(item: SourceItemCandidate): {
  id: number;
  inserted: boolean;
} {
  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO source_items
       (source, source_id, query_term, account_tier, account_user_name,
        title, summary, url, published_at, like_count, reply_count, retweet_count, quote_count, value_score, raw_json)
       VALUES
       (@source, @sourceId, @queryTerm, @accountTier, @accountUserName,
        @title, @summary, @url, @publishedAt, @likeCount, @replyCount, @retweetCount, @quoteCount, @valueScore, @rawJson)
       ON CONFLICT(source, source_id, query_term) DO NOTHING`
    )
    .run({
      source: item.source,
      sourceId: item.sourceId,
      queryTerm: item.queryTerm,
      accountTier: item.accountTier,
      accountUserName: item.accountUserName,
      title: item.title,
      summary: item.summary,
      url: item.url,
      publishedAt: item.publishedAt,
      likeCount: item.likeCount,
      replyCount: item.replyCount,
      retweetCount: item.retweetCount,
      quoteCount: item.quoteCount,
      valueScore: item.valueScore,
      rawJson: JSON.stringify(item.rawJson),
    });

  const row = db
    .prepare(
      `SELECT id
       FROM source_items
       WHERE source = ? AND source_id = ? AND query_term = ?`
    )
    .get(item.source, item.sourceId, item.queryTerm) as { id: number };

  return { id: row.id, inserted: result.changes > 0 };
}

export function upsertHotItem(
  sourceItemId: number,
  queryTerm: string,
  assessment: DeepSeekAssessment,
  rankMetrics: RankMetrics
): { id: number } {
  const db = getDb();
  db.prepare(
    `INSERT INTO hot_items
      (source_item_id, query_term, relevance_score, authenticity_risk, hot_score, value_score,
       verdict, reason, title_zh, summary_zh, original_text_zh, why_important_zh, signal_type, confidence, risk_note_zh,
       rank_score, freshness_score, engagement_quality_score, is_deduped, dedup_group_id, is_alert)
     VALUES
      (@sourceItemId, @queryTerm, @relevanceScore, @authenticityRisk, @hotScore, @valueScore,
       @verdict, @reason, @titleZh, @summaryZh, @originalTextZh, @whyImportantZh, @signalType, @confidence, @riskNoteZh,
       @rankScore, @freshnessScore, @engagementQualityScore, @isDeduped, @dedupGroupId, @isAlert)
     ON CONFLICT(source_item_id) DO UPDATE SET
      relevance_score = excluded.relevance_score,
      authenticity_risk = excluded.authenticity_risk,
      hot_score = excluded.hot_score,
      value_score = excluded.value_score,
      verdict = excluded.verdict,
      reason = excluded.reason,
      title_zh = excluded.title_zh,
      summary_zh = excluded.summary_zh,
      original_text_zh = excluded.original_text_zh,
      why_important_zh = excluded.why_important_zh,
      signal_type = excluded.signal_type,
      confidence = excluded.confidence,
      risk_note_zh = excluded.risk_note_zh,
      rank_score = excluded.rank_score,
      freshness_score = excluded.freshness_score,
      engagement_quality_score = excluded.engagement_quality_score,
      is_deduped = excluded.is_deduped,
      dedup_group_id = excluded.dedup_group_id,
      is_alert = excluded.is_alert`
  ).run({
    sourceItemId,
    queryTerm,
    relevanceScore: assessment.relevanceScore,
    authenticityRisk: assessment.authenticityRisk,
    hotScore: assessment.hotScore,
    valueScore: assessment.valueScore,
    verdict: assessment.verdict,
    reason: assessment.reason,
    titleZh: assessment.titleZh,
    summaryZh: assessment.summaryZh,
    originalTextZh: assessment.originalTextZh,
    whyImportantZh: assessment.whyImportantZh,
    signalType: assessment.signalType,
    confidence: assessment.confidence,
    riskNoteZh: assessment.riskNoteZh,
    rankScore: rankMetrics.rankScore,
    freshnessScore: rankMetrics.freshnessScore,
    engagementQualityScore: rankMetrics.engagementQualityScore,
    isDeduped: rankMetrics.isDeduped ? 1 : 0,
    dedupGroupId: rankMetrics.dedupGroupId,
    isAlert: assessment.verdict === "hot" ? 1 : 0,
  });

  const row = db
    .prepare("SELECT id FROM hot_items WHERE source_item_id = ?")
    .get(sourceItemId) as { id: number };
  return { id: row.id };
}

export function createAlert(hotItemId: number, queryTerm: string): number | null {
  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO alerts (hot_item_id, query_term, status)
       VALUES (?, ?, 'new')
       ON CONFLICT(hot_item_id) DO NOTHING`
    )
    .run(hotItemId, queryTerm);

  if (result.changes === 0) {
    return null;
  }

  const row = db
    .prepare("SELECT id FROM alerts WHERE hot_item_id = ?")
    .get(hotItemId) as { id: number };
  return row.id;
}

export function insertNotificationLog(
  alertId: number,
  channel: "webhook" | "email",
  success: boolean,
  response: string
): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO notification_logs (alert_id, channel, success, response)
     VALUES (?, ?, ?, ?)`
  ).run(alertId, channel, success ? 1 : 0, response);
}

export function createMonitorRun(startedAt: string): number {
  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO monitor_runs (status, started_at)
       VALUES ('running', ?)`
    )
    .run(startedAt);
  return Number(result.lastInsertRowid);
}

export function finishMonitorRun(
  runId: number,
  status: "success" | "partial_success" | "failed",
  completedAt: string,
  summaryJson: string | null,
  errorMessage: string | null
): void {
  const db = getDb();
  db.prepare(
    `UPDATE monitor_runs
     SET status = ?, completed_at = ?, summary_json = ?, error_message = ?
     WHERE id = ?`
  ).run(status, completedAt, summaryJson, errorMessage, runId);
}

export function getLastMonitorRun(): MonitorRunRecord | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, status, started_at, completed_at, summary_json, error_message
       FROM monitor_runs
       ORDER BY id DESC
       LIMIT 1`
    )
    .get() as
    | {
        id: number;
        status: string;
        started_at: string;
        completed_at: string | null;
        summary_json: string | null;
        error_message: string | null;
      }
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    status: row.status,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    summaryJson: row.summary_json,
    errorMessage: row.error_message,
  };
}

export function listRecentMonitorRuns(limit = 12): MonitorRunRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, status, started_at, completed_at, summary_json, error_message
       FROM monitor_runs
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(limit) as Array<{
    id: number;
    status: string;
    started_at: string;
    completed_at: string | null;
    summary_json: string | null;
    error_message: string | null;
  }>;

  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    summaryJson: row.summary_json,
    errorMessage: row.error_message,
  }));
}

type HotRow = {
  id: number;
  query_term: string;
  title: string;
  summary: string;
  title_zh: string;
  summary_zh: string;
  original_text_zh: string;
  why_important_zh: string;
  signal_type: SignalType;
  confidence: number;
  risk_note_zh: string;
  rank_score: number;
  freshness_score: number;
  engagement_quality_score: number;
  is_deduped: number;
  dedup_group_id: string;
  url: string;
  source: string;
  published_at: string;
  account_tier: AccountTier;
  account_user_name: string;
  like_count: number;
  reply_count: number;
  retweet_count: number;
  quote_count: number;
  relevance_score: number;
  authenticity_risk: number;
  hot_score: number;
  value_score: number;
  verdict: string;
  reason: string;
  is_alert: number;
  created_at: string;
};

function mapHotRow(row: HotRow): StoredHotItem {
  return {
    id: row.id,
    queryTerm: row.query_term,
    title: row.title,
    summary: row.summary,
    titleZh: row.title_zh,
    summaryZh: row.summary_zh,
    originalTextZh: row.original_text_zh,
    whyImportantZh: row.why_important_zh,
    signalType: row.signal_type,
    confidence: row.confidence,
    riskNoteZh: row.risk_note_zh,
    rankScore: row.rank_score,
    freshnessScore: row.freshness_score,
    engagementQualityScore: row.engagement_quality_score,
    dedupGroupId: row.dedup_group_id,
    isDeduped: row.is_deduped === 1,
    url: row.url,
    source: row.source,
    publishedAt: row.published_at,
    accountTier: row.account_tier,
    accountUserName: row.account_user_name,
    likeCount: row.like_count,
    replyCount: row.reply_count,
    retweetCount: row.retweet_count,
    quoteCount: row.quote_count,
    relevanceScore: row.relevance_score,
    authenticityRisk: row.authenticity_risk,
    hotScore: row.hot_score,
    valueScore: row.value_score,
    verdict: row.verdict,
    reason: row.reason,
    isAlert: row.is_alert === 1,
    createdAt: row.created_at,
  };
}

function decodeOffsetCursor(cursor: string | undefined): number {
  if (!cursor) return 0;
  try {
    const payload = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as {
      offset?: number;
    };
    const offset = Number(payload.offset ?? 0);
    return Number.isFinite(offset) && offset >= 0 ? offset : 0;
  } catch {
    return 0;
  }
}

function encodeOffsetCursor(offset: number): string {
  return Buffer.from(JSON.stringify({ offset }), "utf8").toString("base64url");
}

function orderByClause(sortBy: HotSortBy): string {
  if (sortBy === "latest") {
    return "s.published_at DESC, h.id DESC";
  }
  if (sortBy === "official") {
    return "CASE s.account_tier WHEN 'L1' THEN 3 WHEN 'L2' THEN 2 ELSE 1 END DESC, h.rank_score DESC, h.id DESC";
  }
  if (sortBy === "discussion") {
    return "h.engagement_quality_score DESC, h.rank_score DESC, h.id DESC";
  }
  if (sortBy === "confidence") {
    return "h.confidence DESC, h.rank_score DESC, h.id DESC";
  }
  return "h.rank_score DESC, h.created_at DESC, h.id DESC";
}

function clampLimit(value: number | undefined, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Number(value)));
}

export function queryHotItems(options: HotItemsQuery = {}): HotItemsPage {
  const db = getDb();
  const limit = clampLimit(options.limit, 1, 100, 10);
  const offset = Number.isFinite(options.offset)
    ? clampLimit(options.offset, 0, 1_000_000, 0)
    : decodeOffsetCursor(options.cursor);
  const tier = options.tier ?? "all";
  const signalType = options.signalType ?? "all";
  const minValueScore = Number.isFinite(options.minValueScore) ? Number(options.minValueScore) : 60;
  const minConfidence =
    Number.isFinite(options.minConfidence) ? Number(options.minConfidence) : 0.6;
  const queryTerm = options.queryTerm?.trim() ?? "";
  const timeWindowHours = clampLimit(options.timeWindowHours, 1, 720, 72);
  const sortBy: HotSortBy = options.sortBy ?? "rank";
  const excludeRumor = options.excludeRumor ?? true;
  const accountCap =
    Number.isFinite(options.accountCap) && Number(options.accountCap) > 0
      ? Math.floor(Number(options.accountCap))
      : Math.max(4, Math.floor(limit * 0.3));

  const whereParts: string[] = [
    "h.value_score >= @minValueScore",
    "h.confidence >= @minConfidence",
    "h.is_deduped = 0",
    "h.created_at >= datetime('now', @timeWindowExpr)",
  ];
  if (tier !== "all") {
    whereParts.push("s.account_tier = @tier");
  }
  if (signalType !== "all") {
    whereParts.push("h.signal_type = @signalType");
  }
  if (excludeRumor) {
    whereParts.push("h.signal_type != '传闻'");
  }
  if (queryTerm) {
    whereParts.push("h.query_term = @queryTerm");
  }

  const whereClause = whereParts.join(" AND ");
  const params = {
    minValueScore,
    minConfidence,
    tier,
    signalType,
    queryTerm,
    timeWindowExpr: `-${timeWindowHours} hours`,
  };

  const totalRow = db
    .prepare(
      `SELECT COUNT(*) AS total
       FROM hot_items h
       JOIN source_items s ON s.id = h.source_item_id
       WHERE ${whereClause}`
    )
    .get(params) as { total: number };

  const seedRows = db
    .prepare(
      `SELECT
        h.id,
        h.query_term,
        s.title,
        s.summary,
        h.title_zh,
        h.summary_zh,
        h.original_text_zh,
        h.why_important_zh,
        h.signal_type,
        h.confidence,
        h.risk_note_zh,
        h.rank_score,
        h.freshness_score,
        h.engagement_quality_score,
        h.is_deduped,
        h.dedup_group_id,
        s.url,
        s.source,
        s.published_at,
        s.account_tier,
        s.account_user_name,
        s.like_count,
        s.reply_count,
        s.retweet_count,
        s.quote_count,
        h.relevance_score,
        h.authenticity_risk,
        h.hot_score,
        h.value_score,
        h.verdict,
        h.reason,
        h.is_alert,
        h.created_at
       FROM hot_items h
       JOIN source_items s ON s.id = h.source_item_id
       WHERE ${whereClause}
       ORDER BY ${orderByClause(sortBy)}
       LIMIT @seedLimit OFFSET @offset`
    )
    .all({
      ...params,
      seedLimit: limit * 4 + 20,
      offset,
    }) as HotRow[];

  const capped: HotRow[] = [];
  const accountCounter = new Map<string, number>();
  for (const row of seedRows) {
    const current = accountCounter.get(row.account_user_name) ?? 0;
    if (current >= accountCap) {
      continue;
    }
    accountCounter.set(row.account_user_name, current + 1);
    capped.push(row);
    if (capped.length >= limit + 1) {
      break;
    }
  }

  const hasMore = capped.length > limit;
  const pageRows = hasMore ? capped.slice(0, limit) : capped;
  return {
    items: pageRows.map(mapHotRow),
    hasMore,
    nextCursor: hasMore ? encodeOffsetCursor(offset + limit) : null,
    total: totalRow.total,
  };
}

export function listHotItems(limit = 60): StoredHotItem[] {
  return queryHotItems({ limit, sortBy: "rank", excludeRumor: false, minValueScore: 0, minConfidence: 0 })
    .items;
}

export function listAlerts(limit = 60): StoredAlert[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT
        a.id,
        a.query_term,
        s.title,
        h.title_zh,
        h.summary_zh,
        s.source,
        s.url,
        s.account_tier,
        s.account_user_name,
        s.like_count,
        h.hot_score,
        h.value_score,
        h.confidence,
        h.reason,
        a.status,
        COALESCE(
          GROUP_CONCAT(
            n.channel || ':' ||
            CASE WHEN n.success = 1 THEN 'ok' ELSE 'fail' END,
            ' | '
          ),
          '未发送'
        ) AS notifications,
        a.created_at
       FROM alerts a
       JOIN hot_items h ON h.id = a.hot_item_id
       JOIN source_items s ON s.id = h.source_item_id
       LEFT JOIN notification_logs n ON n.alert_id = a.id
       GROUP BY a.id
       ORDER BY a.created_at DESC
       LIMIT ?`
    )
    .all(limit) as Array<{
    id: number;
    query_term: string;
    title: string;
    title_zh: string;
    summary_zh: string;
    source: string;
    url: string;
    account_tier: AccountTier;
    account_user_name: string;
    like_count: number;
    hot_score: number;
    value_score: number;
    confidence: number;
    reason: string;
    status: string;
    notifications: string;
    created_at: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    queryTerm: row.query_term,
    title: row.title,
    titleZh: row.title_zh,
    summaryZh: row.summary_zh,
    source: row.source,
    url: row.url,
    accountTier: row.account_tier,
    accountUserName: row.account_user_name,
    likeCount: row.like_count,
    hotScore: row.hot_score,
    valueScore: row.value_score,
    confidence: row.confidence,
    reason: row.reason,
    status: row.status,
    notifications: row.notifications,
    createdAt: row.created_at,
  }));
}

export function getDashboardStats(): DashboardStats {
  const db = getDb();
  const keywordRow = db
    .prepare(
      `SELECT
        SUM(CASE WHEN type = 'keyword' AND enabled = 1 THEN 1 ELSE 0 END) AS enabled_keywords,
        SUM(CASE WHEN type = 'topic' AND enabled = 1 THEN 1 ELSE 0 END) AS enabled_topics
       FROM watch_keywords`
    )
    .get() as {
    enabled_keywords: number | null;
    enabled_topics: number | null;
  };

  const accountRow = db
    .prepare(`SELECT COUNT(*) AS watched_accounts FROM x_watch_accounts WHERE enabled = 1`)
    .get() as { watched_accounts: number };

  const hotItemsRow = db
    .prepare(`SELECT COUNT(*) AS total_hot_items FROM hot_items`)
    .get() as { total_hot_items: number };

  const alertsRow = db
    .prepare(
      `SELECT COUNT(*) AS alerts_last_24h
       FROM alerts
       WHERE created_at >= datetime('now', '-1 day')`
    )
    .get() as { alerts_last_24h: number };

  return {
    enabledKeywords: keywordRow.enabled_keywords ?? 0,
    enabledTopics: keywordRow.enabled_topics ?? 0,
    watchedAccounts: accountRow.watched_accounts,
    totalHotItems: hotItemsRow.total_hot_items,
    alertsLast24h: alertsRow.alerts_last_24h,
  };
}

export function ensureDatabase(): void {
  getDb();
}
