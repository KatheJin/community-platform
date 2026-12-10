"""Read only diagnostic files from a stopped rehearsal disk using debugfs."""
import json
import re
import subprocess
import sys
from pathlib import Path


def debugfs(disk, command):
    return subprocess.run(["debugfs", "-R", command, str(disk)], stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, check=True).stdout


def collect(disk, serial, dest):
    dest.mkdir(exist_ok=True)
    settings = debugfs(disk, "cat /opt/forum/.lowcost/stack.env").decode(errors="replace")
    secrets = [s.partition("=")[2] for s in settings.splitlines()
               if s.startswith(("APP_PASSWORD=", "DB_ADMIN_PASSWORD=", "FORUM_RUNTIME_PASSWORD=")) and s.partition("=")[2]]

    def save(name, data):
        value = data.decode(errors="replace")
        for secret in secrets:
            value = value.replace(secret, "[redacted]")
        value = re.sub(r"(?i)(generated security password:\s*)[^\s\\\"]+", r"\1[redacted]", value)
        (dest / name).write_text(value, encoding="utf-8")

    save("serial.log", serial.read_bytes())
    for filename in ("budget-state.log", "budget-available-kib", "budget-daemon.log"):
        data = debugfs(disk, "cat /var/log/" + filename)
        if data:
            save(filename, data)

    root = "/var/lib/docker/containers/"
    ids = re.findall(rb"/([0-9a-f]{64})/", debugfs(disk, "ls -p " + root))
    seen = []
    for raw_id in ids:
        cid = raw_id.decode()
        directory = root + cid + "/"
        # Read metadata in memory. Export only state fields, never Config.Env.
        config = debugfs(disk, "cat " + directory + "config.v2.json")
        if not config:
            continue
        cfg = json.loads(config)
        service = cfg.get("Config", {}).get("Labels", {}).get("com.docker.compose.service")
        if service not in ("api", "db", "web"):
            continue
        state = cfg.get("State", {})
        seen.append({"service": service, "id": cid[:12], "restart_count": cfg.get("RestartCount"),
                     **{key: state.get(key) for key in ("Running", "OOMKilled", "ExitCode", "StartedAt", "FinishedAt")}})
        listing = debugfs(disk, "ls -p " + directory).decode()
        for entry in re.findall(re.escape(cid) + r"-json\.log(?:\.\d+)?(?=/)", listing):
            save(service + "-" + entry, debugfs(disk, "cat " + directory + entry))
    (dest / "last-container-state.json").write_text(json.dumps(seen, indent=2) + "\n")


if __name__ == "__main__":
    collect(*(Path(arg) for arg in sys.argv[1:]))
