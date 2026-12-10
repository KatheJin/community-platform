#!/usr/bin/env bash
# Runs on a fresh public GitHub-hosted runner. No registry push or server access.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted ]]
umask 077
root=$PWD
work=$(mktemp -d "$RUNNER_TEMP/forum-package.XXXXXXXX")
dist="$work/forum-demo"
out="$RUNNER_TEMP/distribution"
mkdir "$out"
python3 -m unittest discover -s ops/lowcost/ci -p test_redirect_config.py
python3 -m unittest discover -s ops/distribution -p "test_*.py"
bash ops/lowcost/build-images.sh "$dist"
runtime=$GITHUB_SHA
git archive --format=tar.gz -o "$dist/runtime.tar.gz" "$runtime" \
  compose.controlled.yaml ops/controlled/custody.sql ops/controlled/account-status.sql ops/controlled/hide.sql ops/controlled/prepare-db.py ops/controlled/runtime-grants.sql ops/controlled/steward.py ops/controlled/encrypted-backup.sh ops/controlled/recover-backup.sh ops/controlled/freeze.sh compose.lowcost.yaml frontend/nginx.conf ops/lowcost/demo ops/lowcost/install-cert.sh ops/lowcost/http-redirect.py ops/lowcost/compose.http.yaml \
  ops/lowcost/systemd ops/portfolio/release.py ops/portfolio/demo.sql ops/portfolio/init-db.sh

reports="$dist/scans"
mkdir "$reports"
db=communityplatform-db:pg16-demo
api=communityplatform-api:portfolio-v0.1.0
web=communityplatform-web:portfolio-v0.1.0
docker image inspect "$db" "$api" "$web" > "$work/inspect.json"
export TRIVY_CACHE_DIR="$work/trivy-cache"
trivy image --download-db-only
trivy image --download-java-db-only
trivy version > "$reports/scanner-version.txt"
for pair in "db=$db" "api=$api" "web=$web"; do
  trivy image --image-src docker --scanners vuln --list-all-pkgs --skip-db-update --skip-java-db-update \
    --timeout 8m --format json --output "$reports/${pair%%=*}.json" "${pair#*=}"
done
python3 ops/distribution/verify.py "$dist" "$work/inspect.json" "$GITHUB_SHA" "$runtime"
python3 - "$reports/db.json" <<'PY'
import json, sys
for result in json.load(open(sys.argv[1]))["Results"]:
    if result.get("Type") == "gobinary":
        print("Scanned Go executable:", result["Target"])
PY
python3 ops/distribution/review_findings.py "$reports" "$dist/image-manifest.json" "$reports/findings.jsonl"
cp ops/distribution/image_identity.py "$dist/"
printf 'Reused server images from run: %s\n' "${DEMO_REUSE_BASE:-none}" | tee "$dist/server-image-origin.txt"
docker save "$web" | gzip -1 > "$dist/web-image.tar.gz"
gzip -dc "$dist/web-image.tar.gz" | python3 "$dist/image_identity.py" "$dist/image-manifest.json" web
(cd "$dist" && sha256sum image_identity.py server-image-origin.txt web-image.tar.gz images.tar.gz images.txt runtime.tar.gz image-manifest.json scans/* > SHA256SUMS && sha256sum -c SHA256SUMS)

cp "$dist/image-manifest.json" "$out/"
cat "$dist/image-manifest.json"
cp -r "$reports" "$out/"
cat "$reports/summary.md" | tee -a "$GITHUB_STEP_SUMMARY"
# Retain the full reports before enforcing the gosu compiler/finding gate.
python3 - "$out/scans/db.json" <<'PYSCAN'
import json, sys
matches = [r for r in json.load(open(sys.argv[1]))["Results"]
           if r.get("Type") == "gobinary" and r["Target"].lstrip("/") == "usr/local/bin/gosu"]
pins = {("stdlib", "v1.27.5"), ("golang.org/x/sys", "v0.44.0")}
if len(matches) != 1 or not pins <= {(p["Name"], p["Version"]) for p in matches[0].get("Packages", [])}:
    raise SystemExit("Expected complete gosu inventory with the pinned Go standard library and syscall module")
if any(v["Severity"] in ("HIGH", "CRITICAL") or v.get("FixedVersion")
       for v in matches[0].get("Vulnerabilities") or []):
    raise SystemExit("Review remaining severe or fixable gosu findings before packaging")
PYSCAN
bash ops/distribution/db-upgrade.sh
bash ops/lowcost/ci/measure.sh "$dist"

# Exercise the packaged runtime against the scanned images, without pulling or compiling.
mkdir "$work/rehearsal"
tar -xzf "$dist/runtime.tar.gz" -C "$work/rehearsal"
cd "$work/rehearsal"
chmod 644 ops/portfolio/init-db.sh
bash ops/lowcost/demo init localhost
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost \
  -addext subjectAltName=DNS:localhost -out .lowcost/probe.pem -keyout .lowcost/probe-key.pem 2>/dev/null
bash ops/lowcost/install-cert.sh .lowcost/probe.pem .lowcost/probe-key.pem
bash ops/lowcost/demo start
curl --cacert .lowcost/probe.pem -4fsS https://localhost:18544/api/site | python3 -c 'import sys,json; assert json.load(sys.stdin)=={"demo":True}'
curl --cacert .lowcost/probe.pem -4fsS https://localhost:18544/api/discussions | python3 -c 'import sys,json; assert len(json.load(sys.stdin))==8'
cd "$root"
tar -cf "$out/forum-demo.tar" -C "$work" forum-demo
(cd "$out" && sha256sum forum-demo.tar > forum-demo.tar.sha256 && sha256sum -c forum-demo.tar.sha256)
cat "$out/forum-demo.tar.sha256" | tee -a "$GITHUB_STEP_SUMMARY"
