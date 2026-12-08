"""Provision only pinned data files. The serving process never downloads artifacts."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys

LOCK = json.loads(Path(__file__).with_name("model.lock.json").read_text())

def provision(directory):
    directory.mkdir(parents=True, exist_ok=True)
    for remote, digest in LOCK["files"].items():
        dest = directory / Path(remote).name
        url = f"https://huggingface.co/{LOCK['repository']}/resolve/{LOCK['revision']}/{remote}"
        if not dest.is_file() or (digest and checksum(dest) != digest):
            partial = dest.with_suffix(".partial")
            subprocess.run(["curl","-fLsS","--retry","3","--max-time","360","-o",str(partial),url],check=True)
            if digest and checksum(partial) != digest:
                raise ValueError("Model artifact checksum mismatch")
            partial.replace(dest)
        print(dest.name, checksum(dest))

def checksum(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream,"sha256").hexdigest()

if __name__ == "__main__":
    provision(Path(sys.argv[1]))
