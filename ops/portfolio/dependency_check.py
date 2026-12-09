"""Query OSV using public Maven/PyPI package coordinates only. Save advisory IDs, never environment or source text."""
import json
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
# Read license declarations from resolved Maven POMs, including inherited licenses.
import xml.etree.ElementTree as ET
def pom_licenses(name,version,seen):
    if (name,version) in seen:return []
    seen.add((name,version))
    group,artifact=name.split(":")
    path=Path.home()/".m2/repository"/group.replace(".","/")/artifact/version/(artifact+"-"+version+".pom")
    if not path.exists():return []
    pom=ET.parse(path).getroot()
    found=[x.text.strip() for x in pom.findall("{*}licenses/{*}license/{*}name") if x.text]
    parent=pom.find("{*}parent")
    if found or parent is None:return found
    info=[parent.findtext("{*}"+k,"") for k in ("groupId","artifactId","version")]
    return pom_licenses(info[0]+":"+info[1],info[2],seen)
declarations={name+"@"+ver:pom_licenses(name,ver,set()) for eco,name,ver in packages if eco=="Maven"}
lock=json.loads((root/"frontend/package-lock.json").read_text())["packages"]
inventory={"maven":declarations,"npm":{k:v.get("license") for k,v in lock.items() if k},"model":json.loads((root/"embedding/model.lock.json").read_text())["license"]}
Path(sys.argv[1]).with_name("portfolio-licenses.json").write_text(json.dumps(inventory,indent=2))
print("LICENSE_REVIEW",json.dumps({"maven":len(declarations),"maven_missing":[k for k,v in declarations.items() if not v],"npm":len(inventory["npm"]),"npm_missing":sum(not v for v in inventory["npm"].values()),"model":inventory["model"]}))
body={"queries":[{"package":{"ecosystem":eco,"name":name},"version":ver} for eco,name,ver in packages]}
req=urllib.request.Request("https://api.osv.dev/v1/querybatch",data=json.dumps(body).encode(),headers={"Content-Type":"application/json"})
try:
    with urllib.request.urlopen(req,timeout=35) as response:results=json.load(response)["results"]
    if len(results)!=len(packages):raise RuntimeError("Incomplete advisory response")
    issues={k[0]+"/"+k[1]+"@"+k[2]:[v["id"] for v in r["vulns"]] for k,r in zip(packages,results) if r.get("vulns")}
    print("OSV_REVIEW",json.dumps({"checked":len(packages),"findings":issues}))
except (URLError,TimeoutError) as e:
    print("OSV_REVIEW",json.dumps({"checked":0,"unverified":len(packages),"reason":type(e).__name__}))
