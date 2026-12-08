"""Measure 1,000 real CPU passage embeddings and the authorized production retrieval path."""
import json
import os
from pathlib import Path
import time
import urllib.request
import psycopg
from corpus import dataset
from metrics import percentile
from measure import Client, OUT, seed

def run():
    if os.environ.get("SEARCH_EXPERIMENT")!="1": raise SystemExit("Isolated experiment required")
    docs,queries=dataset()
    template=list(docs.values())
    records={str(i):(title+" #"+str(i),body,language)
             for i in range(1000) for title,body,language in [template[i%len(template)]]}
    model=json.loads(Path("embedding/model.lock.json").read_text())["contract"]
    client=Client()
    samples=[]
    with psycopg.connect(os.environ["SEARCH_DSN"],autocommit=True) as db:
        start=time.perf_counter()
        cid,_=seed(db,records,"ef_scale_fixture")
        deadline=time.monotonic()+450
        while True:
            ready=db.execute("select count(*) from search_job where community_id=%s and state='ready'",(cid,)).fetchone()[0]
            if ready==len(records): break
            if time.monotonic()>deadline: raise RuntimeError("Real 1,000-post indexing timed out")
            time.sleep(0.5)
        seconds=time.perf_counter()-start
        for q in [row["text"] for row in queries if row["split"]=="dev"][:30]:
            start=time.perf_counter()
            req=urllib.request.Request("http://127.0.0.1:18394/encode",json.dumps({"kind":"query","text":q}).encode(),
                                       {"Content-Type":"application/json","X-Local-Encoder":"1"})
            with urllib.request.urlopen(req,timeout=15) as response: probe=json.load(response)["vectors"][0]
            encoded_ms=(time.perf_counter()-start)*1000
            args=(cid,q,str(probe),model)
            start=time.perf_counter()
            db.execute("""select * from search_rank(%s,null,null,%s,'HYBRID',%s::vector,%s,null,null,false,0.78,
                        'relevance','all',0,21)""",args).fetchall()
            db_ms=(time.perf_counter()-start)*1000
            start=time.perf_counter()
            result=client.post(f"/api/communities/{cid}/search",dict(query=q,mode="HYBRID",page=0))
            if result["status"]!="OK" or result["effectiveMode"]!="HYBRID": raise AssertionError("Unexpected fallback")
            samples.append({"encode_ms":encoded_ms,"db_ms":db_ms,"http_ms":(time.perf_counter()-start)*1000})
        chunks=db.execute("select count(*) from search_chunk where community_id=%s",(cid,)).fetchone()[0]
    metrics={k:{"p50":percentile([r[k] for r in samples],.5),"p95":percentile([r[k] for r in samples],.95)} for k in samples[0]}
    report={"posts":len(records),"real_chunks":chunks,"index_seconds":round(seconds,3),"query_count":len(samples),"timings":metrics}
    (OUT/"real-scale.json").write_text(json.dumps({**report,"samples":samples},indent=1))
    print("LARGE_REAL_RESULT",json.dumps(report))

if __name__=="__main__":
    run()
