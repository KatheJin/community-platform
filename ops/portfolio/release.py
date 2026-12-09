"""Local and single-host portfolio stack. Run from any directory with Python 3.10+."""
import argparse
import ipaddress
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import uuid

ROOT=Path(__file__).resolve().parents[2]

def capture(*cmd):
    return subprocess.check_output(cmd,text=True,encoding="utf8").strip()

def allocated(project):
    nets=[]
    for network in capture("docker","network","ls","-q").split():
        info=json.loads(capture("docker","network","inspect","-f","{{json .IPAM.Config}}",network))
        owner=capture("docker","network","inspect","-f",'{{ index .Labels "com.docker.compose.project" }}',network)
        if owner==project: continue
        nets.extend(ipaddress.ip_network(r["Subnet"],strict=False) for r in info or [] if r.get("Subnet"))
    if os.name=="nt":
        routes=capture("powershell.exe","-NoProfile","-Command","(Get-NetRoute -AddressFamily IPv4 -ErrorAction Stop).DestinationPrefix").splitlines()
    else:
        routes=[r.get("dst","default") for r in json.loads(capture("ip","-j","-4","route","show","table","all"))]
    nets.extend(ipaddress.ip_network(r,strict=False) for r in routes if r not in ("default","0.0.0.0/0"))
    return [n for n in nets if n.version==4]

def configure(args,work,project,db):
    path=work/"stack.env"
    if path.exists():
        settings=dict(line.split("=",1) for line in path.read_text().splitlines() if line)
    else:
        if args.operation not in ("start","init"): raise SystemExit("Start this isolated stack first")
        if not 1<=args.port<=65535: raise ValueError("Invalid TLS port")
        with socket.socket() as sock: sock.bind(("127.0.0.1",args.port))
        nets=allocated(project)
        candidate=next((ipaddress.ip_network(f"10.{a}.{b}.0/24") for a in range(231,240) for b in range(32,240)
                        if not any(ipaddress.ip_network(f"10.{a}.{b}.0/24").overlaps(n) for n in nets)),None)
        if candidate is None: raise ValueError("No unused subnet found")
        settings=dict(PORTFOLIO_DB=db,PORTFOLIO_SUBNET=str(candidate),PORTFOLIO_PORT=str(args.port),
            COMMUNITY_DB_PASSWORD=secrets.token_hex(32),BETA_DB_ADMIN_PASSWORD=secrets.token_hex(32),
            PORTFOLIO_METRICS_TOKEN=secrets.token_hex(32),PORTFOLIO_GRAFANA_PASSWORD=secrets.token_hex(24),
            PORTFOLIO_READ_ONLY=str(not args.live).lower(),PORTFOLIO_BIND="127.0.0.1")
        work.mkdir(parents=True,exist_ok=True,mode=0o700)
        with path.open("x",encoding="utf8") as f: f.writelines(k+"="+v+"\n" for k,v in settings.items())
    if settings["PORTFOLIO_DB"]!=db or settings["PORTFOLIO_READ_ONLY"]!=str(not args.live).lower():
        raise ValueError("Unexpected stack identity")
    return settings

