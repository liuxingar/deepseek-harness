# DeepSeek Harness Docker 镜像

GitHub Actions 安装官方 npm 包 `@deepseek-ai/dsh`，把 CLI、Docker 配置和网关认证插件打进 Linux amd64 镜像，再发布到 GHCR。

## 构建和发布

推送到 fork 的 `master`、手动运行 **Build and Push Docker Image**，或每天北京时间 05:00，都从 npm 查询 `@deepseek-ai/dsh@latest` 指向的版本，并按该版本号安装。官方仓库的源码提交在发布到 npm 后进入这个构建流程。手动本地构建可用 `docker build --build-arg DSH_VERSION=0.3.0-rc.2 -t deepseek-harness:test .`。

发布前，Actions 启动候选容器，确认首页和 WebSocket 拒绝未认证访问，且合法网关身份可以直接加载首页和建立 WebSocket。验证通过后发布 `<版本>-<运行编号>-<尝试次数>` 标签，并更新 `latest` 和 `master`。OCI 标签记录官方包版本和 fork 的构建提交。需要固定部署版本时，从成功的构建中取具体镜像标签。

工作流读取 fork 并向 GHCR 发布包。私有 GHCR 包需要为 NAS 配置拉取凭据。

## NAS 部署

使用账号密码登录时，参照 [Caddy + Authelia 部署说明](docker/auth/README.zh.md)。Harness 镜像和对应的 Caddyfile 一起升级。如果由群晖反向代理终止 HTTPS，Caddy 应继续使用该部署的 HTTP 监听和外部地址转发配置。沿用原 Compose 的数据目录、端口和环境变量。

使用 Harness 的原生 Token 模式时，可继续用 `docker-compose.yml` 和 `.env.example` 部署。

## 构建文件

| 文件 | 用途 |
| --- | --- |
| `Dockerfile` 和 `.dockerignore` | 安装官方包，只将部署文件传给 Docker |
| `entrypoint.sh` 和 `docker-patch.yml` | 启动 Web profile、配置监听地址和数据目录 |
| `docker/auth/cordis.patch.yml` 和 `docker/auth/proxy-auth.mjs` | 注册网关认证 Provider |
| `.github/workflows/docker-build.yml` | 查询官方版本、构建候选镜像、验证登录并发布 |
