#!/usr/bin/env bash
# Emergency freeze. Persist settings before starting the closed API; a failed start stays closed.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
test -f .lowcost/controlled
unset FORUM_READ_ONLY FORUM_REGISTRATION FORUM_WRITES FORUM_RUNTIME_PASSWORD APP_PASSWORD DB_ADMIN_PASSWORD
dc=(docker compose -p communityplatform-lowcost --env-file .lowcost/stack.env -f compose.lowcost.yaml -f compose.controlled.yaml)
"${dc[@]}" stop api
exec 9>.lowcost/prepare.lock
flock 9
python3 - <<'PY'
import os, pathlib, tempfile
p = pathlib.Path(".lowcost/stack.env")
gates = {"FORUM_READ_ONLY": "true", "FORUM_REGISTRATION": "false", "FORUM_WRITES": "false"}
lines = [line for line in p.read_text().splitlines() if line.partition("=")[0] not in gates]
with tempfile.NamedTemporaryFile("w", dir=p.parent, delete=False) as out:
    out.write("\n".join(lines + [f"{k}={v}" for k,v in gates.items()]) + "\n")
    out.flush()
    os.fsync(out.fileno())
os.replace(out.name, p)
PY
"${dc[@]}" up --no-build --pull never -d --no-deps --force-recreate --wait api
