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
base=f055ba2501bff1112e2408ff340b22a31c98ac8e
git archive "$base" backend frontend | tar -xf - -C "$src"
api=communityplatform-api:portfolio-v0.1.0
web=communityplatform-web:portfolio-v0.1.0
db=pgvector/pgvector:0.8.1-pg16
docker build -q -t "$api" "$src/backend"
docker build -q -t "$web" "$src/frontend"
docker pull "$db"
docker image inspect -f '{{.RepoTags}} {{.Id}} {{.Size}}' "$db" "$api" "$web" >"$dest/images.txt"
docker save "$db" "$api" "$web" | gzip -1 >"$dest/images.tar.gz"
(cd "$dest" && sha256sum images.tar.gz images.txt >SHA256SUMS)
