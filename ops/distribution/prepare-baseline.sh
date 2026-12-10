#!/usr/bin/env bash
# Reuse the deployed server images for this frontend-only release when still available.
set -euo pipefail
accepted=4c48e5eea8e5c4ff1e0d8c6bdf2641cf4cd15bcf
base=48343993349
id=16304653781
zip_sha=266b28b7f398b20f98ecf4b93877403de54eb9db555695976646c11f4acc344f
tar_sha=c3f20e307c62d8743966e1da951508439d277cb4d151e87e5345299b030b1c34
if [[ ${GITHUB_REF:-} == refs/heads/feature/controlled-public-forum ]]; then
  accepted=91fb9d121b25d9255fef68b957c047e1bc8e791d
  base=48573173483
  id=16418953068
  zip_sha=1af607f8079782c16351c947c94229817814523a508c476d3d2ab4016845cbd8
  tar_sha=fee50808944ffeb23757414b4c00e2795b531c7ad689d9f948d3d74e15d23d9c
fi
if ! git merge-base --is-ancestor "$accepted" HEAD ||
   ! git diff --quiet "$accepted" HEAD -- backend ops/distribution/db.Dockerfile; then
  echo "Server build inputs changed; build the full candidate."
  exit 0
fi
available=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$base/artifacts" \
  --jq ".artifacts[] | select(.id == $id and .expired == false) | .id")
if [[ $available != "$id" ]]; then
  echo "Deployed artifact unavailable; build all images and review any mixed rollout separately."
  exit 0
fi
work=$(mktemp -d "$RUNNER_TEMP/accepted-images.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
cd "$work"
gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$id/zip" > evidence.zip
echo "$zip_sha  evidence.zip" | sha256sum -c -
unzip -p evidence.zip forum-demo.tar > forum-demo.tar
echo "$tar_sha  forum-demo.tar" | sha256sum -c -
tar -xf forum-demo.tar forum-demo/images.tar.gz forum-demo/image-manifest.json
docker load -i forum-demo/images.tar.gz
db=communityplatform-db:pg16-demo
api=communityplatform-api:portfolio-v0.1.0
docker save "$db" "$api" | python3 "$GITHUB_WORKSPACE/ops/distribution/image_identity.py" forum-demo/image-manifest.json db api
echo "DEMO_REUSE_BASE=$base" >> "$GITHUB_ENV"
