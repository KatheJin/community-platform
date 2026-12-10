#!/usr/bin/env bash
# Run on an offline recovery/test machine. Never apply configuration to a live directory.
set -euo pipefail
umask 077
archive=$(realpath -e "${1:?supply the copied archive directory}")
identity=$(realpath -e "${2:?supply the off-host identity file}")
expected=${3:?supply the independently recorded SHA256SUMS digest}
output=${4:?supply a NEW protected recovery directory}
[[ $expected =~ ^[a-f0-9]{64}$ ]]
(
  cd "$archive"
  printf '%s  SHA256SUMS\n' "$expected" | sha256sum --status -c -
  sha256sum --quiet -c SHA256SUMS
)
mkdir -m 700 -- "$output"
# Both streams are fully authenticated before either is passed to restore tools.
age -d -i "$identity" -o "$output/database.dump" "$archive/database.dump.age"
age -d -i "$identity" -o "$output/config.tar" "$archive/config.tar.age"
python3 - "$output" <<'PY'
import pathlib, shutil, sys, tarfile
out = pathlib.Path(sys.argv[1])
required = {".lowcost/domain",".lowcost/stack.env",".lowcost/nginx.conf",
            ".lowcost/tls/current/cert.pem",".lowcost/tls/current/key.pem"}
allowed = required | {".lowcost/nginx-http.conf",".lowcost/controlled"}
with tarfile.open(out / "config.tar") as tar:
    members = tar.getmembers()
    names = {f.name for f in members}
    if len(names) != len(members) or not required <= names <= allowed or not all(f.isfile() for f in members):
        raise SystemExit("Unexpected configuration archive contents")
    for entry in members:
        target = out / entry.name
        target.parent.mkdir(exist_ok=True, parents=True)
        with target.open("xb") as dst, tar.extractfile(entry) as src:
            shutil.copyfileobj(src, dst)
tls = out / ".lowcost/tls"
(tls / "current").rename(tls / "pair.recovered")
(tls / "current").symlink_to("pair.recovered", target_is_directory=True)
(tls / ".rotation.lock").touch(mode=0o600, exist_ok=False)
(out / "config.tar").unlink()
(out / "RECOVERED").touch(exist_ok=False)
PY
echo "Authenticated dump and configuration recovered into the new private directory."
