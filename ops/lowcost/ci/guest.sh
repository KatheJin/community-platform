#!/usr/bin/env bash
set -euo pipefail
test -f /opt/guest-budget-test
cd /opt/forum
die(){
  { echo "GUEST_FAILED line=$1"; awk '/^(MemAvailable|MemTotal):/' /proc/meminfo; awk '$1=="oom_kill"' /proc/vmstat; } >/dev/ttyS0
  systemctl --no-block poweroff
}
trap 'die "$LINENO"' ERR
budget=$(sed -n 's/.*demo_mib=\([0-9]*\).*/\1/p' /proc/cmdline)
[[ $budget == 1024 || $budget == 2048 ]]
test "$(wc -l </proc/swaps)" -eq 1
dev=$(ls /sys/class/net | grep -Ev '^(lo|docker0|br-|veth)' | head -1)
ip link set "$dev" up
ip addr replace 10.0.2.15/24 dev "$dev"
sample(){
  while :; do awk '/MemAvailable:/{print $2}' /proc/meminfo >>/tmp/samples; sleep 1; done
}
load_start=$(date +%s)
docker load -i /opt/images.tar.gz >/dev/null
load_s=$(( $(date +%s) - load_start ))
bash ops/lowcost/demo init localhost
sed -i 's/DEMO_BIND=127.0.0.1/DEMO_BIND=0.0.0.0/;s/DEMO_PORT=18544/DEMO_PORT=443/' .lowcost/stack.env
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=localhost -addext subjectAltName=DNS:localhost -keyout .lowcost/tls/key.pem -out .lowcost/tls/cert.pem 2>/dev/null
bash ops/lowcost/install-cert.sh .lowcost/tls/cert.pem .lowcost/tls/key.pem
start=$(date +%s)
sample & sampler=$!
bash ops/lowcost/demo start
cold_s=$(( $(date +%s) - start ))
echo BROWSER_READY >/dev/ttyS0
python3 ops/lowcost/ci/probe.py
c=(docker compose -p communityplatform-lowcost --env-file .lowcost/stack.env -f compose.lowcost.yaml)
test "$("${c[@]}" ps --status running --services | sort | xargs)" = "api db web"
for service in api db web; do
  id=$("${c[@]}" ps -q "$service")
  test "$(docker inspect -f '{{.RestartCount}} {{.State.OOMKilled}}' "$id")" = "0 false"
  pid=$(docker inspect -f '{{.State.Pid}}' "$id")
  cg=$(sed -n 's/^0:://p' "/proc/$pid/cgroup")
  cat "/sys/fs/cgroup$cg/memory.peak" >"/tmp/peak-$service"
done
sql(){ "${c[@]}" exec -T db psql -XqAt -v ON_ERROR_STOP=1 -U postgres -d "$1" -c "$2"; }
fingerprint(){
  local d=$1
  sql "$d" "select tablename from pg_tables where schemaname='public' order by 1" >/tmp/tables
  while read -r table; do
    sql "$d" "select count(*),md5(coalesce(string_agg(row_to_json(x)::text,'' order by row_to_json(x)::text),'')) from \"$table\" x"
  done </tmp/tables
}
fingerprint portfolio_demo >/tmp/live.rows
test "$(wc -l </tmp/live.rows)" -gt 10
bash ops/lowcost/demo backup /tmp/rehearsal.dump
restored=$(bash ops/lowcost/demo restore /tmp/rehearsal.dump)
fingerprint "$restored" >/tmp/restored.rows
cmp /tmp/live.rows /tmp/restored.rows
systemctl restart docker
for i in {1..100}; do
  if curl -fsS --cacert .lowcost/tls/cert.pem https://localhost/api/discussions -o /tmp/posts.json && python3 -c 'import json;assert len(json.load(open("/tmp/posts.json")))==8'; then break; fi
  sleep 2
done
curl -fsS --cacert .lowcost/tls/cert.pem https://localhost/api/discussions | python3 -c 'import json,sys;assert len(json.load(sys.stdin))==8'
fingerprint portfolio_demo >/tmp/restarted.rows
cmp /tmp/live.rows /tmp/restarted.rows
kill "$sampler"; wait "$sampler" || true
test "$(awk '$1=="oom_kill"{print $2}' /proc/vmstat)" = 0
export budget load_s cold_s
python3 - <<'PY' >/dev/ttyS0
import json,os,pathlib,platform
p=pathlib.Path
print("BUDGET_RESULT "+json.dumps(dict(budget_mib=int(os.environ['budget']),vcpus=os.cpu_count(),kernel=platform.release(),
 mem_total_mib=int(p('/proc/meminfo').read_text().splitlines()[0].split()[1])//1024,swap_mib=0,
 min_available_mib=min(map(int,p('/tmp/samples').read_text().split()))//1024,load_seconds=int(os.environ['load_s']),
 startup_seconds=int(os.environ['cold_s']),container_peak_mib={s:round(int(p('/tmp/peak-'+s).read_text())/1048576,1) for s in ('api','db','web')},
 http=json.loads(p('/tmp/requests.json').read_text()),oom_kills=0,restored_tables=len(p('/tmp/live.rows').read_text().splitlines()),daemon_restart=True)))
PY
systemctl --no-block poweroff
