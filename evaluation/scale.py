"""Synthetic-vector database-only study in a fresh PostgreSQL database on the experiment server."""
import json
import os
from pathlib import Path
import subprocess
import time
import uuid

import numpy as np
import psycopg
from psycopg.conninfo import make_conninfo
from measure import OUT,percentile

def resources():
    command=["docker","compose","exec","-T","postgres","sh","-c","cat /sys/fs/cgroup/cpu.stat; cat /sys/fs/cgroup/memory.current"]
    output=subprocess.check_output(command,text=True).strip().splitlines()
    return int(next(l.split()[1] for l in output if l.startswith("usage_usec "))),int(output[-1])

def run():
    if os.environ.get("SEARCH_EXPERIMENT")!="1": raise SystemExit("Dedicated experiment environment required")
    dsn=os.environ["SEARCH_DSN"]
    name="search_scale_"+uuid.uuid4().hex[:12]
    with psycopg.connect(dsn,autocommit=True) as admin:
        admin.execute("create database "+name)
    results=[]
    with psycopg.connect(make_conninfo(dsn,dbname=name),autocommit=True) as db:
        db.execute("create extension vector")
        db.execute("set jit=off")
        db.execute("set max_parallel_maintenance_workers=0")
        db.execute("set maintenance_work_mem='128MB'")
        for count in (1000,5000,20000):
            table="sample_"+str(count)
            rng=np.random.default_rng(71017)
            data=rng.normal(size=(count,384)).astype(np.float32)
            data/=np.linalg.norm(data,axis=1,keepdims=True)
            tenants=rng.integers(0,10,size=count)
            groups=rng.random(count)
            db.execute(f"create table {table}(id int, tenant int, visibility real, embedding vector(384))")
            with db.cursor().copy(f"copy {table} from stdin") as stream:
                for i,vector in enumerate(data):
                    stream.write_row((i,int(tenants[i]),float(groups[i]),str(vector.tolist())))
            db.execute(f"analyze {table}")
            probes=rng.normal(size=(30,384)).astype(np.float32)
            probes/=np.linalg.norm(probes,axis=1,keepdims=True)
            gold={}
            for method in ("exact","hnsw"):
                build=0;size=0
                if method=="hnsw":
                    start=time.perf_counter()
                    db.execute(f"create index ann_{count} on {table} using hnsw(embedding vector_cosine_ops) with(m=12,ef_construction=64)")
                    build=time.perf_counter()-start
                    size=db.execute("select pg_relation_size(%s::regclass)",(f"ann_{count}",)).fetchone()[0]
                    db.execute("set enable_seqscan=off")
                    db.execute("set hnsw.ef_search=80")
                for tenant_bound,fraction in [(10,1.0),(5,0.80),(1,0.1)]:
                    query=f"select id from {table} where tenant<%s and visibility<=%s order by embedding <=> %s::vector limit 10"
                    latencies=[];recalls=[];cpu0,mem0=resources()
                    for i,vector in enumerate(probes):
                        args=(tenant_bound,fraction,str(vector.tolist()))
                        start=time.perf_counter()
                        ids=[row[0] for row in db.execute(query,args)]
                        latencies.append((time.perf_counter()-start)*1000)
                        key=tenant_bound,fraction,i
                        if method=="exact": gold[key]=set(ids)
                        recalls.append(len(set(ids)&gold[key])/max(1,len(gold[key])))
                    cpu1,mem1=resources()
                    plan=db.execute("explain(analyze,buffers,format json) "+query,args).fetchone()[0]
                    eligible=db.execute(f"select count(*) from {table} where tenant<%s and visibility<=%s",(tenant_bound,fraction)).fetchone()[0]
                    results.append(dict(n=count,method=method,tenant_buckets=tenant_bound,visible_fraction=fraction,eligible=eligible,
                        p50_ms=percentile(latencies,.5),p95_ms=percentile(latencies,.95),recall10=round(float(np.mean(recalls)),4),
                        build_seconds=round(build,3),ann_index_bytes=size,table_bytes=db.execute("select pg_table_size(%s::regclass)",(table,)).fetchone()[0],
                        db_cpu_ms=(cpu1-cpu0)/1000,db_cgroup_bytes=max(mem0,mem1),samples_ms=latencies,plan=plan))
                db.execute("reset enable_seqscan")
    OUT.mkdir(exist_ok=True)
    (OUT/"scale.json").write_text(json.dumps(results,indent=1),encoding="utf8")
    print("SCALE_RESULT",json.dumps([{k:v for k,v in r.items() if k not in ("samples_ms","plan")} for r in results if r["n"]==20000]))
if __name__=="__main__":
    run()
