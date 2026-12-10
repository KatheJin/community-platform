#!/usr/bin/env bash
# Usage: bash ops/lowcost/install-cert.sh /path/to/fullchain.pem /path/to/privkey.pem
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
domain=$(cat .lowcost/domain)
openssl x509 -in "$1" -noout -checkend 0 >/dev/null
if ! openssl x509 -in "$1" -noout -checkhost "$domain" | grep -Fq 'does match certificate'; then
    echo "Certificate does not cover configured hostname" >&2; exit 1
fi
dir=.lowcost/tls
exec 9>"$dir/.rotation.lock"
flock 9
revision=$(mktemp -d "$dir/pair.XXXXXXXX")
openssl x509 -in "$1" -pubkey -noout >"$revision/cert.pub"
openssl pkey -in "$2" -pubout >"$revision/key.pub"
cmp -s "$revision/cert.pub" "$revision/key.pub" || { echo "TLS key mismatch" >&2; exit 1; }
install -m 644 "$1" "$revision/cert.pem"
install -m 600 "$2" "$revision/key.pem"
previous=$(readlink "$dir/current" || true)
switch_to(){ ln -s "$1" "$revision/next"; mv -Tf "$revision/next" "$dir/current"; }
switch_to "$(basename "$revision")"
c=(docker compose -p communityplatform-lowcost --env-file .lowcost/stack.env -f compose.lowcost.yaml)
running=$("${c[@]}" ps --status running -q web)
if [[ -n "$running" ]] && ! bash ops/lowcost/demo reload-tls; then
    if [[ -n "$previous" ]]; then switch_to "$previous"; bash ops/lowcost/demo reload-tls; fi
    exit 1
fi
