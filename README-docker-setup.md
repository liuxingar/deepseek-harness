# DeepSeek Harness Docker 镜像

GitHub Actions 安装官方 npm 包 `@deepseek-ai/dsh`，把 CLI、Docker 配置和网关认证插件打进 Linux amd64 镜像，再发布到 GHCR。

## 构建和发布

普通版和浏览器版分别在北京时间 05:00 和 05:25 检查 npm 包的全部 dist-tag（例如 `alpha`、`beta`、`stable`、`latest` 和 `next`）。任一通道指向新发布版本都会触发构建，脚本按 npm 发布时间选择最新版本，并统一更新 GHCR 的 `latest`；旧通道不会让镜像回退。只有目标版本比对应 GHCR 镜像已使用的版本更新发布，才构建并发布镜像。手动运行工作流也执行同一检查。镜像固定使用上游要求的 Node.js `24.22.3`。手动本地构建可用 `docker build --build-arg DSH_VERSION=0.4.0-alpha.1 -t deepseek-harness:test .`；上游 Git 版本只有在发布到 npm 后才会进入该镜像流程。

发布前，Actions 启动候选容器，确认首页和 WebSocket 拒绝未认证访问，且合法网关身份可以直接加载首页和建立 WebSocket。验证通过后发布 `<版本>-<运行编号>-<尝试次数>` 标签，并更新 `latest` 和 `master`。OCI 标签记录官方包版本和 fork 的构建提交。需要固定部署版本时，从成功的构建中取具体镜像标签。

工作流读取 fork 并向 GHCR 发布包。私有 GHCR 包需要为 NAS 配置拉取凭据。

## NAS 部署

使用账号密码登录时，参照 [Caddy + Authelia 部署说明](docker/auth/README.zh.md)。Harness 镜像和对应的 Caddyfile 一起升级。如果由群晖反向代理终止 HTTPS，Caddy 应继续使用该部署的 HTTP 监听和外部地址转发配置。沿用原 Compose 的数据目录、端口和环境变量。

使用 Harness 的原生 Token 模式时，可继续用 `docker-compose.yml` 和 `.env.example` 部署。普通版现在也将会话、附件和 JSON 存储持久化到 `DSH_SESSIONS` 对应的 `/data` 目录。

## 构建文件

| 文件 | 用途 |
| --- | --- |
| `Dockerfile` 和 `.dockerignore` | 安装官方包，只将部署文件传给 Docker |
| `entrypoint.sh` 和 `docker-patch.yml` | 启动 Web profile、配置监听地址和数据目录 |
| `docker/auth/cordis.patch.yml` 和 `docker/auth/proxy-auth.mjs` | 注册网关认证 Provider |
| `.github/workflows/docker-build.yml` | 查询官方版本、构建候选镜像、验证登录并发布 |

## 带 Chromium 的镜像

浏览器版使用 `ghcr.io/liuxingar/deepseek-harness-browser:latest`。沿用现有 Compose，将 Harness 服务的镜像地址换成该地址，并保留容器的 `/data` 挂载。浏览器工具由 Web profile 自动加载，Chromium 将网站登录数据写到 `/data/browser-profile`。重建容器会复用挂载中的用户目录，网站仍可让会话过期。备份应保护这个目录中的登录数据。

**Build and Push Browser Image** 使用上面同一发布检查。官方仓库的新提交随 npm 发布进入镜像。

浏览器使用 Chromium 沙箱。如果 Docker 的默认 seccomp 规则拒绝 Chromium 创建沙箱，给 Harness 服务配置 Playwright 的 seccomp 文件。发布检查使用该文件执行首页及 WebSocket 登录检查，并通过两次容器启动验证 Chromium 能读回同一个挂载中的测试 Cookie。
