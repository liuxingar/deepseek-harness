#!/usr/bin/env bash
set -euo pipefail

image=${1:?Pass the GHCR image name}
channel=${2:-latest}
package=@deepseek-ai/dsh
registry=https://registry.npmjs.org
version=$(npm view --registry="$registry" "$package@$channel" version)
version_pattern='^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z]+([.-][0-9A-Za-z]+)*)?$'
if [[ ! "$version" =~ $version_pattern ]]; then
  echo "::error::npm did not return a supported version for $package@$channel."
  exit 1
fi

# Inspect the installed version without downloading the image layers.
published=$(docker buildx imagetools inspect "$image:latest" --format '{{json .Image}}' |
  node -p 'JSON.parse(require("node:fs").readFileSync(0, "utf8")).config.Labels?.["org.opencontainers.image.version"]')
if [[ ! "$published" =~ $version_pattern ]]; then
  echo "::error::The published image does not identify its official npm release."
  exit 1
fi
if [[ "$version" == "$published" ]]; then
  echo "$image:latest already contains $package@$version. Skipping the build."
  exit 0
fi

# A dist-tag can be moved backwards without publishing a new package version.
publication_order=$(npm view --registry="$registry" "$package" time --json |
  node -e '
    const releases = JSON.parse(require("node:fs").readFileSync(0, "utf8"))
    const latest = Date.parse(releases[process.argv[1]])
    const published = Date.parse(releases[process.argv[2]])
    if (!Number.isFinite(latest) || !Number.isFinite(published)) {
      throw new Error("npm publication timestamps are missing")
    }
    console.log(Math.sign(latest - published))
  ' "$version" "$published")
if [[ "$publication_order" != 1 ]]; then
  echo "$package@$version was not published after $package@$published. Skipping the build."
  exit 0
fi

echo "version=$version" >> "$GITHUB_OUTPUT"
echo "tag=$version-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT" >> "$GITHUB_OUTPUT"
