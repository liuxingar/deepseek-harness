#!/usr/bin/env bash
set -euo pipefail

profile=$(docker volume create)
container=
cleanup() {
  if [[ -n "$container" ]]; then
    docker rm -f "$container" >/dev/null
  fi
  docker volume rm "$profile" >/dev/null
}
trap cleanup EXIT

export DSH_PROXY_SECRET
DSH_PROXY_SECRET=$(openssl rand -hex 32)
seccomp="$RUNNER_TEMP/playwright-seccomp.json"
curl --fail --silent --show-error --location \
  https://raw.githubusercontent.com/microsoft/playwright/v1.60.0/utils/docker/seccomp_profile.json \
  --output "$seccomp"
echo "cc3e61cabda6bbc1e53e54d27ba4d55a9d3be829b6dd1a596f4a7b31b1cc7849  $seccomp" | sha256sum --check

for phase in login restore; do
  container=$(docker run -d --init --security-opt "seccomp=$seccomp" \
    -p 127.0.0.1::3080 -v "$profile:/data" \
    -e DSH_PROXY_SECRET -e DSH_AUTH_MODE=gateway -e DSH_TELEMETRY_DISABLED=1 \
    -e DSH_TRUSTED_HOSTS=harness-auth-smoke.example.test:36162 \
    -e DSH_LAN_URL=https://harness-auth-smoke.example.test:36162 \
    -e DEEPSEEK_API_KEY=keyless-gateway-smoke "$CANDIDATE")
  address=$(docker port "$container" 3080/tcp)
  node docker/auth/smoke.mjs "${address##*:}"
  docker exec --user dsh "$container" node -p "require.resolve('@deepseek-ai/dsh-mcp-manager/server')"
  timeout 90s docker exec -i --user dsh "$container" \
    node --input-type=module - "$phase" < docker/browser/smoke.mjs
  docker stop "$container" >/dev/null
  docker rm "$container" >/dev/null
  container=
done
