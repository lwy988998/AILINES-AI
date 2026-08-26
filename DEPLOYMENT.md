# AILINES AI 生产部署指南

本文档仅部署 Next.js Web 端，不部署 Electron 桌面端。目标环境为 Debian 12、Nginx、PM2 和单实例 SQLite。

## 1. 部署架构与最低要求

- 2 vCPU、4 GB 内存、20 GB 可用磁盘（当前服务器 4 vCPU、3.8 GB 内存、42 GB 可用）。
- Debian 12 或兼容 Linux。
- Node.js 20.9+；推荐 Node.js 22 LTS。Next.js 16 不支持 Node.js 18。
- npm、Git、Nginx 和 PM2。
- 单个 PM2 实例。SQLite 不适合多实例并发写入或多台应用服务器。
- 域名、HTTPS，以及可访问 OpenAI-compatible AI 和搜索服务的网络。

建议先为 3.8 GB 内存服务器配置 2 GB Swap，避免构建或 AI 请求高峰触发 OOM。生产变更前备份数据库。

## 2. 服务器环境准备

```bash
node -v
npm -v
git --version
pm2 -v
nginx -v
```

Node.js 低于 20.9 时，通过宝塔 Node 项目管理器安装 Node.js 22 LTS，或使用 NodeSource。PM2 缺失时执行：

```bash
npm install -g pm2
```

Nginx 由宝塔安装时通常不受 systemd 管理，请使用宝塔面板重载，不要重复安装系统 Nginx。

## 3. 克隆项目

```bash
cd /www/wwwroot
git clone https://github.com/lwy988998/AILINES-AI.git
cd AILINES-AI
git checkout main
```

若服务器无法直连 GitHub，可在本地构建发布包后上传，但不得包含密钥、本地数据库、`node_modules` 或 `.next`。

## 4. 安装依赖

服务器本机构建需要 TypeScript、Prisma CLI 等开发依赖，因此不能在构建前使用 `npm ci --omit=dev`：

```bash
npm ci
```

构建完成且 Prisma Client 已生成后，可选择执行 `npm prune --omit=dev` 减少磁盘占用。后续再次构建前需要重新执行 `npm ci`。

## 5. 配置环境变量

```bash
cp .env.production.example .env.production.local
chmod 600 .env.production.local
nano .env.production.local
mkdir -p /www/wwwroot/AILINES-AI/data
chmod 750 /www/wwwroot/AILINES-AI/data
```

至少配置：

- `DATABASE_URL`：建议保持 `file:/www/wwwroot/AILINES-AI/data/production.db`。
- `AI_BASE_URL`、`AI_API_KEY`、`AI_MODEL`：主文本模型。
- `BOCHA_API_KEY` 或 `TAVILY_API_KEY`：与 `SEARCH_PROVIDER` 匹配。
- `ADMIN_EMAILS`：需要后台管理员时配置。
- `MEMBERSHIP_ADMIN_TOKEN`：需要会员管理 API 时生成高强度随机值；不用时留空以禁用。

Fallback、视觉模型和图片生成变量均为可选项。项目当前会话令牌由加密随机数生成并仅存储 SHA-256 哈希，没有 `SESSION_SECRET` 配置项。

生成管理令牌示例：

```bash
openssl rand -hex 32
```

## 6. 数据库初始化与备份

当前 Prisma datasource 为 SQLite，迁移文件已提交：

```bash
npx prisma generate
npx prisma migrate deploy
```

不要在生产环境使用 `prisma db push` 替代已存在的迁移。首次启动后确认数据库存在：

```bash
ls -lh /www/wwwroot/AILINES-AI/data/production.db
```

部署和迁移前备份：

```bash
mkdir -p /www/backup/ailines-ai
cp -a data/production.db "/www/backup/ailines-ai/production-$(date +%Y%m%d-%H%M%S).db"
```

SQLite 迁移到 MySQL 不能只修改连接字符串：Prisma schema provider 需改为 `mysql`，重新生成迁移，并使用专门的数据迁移脚本校验用户、课程、会话和 JSON 字段。当前规模优先使用 SQLite；出现多实例、持续高写入或锁竞争后再安排独立迁移窗口。

## 7. 构建与启动