def main():
    os.umask(0o077)
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation",choices=["init","start","status","stop","backup","restore","verify"])
    parser.add_argument("--live",action="store_true",help="Separate writable installation; no sample content")
    parser.add_argument("--port",type=int,default=18541)
    parser.add_argument("--file",type=Path)
    parser.add_argument("--monitor",action="store_true")
    parser.add_argument("--semantic",action="store_true")
    a=parser.parse_args()
    db="portfolio_live" if a.live else "portfolio_demo"
    project="communityplatform-"+db.replace("_","-")
    work=ROOT/".portfolio"/db
    cfg=configure(a,work,project,db)
    if a.operation=="init":
        (work/"tls").mkdir(exist_ok=True)
        print(work/"stack.env")
        return
    env={**os.environ,**cfg,"SEARCH_INDEX_ENABLED":str(a.semantic).lower()}
    compose=["docker","compose","-p",project,"--env-file",str(work/"stack.env"),"-f",str(ROOT/"compose.portfolio.yaml")]
    if a.monitor: compose+=["--profile","monitor"]
    if a.semantic: compose+=["--profile","semantic"]
    def run(*args,**kwargs):
        return subprocess.run([*compose,*args],cwd=ROOT,env=env,check=True,**kwargs)
    def sql(query,database=db):
        return run("exec","-T","db","psql","-XqAt","-U","postgres","-d",database,"-v","ON_ERROR_STOP=1",
                   input=query.encode(),stdout=subprocess.PIPE).stdout.decode().strip()
    if a.operation=="start":
        network=project+"_default"
        existing=capture("docker","network","ls","--filter","name=^"+network+"$","-q")
        if not existing:
            chosen=ipaddress.ip_network(cfg["PORTFOLIO_SUBNET"])
            if any(chosen.overlaps(n) for n in allocated(project)): raise ValueError("Saved subnet is now occupied")
        tls=work/"tls";tls.mkdir(exist_ok=True)
        if not (tls/"cert.pem").exists() and not (tls/"key.pem").exists():
            cmd=["openssl","req","-x509","-newkey","rsa:2048","-nodes","-days","30","-subj","/CN=localhost","-addext","subjectAltName=DNS:localhost,IP:127.0.0.1"]
            if shutil.which("openssl"):
                subprocess.run([*cmd,"-keyout",str(tls/"key.pem"),"-out",str(tls/"cert.pem")],check=True)
            else:
                subprocess.run(["docker","run","--rm","--network","none","-v",str(tls)+":/tls","pgvector/pgvector:0.8.1-pg16",
                                *cmd,"-keyout","/tls/key.pem","-out","/tls/cert.pem"],check=True)
        token=work/"metrics-token"
        if a.monitor:
            if not token.exists() or token.read_text()!=cfg["PORTFOLIO_METRICS_TOKEN"]:
                staged=work/("metrics-"+uuid.uuid4().hex)
                staged.write_text(cfg["PORTFOLIO_METRICS_TOKEN"],encoding="ascii")
                staged.chmod(0o444)
                staged.replace(token)
        if a.semantic and not (ROOT/".search-model/model.onnx").is_file(): raise ValueError("Provision the pinned model before enabling its profile")
        run("up","--build","-d","--wait","--wait-timeout","180")
        if not a.live: sql((ROOT/"ops/portfolio/demo.sql").read_text(encoding="utf8"))
        print("https://localhost:"+cfg["PORTFOLIO_PORT"])
    elif a.operation=="status": run("ps")
    elif a.operation=="stop": run("--profile","*","stop")
    elif a.operation=="backup":
        if not a.file: raise ValueError("--file required")
        # Link exclusively after pg_dump exits successfully; an incomplete dump cannot replace a backup.
        import tempfile
        with tempfile.NamedTemporaryFile(dir=a.file.resolve().parent,delete=False) as f: tmp=Path(f.name)
        try:
            with tmp.open("wb") as f: run("exec","-T","db","pg_dump","-U","postgres","-Fc",db,stdout=f)
            os.link(tmp,a.file)
        finally: tmp.unlink(missing_ok=True)
    elif a.operation=="restore":
        if not a.file or not a.file.is_file(): raise ValueError("Existing --file required")
        dest="portfolio_verify_"+uuid.uuid4().hex[:16]
        run("exec","-T","db","createdb","-U","postgres","-O","forum_app",dest)
        with a.file.open("rb") as f: run("exec","-T","db","pg_restore","-U","postgres","--single-transaction","--exit-on-error","-d",dest,stdin=f)
        print(dest)
    else:
        if a.live: raise ValueError("Restart rehearsal is available only on the demo stack")
        def fingerprint():
            return sql("select md5(string_agg(row_to_json(p)::text,'' order by p.id)) from post p")
        before=fingerprint()
        if not before or int(sql("select count(*) from post"))<8: raise AssertionError("Demo fixtures missing")
        run("restart","db","api")
        run("up","-d","--wait","--wait-timeout","120")
        if fingerprint()!=before: raise AssertionError("Content changed across restart")
        print("Restart preserved the seeded discussion data.")

if __name__=="__main__": main()
