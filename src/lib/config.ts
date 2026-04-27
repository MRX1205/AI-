const DEFAULT_INTERVAL_MINUTES = 60;

function parseIntervalMinutes(value: string | undefined): number {
  if (!value) return DEFAULT_INTERVAL_MINUTES;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_INTERVAL_MINUTES;
  }
  return parsed;
}

function parsePort(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return parsed;
}

export const appConfig = {
  deepseekBaseUrl: process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com",
  deepseekModel: process.env.DEEPSEEK_MODEL ?? "deepseek-v4-flash",
  monitorIntervalMinutes: parseIntervalMinutes(process.env.MONITOR_INTERVAL_MINUTES),
  twitterBaseUrl: process.env.TWITTERAPI_BASE_URL ?? "https://api.twitterapi.io",
  webhookUrl: process.env.ALERT_WEBHOOK_URL,
  smtp: {
    host: process.env.SMTP_HOST,
    port: parsePort(process.env.SMTP_PORT, 587),
    secure: process.env.SMTP_SECURE === "true",
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.SMTP_FROM,
    to: process.env.SMTP_TO,
  },
};
