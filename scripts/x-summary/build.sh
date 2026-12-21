#!/bin/sh
set -eu
cd "$(dirname "$0")"
base=${1:?Supply the upstream Karakeep image pinned by digest}
echo "$base" | grep -Eq '^ghcr\.io/karakeep-app/karakeep@sha256:[0-9a-f]{64}$' || exit 2
revision=$(cat REVISION 2>/dev/null || git rev-parse HEAD)
tag="karakeep-x:$(echo "${base##*:}" | cut -c1-12)-$(echo "$revision" | cut -c1-12)"
tar -cf - Dockerfile patch.mjs check.mjs -C ../../packages/shared xArchive.ts -C ../shared-react xPreview.ts -C ../../apps/workers/workers/crawler xThumbnail.ts |
  docker build --build-arg BASE="$base" --label "org.opencontainers.image.revision=$revision" -t "$tag" -
docker run --rm --network none --entrypoint node "$tag" /opt/x-summary/check.mjs
echo "Verified candidate: $tag"
