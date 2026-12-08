"""Run every labelled query against the deployed Java endpoint and its live pgvector database."""
import collections
import http.cookiejar
import json
import math
import os
from pathlib import Path
import statistics
import time
import urllib.request
import psycopg
from corpus import dataset

OUT=Path(os.environ.get("SEARCH_RESULTS",".search-results"))
MODES=("FTS","KEYWORD","SEMANTIC","HYBRID")
def percentile(values,p):
    ordered=sorted(values)
    return round(ordered[max(0,math.ceil(len(ordered)*p)-1)],3)
def metrics(ranked,grades):
    if not grades:
        return {"false_hit":int(bool(ranked))}
    def dcg(gains):
        return sum((2**grade-1)/math.log2(i+2) for i,grade in enumerate(gains[:10]))
    rank=next((i+1 for i,x in enumerate(ranked[:10]) if x in grades),None)
    return dict(recall5=len(set(ranked[:5])&grades.keys())/len(grades),recall10=len(set(ranked[:10])&grades.keys())/len(grades),
                mrr10=1/rank if rank else 0,ndcg10=dcg([grades.get(x,0) for x in ranked])/dcg(sorted(grades.values(),reverse=True)))

class Client:
    def __init__(self):
        self.http=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        self.base="http://127.0.0.1:18081"
        self.csrf()
    def csrf(self):
        self.token=self.get("/api/auth/csrf")
    def get(self,path):
        with self.http.open(self.base+path,timeout=20) as response: return json.load(response)
    def post(self,path,data):
        req=urllib.request.Request(self.base+path,json.dumps(data).encode(),{"Content-Type":"application/json",self.token["header"]:self.token["token"]})
        with self.http.open(req,timeout=20) as response:
            payload=response.read()
            return json.loads(payload) if payload else None

def seed(conn,docs):
    # Must target a recently created CI/experiment database.
    with conn.transaction():
        conn.execute("insert into account(handle,password_hash) values('ir_fixture','disabled-test-only')")
        tenant=conn.execute("insert into community(name,private,owner_handle) values('IR evaluation',false,'ir_fixture') returning id").fetchone()[0]
        conn.execute("insert into membership values(%s,'ir_fixture','MEMBER')",(tenant,))
        board=conn.execute("insert into board(community_id,name,private) values(%s,'Corpus',false) returning id",(tenant,)).fetchone()[0]
        mapping={}
        for key,(title,body,_) in docs.items():
            pid=conn.execute("insert into post(community_id,board_id,author,title,body) values(%s,%s,'ir_fixture',%s,%s) returning id",
                             (tenant,board,title,body)).fetchone()[0]
            mapping[pid]=key
    return tenant,mapping

def main():
    if os.environ.get("SEARCH_EXPERIMENT")!="1": raise SystemExit("Use a dedicated experiment database.")
    OUT.mkdir(exist_ok=True)
    docs,queries=dataset()
    client=Client()
    rows=[]
    with psycopg.connect(os.environ["SEARCH_DSN"],autocommit=True) as conn:
        start=time.perf_counter()
        tenant,mapping=seed(conn,docs)
        deadline=time.monotonic()+240
        while True:
            ready=conn.execute("select count(*) from search_job where community_id=%s and state='ready'",(tenant,)).fetchone()[0]
            if ready==len(docs): break
            if time.monotonic()>deadline: raise RuntimeError(f"Only {ready}/{len(docs)} indexed")
            time.sleep(.25)
        index_seconds=round(time.perf_counter()-start,3)
        for q in queries:
            for mode in MODES:
                start=time.perf_counter()
                response=client.post(f"/api/communities/{tenant}/search",dict(query=q["text"],mode=mode,page=0))
                ms=(time.perf_counter()-start)*1000
                if response["effectiveMode"]!=mode or response["status"]!="OK": raise RuntimeError("Unexpected search fallback in model experiment")
                rank=[mapping[h["id"]] for h in response["items"]]
                rows.append({**q,"mode":mode,"ranked":rank,"http_ms":round(ms,3),**metrics(rank,q["grades"])})
    groups=collections.defaultdict(list)
    for row in rows:
        for segment in ("overall","source-"+row["source"],"target-"+row["target"],row["kind"],
                        row["source"]+"-to-"+row["target"]):
            groups[row["split"]+"/"+row["mode"]+"/"+segment].append(row)
    summary={}
    for key,group in sorted(groups.items()):
        score={}
        for measure in ("recall5","recall10","mrr10","ndcg10","false_hit"):
            vals=[r[measure] for r in group if measure in r]
            if vals: score[measure]=round(statistics.mean(vals),4)
        times=[r["http_ms"] for r in group]
        summary[key]={"count":len(group),**score,"http_p50":percentile(times,.5),"http_p95":percentile(times,.95)}
    for name,obj in [("qrels",queries),("documents",docs),("rankings",rows),("groups",summary),
                     ("failures",[r for r in rows if r.get("recall5",1)<1 or r.get("false_hit")])]:
        (OUT/(name+".json")).write_text(json.dumps(obj,ensure_ascii=False,indent=1),encoding="utf8")
    pid=int(os.environ["ENCODER_PID"])
    rss=next(line.strip() for line in Path(f"/proc/{pid}/status").read_text().splitlines() if line.startswith("VmHWM:"))
    inference=[]
    for q in queries[:30]:
        req=urllib.request.Request("http://127.0.0.1:18394/encode",json.dumps(dict(kind="query",text=q["text"])).encode(),
                                   {"Content-Type":"application/json","X-Local-Encoder":"1"})
        start=time.perf_counter()
        with urllib.request.urlopen(req,timeout=10) as response: response.read()
        inference.append((time.perf_counter()-start)*1000)
    report={"model":"real multilingual-e5-small FP32 CPU","docs":len(docs),"queries":len(queries),"index_seconds":index_seconds,
            "peak_encoder_rss":rss,"local_encode_ms":{"p50":percentile(inference,.5),"p95":percentile(inference,.95)},
            "test":{m:summary["test/"+m+"/overall"] for m in MODES}}
    (OUT/"ir.json").write_text(json.dumps(report,indent=2),encoding="utf8")
    print("IR_RESULT",json.dumps(report))

if __name__=="__main__":
    main()
