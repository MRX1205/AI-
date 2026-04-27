export type WatchType = "keyword" | "topic";

export interface WatchKeyword {
  id: number;
  term: string;
  type: WatchType;
  enabled: boolean;
  createdAt: string;
}

export interface SourceItemCandidate {
  source: string;
  sourceId: string;
  queryTerm: string;
  title: string;
  summary: string;
  url: string;
  publishedAt: string;
  rawJson: unknown;
}

export interface DeepSeekAssessment {
  relevanceScore: number;
  authenticityRisk: number;
  hotScore: number;
  verdict: "hot" | "watch" | "noise";
  reason: string;
}

export interface StoredHotItem {
  id: number;
  queryTerm: string;
  title: string;
  summary: string;
  url: string;
  source: string;
  publishedAt: string;
  relevanceScore: number;
  authenticityRisk: number;
  hotScore: number;
  verdict: string;
  reason: string;
  isAlert: boolean;
  createdAt: string;
}

export interface StoredAlert {
  id: number;
  queryTerm: string;
  title: string;
  source: string;
  url: string;
  hotScore: number;
  reason: string;
  status: string;
  notifications: string;
  createdAt: string;
}

export interface DashboardStats {
  enabledKeywords: number;
  enabledTopics: number;
  totalHotItems: number;
  alertsLast24h: number;
}

export interface MonitorRunRecord {
  id: number;
  status: string;
  startedAt: string;
  completedAt: string | null;
  summaryJson: string | null;
  errorMessage: string | null;
}

export interface NotificationResult {
  channel: "webhook" | "email";
  success: boolean;
  response: string;
}

export interface AlertNotificationPayload {
  alertId: number;
  queryTerm: string;
  title: string;
  summary: string;
  source: string;
  url: string;
  hotScore: number;
  reason: string;
}

export interface RunSummary {
  runId: number;
  scanned: number;
  collected: number;
  analyzed: number;
  newAlerts: number;
  errors: string[];
  startedAt: string;
  completedAt: string;
}
