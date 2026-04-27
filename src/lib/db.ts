import fs from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";

import type {
  DashboardStats,
  DeepSeekAssessment,
  MonitorRunRecord,
  SourceItemCandidate,
  StoredAlert,
  StoredHotItem,
  WatchKeyword,
  WatchType,
} from "@/lib/types";

declare global {
  var __hotMonitorDb: Database.Database | undefined;
}

const DEFAULT_TOPICS = ["AI 编程", "ChatGPT"] as const;

function dbFilePath(): string {
  const dataDir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return path.join(dataDir, "hot-monitor.db");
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

  const insertTopic = db.prepare(
    `INSERT INTO watch_keywords (term, type, enabled)
     VALUES (?, 'topic', 1)
     ON CONFLICT(term, type) DO UPDATE SET enabled = 1`
  );

  for (const topic of DEFAULT_TOPICS) {
    insertTopic.run(topic);
  }
}

function getDb(): Database.Database {
  if (!global.__hotMonitorDb) {
    const db = new Database(dbFilePath());
    db.pragma("journal_mode = WAL");
    initializeSchema(db);
    global.__hotMonitorDb = db;
  }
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

export function upsertSourceItem(item: SourceItemCandidate): {
  id: number;
  inserted: boolean;
} {
  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO source_items
       (source, source_id, query_term, title, summary, url, published_at, raw_json)
       VALUES (@source, @sourceId, @queryTerm, @title, @summary, @url, @publishedAt, @rawJson)
       ON CONFLICT(source, source_id, query_term) DO NOTHING`
    )
    .run({
      source: item.source,
      sourceId: item.sourceId,
      queryTerm: item.queryTerm,
      title: item.title,
      summary: item.summary,
      url: item.url,
      publishedAt: item.publishedAt,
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
  assessment: DeepSeekAssessment
): { id: number } {
  const db = getDb();
  db.prepare(
    `INSERT INTO hot_items
      (source_item_id, query_term, relevance_score, authenticity_risk, hot_score, verdict, reason, is_alert)
     VALUES
      (@sourceItemId, @queryTerm, @relevanceScore, @authenticityRisk, @hotScore, @verdict, @reason, @isAlert)
     ON CONFLICT(source_item_id) DO UPDATE SET
      relevance_score = excluded.relevance_score,
      authenticity_risk = excluded.authenticity_risk,
      hot_score = excluded.hot_score,
      verdict = excluded.verdict,
      reason = excluded.reason,
      is_alert = excluded.is_alert`
  ).run({
    sourceItemId,
    queryTerm,
    relevanceScore: assessment.relevanceScore,
    authenticityRisk: assessment.authenticityRisk,
    hotScore: assessment.hotScore,
    verdict: assessment.verdict,
    reason: assessment.reason,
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

export function listHotItems(limit = 60): StoredHotItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT
        h.id,
        h.query_term,
        s.title,
        s.summary,
        s.url,
        s.source,
        s.published_at,
        h.relevance_score,
        h.authenticity_risk,
        h.hot_score,
        h.verdict,
        h.reason,
        h.is_alert,
        h.created_at
       FROM hot_items h
       JOIN source_items s ON s.id = h.source_item_id
       ORDER BY h.created_at DESC
       LIMIT ?`
    )
    .all(limit) as Array<{
    id: number;
    query_term: string;
    title: string;
    summary: string;
    url: string;
    source: string;
    published_at: string;
    relevance_score: number;
    authenticity_risk: number;
    hot_score: number;
    verdict: string;
    reason: string;
    is_alert: number;
    created_at: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    queryTerm: row.query_term,
    title: row.title,
    summary: row.summary,
    url: row.url,
    source: row.source,
    publishedAt: row.published_at,
    relevanceScore: row.relevance_score,
    authenticityRisk: row.authenticity_risk,
    hotScore: row.hot_score,
    verdict: row.verdict,
    reason: row.reason,
    isAlert: row.is_alert === 1,
    createdAt: row.created_at,
  }));
}

export function listAlerts(limit = 60): StoredAlert[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT
        a.id,
        a.query_term,
        s.title,
        s.source,
        s.url,
        h.hot_score,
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
    source: string;
    url: string;
    hot_score: number;
    reason: string;
    status: string;
    notifications: string;
    created_at: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    queryTerm: row.query_term,
    title: row.title,
    source: row.source,
    url: row.url,
    hotScore: row.hot_score,
    reason: row.reason,
    status: row.status,
    notifications: row.notifications,
    createdAt: row.created_at,
  }));
}

export function getDashboardStats(): DashboardStats {
  const db = getDb();
  const countRow = db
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
    enabledKeywords: countRow.enabled_keywords ?? 0,
    enabledTopics: countRow.enabled_topics ?? 0,
    totalHotItems: hotItemsRow.total_hot_items,
    alertsLast24h: alertsRow.alerts_last_24h,
  };
}

export function ensureDatabase(): void {
  getDb();
}
