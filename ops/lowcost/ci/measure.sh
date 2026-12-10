#!/usr/bin/env bash
set -euo pipefail
[[ $GITHUB_ACTIONS == true && $RUNNER_ENVIRONMENT == github-hosted ]]
out="$RUNNER_TEMP/budget-results"
work=$(mktemp -d "$RUNNER_TEMP/demo-vm.XXXXXXXX")
mkdir -p "$out" "$work/fs"
distribution=${1:-$work/distribution}
if [[ $# == 0 ]]; then
  start=$(date +%s)
  bash ops/lowcost/build-images.sh "$distribution"
  echo "IMAGE_BUILD_EXPORT_SECONDS=$(( $(date +%s) - start ))" | tee "$out/build.txt"
fi
(cd "$distribution" && sha256sum -c SHA256SUMS)
cp "$distribution/images.txt" "$distribution/SHA256SUMS" "$out/"
docker build -q -t demo-vm-os -f ops/lowcost/ci/Guest.Dockerfile ops/lowcost/ci
container=$(docker create demo-vm-os)
docker export "$container" | sudo tar --numeric-owner -xf - -C "$work/fs"
docker rm "$container"
# Docker supplies /etc/hosts as a runtime mount. Install the VM's own file AFTER export.
printf '127.0.0.1 localhost\n::1 localhost ip6-localhost\n' | sudo tee "$work/fs/etc/hosts" >/dev/null
sudo mkdir -p "$work/fs/opt/forum" "$work/fs/opt/test-tls"
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=localhost \
  -addext subjectAltName=DNS:localhost,IP:127.0.0.1 -keyout "$work/key.pem" -out "$work/cert.pem" 2>/dev/null
sudo install -m 600 "$work/key.pem" "$work/fs/opt/test-tls/key.pem"
sudo install -m 644 "$work/cert.pem" "$work/fs/opt/test-tls/cert.pem"
export DEMO_TEST_SPKI
DEMO_TEST_SPKI=$(openssl x509 -in "$work/cert.pem" -pubkey -noout | openssl pkey -pubin -outform DER | openssl dgst -sha256 -binary | openssl base64 -A)
git archive HEAD | sudo tar -xf - -C "$work/fs/opt/forum"
if [[ ${CONTROLLED_ACCEPTANCE:-0} == 1 ]]; then
  sudo touch "$work/fs/opt/controlled-budget-test"
  openssl rand -hex 24 >"$work/browser-password"
  chmod 600 "$work/browser-password"
  sudo install -m 600 "$work/browser-password" "$work/fs/opt/test-tls/browser-password"
  export CONTROLLED_BROWSER_PASSWORD_FILE="$work/browser-password"
fi
if [[ -f "$distribution/image-manifest.json" ]]; then
  sudo cp "$distribution/image-manifest.json" "$work/fs/opt/image-manifest.json"
fi
sudo cp "$distribution/images.tar.gz" "$work/fs/opt/images.tar.gz"
sudo cp -L "$work"/fs/boot/vmlinuz-* "$work/kernel"
sudo cp -L "$work"/fs/boot/initrd.img-* "$work/initrd"
truncate -s 8G "$work/base.raw"
sudo mkfs.ext4 -q -F -d "$work/fs" "$work/base.raw"
accel=tcg
cpu=max
if [[ -c /dev/kvm ]]; then accel=kvm; cpu=host; fi
printf 'source=%s\nacceleration=%s\nguest_vcpu=1\n' "$GITHUB_SHA" "$accel" | tee "$out/environment.txt"
failed=0
for mib in 1024 2048; do
  disk="$work/$mib.raw"
  # Independent ext4 copy, readable post-mortem even when QEMU times out.
  cp --sparse=always --reflink=auto "$work/base.raw" "$disk"
  control="$work/browser-$mib"
  mkfifo "$control.in" "$control.out"
  exec {ack}<>"$control.in" {unused}<>"$control.out"
  log="$work/$mib.log"
  touch "$log"
  sudo timeout 12m qemu-system-x86_64 -nodefaults -no-reboot -display none -serial "file:$log" -serial "pipe:$control" \
    -accel "$accel" -cpu "$cpu" -m "$mib" -smp 1 -kernel "$work/kernel" -initrd "$work/initrd" \
    -append "root=/dev/vda rw rootwait console=ttyS0 panic=5 demo_mib=$mib" \
    -device virtio-rng-pci -drive "file=$disk,if=virtio,format=raw" \
    -nic user,model=virtio-net-pci,restrict=on,hostfwd=tcp:127.0.0.1:19443-10.0.2.15:443 &
  vm=$!
  for i in {1..210}; do
    grep -Eq 'BROWSER_READY|GUEST_FAILED' "$log" && break
    kill -0 "$vm" 2>/dev/null || break
    sleep 2
  done
  browser=not-started
  browser_log="$work/$mib-browser.log"
  if grep -q 'BROWSER_READY' "$log"; then
    browser=failed
    if (
      set -o pipefail
      curl --ipv4 --noproxy '*' --cacert "$work/cert.pem" --retry 8 --retry-connrefused \
        --retry-max-time 24 --max-time 4 -fsS https://127.0.0.1:19443/api/site |
        python3 -c 'import json,sys; assert json.load(sys.stdin)=={"demo":True}' &&
      timeout 75s node frontend/scripts/lowcost-review.mjs
    ) >"$browser_log" 2>&1; then browser=passed; fi
    printf 'BROWSER_%s\n' "${browser^^}" >&"$ack"
  fi
  if [[ ${CONTROLLED_ACCEPTANCE:-0} == 1 && $browser == passed ]]; then
    browser=not-started
    for tick in {1..180}; do
      grep -Eq 'CONTROLLED_BROWSER_READY|GUEST_FAILED' "$log" && break
      kill -0 "$vm" 2>/dev/null || break
      sleep 2
    done
    if grep -q 'CONTROLLED_BROWSER_READY' "$log"; then
      browser=failed
      if timeout 75s node frontend/scripts/controlled-review.mjs >>"$browser_log" 2>&1; then browser=passed; fi
      printf 'BROWSER_%s\n' "${browser^^}" >&"$ack"
    fi
  fi
  vmstatus=0
  wait "$vm" || vmstatus=$?
  if [[ $vmstatus == 0 && $browser == passed ]] && grep -q '^BUDGET_RESULT ' "$log"; then
    if [[ ${CONTROLLED_ACCEPTANCE:-0} == 1 ]]; then
      grep -q '^CONTROLLED_RESULT ' "$log" || exit 1
      sed -n 's/^CONTROLLED_RESULT //p' "$log" | tr -d '\r' | tee "$out/$mib-controlled.json"
    fi
    sed -n 's/^BUDGET_RESULT //p' "$log" | tr -d '\r' | tee "$out/$mib.json"
  else
    echo "Guest $mib MiB incomplete: browser=$browser vm_exit=$vmstatus" | tee "$out/$mib-failure.txt"
    diag="$out/$mib-diagnostics"
    mkdir -p "$diag"
    if [[ -f $browser_log ]]; then
      cp "$browser_log" "$diag/browser.log"
      grep -E ' HTTP (429|5[0-9]{2})$|lowcost-review\.mjs:[0-9]+' "$browser_log" | tail -12 || true
    fi
    python3 ops/lowcost/ci/evidence.py "$disk" "$log" "$diag" || echo "Post-mortem collection incomplete" | tee "$diag/collector-status.txt"
    grep -aE 'GUEST_FAILED|oom_kill|Out of memory|AssertionError|ERROR:|HTTPError|URLError|ERR_CONNECTION' "$diag/serial.log" 2>/dev/null | tail -12 || true
    failed=1
  fi
  exec {ack}>&- {unused}>&-
  rm -f -- "$disk"
done
python3 - "$out" <<'PY' >> "$GITHUB_STEP_SUMMARY"
import json, pathlib, sys
out = pathlib.Path(sys.argv[1])
print("### Whole-guest memory rehearsal")
print("| Budget | Cold start | Lowest available | API / DB / web peaks | Four-client requests / p95 | Restore |")
print("| --- | --- | --- | --- | --- | --- |")
for mib in (1024, 2048):
    case = out / f"{mib}.json"
    if not case.is_file():
        print(f"| {mib} MiB | Incomplete | — | — | — | — |")
        continue
    result = json.loads(case.read_text())
    peak = result["container_peak_mib"]
    http = result["http"]["4"]
    print(f"| {mib} MiB | {result['startup_seconds']} s | {result['min_available_mib']} MiB | "
          f"{peak['api']} / {peak['db']} / {peak['web']} MiB | "
          f"{http['requests']} / {http['p95_ms']} ms | {result['restored_tables']} tables |")
PY
exit "$failed"
