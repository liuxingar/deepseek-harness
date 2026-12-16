# 登录验证证据

本地验证使用 Windows x64、Node.js 24.19.0、pnpm 11.28.5、Caddy 2.11.9、模拟账号和随机密钥。AUTH-001 至 AUTH-010 记录此前从源码构建的部署。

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
| AUTH-009 | ACTIVE | CURRENT | 2026-12-16 用编译后的 fork Harness 运行 [镜像登录检查](../docker/auth/smoke.mjs)。未认证请求和无效密钥被拒绝，旧版网关成功换发 Secure Cookie，首页和 WebSocket 均可访问。模拟的新版 Provider 路径也通过，缺少换发入口的对照场景正常失败。 |
| AUTH-010 | ACTIVE | CURRENT | 2026-12-16 用临时 Git 仓库验证工作流的同步步骤。上游相同、仅上游工作流冲突、fork 保留文件冲突三种场景均按预期处理。 |
| AUTH-011 | ACTIVE | CURRENT | 官方 npm 的 `latest` 指向 `0.3.0-rc.2`，发布包内存在 `lib/bin.js`。正式发布流程要求候选镜像通过网关登录检查。 |
| AUTH-012 | ACTIVE | CURRENT | Provider 插件两项单元测试通过。对照服务验证镜像检查接受直接 Provider 登录、拒绝只支持旧 Cookie 换发的服务。 |
| AUTH-013 | ACTIVE | CURRENT | 通用和群晖 Caddyfile 通过 `caddy adapt --validate`。实际 Caddy 使用模拟 Authelia 与 Harness，验证了身份头过滤、无会话跳转、原生登录入口拦截，以及有效会话的首页与 WebSocket 放行和过期会话的新握手拦截。 |

待验证范围为 Actions 上安装官方 npm 包并构建 Linux 镜像，以及对该镜像运行真实 Harness 登录检查。NAS 上的实际登录和会话恢复需在升级后复验。

浏览器镜像的 [Actions 发布检查](../.github/workflows/docker-browser-build.yml) 验证网关登录和 Chromium 测试 Cookie 在两次容器启动之间保留。群晖本机的沙箱启动与网站登录恢复需要部署后验证。
