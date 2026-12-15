# 登录验证证据

基线为 fork `762d82e34c51e9494420b849b5d7ff7d69a84c7a` 加本次工作区差异。验证日期为 2026-12-15，环境为 Windows x64、Node.js 24.19.0、pnpm 11.28.5、Caddy 2.11.9。测试使用临时账号名和随机密钥，索引只记录结果摘要。涉及认证插件、反向代理规则、Compose 网络或依赖版本的变更，需要复验关联条目。

| 证据 | 有效性 | 存储 | 验证和结果 |
| --- | --- | --- | --- |
| AUTH-001 | ACTIVE | CURRENT | [插件测试](../docker/auth/proxy-auth.test.mjs) 起初因模块不存在而失败。实现后 `node --test docker/auth/proxy-auth.test.mjs` 三项通过，覆盖网关身份校验、错误密钥、旧版 Cookie 换发和干净重定向。 |
| AUTH-002 | ACTIVE | CURRENT | `pnpm exec vitest run packages/client/connection/tests/browser-auth.host.spec.ts` 十项通过，覆盖原有浏览器和 API 凭据行为。 |
| AUTH-003 | ACTIVE | CURRENT | 用实际 Caddy 加模拟 Authelia 和 Harness，验证了未登录时拦截首页、API 和 WebSocket、清除伪造请求头、成功换发 Secure Cookie、已登录时放行，以及会话失效后拒绝新请求和握手。 |
| AUTH-004 | ACTIVE | CURRENT | [Compose](../docker-compose.auth.yml) 和 [Authelia 配置](../docker/auth/configuration.example.yml) 通过对应的官方 JSON Schema 验证。另检查了端口发布、服务网络、数据卷映射和 Cordis overlay 的 YAML 结构。 |
| AUTH-005 | ACTIVE | CURRENT | `dsh web --dump-config` 合并两层 Docker overlay 后，解析到本地插件文件，并关闭 WebApp 的启动链接打印和自动开浏览器。Caddyfile 通过 `caddy adapt`，入口脚本通过 `bash -n`。 |
| AUTH-006 | ACTIVE | CURRENT | `pnpm run build` 的十道构建检查全部通过，包含 Host、Client 和 Web 构建及类型检查。产物版本为 `0.2.2-rc.1`，适用于当前 Windows checkout。 |
| AUTH-007 | ACTIVE | CURRENT | 在独立临时目录启动构建后的 Harness CLI 并加载认证 overlay。真实 HTTP 请求验证了未认证的路由和 API 返回 401、可信网关请求换发原生 Secure Cookie、已签发 Cookie 在 Harness 进程重启后仍可认证首页。 |
| AUTH-008 | ACTIVE | CURRENT | 检查了 Actions 构建步骤使用 checkout 的实际提交生成 GHCR 镜像标签和 OCI revision，以及 NAS Compose 从 GHCR 拉镜像且没有本地构建项。运行 Docker 构建前执行的三项网关插件测试在本地通过。 |

待验证范围为 NAS 上的 Docker 镜像构建、真实账号登录、真实 Authelia 会话下的 Harness 重启和退出。退出对已经建立的 WebSocket 的行为见 [部署说明](../docker/auth/README.zh.md)。
