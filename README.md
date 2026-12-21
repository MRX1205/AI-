# 热点监控 Web（X 高价值版）

仅监控 X(Twitter) 的高价值信息：按账号分层（L1官方 > L2相关 > L3大V）抓取，过滤低点赞低价值内容，使用 DeepSeek 输出中文分析结果，并触发 Webhook/邮件通知。

## 已实现能力

1. 响应式 Web 页面（浅蓝-白渐变独特风格）
2. 监控规则管理（主题 + 账号分层）
3. X-only 采集（按配置选择数据源）：
   - `GET /twitter/user/last_tweets?userName=...`
4. 价值过滤：按层级点赞阈值与噪声规则过滤
5. DeepSeek 中文分析（标题/摘要/价值说明/风险提示）
6. 三段式筛选（硬过滤/AI过滤/去重）+ 多因子排序（`rank_score`）
7. 告警通知：Webhook + SMTP 邮件
8. 60 分钟调度 Worker（可配置）
9. 热点列表每页 10 条，支持分页与按时间排序按钮
10. 仪表盘聚焦系统状态（运行、配置健康度、覆盖范围）

## 环境变量

复制并填写：

```bash
cp .env.example .env.local
```

必须配置：

1. `DEEPSEEK_API_KEY`
2. 选择一种 X 数据源，服务端配置密钥。
   - 默认沿用 `TWITTERAPI_IO_KEY` 和可选的 `TWITTERAPI_BASE_URL`。TwitterAPI.io 的公共端点已停服，已有兼容服务可继续使用直连地址。
   - 如需使用 Blipbird，设置 `X_DATA_PROVIDER=blipbird` 和 `BLIPBIRD_API_KEY`，旧地址和旧密钥不参与请求。每次按主题为每个账号读取一页，可能产生费用。仅保留前 20 条参与过滤不会降低已请求页面的费用。

Web 与独立 Worker 进程都需要这些变量。Worker 直接从进程环境读取，启动后会立即采集。切回原配置时移除两个新增变量并重启进程。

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
3. `GET /api/hot-items`（支持筛选与排序参数）
4. `GET /api/alerts`
5. `POST /api/monitor/run`（手动触发一次采集）

### `GET /api/hot-items` 查询参数

1. `sortBy=rank|latest|official|discussion|confidence`
2. `tier=L1|L2|L3|all`
3. `signalType=发布|更新|观点|传闻|all`
4. `minValueScore`（默认 60）
5. `minConfidence`（默认 0.6）
6. `excludeRumor=true|false`（默认 true）
7. `timeWindowHours`（默认 72）
8. `queryTerm`
9. `offset`、`limit`

## 数据存储

SQLite 文件位于 `./data/hot-monitor.db`（已在 `.gitignore` 忽略）。
