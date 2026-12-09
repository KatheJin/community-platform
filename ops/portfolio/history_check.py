"""Inspect all reachable objects without printing credential material or author addresses."""
import collections
import json
import pathlib
import re
import subprocess

def git(*args):return subprocess.check_output(["git",*args])
paths={}
for line in git("rev-list","--objects","--all").decode().splitlines():
    oid,_,path=line.partition(" ")
    paths[oid]=path
patterns=[rb"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----",rb"gh[pousr]_[A-Za-z0-9]{32,}",rb"AKIA[A-Z0-9]{16}",rb"github_pat_[A-Za-z0-9_]{60,}"]
personal=set();findings=set();large=[];blobs=0
with subprocess.Popen(["git","cat-file","--batch"],stdin=subprocess.PIPE,stdout=subprocess.PIPE) as proc:
    for oid,path in paths.items():
        proc.stdin.write((oid+"\n").encode());proc.stdin.flush()
        _,kind,size=proc.stdout.readline().split();data=proc.stdout.read(int(size));proc.stdout.read(1)
        if kind!=b"blob":continue
        blobs+=1
        lower=path.lower()
        if len(data)>5_000_000:large.append(path)
        if any(re.search(p,data) for p in patterns) or lower.endswith((".onnx",".safetensors",".dump",".key",".pem",".log")) or pathlib.PurePosixPath(lower).name==".env":findings.add(path)
        if re.search(rb"(?i)[a-z]:[\\/]+users[\\/]+[^/\\\s]+",data):personal.add(path)
    proc.stdin.close()
emails=set(git("log","--all","--format=%ae%n%ce").decode().lower().splitlines())
personal_metadata=sum(1 for addr in emails if not addr.endswith(("@users.noreply.github.com","@noreply.github.com")) and addr not in ("","noreply@github.com"))
print(json.dumps({"distinct_non_noreply_author_or_committer_addresses":personal_metadata,"commits":int(git("rev-list","--all","--count")),"unique_blobs":blobs,"credential_or_artifact_paths":sorted(findings),
                  "over_5mb":sorted(set(large)),"personal_path_review":sorted(personal)},ensure_ascii=True))
if findings or large:raise SystemExit(1)
