# 用账号密码访问 Harness

[English](README.md) | 中文

这套 Compose 为同一个 Harness 实例提供固定的 HTTPS 登录入口。Authelia 验证本地账号并保存登录会话，Caddy 验证所有 Harness HTTP 请求和 WebSocket 握手。所有登录账号共享 Harness 的 owner 权限、会话、工作区和工具。

## 准备域名和配置

1. 选两个指向 NAS 的域名，例如 `dsh.home.example.com` 和 `auth.home.example.com`。可以使用局域网 DNS。两个域名需要同一个可设置 Cookie 的父域，默认在 NAS 的 `8443` 端口提供 HTTPS。
2. 复制根目录的 `.env.auth.example` 为 `.env.auth`，填写两个域名和实际端口。分别运行三次 `openssl rand -hex 32`，把三个不同的结果填写到对应的密钥字段。将此文件的访问权限限定为 NAS 上的部署用户。
3. 复制 `docker/auth/configuration.example.yml` 为同目录的 `configuration.yml`，填写访问规则里的 Harness 域名和 `session.cookies` 下的父域、登录页 URL、Harness URL。两个 URL 的端口要与 `.env.auth` 一致。
4. 复制 `docker/auth/users.example.yml` 为同目录的 `users.yml`。运行下面的命令，在终端提示时输入账号密码，将输出的 Argon2id 哈希填入 `password`。用户名使用英文字母、数字、句点、下划线、连字符或 `@`。

```sh
docker run --rm -it authelia/authelia:4.39.28 authelia crypto hash generate argon2
```

如果已有容器在使用同一套数据，先停止旧容器再切换，并在 `.env.auth` 中填写现有目录。配置和凭据映射到 `/app/.dsh`，会话和附件映射到 `/data`，工作区映射到 `/workspace`。如果旧容器的 `/data` 在容器内，先将其内容复制到 `DSH_SESSIONS`。如果旧部署已经挂载 `/data`，沿用原来的路径。

## 启动

从仓库根目录运行。默认从 GHCR 拉取 Harness 镜像，NAS 无需构建。要验证某次构建，把 `.env.auth` 中的 `DSH_IMAGE` 设为 `ghcr.io/liuxingar/deepseek-harness:<版本>-<运行编号>-<尝试次数>`，并在对应的 Actions 构建成功后拉取。

```sh
docker compose --env-file .env.auth -f docker-compose.auth.yml pull
docker compose --env-file .env.auth -f docker-compose.auth.yml up -d
```

默认由 Caddy 的本地 CA 签发证书。首次启动后导出根证书，在访问页面的设备上信任该 CA。若使用可公开验证的域名，并能将标准 HTTPS 端口映射到 Caddy，可将 `DSH_TLS_ISSUER` 设为 `acme` 并配置 `DSH_HTTPS_PORT=443`。

```sh
docker compose --env-file .env.auth -f docker-compose.auth.yml cp caddy:/data/caddy/pki/authorities/local/root.crt ./dsh-local-ca.crt
```

打开配置中的 Harness HTTPS URL。首次访问应跳转到 Authelia，登录后返回 Harness。访问 Authelia 域名的 `/logout` 可退出账号，新请求和新建连接会重新检查会话。已经建立的 WebSocket 会保持到该连接结束。重启 Harness 不会重启 Authelia。这个单机配置的 Authelia 会话在内存中，重启 Authelia 后需要重新登录。

## 登录会话时长

在 `configuration.yml` 已有的 `session` 下设置 `inactivity`、`expiration` 和 `remember_me`。Authelia 默认空闲 `5m` 后过期，普通会话 Cookie 有效期为 `1h`，勾选「记住我」时的 Cookie 有效期为 `1M`。设为 `remember_me: -1` 可关闭「记住我」。修改时保留 `session.cookies`，重启 Authelia 生效。[Authelia 会话配置](https://www.authelia.com/configuration/session/introduction/)

## 接入与验证

Compose 只发布 Caddy 的 HTTPS 端口。网关清除客户端提交的身份头和网关密钥头，从 Authelia 取得用户身份，再向内网 Harness 注入共享密钥。Harness 的认证 Provider 直接接受该身份，浏览器会话 Cookie 由 Authelia 管理。升级时一起替换 Harness 镜像和 Caddyfile。若回滚到使用原生 Cookie 换发的旧镜像，同时恢复与它匹配的 Caddyfile。

部署后用无痕窗口访问首页、受保护的 API 和 WebSocket，确认只有登录后才能进入。登录后使用 `docker compose --env-file .env.auth -f docker-compose.auth.yml restart dsh-web`，确认刷新仍能进入。最后从 Authelia 退出，在新页面或新连接中确认会重新要求登录。插件本身可用 `node --test docker/auth/proxy-auth.test.mjs` 验证。