```bash
npm run lint
npm test
npm run build
pm2 start ecosystem.config.cjs
pm2 save
pm2 status
pm2 logs ailines-ai --lines 100
```

首次配置开机启动时执行 `pm2 startup`，再执行它输出的 root 命令，最后运行 `pm2 save`。应用仅监听 `127.0.0.1:3000`，无需在 UFW 或云安全组放行 3000。

## 8. Nginx 反向代理

在宝塔中新建站点并填写域名，删除默认站点页面，在站点“反向代理”中将目标设为 `http://127.0.0.1:3000`。等价 Nginx 配置如下：

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name example.com www.example.com;

    client_max_body_size 20m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 180s;
        proxy_send_timeout 180s;
        proxy_buffering off;
    }

    location /_next/static/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_cache_valid 200 60m;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }
}
```

宝塔 Nginx 的实际路径通常为 `/www/server/nginx/conf/`，不要假设 `/etc/nginx/sites-available` 存在。保存后在宝塔测试配置并重载；CLI 等价命令以宝塔显示的 Nginx 路径为准。

## 9. 域名、SSL 与防火墙

1. 将域名 A 记录指向 `103.236.84.172`。
2. 在宝塔站点 SSL 页面申请 Let's Encrypt 证书并启用“强制 HTTPS”。
3. 确保云安全组和 UFW 仅向公网放行 `80/tcp`、`443/tcp`；SSH 和宝塔端口应限制为管理员来源 IP。

```bash
ufw status numbered
ufw allow 80/tcp
ufw allow 443/tcp
```

修改 SSH、宝塔或现有防火墙规则前，先确认云安全组和备用登录通道，避免把自己锁在服务器外。不要向公网放行 3000 或 3306。

## 10. 验证部署

```bash
curl -I http://127.0.0.1:3000/
curl -I https://example.com/
pm2 status
pm2 logs ailines-ai --lines 200
```

浏览器完成以下冒烟测试：

- 首页、注册、登录和退出。
- 创建课程并刷新后确认数据仍存在。
- 课程生成、聊天、阶段扩展和图片分析。
- 搜索资源及 fallback provider。
- 管理员和会员接口的权限控制。

同时观察 CPU、内存、磁盘、AI 超时和 SQLite 锁错误。

## 11. 更新、回滚与维护

更新前记录当前提交并备份数据库：

```bash
cd /www/wwwroot/AILINES-AI
git rev-parse HEAD
cp -a data/production.db "/www/backup/ailines-ai/production-$(date +%Y%m%d-%H%M%S).db"
git pull --ff-only origin main
npm ci
npx prisma generate
npx prisma migrate deploy
npm run build
pm2 restart ailines-ai --update-env
pm2 save
```

代码回滚使用已验证的旧提交，不回滚已经执行且可能包含数据变更的数据库迁移：

```bash
git checkout <previous-good-commit>
npm ci
npx prisma generate
npm run build
pm2 restart ailines-ai --update-env
```

常用命令：

```bash
pm2 status
pm2 logs ailines-ai
pm2 restart ailines-ai --update-env
df -h
free -h
```

## 12. 常见问题

- `next: command not found`：构建前错误使用了 `npm ci --omit=dev`，执行 `npm ci`。
- Prisma 找不到数据库：检查 `DATABASE_URL` 是否为绝对路径、`data` 目录权限以及 PM2 `cwd`。
- `SQLITE_BUSY`：确认 PM2 只有一个实例，避免多进程并发写入，并评估迁移到 MySQL/PostgreSQL。
- AI 请求超时：检查服务器到 provider 的网络、API key、base URL 和 `proxy_read_timeout`。
- 页面能打开但登录状态异常：确认 HTTPS、`X-Forwarded-Proto` 和系统时间。
- 502：检查 `pm2 status`、应用日志和 `127.0.0.1:3000` 监听状态。
- 构建被杀死：配置 Swap，关闭无关进程后重试，或改用 CI 构建发布产物。

## 13. 绝不能提交或随发布包上传

- `.env`、`.env.local`、`.env.*.local`、`.env.local.bak-*` 及任何真实密钥文件。
- `prisma/dev.db`、`data/production.db`、`*.db`、`*.sqlite*`。
- `node_modules/`、`.next/`、`dist/`、`release/`。
- 日志、备份、桌面安装包和本地验证截图。
