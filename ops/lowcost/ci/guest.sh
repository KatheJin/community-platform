#!/usr/bin/env bash
set -euo pipefail
test -f /opt/guest-budget-test
budget=$(sed -n 's/.*demo_mib=\([0-9]*\).*/\1/p' /proc/cmdline)
[[ $budget == 1024 || $budget == 2048 ]]
cd /opt/forum
c=(docker compose -p communityplatform-lowcost --env-file .lowcost/stack.env -f compose.lowcost.yaml)
browser_pending=0
failure_line=0
snapshot(){
  {
    date -u
    cat /proc/meminfo /proc/swaps
    awk '/^oom_kill /' /proc/vmstat
    ip -brief addr
    ip route
    cat /etc/hosts
    getent ahostsv4 localhost
    ss -ltn
    for name in api db web; do
      id=$(timeout 5 "${c[@]}" ps -a -q "$name") || continue
      [[ -n $id ]] || continue
      timeout 5 docker inspect -f '{{.Name}} status={{.State.Status}} oom={{.State.OOMKilled}} exit={{.State.ExitCode}} restarts={{.RestartCount}} {{if .State.Health}}health={{.State.Health.Status}}{{end}}' "$id"
      pid=$(timeout 5 docker inspect -f '{{.State.Pid}}' "$id")
      if [[ $pid -gt 0 && -r /proc/$pid/cgroup ]]; then
        cg=$(sed -n 's/^0:://p' "/proc/$pid/cgroup")
        cat "/sys/fs/cgroup$cg/memory.events" "/sys/fs/cgroup$cg/memory.peak"
      fi
    done
  } >>/var/log/budget-state.log 2>&1
}
await_browser(){
  local ack
  browser_pending=0
  IFS= read -r -t 160 ack <&"$browser_control" && [[ $ack == BROWSER_PASSED ]]
}
finish(){
  local status=$?
  trap - EXIT ERR
  set +e
  if (( status != 0 )); then
    echo "GUEST_FAILED status=$status line=$failure_line" >/dev/ttyS0
    snapshot
    journalctl --no-pager -b -u docker -u containerd >/var/log/budget-daemon.log
    if (( browser_pending )); then await_browser; fi
  fi
  sync
  systemctl --no-block poweroff
  exit "$status"
}
trap 'failure_line=$LINENO' ERR
trap finish EXIT
test "$(wc -l </proc/swaps)" -eq 1
ip link set lo up
getent ahostsv4 localhost | awk '$1=="127.0.0.1"{ok=1} END{exit !ok}'
# Keep the UART open while the workload runs so early browser ACKs stay buffered.
exec {browser_control}<>/dev/ttyS1
stty raw -echo <&"$browser_control"
dev=$(ls /sys/class/net | grep -Ev '^(lo|docker0|br-|veth)' | head -1)
ip link set "$dev" up
ip addr replace 10.0.2.15/24 dev "$dev"
sample(){
  while :; do awk '/MemAvailable:/{print $2}' /proc/meminfo >>/var/log/budget-available-kib; sleep 1; done
}
load_start=$(date +%s)
docker load -i /opt/images.tar.gz >/dev/null
load_s=$(( $(date +%s) - load_start ))
if [[ -f /opt/image-manifest.json ]]; then
  docker save communityplatform-db:pg16-demo communityplatform-api:portfolio-v0.1.0 communityplatform-web:portfolio-v0.1.0 |
    python3 ops/distribution/image_identity.py /opt/image-manifest.json
fi
bash ops/lowcost/demo init localhost
sed -i 's/DEMO_BIND=127.0.0.1/DEMO_BIND=0.0.0.0/;s/DEMO_PORT=18544/DEMO_PORT=443/' .lowcost/stack.env
bash ops/lowcost/install-cert.sh /opt/test-tls/cert.pem /opt/test-tls/key.pem
start=$(date +%s)
sample & sampler=$!
bash ops/lowcost/demo start
cold_s=$(( $(date +%s) - start ))
curl --noproxy '*' --cacert /opt/test-tls/cert.pem -4fsS --max-time 6 https://localhost/api/site | python3 -c 'import json,sys; assert json.load(sys.stdin)=={"demo":True}'
gateway=$(python3 ops/lowcost/http-redirect.py)
bash ops/lowcost/demo web-recreate
curl --noproxy '*' -fsS --retry 8 --retry-connrefused --max-time 5 --cacert /opt/test-tls/cert.pem https://localhost/api/site >/dev/null
python3 ops/lowcost/ci/test_redirect_live.py "$gateway"
snapshot
browser_pending=1
echo BROWSER_READY >/dev/ttyS0
python3 ops/lowcost/ci/probe.py
await_browser
test "$("${c[@]}" ps --status running --services | sort | xargs)" = "api db web"
for service in api db web; do
  id=$("${c[@]}" ps -q "$service")
  test "$(docker inspect -f '{{.RestartCount}} {{.State.OOMKilled}}' "$id")" = "0 false"
  pid=$(docker inspect -f '{{.State.Pid}}' "$id")
  cg=$(sed -n 's/^0:://p' "/proc/$pid/cgroup")
  cat "/sys/fs/cgroup$cg/memory.peak" >"/tmp/peak-$service"
done
sql(){ "${c[@]}" exec -T db psql -XqAt -v ON_ERROR_STOP=1 -U postgres -d "$1" -c "$2" </dev/null; }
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
snapshot
systemctl restart docker
for i in {1..100}; do
  if curl --noproxy '*' -4fsS --max-time 6 --cacert /opt/test-tls/cert.pem https://localhost/api/discussions -o /tmp/posts.json && python3 -c 'import json;assert len(json.load(open("/tmp/posts.json")))==8'; then break; fi
  sleep 2
done
curl --noproxy '*' -4fsS --max-time 6 --cacert /opt/test-tls/cert.pem https://localhost/api/discussions | python3 -c 'import json,sys;assert len(json.load(sys.stdin))==8'
fingerprint portfolio_demo >/tmp/restarted.rows
cmp /tmp/live.rows /tmp/restarted.rows
test "$(curl --noproxy '*' -sS -o /dev/null -w '%{http_code} %{redirect_url}' http://localhost/api/site)" = "308 https://localhost/api/site"
if [[ -f /opt/controlled-budget-test ]]; then source ops/controlled/ci/guest.sh; fi
kill "$sampler"; wait "$sampler" || true
test "$(awk '$1=="oom_kill"{print $2}' /proc/vmstat)" = 0
export budget load_s cold_s
python3 - <<'PY' >/dev/ttyS0
import json,os,pathlib,platform
p=pathlib.Path
print("BUDGET_RESULT "+json.dumps(dict(budget_mib=int(os.environ['budget']),vcpus=os.cpu_count(),kernel=platform.release(),
 mem_total_mib=int(p('/proc/meminfo').read_text().splitlines()[0].split()[1])//1024,swap_mib=0,
 min_available_mib=min(map(int,p('/var/log/budget-available-kib').read_text().split()))//1024,load_seconds=int(os.environ['load_s']),
 startup_seconds=int(os.environ['cold_s']),container_peak_mib={s:round(int(p('/tmp/peak-'+s).read_text())/1048576,1) for s in ('api','db','web')},
 http=json.loads(p('/tmp/requests.json').read_text()),oom_kills=0,restored_tables=len(p('/tmp/live.rows').read_text().splitlines()),daemon_restart=True)))
PY
exit 0
