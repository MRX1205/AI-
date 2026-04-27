export type WatchType = "keyword" | "topic";
export type AccountTier = "L1" | "L2" | "L3";

export interface WatchKeyword {
  id: number;
  term: string;
  type: WatchType;
  enabled: boolean;
  createdAt: string;
}

export interface WatchAccount {
  id: number;
  queryTerm: string;
  userName: string;
  tier: AccountTier;
  enabled: boolean;
  note: string;
  createdAt: string;
}

export interface SourceItemCandidate {
  source: string;
  sourceId: string;
  queryTerm: string;
  accountTier: AccountTier;
  accountUserName: string;
  title: string;
  summary: string;
  url: string;
  publishedAt: string;
  likeCount: number;
  replyCount: number;
  retweetCount: number;
  quoteCount: number;
  valueScore: number;
  rawJson: unknown;
}

export interface DeepSeekAssessment {
  relevanceScore: number;
  authenticityRisk: number;
  hotScore: number;
  valueScore: number;
  verdict: "hot" | "watch" | "noise";
  reason: string;
  titleZh: string;
  summaryZh: string;
  whyImportantZh: string;
  signalType: "发布" | "更新" | "观点" | "传闻";
  confidence: number;
  riskNoteZh: string;
}

export interface StoredHotItem {
  id: number;
  queryTerm: string;
  title: string;
  summary: string;
  titleZh: string;
  summaryZh: string;
  whyImportantZh: string;
  signalType: string;
  confidence: number;
  riskNoteZh: string;
  url: string;
  source: string;
  publishedAt: string;
  accountTier: AccountTier;
  accountUserName: string;
  likeCount: number;
  replyCount: number;
  retweetCount: number;
  quoteCount: number;
  relevanceScore: number;
  authenticityRisk: number;
  hotScore: number;
  valueScore: number;
  verdict: string;
  reason: string;
  isAlert: boolean;
  createdAt: string;
}

export interface StoredAlert {
  id: number;
  queryTerm: string;
  title: string;
  titleZh: string;
  summaryZh: string;
  source: string;
  url: string;
  accountTier: AccountTier;
  accountUserName: string;
  likeCount: number;
  hotScore: number;
  valueScore: number;
  confidence: number;
  reason: string;
  status: string;
  notifications: string;
  createdAt: string;
}

export interface DashboardStats {
  enabledKeywords: number;
  enabledTopics: number;
  watchedAccounts: number;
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
  valueScore: number;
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
