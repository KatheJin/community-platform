# Sourced only within the disposable whole-machine rehearsal.
test -e /opt/guest-budget-test && test -e /opt/controlled-budget-test
ctl=("${c[@]}" -f compose.controlled.yaml -f ops/lowcost/compose.http.yaml)
q(){ "${c[@]}" exec -T db psql -XqAt -v ON_ERROR_STOP=1 -U postgres -d portfolio_demo "$@"; }
# Two non-login fixture accounts stand in for operator-verified stewards.
q -c "insert into account(handle,password_hash) values ('ci_alpha','!'),('ci_beta','!')"
q -v steward_a=ci_alpha -v steward_b=ci_beta <ops/controlled/custody.sql
"${ctl[@]}" up --no-build --pull never -d --no-deps --wait api
site(){ curl --noproxy '*' --cacert /opt/test-tls/cert.pem -4fsS --max-time 8 https://localhost/api/site; }
site | python3 -c 'import json,sys;assert json.load(sys.stdin)==dict(controlled=True,demo=True,writes=False,registration=False)'
export FORUM_READ_ONLY=false FORUM_WRITES=true FORUM_REGISTRATION=true
"${ctl[@]}" up --no-build --pull never -d --no-deps --wait api
browser_pending=1
echo CONTROLLED_BROWSER_READY >/dev/ttyS0
await_browser
python3 ops/controlled/ci/http_probe.py
q <ops/controlled/ci/fill.sql
last="insert into reply(community_id,post_id,author,body) select community_id,id,author,'Final slot' from post order by id limit 1"
q -c "$last" >/tmp/race-a 2>&1 & first=$!
q -c "$last" >/tmp/race-b 2>&1 & second=$!
winners=0
if wait "$first"; then ((winners+=1)); else grep -q 'Resource quota exceeded' /tmp/race-a; fi
if wait "$second"; then ((winners+=1)); else grep -q 'Resource quota exceeded' /tmp/race-b; fi
test "$winners" = 1
test "$(q -c 'select (select count(*) from account),(select count(*) from community),(select count(*) from board),(select count(*) from post),(select count(*) from reply)')" = '10000|100|1000|10000|50000'
q <ops/controlled/ci/boundaries.sql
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
python3 -c 'import json;print("CONTROLLED_RESULT "+json.dumps(dict(accounts=10000,communities=100,boards=1000,posts=10000,replies=50000,last_slot_winners=1,restored_tables=len(open("/tmp/full-live").readlines()),http=json.load(open("/tmp/controlled-http.json")))))' >/dev/ttyS0
# Roll back the service configuration onto the independently restored PRE-migration database.
export SPRING_DATASOURCE_URL="jdbc:postgresql://db:5432/$restored"
printf 'services:\n  api:\n    environment:\n      SPRING_DATASOURCE_URL: ${SPRING_DATASOURCE_URL:?}\n' >/tmp/rollback.yaml
"${c[@]}" -f /tmp/rollback.yaml up --no-build --pull never -d --no-deps --wait api
site | python3 -c 'import json,sys;assert json.load(sys.stdin)=={"demo":True}'
fingerprint "$restored" >/tmp/rollback.rows
cmp /tmp/live.rows /tmp/rollback.rows
