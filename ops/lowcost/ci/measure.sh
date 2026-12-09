#!/usr/bin/env bash
set -euo pipefail
[[ $GITHUB_ACTIONS == true && $RUNNER_ENVIRONMENT == github-hosted ]]
out="$RUNNER_TEMP/budget-results"
work=$(mktemp -d "$RUNNER_TEMP/demo-vm.XXXXXXXX")
mkdir -p "$out" "$work/fs"
base=$(pwd)
db=pgvector/pgvector:0.8.1-pg16
api=communityplatform-api:portfolio-v0.1.0
web=communityplatform-web:portfolio-v0.1.0
start=$(date +%s)
# Build release images outside both memory budgets.
docker build -q -t "$api" backend
docker build -q -t "$web" frontend
docker pull "$db"
echo "IMAGE_BUILD_SECONDS=$(( $(date +%s) - start ))"
docker image inspect -f '{{.RepoTags}} {{.Id}} {{.Size}}' "$db" "$api" "$web" | tee "$out/images.txt"
docker build -q -t demo-vm-os -f ops/lowcost/ci/Guest.Dockerfile ops/lowcost/ci
container=$(docker create demo-vm-os)
docker export "$container" | sudo tar --numeric-owner -xf - -C "$work/fs"
docker rm "$container"
sudo mkdir -p "$work/fs/opt/forum"
git archive HEAD | sudo tar -xf - -C "$work/fs/opt/forum"
docker save "$db" "$api" "$web" | gzip -1 | sudo tee "$work/fs/opt/images.tar.gz" >/dev/null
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
  disk="$work/$mib.qcow2"
  qemu-img create -q -f qcow2 -F raw -b "$work/base.raw" "$disk"
  log="$work/$mib.log"
  touch "$log"
  sudo timeout 12m qemu-system-x86_64 -nodefaults -no-reboot -display none -serial "file:$log" \
    -accel "$accel" -cpu "$cpu" -m "$mib" -smp 1 -kernel "$work/kernel" -initrd "$work/initrd" \
    -append "root=/dev/vda rw rootwait console=ttyS0 panic=5 demo_mib=$mib" \
    -drive "file=$disk,if=virtio,format=qcow2" \
    -nic user,model=virtio-net-pci,restrict=on,hostfwd=tcp:127.0.0.1:19443-:443 &
  vm=$!
  for i in {1..210}; do
    grep -q 'BROWSER_READY' "$log" && break
    kill -0 "$vm" 2>/dev/null || break
    sleep 2
  done
  browser=failed
  if grep -q 'BROWSER_READY' "$log" && timeout 75s node frontend/scripts/lowcost-review.mjs; then browser=passed; fi
  vmstatus=0
  wait "$vm" || vmstatus=$?
  if [[ $vmstatus == 0 && $browser == passed ]] && grep -q '^BUDGET_RESULT ' "$log"; then
    sed -n 's/^BUDGET_RESULT //p' "$log" | tr -d '\r' | tee "$out/$mib.json"
  else
    echo "Guest $mib MiB incomplete: browser=$browser vm_exit=$vmstatus" | tee "$out/$mib-failure.txt"
    tail -70 "$log"
    failed=1
  fi
done
exit "$failed"
