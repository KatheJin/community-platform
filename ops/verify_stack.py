"""Exercise the beta TLS stack, restore a new database and run the isolated query/lock benchmark."""
import hashlib
import http.cookiejar
import json
import os
from pathlib import Path
import re
import secrets
import ssl
import statistics
import subprocess
import time
import urllib.parse
import urllib.request

from backup import DB, LIVE, ROOT, backup, restore

OUT = ROOT / ".beta-evidence"
BASE = "https://localhost:" + str(int(os.environ.get("BETA_HTTPS_PORT", "18447")))

def sql(database, statement):
    return subprocess.run([*DB, "psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", database],
                          input=statement, text=True, encoding="utf-8", capture_output=True, check=True).stdout.strip()

def verify_https():
    jar = http.cookiejar.CookieJar()
    tls = ssl.create_default_context(cafile=str(ROOT / ".beta-tls/cert.pem"))
    client = urllib.request.build_opener(urllib.request.HTTPSHandler(context=tls), urllib.request.HTTPCookieProcessor(jar))
    def get(path):
        with client.open(BASE + path, timeout=15) as response:
            return json.load(response)
    def post(path, values, form=False):
        token = get("/api/auth/csrf")
        payload = urllib.parse.urlencode(values) if form else json.dumps(values)
        headers = {token["header"]: token["token"], "Content-Type": "application/x-www-form-urlencoded" if form else "application/json"}
        with client.open(urllib.request.Request(BASE+path, data=payload.encode(), headers=headers),timeout=15) as response:
            body = response.read()
            return json.loads(body) if body else None
    with client.open(BASE + "/discover",timeout=15) as response:
        assert b'id="root"' in response.read()
        assert "frame-ancestors 'none'" in response.headers["Content-Security-Policy"]
    assert get("/api/health") == {"status":"UP"}
    handle = "test_" + secrets.token_hex(6)
    password = secrets.token_urlsafe(24)
    post("/api/auth/register", {"handle":handle,"password":password})
    post("/api/auth/login", {"username":handle,"password":password}, True)
    assert get("/api/auth/me") == {"handle":handle}
    session = next(c for c in jar if c.name == "JSESSIONID")
    assert session.secure and session.has_nonstandard_attr("HttpOnly")
    cid = post("/api/communities", {"name":"Restore acceptance","restricted":True})["id"]
    board = post(f"/api/communities/{cid}/boards", {"name":"Archive","restricted":True})["id"]
    marker = post(f"/api/communities/{cid}/boards/{board}/posts", {"title":"Recovery marker","body":"Restored discussion"})["id"]
    if os.environ.get("SEARCH_INDEX_ENABLED") == "true":
        deadline = time.monotonic() + 100
        while time.monotonic() < deadline:
            result = post(f"/api/communities/{cid}/search", {"query":"Recovery marker","mode":"SEMANTIC","board":board,"page":0})
            if result["effectiveMode"] == "SEMANTIC" and any(row["id"] == marker for row in result["items"]):
                break
            time.sleep(1)
        else:
            raise AssertionError("TLS stack did not return the indexed test post using the containerized encoder")
    invited = "test_" + secrets.token_hex(6)
    post("/api/auth/register", {"handle":invited,"password":secrets.token_urlsafe(24)})
    post(f"/api/communities/{cid}/invitations", {"handle":invited})
    assert sql(LIVE,"select rolsuper or rolcreaterole or rolcreatedb from pg_roles where rolname='forum_app'") == "f"
    assert int(sql(LIVE,"select count(*) from notification where kind='INVITATION'")) > 0

def fingerprint(database):
    # Compare every public table including Flyway history without logging row contents.
    tables = sql(database, "select tablename from pg_tables where schemaname='public' order by tablename").splitlines()
    result = {}
    for table in tables:
        if not re.fullmatch(r"[a-z_]+", table):
            raise ValueError("Unexpected table identifier")
        result[table] = sql(database, f"select count(*)||':'||md5(coalesce(string_agg(s,'' order by s),'')) from (select row_to_json(t)::text s from {table} t) a")
    return result

