#!/usr/bin/env bash
# Exercise *both* archived binaries and a pre-V15 restore on one disposable runner.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted ]]
umask 077
base=$(mktemp -d "$RUNNER_TEMP/controlled-rollback.XXXXXXXX")
fetch(){
  local dir=$1 id=$2 zip=$3 tarsha=$4 commit=$5
  mkdir -p "$dir"; cd "$dir"
  gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$id/zip" >archive.zip
  echo "$zip  archive.zip" | sha256sum -c -
  unzip -p archive.zip forum-demo.tar >forum-demo.tar
  echo "$tarsha  forum-demo.tar" | sha256sum -c -
  tar -xf forum-demo.tar
  cd forum-demo
  sha256sum --quiet -c SHA256SUMS
  python3 -c 'import json,sys;assert json.load(open("image-manifest.json"))["application_commit"]==sys.argv[1]' "$commit"
  tar -xzf runtime.tar.gz
}
fetch "$base/previous" 16391932790 3922908c35bb9388d681a1bb15c4f57fb0d0d9043eae8bff77774ed26800b4cc b183f775f1c65bc5e5226b2287e7ada4e8249cf442721f1742f31bda7b8d3bcf bb5cde342e777c0561b69940e1d271d461c4fda4
fetch "$base/current" "$CANDIDATE_ID" "$CANDIDATE_ZIP_SHA256" "$CANDIDATE_TAR_SHA256" "$CANDIDATE_COMMIT"
old="$base/previous/forum-demo"; new="$base/current/forum-demo"
load(){
  cd "$1"
  docker load -i images.tar.gz >/dev/null
  docker save communityplatform-db:pg16-demo communityplatform-api:portfolio-v0.1.0 communityplatform-web:portfolio-v0.1.0 |
      python3 image_identity.py image-manifest.json
}
load "$old"
chmod 644 ops/portfolio/init-db.sh
bash ops/lowcost/demo init localhost
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost -addext subjectAltName=DNS:localhost \
  -keyout "$base/key.pem" -out "$base/cert.pem" 2>/dev/null
bash ops/lowcost/install-cert.sh "$base/cert.pem" "$base/key.pem"
bash ops/lowcost/demo start
dc=(docker compose -p communityplatform-lowcost --env-file .lowcost/stack.env -f compose.lowcost.yaml)
q(){ "${dc[@]}" exec -T db psql -XqAt -v ON_ERROR_STOP=1 -U postgres -d "$@"; }
digest(){
 local db=$1
 for table in $(q "$db" -c "select tablename from pg_tables where schemaname='public' order by 1"); do
   q "$db" -c "select count(*),md5(string_agg(h,'' order by h)) from (select md5(row_to_json(x)::text) h from \"$table\" x) digests"
 done
}
check(){ curl -4fsS --cacert "$base/cert.pem" "https://localhost:18544$1"; }
digest portfolio_demo >"$base/expected"
bash ops/lowcost/demo backup "$base/pre.dump"
pre=$(bash ops/lowcost/demo restore "$base/pre.dump")
bash ops/lowcost/demo stop
load "$new"
chmod 644 ops/portfolio/init-db.sh
cp -a "$old/.lowcost" .lowcost
sed -i '/proxy_set_header X-Forwarded-For "";/a\            proxy_set_header X-Real-IP $remote_addr;' .lowcost/nginx.conf
"${dc[@]}" up --no-build --pull never -d --wait db
# Existing demo owner has three tenants. Flyway must roll back without deleting any data.
if timeout 90 "${dc[@]}" run --rm --no-deps api migrate-controlled >"$base/preflight.log" 2>&1; then
  echo "Invalid ownership unexpectedly migrated" >&2; exit 1
fi
grep -q 'Resource quota exceeded' "$base/preflight.log"
test "$(q portfolio_demo -c "select to_regclass('resource_usage') is null")" = t
digest portfolio_demo >"$base/unchanged"
cmp "$base/expected" "$base/unchanged"
q portfolio_demo -c "insert into account(handle,password_hash) values ('ci_alpha','!'),('ci_beta','!')"
q portfolio_demo -v steward_a=ci_alpha -v steward_b=ci_beta <ops/controlled/custody.sql
touch .lowcost/controlled
bash ops/lowcost/demo start
check /api/site | python3 -c 'import sys,json;assert json.load(sys.stdin)==dict(demo=True,controlled=True,registration=False,writes=False)'
# Exercise the deployed certificate hook while the scanned web container is serving TLS.
web_id=$("${dc[@]}" ps -q web)
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=localhost -addext subjectAltName=DNS:localhost \
  -keyout "$base/renewed-key.pem" -out "$base/renewed.pem" 2>/dev/null
