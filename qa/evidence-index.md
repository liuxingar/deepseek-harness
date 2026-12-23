# 登录封装升级证据

当前升级基线是上游 `deepseek-ai/deepseek-harness` 提交 `e018ed8b99eca2bef24dcd5299146e4e9ab002c4`，源码版本 `0.4.0-alpha.1`。本地 fork 仍处于未提交工作树，基点是 `master@08ca3860e35302d3f6346b902ea8cd602e8433e0`。`0.4.0-alpha.1` 已发布到 npm 的 `alpha` dist-tag，要求 Node.js `^24.22.3`；`latest` 仍是 `0.3.0-rc.4`。

| 证据 | 有效性 | 存储 | 适用版本/状态 | 验证和结果 |
| --- | --- | --- | --- | --- |
| AUTH-001 | SUPERSEDED | CURRENT | 旧 fork 基线 `0.3.0-rc.2` | 旧版网关插件测试，已由 UPG-001 替代。 |
| AUTH-002 | STALE | CURRENT | 旧 fork 基线 | 浏览器认证模块测试；上游核心和依赖已升级，需要在 Node.js `24.22.3` 环境重新执行。 |
| AUTH-003 | STALE | CURRENT | 旧 fork 基线 | Caddy、Authelia 和 Harness 登录闭环；上游运行时已变化，需要升级镜像复验。 |
| AUTH-004 | STALE | CURRENT | 旧 fork 基线 | Compose/Authelia schema 和卷结构检查；认证服务及运行时已变化，需要重新验证。 |
| AUTH-005 | STALE | CURRENT | 旧 fork 基线 | overlay、Caddyfile 和入口脚本检查；本次已修改 overlay 和启动参数。 |
| AUTH-006 | STALE | CURRENT | `0.2.2-rc.1` | 旧版本构建检查，不适用于 `0.4.0-alpha.1`。 |
| AUTH-007 | STALE | CURRENT | 旧 fork 构建产物 | 编译产物 HTTP 登录闭环，不适用于新的 npm 包。 |
| AUTH-008 | STALE | CURRENT | 旧 Actions 流程 | 旧版本镜像流程检查；发布通道已从 `latest` 调整为 `alpha`。 |
| AUTH-009 | STALE | CURRENT | 2026-12-16 旧构建 | 旧镜像登录 smoke，不适用于本次升级。 |
| AUTH-010 | STALE | CURRENT | 旧工作流 | 旧同步工作流检查；本次仅记录为历史参考。 |
| AUTH-011 | STALE | CURRENT | npm `latest`=`0.3.0-rc.2` | 版本事实已过期；当前 npm `latest`=`0.3.0-rc.4`，`alpha`=`0.4.0-alpha.1`。 |
| AUTH-012 | STALE | CURRENT | 旧 Provider 实现 | Provider 单测对应旧服务注入名。 |
| AUTH-013 | STALE | CURRENT | 旧 Caddy/认证闭环 | Caddy 真实登录闭环尚未对升级后的镜像复验。 |
| UPG-001 | ACTIVE | CURRENT | `0.4.0-alpha.1`，当前工作树 | [网关 Provider 测试](../docker/auth/proxy-auth.test.mjs)：`node --test docker/auth/proxy-auth.test.mjs`，3/3 通过；覆盖新 `connection:authentication` 注入、认证成功/拒绝和无效密钥。 |
| UPG-002 | ACTIVE | CURRENT | `0.4.0-alpha.1`，当前工作树 | `sh -n entrypoint.sh` 和 `sh -n docker/check-image-release.sh` 通过；所有插件 `inject` 数组均使用 `connection:authentication`，运行时通过 `ctx.connection.authentication` 访问嵌套服务。 |
| UPG-003 | ACTIVE | CURRENT | npm registry | `npm view @deepseek-ai/dsh dist-tags` 返回当前 `alpha`、`latest`、`next` 通道；版本检查脚本会读取全部 dist-tag 和发布时间，选择最新发布版本，避免旧通道降级。当前 `alpha`=`0.4.0-alpha.1`，`latest`=`0.3.0-rc.4`，`next`=`0.3.0-rc.5`；新包要求 Node.js `^24.22.3`。 |
| UPG-004 | ACTIVE | CURRENT | 当前工作树 | `git diff --check` 无空白错误；仅报告 `.gitignore` 的既有换行转换提示。 |
| UPG-005 | ACTIVE | CURRENT | GitHub Actions run [51373982673](https://github.com/liuxingar/deepseek-harness/actions/runs/51373982673)，commit `72db1ced7c1021732ad576accf7c611e61102e24` | 普通镜像实际构建成功，使用 `DSH_VERSION=0.4.0-alpha.1`；网关登录 smoke 通过，候选镜像、`master` 和 `latest` 均发布成功。 |

普通镜像的 Linux 构建、容器 HTTP/WebSocket smoke 和 GHCR 发布已由 Actions 完成。当前环境仍没有 Docker/Caddy，因此未执行本地 Docker 构建、Caddy 实际登录闭环、浏览器版镜像构建和 NAS 覆盖升级验证；本机 Node.js 是 `24.19.0`，低于新上游要求的 `24.22.3`。