def benchmark(database):
    if not re.fullmatch(r"beta_verify_[a-f0-9]{16}",database):
        raise ValueError("Benchmark requires a newly restored verification database")
    sql(database, (ROOT/"ops/benchmark.sql").read_text(encoding="utf-8"))
    report = {"posts":20000,"workers":4,"transactions_per_worker":50,"search":{},"locks":{}}
    for label, query in {"english":"observatory","chinese_full":"社区活动指南","chinese_part":"活动","japanese_full":"地域交流会","japanese_part":"交流"}.items():
        predicate = f"""from post t join board_access(-1,'bench_writer') b on b.id=t.board_id
            where t.community_id=-1 and not t.hidden and not t.deleted and t.search_document @@ websearch_to_tsquery('simple','{query}')"""
        matches = int(sql(database, "select count(*) " + predicate))
        plan = json.loads(sql(database, "explain(analyze,buffers,format json) select t.id,t.title " + predicate + " order by t.pinned desc,t.id desc limit 20"))
        (OUT/(label+"-plan.json")).write_text(json.dumps(plan,indent=2),encoding="utf-8")
        report["search"][label] = {"matches":matches,"execution_ms":plan[0]["Execution Time"],"gin":"post_search" in json.dumps(plan)}
    assert report["search"]["english"]["matches"] == 40
    assert report["search"]["chinese_full"]["matches"] == 40 and report["search"]["japanese_full"]["matches"] == 40
    # A newly bulk-loaded GIN index may have a pending list. Measure normal maintenance separately.
    sql(database,"vacuum (analyze) post;")
    maintained = json.loads(sql(database, """explain(analyze,buffers,format json)
        select t.id,t.title from post t join board_access(-1,'bench_writer') b on b.id=t.board_id
        where t.community_id=-1 and not t.hidden and not t.deleted
        and t.search_document @@ websearch_to_tsquery('simple','observatory') order by t.pinned desc,t.id desc limit 20"""))
    (OUT/"english-maintained-plan.json").write_text(json.dumps(maintained,indent=2),encoding="utf-8")
    report["after_vacuum"]={"execution_ms":maintained[0]["Execution Time"],"gin":"post_search" in json.dumps(maintained)}
    for n in (1,4):
        times = []
        script = f"""\\set tenant -1 - (:client_id % {n})
BEGIN;
SELECT id FROM community WHERE id=:tenant FOR UPDATE;
SELECT writable FROM board_access(:tenant,'bench_writer') WHERE id=:tenant;
INSERT INTO post(community_id,board_id,author,title,body) VALUES(:tenant,:tenant,'bench_writer','Benchmark write','Test body');
COMMIT;
"""
        subprocess.run([*DB,"sh","-c","cat > /tmp/beta-write.pgbench"],input=script,text=True,check=True)
        for _ in range(3):
            output = subprocess.run([*DB,"pgbench","-n","-U","postgres","-c","4","-j","4","-t","50",
                                     "-f","/tmp/beta-write.pgbench",database],text=True,capture_output=True,check=True).stdout
            assert re.search(r"transactions actually processed:\s*200/200",output),output
            times.append(float(re.search(r"latency average = ([\d.]+) ms",output)[1]))
        report["locks"][str(n)] = {"average_ms_per_run":times,"median_ms":statistics.median(times)}
    return report

def main():
    if os.environ.get("BETA_ACCEPTANCE") != "1":
        raise SystemExit("Set BETA_ACCEPTANCE=1 for an isolated beta acceptance stack.")
    OUT.mkdir(exist_ok=True)
    verify_https()
    before = fingerprint(LIVE)
    archive = OUT / ("verify-" + secrets.token_hex(4) + ".dump")
    backup(archive)
    database = restore(archive)
    assert fingerprint(database) == before, "Restored rows differ"
    report = benchmark(database)
    report["restore"] = {"tables_compared":len(before),"archive_bytes":archive.stat().st_size,
                         "archive_sha256":hashlib.sha256(archive.read_bytes()).hexdigest()}
    (OUT/"report.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    print(json.dumps(report))

if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as failure:
        # SQL and benchmark clients produce diagnostics on stderr; never print request data.
        if failure.stderr:
            print(failure.stderr)
        raise
