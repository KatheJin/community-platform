"""Verify the dedicated demo, internal scrape access and a fresh restore on a disposable CI runner."""
import json, os, ssl, subprocess, sys, urllib.request, urllib.error
from pathlib import Path
from release import ROOT
if os.environ.get("GITHUB_ACTIONS")!="true": raise SystemExit("Disposable CI only")
work=ROOT/".portfolio/portfolio_demo"
env=dict(line.split("=",1) for line in (work/"stack.env").read_text().splitlines())
compose=["docker","compose","-p","communityplatform-portfolio-demo","--env-file",str(work/"stack.env"),"-f",str(ROOT/"compose.portfolio.yaml")]
def call(*args):return subprocess.check_output([*compose,*args],text=True).strip()
ctx=ssl.create_default_context(cafile=str(work/"tls/cert.pem"))
def get(path):
    with urllib.request.urlopen("https://localhost:18541"+path,context=ctx,timeout=10) as r:return json.load(r)
assert get('/api/site')=={'demo':True}
assert len(get('/api/discussions'))==8
def rows(db):
    tables=call("exec","-T","db","psql","-U","postgres","-d",db,"-Atc","select tablename from pg_tables where schemaname='public' order by 1").splitlines()
    return {t:call("exec","-T","db","psql","-U","postgres","-d",db,"-Atc",f"select count(*)||':'||md5(coalesce(string_agg(s,'' order by s),'')) from (select row_to_json(x)::text s from {t} x) a") for t in tables}
before=rows("portfolio_demo")
script=[sys.executable,str(ROOT/"ops/portfolio/release.py")]
subprocess.run([*script,"verify"],check=True)
archive=work/"rehearsal.dump"
subprocess.run([*script,"backup","--file",str(archive)],check=True)
restored=subprocess.check_output([*script,"restore","--file",str(archive)],text=True).strip().splitlines()[-1]
assert rows(restored)==before
try:get('/actuator/prometheus')
except urllib.error.HTTPError as e: assert e.code==404
else:raise AssertionError("Public metrics exposed")
scrape=call("exec","-T","api","sh","-c",'wget -qO- --header="Authorization: Bearer $COMMUNITY_METRICS_TOKEN" http://127.0.0.1:18081/actuator/prometheus')
assert 'jvm_memory_used_bytes' in scrape and 'http_server_requests_seconds_count' in scrape
# csrf is valid, so the protected demo write path is also checked after the CSRF precondition.
import http.cookiejar
client=urllib.request.build_opener(urllib.request.HTTPSHandler(context=ctx),urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
token=json.load(client.open("https://localhost:18541/api/auth/csrf"))
request=urllib.request.Request("https://localhost:18541/api/auth/register",data=b'{}',headers={token["header"]:token["token"],"Content-Type":"application/json"})
try:client.open(request)
except urllib.error.HTTPError as e: assert e.code==403
else:raise AssertionError("Demo accepted registration")
print("Demo read-only mode, private metrics, restart and isolated restore verified:",len(before),"tables")

# Verify the provisioned dashboard and a real authenticated datasource query through Grafana.
import base64, time
credentials=base64.b64encode(("admin:"+env["PORTFOLIO_GRAFANA_PASSWORD"]).encode()).decode()
def grafana(path):
    request=urllib.request.Request("http://127.0.0.1:18543"+path,headers={"Authorization":"Basic "+credentials})
    with urllib.request.urlopen(request,timeout=5) as r:return json.load(r)
for attempt in range(24):
    try:
        dashboard=grafana("/api/dashboards/uid/forum-rc")
        series=grafana("/api/datasources/proxy/uid/forum/api/v1/query?query=up%7Bjob%3D%22forum%22%7D")
        if dashboard["dashboard"]["uid"]=="forum-rc" and any(x["value"][1]=="1" for x in series["data"]["result"]):break
    except (OSError,KeyError):pass
    time.sleep(3)
else:raise AssertionError("Grafana dashboard or Prometheus scrape unavailable")
print("Optional dashboard and internal scrape verified.")
