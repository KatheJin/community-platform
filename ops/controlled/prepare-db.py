"""Prepare the isolated migration login and restricted web login in the project database."""
import base64
import fcntl
import hashlib
import hmac
import os
from pathlib import Path
import re
import secrets
import subprocess
import tempfile

ENV = Path(".lowcost/stack.env")
COMPOSE = ["docker", "compose", "-p", "communityplatform-lowcost", "--env-file", str(ENV),
           "-f", "compose.lowcost.yaml"]


def runtime_password():
    data = ENV.read_text()
    matches = re.findall(r"^FORUM_RUNTIME_PASSWORD=(.*)$", data, re.MULTILINE)
    if matches:
        if len(matches) != 1 or not re.fullmatch("[a-f0-9]{64}", matches[0]):
            raise SystemExit("Invalid saved runtime credential")
        return matches[0]
    password = secrets.token_hex(32)
    with tempfile.NamedTemporaryFile(mode="w", dir=ENV.parent, delete=False) as saved:
        saved.write(data.rstrip("\n") + "\nFORUM_RUNTIME_PASSWORD=" + password + "\n")
        saved.flush()
        os.fsync(saved.fileno())
    os.replace(saved.name, ENV)
    return password


def scram_verifier(password):
    salt = secrets.token_bytes(16)
    iterations = 32768
    salted = hashlib.pbkdf2_hmac("sha256", password.encode("ascii"), salt, iterations)
    client = hmac.digest(salted, b"Client Key", "sha256")
    server = hmac.digest(salted, b"Server Key", "sha256")
    enc = lambda data: base64.b64encode(data).decode("ascii")
    return f"SCRAM-SHA-256${iterations}:{enc(salt)}${enc(hashlib.sha256(client).digest())}:{enc(server)}"


def main():
    os.umask(0o077)
    for key in ("FORUM_RUNTIME_PASSWORD", "APP_PASSWORD", "DB_ADMIN_PASSWORD"):
        os.environ.pop(key, None)
    if ENV.stat().st_mode & 0o077:
        raise SystemExit("Set .lowcost/stack.env permissions to 0600")
    with Path(".lowcost/prepare.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        # Serialize schema changes with web traffic and keep the one-shot JVM within the host budget.
        subprocess.run(COMPOSE + ["stop", "api"], check=True)
        password = runtime_password()
        subprocess.run(COMPOSE + ["up", "--no-build", "--pull", "never", "-d", "--wait", "db"], check=True)
        subprocess.run(COMPOSE + ["run", "--rm", "--no-deps", "-T", "api", "migrate-controlled"], check=True)
        verifier = scram_verifier(password)
        sql = "\\set verifier '" + verifier + "'\n" + Path("ops/controlled/runtime-grants.sql").read_text()
        subprocess.run(COMPOSE + ["exec", "-T", "db", "psql", "-Xq", "-v", "ON_ERROR_STOP=1",
                                  "-U", "postgres", "-d", "portfolio_demo"], input=sql, text=True, check=True)


if __name__ == "__main__":
    main()
