#!/usr/bin/env bash
set -euo pipefail

image=${1:?Pass the GHCR image name}
package=@deepseek-ai/dsh
registry=https://registry.npmjs.org
version_pattern='^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z]+([.-][0-9A-Za-z]+)*)?$'

# Follow every npm dist-tag. The newest publication wins, so an older tag
# cannot make the image move backwards after a newer prerelease was built.
dist_tags=$(npm view --registry="$registry" "$package" dist-tags --json)
release_times=$(npm view --registry="$registry" "$package" time --json)
selection=$(node - "$dist_tags" "$release_times" <<'NODE'
const distTags = JSON.parse(process.argv[2])
const releaseTimes = JSON.parse(process.argv[3])
const versionPattern = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*)?$/u
const candidates = Object.entries(distTags)
  .filter(([, version]) => versionPattern.test(version) && Number.isFinite(Date.parse(releaseTimes[version])))
  .map(([channel, version]) => ({ channel, version, publishedAt: Date.parse(releaseTimes[version]) }))
  .sort((a, b) => b.publishedAt - a.publishedAt || a.version.localeCompare(b.version))
if (candidates.length === 0) throw new Error('npm has no supported dist-tag release')
const selected = candidates[0]
process.stdout.write(`${selected.channel}\t${selected.version}\n`)
NODE
)
IFS=$'\t' read -r channel version <<< "$selection"
echo "Selected npm dist-tag $channel -> $package@$version"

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
publication_order=$(node - "$release_times" "$version" "$published" <<'NODE'
    const releases = JSON.parse(process.argv[2])
    const latest = Date.parse(releases[process.argv[3]])
    const published = Date.parse(releases[process.argv[4]])
    if (!Number.isFinite(latest) || !Number.isFinite(published)) {
      throw new Error("npm publication timestamps are missing")
    }
    console.log(Math.sign(latest - published))
NODE
)
if [[ "$publication_order" != 1 ]]; then
  echo "$package@$version was not published after $package@$published. Skipping the build."
  exit 0
fi

echo "channel=$channel" >> "$GITHUB_OUTPUT"
echo "version=$version" >> "$GITHUB_OUTPUT"
echo "tag=$version-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT" >> "$GITHUB_OUTPUT"
