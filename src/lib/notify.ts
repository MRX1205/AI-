import nodemailer from "nodemailer";

import { appConfig } from "@/lib/config";
import type { AlertNotificationPayload, NotificationResult } from "@/lib/types";

async function sendWebhookNotification(
  payload: AlertNotificationPayload
): Promise<NotificationResult> {
  if (!appConfig.webhookUrl) {
    return {
      channel: "webhook",
      success: false,
      response: "ALERT_WEBHOOK_URL 未配置",
    };
  }

  const response = await fetch(appConfig.webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "hotspot_alert",
      ...payload,
    }),
  });

  const text = await response.text();
  return {
    channel: "webhook",
    success: response.ok,
    response: response.ok
      ? `HTTP ${response.status}`
      : `HTTP ${response.status}: ${text.slice(0, 240)}`,
  };
}

async function sendEmailNotification(
  payload: AlertNotificationPayload
): Promise<NotificationResult> {
  const { host, port, secure, user, pass, from, to } = appConfig.smtp;
  if (!host || !user || !pass || !from || !to) {
    return {
      channel: "email",
      success: false,
      response: "SMTP 配置不完整（SMTP_HOST/SMTP_USER/SMTP_PASS/SMTP_FROM/SMTP_TO）",
    };
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  const info = await transporter.sendMail({
    from,
    to,
    subject: `X高价值告警 | ${payload.queryTerm} | 价值 ${payload.valueScore.toFixed(1)}`,
    text: [
      `主题: ${payload.queryTerm}`,
      `标题: ${payload.title}`,
      `来源: ${payload.source}`,
      `价值分: ${payload.valueScore.toFixed(1)}`,
      `热度分: ${payload.hotScore.toFixed(1)}`,
      `原因: ${payload.reason}`,
      `链接: ${payload.url}`,
    ].join("\n"),
    html: `
      <h3>热点告警</h3>
      <p><strong>主题:</strong> ${payload.queryTerm}</p>
      <p><strong>标题:</strong> ${payload.title}</p>
      <p><strong>来源:</strong> ${payload.source}</p>
      <p><strong>价值分:</strong> ${payload.valueScore.toFixed(1)}</p>
      <p><strong>热度分:</strong> ${payload.hotScore.toFixed(1)}</p>
      <p><strong>判定原因:</strong> ${payload.reason}</p>
      <p><a href="${payload.url}" target="_blank" rel="noopener noreferrer">查看原文</a></p>
    `,
  });

  return {
    channel: "email",
    success: true,
    response: `messageId=${info.messageId}`,
  };
}

export async function sendAlertNotifications(
  payload: AlertNotificationPayload
): Promise<NotificationResult[]> {
  const [webhookResult, emailResult] = await Promise.all([
    sendWebhookNotification(payload),
    sendEmailNotification(payload),
  ]);
  return [webhookResult, emailResult];
}
