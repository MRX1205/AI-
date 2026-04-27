# 热点监控 Web（Web 优先版）

多源热点监控系统：采集 Twitter(X) + 网页 RSS，使用 DeepSeek 做相关性/真实性风险/热度评分，并触发 Webhook 与邮件通知。

## 已实现能力

1. 响应式 Web 页面（浅蓝-白渐变独特风格）
2. 监控规则管理（关键词/主题）
3. 多源采集：
   - TwitterAPI.io：`/twitter/tweet/advanced_search`
   - 网页公开源：Google News RSS + ArXiv RSS
4. DeepSeek 热点识别（`deepseek-v4-flash`）
5. 告警通知：Webhook + SMTP 邮件
6. 60 分钟调度 Worker（可配置）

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
2. `GET /api/hot-items`
3. `GET /api/alerts`
4. `POST /api/monitor/run`（手动触发一次采集）

## 数据存储

SQLite 文件位于 `./data/hot-monitor.db`（已在 `.gitignore` 忽略）。
