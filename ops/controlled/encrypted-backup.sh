#!/usr/bin/env bash
# Create a consistent PostgreSQL dump and a separate encrypted configuration archive.
set -euo pipefail
umask 077
dest=$(realpath -e "${1:?supply an existing private backup directory}")
recipients=$(realpath -e "${2:?supply the recovery workstation public recipient file}")
[[ -d "$dest" ]] && grep -Eq '^age1[0-9a-z]+$' "$recipients"
cd "$(dirname "$0")/../.."
stage=$(mktemp -d "$dest/.incomplete-XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
dc=(docker compose -p communityplatform-lowcost --env-file .lowcost/stack.env -f compose.lowcost.yaml)
"${dc[@]}" exec -T db pg_dump -U postgres -Fc portfolio_demo |
    age -R "$recipients" -o "$stage/database.dump.age"
files=(.lowcost/domain .lowcost/stack.env .lowcost/nginx.conf .lowcost/tls/current/cert.pem .lowcost/tls/current/key.pem)
for file in .lowcost/nginx-http.conf .lowcost/controlled; do
    if [[ -f $file ]]; then files+=("$file"); fi
done
(
    flock -s 9
    tar --dereference -cf - -- "${files[@]}" | age -R "$recipients" -o "$stage/config.tar.age"
) 9<.lowcost/tls/.rotation.lock
(cd "$stage" && sha256sum database.dump.age config.tar.age >SHA256SUMS && sha256sum --quiet -c SHA256SUMS)
final="$dest/forum-$(date -u +%Y%m%dT%H%M%SZ)-${stage##*-}"
mv -T --no-clobber "$stage" "$final"
[[ ! -e $stage ]]
trap - EXIT
sha256sum "$final/SHA256SUMS"
