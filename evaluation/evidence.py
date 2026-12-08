"""Pack the reproducible, synthetic experiment outputs for durable review."""
import base64
import gzip
import hashlib
import json
import os
from pathlib import Path

def main():
    if os.environ.get("SEARCH_EXPERIMENT") != "1":
        raise SystemExit("Expected isolated experiment")
    directory = Path(".search-results")
    names = ("documents", "qrels", "rankings", "groups", "failures", "ir", "scale", "restore", "real-scale")
    data = {name: json.loads((directory/(name+".json")).read_text(encoding="utf8")) for name in names}
    # Do not capture application logs, database exports, environment or arbitrary files.
    archive = gzip.compress(json.dumps(data,ensure_ascii=False,separators=(",",":")).encode(),mtime=0)
    (directory/"experiment.json.gz").write_bytes(archive)
    print("IR_ARCHIVE_SHA256",hashlib.sha256(archive).hexdigest())
    if os.environ.get("GITHUB_ACTIONS")!="true":
        return
    encoded = base64.b64encode(archive).decode("ascii")
    for start in range(0,len(encoded),2048):
        print("IR_ARCHIVE_PART",start,encoded[start:start+2048])

if __name__=="__main__":
    main()
