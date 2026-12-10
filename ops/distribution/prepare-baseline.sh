#!/usr/bin/env bash
# Reuse the deployed server images for this frontend-only release when still available.
set -euo pipefail
accepted=4c48e5eea8e5c4ff1e0d8c6bdf2641cf4cd15bcf
if ! git merge-base --is-ancestor "$accepted" HEAD ||
   ! git diff --quiet "$accepted" HEAD -- backend ops/distribution/db.Dockerfile; then
  echo "Server build inputs changed; build the full candidate."
  exit 0
fi
base=48343993349
id=16304653781
available=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$base/artifacts" \
  --jq ".artifacts[] | select(.id == $id and .expired == false) | .id")
if [[ $available != "$id" ]]; then
  echo "Deployed artifact unavailable; build all images and review any mixed rollout separately."
  exit 0
fi
work=$(mktemp -d "$RUNNER_TEMP/accepted-images.XXXXXXXX")
cd "$work"
gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$id/zip" > evidence.zip
echo '266b28b7f398b20f98ecf4b93877403de54eb9db555695976646c11f4acc344f  evidence.zip' | sha256sum -c -
unzip -p evidence.zip forum-demo.tar > forum-demo.tar
echo 'c3f20e307c62d8743966e1da951508439d277cb4d151e87e5345299b030b1c34  forum-demo.tar' | sha256sum -c -
tar -xf forum-demo.tar forum-demo/images.tar.gz forum-demo/image-manifest.json
docker load -i forum-demo/images.tar.gz
db=communityplatform-db:pg16-demo
api=communityplatform-api:portfolio-v0.1.0
docker save "$db" "$api" | python3 "$GITHUB_WORKSPACE/ops/distribution/image_identity.py" forum-demo/image-manifest.json db api
echo "DEMO_REUSE_BASE=$base" >> "$GITHUB_ENV"