if bash ops/lowcost/install-cert.sh "$base/renewed.pem" "$base/key.pem"; then
  echo "Certificate hook accepted a mismatched key" >&2; exit 1
fi
check /api/site >/dev/null
bash ops/lowcost/install-cert.sh "$base/renewed.pem" "$base/renewed-key.pem"
verify_pair(){
  curl --noproxy '*' -4fsS --retry 8 --retry-all-errors --retry-delay 1 --max-time 5 \
    --cacert "$1" https://localhost:18544/api/site |
    python3 -c 'import json,sys;assert json.load(sys.stdin)==dict(demo=True,controlled=True,registration=False,writes=False)'
}
verify_pair "$base/renewed.pem"
bash ops/lowcost/install-cert.sh "$base/cert.pem" "$base/key.pem"
verify_pair "$base/cert.pem"
test "$web_id" = "$("${dc[@]}" ps -q web)"
echo "Certificate hook rejected the wrong key, served the renewed pair and restored the prior pair on the same web container."
q portfolio_demo -c "insert into account(handle,password_hash) values ('retained_after_rollback','!')"
bash ops/lowcost/demo backup "$base/post.dump"
post=$(bash ops/lowcost/demo restore "$base/post.dump")
# Exercise the persistent emergency gates and recover a workstation copy of the encrypted backup.
printf '\nFORUM_READ_ONLY=false\nFORUM_REGISTRATION=true\nFORUM_WRITES=true\n' >>.lowcost/stack.env
"${dc[@]}" -f compose.controlled.yaml up --no-build --pull never -d --no-deps --wait api
check /api/site | python3 -c 'import json,sys;assert json.load(sys.stdin)["writes"]'
bash ops/controlled/freeze.sh
check /api/site | python3 -c 'import json,sys;assert json.load(sys.stdin)==dict(demo=True,controlled=True,registration=False,writes=False)'
workstation="$base/workstation"
mkdir -m 700 "$workstation" "$base/encrypted"
age-keygen -o "$workstation/identity" 2>/dev/null
age-keygen -y "$workstation/identity" >"$base/recipients"
record=$(bash ops/controlled/encrypted-backup.sh "$base/encrypted" "$base/recipients")
expected=${record%% *}
cp -a "$base"/encrypted/forum-* "$workstation/archive"
bash ops/controlled/recover-backup.sh "$workstation/archive" "$workstation/identity" "$expected" "$workstation/verified"
test -e "$workstation/verified/RECOVERED"
test -f "$workstation/verified/.lowcost/tls/.rotation.lock"
cmp .lowcost/stack.env "$workstation/verified/.lowcost/stack.env"
cmp .lowcost/tls/current/key.pem "$workstation/verified/.lowcost/tls/current/key.pem"
encrypted_copy=$(bash ops/lowcost/demo restore "$workstation/verified/database.dump")
digest "$encrypted_copy" >"$base/encrypted-copy"
age-keygen -o "$workstation/unrelated" 2>/dev/null
if bash ops/controlled/recover-backup.sh "$workstation/archive" "$workstation/unrelated" "$expected" "$workstation/wrong-key"; then exit 1; fi
printf x >>"$workstation/archive/database.dump.age"
if bash ops/controlled/recover-backup.sh "$workstation/archive" "$workstation/identity" "$expected" "$workstation/damaged"; then exit 1; fi
test ! -e "$workstation/damaged/RECOVERED"
digest portfolio_demo >"$base/new-state"
cmp "$base/new-state" "$base/encrypted-copy"
echo "Encrypted recovery matched every table and protected configuration; damaged ciphertext and unrelated identity rejected."
digest "$post" >"$base/new-copy"
cmp "$base/new-state" "$base/new-copy"
bash ops/lowcost/demo stop
load "$old"
printf 'services:\n  api:\n    environment:\n      SPRING_DATASOURCE_URL: jdbc:postgresql://db:5432/%s\n' "$pre" >"$base/previous-db.yaml"
"${dc[@]}" -f "$base/previous-db.yaml" up --no-build --pull never -d --wait
check /api/site | python3 -c 'import sys,json;assert json.load(sys.stdin)=={"demo":True}'
check /api/discussions | python3 -c 'import sys,json;assert len(json.load(sys.stdin))==8'
digest "$pre" >"$base/restored"
cmp "$base/expected" "$base/restored"
test "$(q portfolio_demo -c "select count(*) from account where handle='retained_after_rollback'")" = 1
echo "Prior release binary served 8 discussions; pre-upgrade restore $(wc -l <"$base/restored") tables; controlled restore $(wc -l <"$base/new-copy") tables; post-upgrade data retained."
