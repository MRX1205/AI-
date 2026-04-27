# 热点监控 Web（X 高价值版）

仅监控 X(Twitter) 的高价值信息：按账号分层（L1官方 > L2相关 > L3大V）抓取，过滤低点赞低价值内容，使用 DeepSeek 输出中文分析结果，并触发 Webhook/邮件通知。

## 已实现能力

1. 响应式 Web 页面（浅蓝-白渐变独特风格）
2. 监控规则管理（主题 + 账号分层）
3. X-only 采集（TwitterAPI.io）：
   - `GET /twitter/user/last_tweets?userName=...`
4. 价值过滤：按层级点赞阈值与噪声规则过滤
5. DeepSeek 中文分析（标题/摘要/价值说明/风险提示）
6. 告警通知：Webhook + SMTP 邮件
7. 60 分钟调度 Worker（可配置）

## 环境变量

复制并填写：

```bash
cp .env.example .env.local
```

必须配置：

1. `DEEPSEEK_API_KEY`
2. `TWITTERAPI_IO_KEY`

通知配置：

1. `ALERT_WEBHOOK_URL`
2. SMTP: `SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS/SMTP_FROM/SMTP_TO`

## 运行方式

### 1) 启动 Web

```bash
npm install
npm run dev
```

打开 `http://localhost:3000`

### 2) 启动定时监控 Worker

```bash
npm run worker
```

默认按 `MONITOR_INTERVAL_MINUTES=60` 执行（启动时会先立即执行一次）。

## HTTP API（MVP）

1. `GET/POST/DELETE /api/watch-keywords`
2. `GET/POST/DELETE /api/x-watch-accounts`
3. `GET /api/hot-items`
4. `GET /api/alerts`
5. `POST /api/monitor/run`（手动触发一次采集）

## 数据存储

SQLite 文件位于 `./data/hot-monitor.db`（已在 `.gitignore` 忽略）。
