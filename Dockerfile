# DeepSeek Harness (dsh) Docker 镜像
# 用于 GitHub Actions 自动构建，推送到 GHCR
# 参考官方仓库 https://github.com/deepseek-ai/deepseek-harness

# ---- 构建阶段 ----
FROM node:24-slim AS builder

# node-pty 等原生模块编译需要 python3 / make / g++
RUN apt-get update && \
    apt-get install -y --no-install-recommends python3 make g++ git && \
    rm -rf /var/lib/apt/lists/*

# 把 HOME 设为 /app，使 corepack 缓存（pnpm 二进制）和 pnpm store
# 都落在 /app 下。这样运行阶段 COPY --from=builder /app /app 时会
# 一并带过去，运行时 dsh 用户（HOME=/app）能直接找到，不需要重新
# 下载，也不会触发运行时 pnpm install。
ENV HOME=/app

WORKDIR /app

# 复制全部源码（.dockerignore 控制排除项）
COPY . .

# 使用 checkout 的 packageManager 版本，随上游 lockfile 一起更新。
RUN corepack enable && corepack install

# 构建脚本 scripts/build.ts 会调用 git rev-parse HEAD 获取 commit hash 注入前端版本信息，
# 但 .dockerignore 排除了 .git 目录，导致容器内无 git 仓库而构建失败。
# 这里初始化一个临时 git 仓库并创建一个空 commit，使 git rev-parse HEAD 能返回 hash。
RUN git init && \
    git config user.email "build@local" && \
    git config user.name "build" && \
    git commit --allow-empty -m "snapshot"

# 官方源码零改动：fork 原先用构建期补丁脚本改官方源码，现已全部弃用——
#   1) 局域网 settings 持久化：上游 2026-10-09 PR #4201 起，任何已认证浏览器
#      都通过 Host 文档持久化（不再按 loopback 区分），无需补丁；
#   2) 打印的登录 URL：改用官方 --public-url（a7c3ad99b 起支持），由
#      entrypoint.sh 读取 $DSH_LAN_URL 传入，不再改 web-app 源码。
# 好处：上游重构这些文件不再影响构建。

# 安装依赖 + 构建
RUN node --test docker/auth/proxy-auth.test.mjs
RUN pnpm install --frozen-lockfile && pnpm run build

# 减小最终镜像体积：构建产物就绪后清理运行时不需要的内容
# （测试/快照/文档/website 源码/sourcemap/缓存。
#  这些只在开发/测试用，删掉不影响运行，能显著减小 pull 下载量）
RUN find /app -type d \( -name tests -o -name '__snapshots__' -o -name 'e2e' -o -name 'fixtures' \) -prune -exec rm -rf {} + ; \
    find /app -type f \( -name '*.spec.ts' -o -name '*.test.ts' -o -name '*.e2e.ts' -o -name '*.map' \) -delete ; \
    rm -rf /app/website /app/docs /app/.github ; \
    find /app/node_modules -type d -name '.cache' -prune -exec rm -rf {} + ; \
    true

# ---- 运行阶段（更小的最终镜像）----
FROM node:24-slim

RUN corepack enable

# 运行时仍需要 git（部分插件操作会用到）
RUN apt-get update && \
    apt-get install -y --no-install-recommends git && \
    rm -rf /var/lib/apt/lists/*

# 先创建 dsh 用户（COPY --chown 需要目标用户已存在）
RUN groupadd -r dsh && useradd -r -g dsh -d /app dsh && \
    mkdir -p /workspace /data && chown dsh:dsh /workspace /data

# 只从 builder 阶段复制构建产物；COPY 时直接设置属主为 dsh。
# 注意：不能在 COPY 后再 chown -R /app——那会产生一个与 COPY 层
# 几乎一样大的额外镜像层（每次 pull 都要下载两个大文件的原因）。
COPY --from=builder --chown=dsh:dsh /app /app
# 确保 /app 目录本身属主为 dsh（WORKDIR 会先以 root 创建目录，COPY --chown
# 只改复制的文件属主，不改目录本身；单目录 chown 不递归，额外层可忽略）
RUN chown dsh:dsh /app
WORKDIR /app

# 入口脚本：以 root 启动 → 修正挂载卷属主（NAS bind mount 会遮蔽镜像内 chown，
# 导致 dsh 用户对 /app/.dsh 无写权限而 EACCES）→ 降权到 dsh 用户运行
COPY entrypoint.sh /app/entrypoint.sh

# Web UI 默认端口
EXPOSE 3080

# 健康检查：只要求服务有 HTTP 响应即可（dsh web 根路径需要 token 才返回 2xx，
# 无 token 会返回 401/404，但说明服务在运行，视为健康）
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://' + require('node:os').hostname() + ':3080').catch(() => process.exit(1))"

# 入口脚本负责修正挂载卷权限并以 dsh 用户启动 dsh web
ENTRYPOINT ["/bin/sh", "/app/entrypoint.sh"]
