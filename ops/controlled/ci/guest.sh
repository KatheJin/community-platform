# Sourced only within the disposable whole-machine rehearsal.
test -e /opt/guest-budget-test && test -e /opt/controlled-budget-test
ctl=("${c[@]}" -f compose.controlled.yaml -f ops/lowcost/compose.http.yaml)
q(){ "${c[@]}" exec -T db psql -XqAt -v ON_ERROR_STOP=1 -U postgres -d portfolio_demo "$@"; }
# Exercise the offline account writer with guest-only credentials.
PYTHONPATH=ops/controlled python3 - <<'PYOPS'
from pathlib import Path
import os
from secrets import token_urlsafe
from steward import create
create("ci_alpha", Path("/opt/test-tls/browser-password").read_text().strip())
password = token_urlsafe(24)
with os.fdopen(os.open("/run/ci-steward-beta",os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600), "w") as f:
    f.write(password)
create("ci_beta", password)
PYOPS
q -v steward_a=ci_alpha -v steward_b=ci_beta <ops/controlled/custody.sql
python3 ops/controlled/prepare-db.py
"${ctl[@]}" up --no-build --pull never -d --no-deps --wait api
site(){ curl --noproxy '*' --cacert /opt/test-tls/cert.pem -4fsS --max-time 8 https://localhost/api/site; }
site | python3 -c 'import json,sys;assert json.load(sys.stdin)==dict(controlled=True,demo=True,writes=False,registration=False)'
export FORUM_READ_ONLY=false FORUM_WRITES=true FORUM_REGISTRATION=true
"${ctl[@]}" up --no-build --pull never -d --no-deps --wait api
sample_start=$(wc -l </var/log/budget-available-kib)
python3 ops/controlled/ci/http_probe.py prepare
q -f - <ops/controlled/ci/runtime-contract.sql
# The API client fully exhausted its registration window. Exercise independent browser
# enrollment in a fresh process and keep the same database and production limits.
"${ctl[@]}" up --no-build --pull never -d --no-deps --force-recreate --wait api
browser_pending=1
echo CONTROLLED_BROWSER_READY >/dev/ttyS0
await_browser
python3 ops/controlled/ci/http_probe.py
# Verify every row, including quota counters, after restoring into a separate database.
bash ops/lowcost/demo backup /tmp/full-controlled.dump
copy=$(bash ops/lowcost/demo restore /tmp/full-controlled.dump)
digest(){
  local db=$1
  for table in $(sql "$db" "select tablename from pg_tables where schemaname='public' order by 1"); do
    sql "$db" "select count(*),md5(string_agg(h,'' order by h)) from (select md5(row_to_json(x)::text) h from \"$table\" x) v"
  done
}
digest portfolio_demo >/tmp/full-live
digest "$copy" >/tmp/full-copy
cmp /tmp/full-live /tmp/full-copy
tail -n +"$((sample_start+1))" /var/log/budget-available-kib | sort -n | head -1 >/tmp/controlled-min-kib
for service in api db web; do
  id=$("${ctl[@]}" ps -q "$service")
  test "$(docker inspect -f '{{.RestartCount}} {{.State.OOMKilled}}' "$id")" = '0 false'
  pid=$(docker inspect -f '{{.State.Pid}}' "$id")
  cg=$(sed -n 's/^0:://p' "/proc/$pid/cgroup")
  cat "/sys/fs/cgroup$cg/memory.peak" >"/tmp/controlled-peak-$service"
done
python3 -c 'import json;print("CONTROLLED_RESULT "+json.dumps(dict(min_available_mib=int(open("/tmp/controlled-min-kib").read())//1024,container_peak_mib={s:round(int(open("/tmp/controlled-peak-"+s).read())/1048576,1) for s in ("api","db","web")},accounts=10000,communities=100,boards=1000,posts=10000,replies=50000,last_slot_winners=1,restored_tables=len(open("/tmp/full-live").readlines()),http=json.load(open("/tmp/controlled-http.json")))))' >/dev/ttyS0
# Roll back the service configuration onto the independently restored PRE-migration database.
export SPRING_DATASOURCE_URL="jdbc:postgresql://db:5432/$restored"
printf 'services:\n  api:\n    environment:\n      SPRING_DATASOURCE_URL: ${SPRING_DATASOURCE_URL:?}\n' >/tmp/rollback.yaml
"${c[@]}" -f /tmp/rollback.yaml up --no-build --pull never -d --no-deps --wait api
site | python3 -c 'import json,sys;assert json.load(sys.stdin)=={"demo":True}'
fingerprint "$restored" >/tmp/rollback.rows
cmp /tmp/live.rows /tmp/rollback.rows
