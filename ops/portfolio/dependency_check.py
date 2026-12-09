"""Query OSV using public Maven/PyPI package coordinates only. Save advisory IDs, never environment or source text."""
import json
import pathlib
import re
import sys
import urllib.request
from urllib.error import URLError
from pathlib import Path
root=Path(__file__).resolve().parents[2]
packages=[]
for line in Path(sys.argv[1]).read_text().splitlines():
    m=re.search(r'\s([\w.-]+):([\w.-]+):jar:([^:\s]+):(compile|runtime)\b',line)
    if m:packages.append(("Maven",m[1]+":"+m[2],m[3]))
if not packages:raise RuntimeError("Maven dependency resolution empty")
for file in ("requirements.txt","runtime-constraints.txt"):
    for line in (root/"embedding"/file).read_text().splitlines():
        if "==" in line:
            name,version=line.strip().split("==");packages.append(("PyPI",name,version))
packages=sorted(set(packages))
body={"queries":[{"package":{"ecosystem":eco,"name":name},"version":ver} for eco,name,ver in packages]}
req=urllib.request.Request("https://api.osv.dev/v1/querybatch",data=json.dumps(body).encode(),headers={"Content-Type":"application/json"})
try:
    with urllib.request.urlopen(req,timeout=35) as response:results=json.load(response)["results"]
    if len(results)!=len(packages):raise RuntimeError("Incomplete advisory response")
    issues={k[0]+"/"+k[1]+"@"+k[2]:[v["id"] for v in r["vulns"]] for k,r in zip(packages,results) if r.get("vulns")}
    print("OSV_REVIEW",json.dumps({"checked":len(packages),"findings":issues}))
except (URLError,TimeoutError) as e:
    print("OSV_REVIEW",json.dumps({"checked":0,"unverified":len(packages),"reason":type(e).__name__}))
