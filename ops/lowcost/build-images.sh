#!/usr/bin/env bash
# Run only on a dedicated amd64 builder. Ship the resulting directory through a trusted channel.
set -euo pipefail
dest=$(realpath -m "${1:?supply a new output directory}")
[[ $(uname -m) == x86_64 ]]
umask 077
mkdir "$dest"
cd "$(dirname "$0")/../.."
src=$(mktemp -d)
trap 'rm -rf -- "$src"' EXIT
base=$(git rev-parse HEAD)
git archive "$base" backend frontend | tar -xf - -C "$src"
api=communityplatform-api:portfolio-v0.1.0
web=communityplatform-web:portfolio-v0.1.0
db=communityplatform-db:pg16-demo
if [[ ${DEMO_REUSE_BASE:-} != 48343993349 && ${DEMO_REUSE_BASE:-} != 48573173483 ]]; then
  docker build --pull --progress=plain -t "$api" "$src/backend"
  docker build --pull --progress=plain -t "$db" - < ops/distribution/db.Dockerfile
fi
docker build --pull --progress=plain -t "$web" "$src/frontend"
docker image inspect -f '{{.RepoTags}} {{.Id}} {{.Size}}' "$db" "$api" "$web" >"$dest/images.txt"
docker save "$db" "$api" "$web" | gzip -1 >"$dest/images.tar.gz"
(cd "$dest" && sha256sum images.tar.gz images.txt >SHA256SUMS)
