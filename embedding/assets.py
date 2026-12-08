"""Verify only the fixed local inference artifacts before deserializing either."""
import hashlib
import json
from pathlib import Path

LOCK = json.loads(Path(__file__).with_name("model.lock.json").read_text(encoding="utf8"))

def checksum(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream,"sha256").hexdigest()

def verify(directory):
    for remote,expected in LOCK["files"].items():
        if checksum(directory/Path(remote).name) != expected:
            raise ValueError("Local model artifact checksum mismatch")
