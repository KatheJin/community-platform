"""Round-trip the real, populated pgvector collection in a fresh local database."""
import json
import os
import subprocess
import uuid
from pathlib import Path
import psycopg
from psycopg.conninfo import make_conninfo

def snapshot(dsn):
    with psycopg.connect(dsn) as db:
        # Hash vector bytes and their complete resource/model/version keys. Log only counts.
        chunks=db.execute("""select count(*), md5(string_agg(encode(vector_send(embedding),'hex')
             ||row(community_id,board_id,post_id,content_version,model,chunk_no)::text,''
             order by community_id,post_id,model,chunk_no)) from search_chunk""").fetchone()
        jobs=db.execute("""select count(*),md5(string_agg(row(community_id,board_id,post_id,model,content_version,state)::text,''
             order by community_id,post_id,model)) from search_job""").fetchone()
        revision=db.execute("select extversion from pg_extension where extname='vector'").fetchone()[0]
        pid,tenant,vector,model=db.execute("select post_id,community_id,embedding::text,model from search_chunk order by post_id,chunk_no limit 1").fetchone()
        hits=db.execute("""select id,score from search_rank(%s,null,null,'','SEMANTIC',%s::vector,%s,null,null,false,0.78,
              'relevance','all',0,10)""",(tenant,vector,model)).fetchall()
        if not hits or hits[0][0]!=pid: raise AssertionError("Restored exact self-neighbour missing")
        return chunks,jobs,revision,hits

def main():
    if os.environ.get("SEARCH_EXPERIMENT")!="1": raise SystemExit("Dedicated experiment required")
    dsn=os.environ["SEARCH_DSN"]
    target="search_restore_"+uuid.uuid4().hex[:12]
    command=["docker","compose","exec","-T","postgres"]
    with psycopg.connect(dsn,autocommit=True) as db:
        name,user=db.execute("select current_database(),current_user").fetchone()
        if name!="communityplatform_search" or user!="communityplatform_search": raise ValueError("Unexpected experiment DB")
        db.execute("create database "+target)
    before=snapshot(dsn)
    archive=subprocess.check_output([*command,"pg_dump","-Fc","-U",user,name])
    subprocess.run([*command,"pg_restore","--exit-on-error","--single-transaction","-U",user,"-d",target],
                   input=archive,check=True)
    assert snapshot(make_conninfo(dsn,dbname=target))==before
    result={"matching_chunks":before[0][0],"matching_jobs":before[1][0],"pgvector":before[2],
            "matching_neighbors":len(before[3]),"dump_bytes":len(archive)}
    Path(".search-results/restore.json").write_text(json.dumps(result),encoding="utf8")
    print("RESTORE_RESULT",json.dumps(result))

if __name__=="__main__":
    main()
