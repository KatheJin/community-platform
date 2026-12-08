"""Back up the dedicated beta Compose database or restore into a new verification database."""
import argparse
import os
from pathlib import Path
import subprocess
import tempfile
import uuid

ROOT = Path(__file__).resolve().parents[1]
LIVE = "communityplatform_search"
COMPOSE = ["docker", "compose", "-p", "communityplatform-search", "-f", str(ROOT / "compose.beta.yaml")]
DB = [*COMPOSE, "exec", "-T", "db"]

def backup(path):
    # Publish a complete dump without overwriting an existing backup.
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        temp = Path(stream.name)
    try:
        with temp.open("wb") as output:
            subprocess.run([*DB, "pg_dump", "-U", "postgres", "-Fc", LIVE], stdout=output, check=True)
        os.link(temp, path)
    finally:
        temp.unlink(missing_ok=True)

def restore(path):
    target = "beta_verify_" + uuid.uuid4().hex[:16]
    subprocess.run([*DB, "createdb", "-U", "postgres", "-O", "forum_app", target], check=True)
    with path.open("rb") as source:
        subprocess.run([*DB, "pg_restore", "-U", "postgres", "--exit-on-error", "--single-transaction", "-d", target],
                       stdin=source, check=True)
    return target

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=["backup", "restore"])
    parser.add_argument("archive", type=Path)
    args = parser.parse_args()
    result = (backup if args.operation == "backup" else restore)(args.archive)

    if result:
        print(result)
