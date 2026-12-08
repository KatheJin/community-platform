-- Run only against the freshly restored verification database selected by verify_stack.py.
BEGIN;
INSERT INTO account(handle,password_hash) VALUES('bench_writer','disabled-benchmark-fixture');
INSERT INTO community(id,name,private,owner_handle) OVERRIDING SYSTEM VALUE
SELECT -n,'Benchmark '||n,false,'bench_writer' FROM generate_series(1,4) n;
INSERT INTO membership(community_id,handle,role) SELECT -n,'bench_writer','MEMBER' FROM generate_series(1,4) n;
INSERT INTO board(id,community_id,name,private) OVERRIDING SYSTEM VALUE SELECT -n,-n,'Discussion',false FROM generate_series(1,4) n;
INSERT INTO post(community_id,board_id,author,title,body)
SELECT -1,-1,'bench_writer','Discussion '||n,
  CASE n%500 WHEN 0 THEN 'observatory' WHEN 1 THEN '社区活动指南' WHEN 2 THEN '地域交流会' ELSE 'community meeting' END
FROM generate_series(1,20000) n;
COMMIT;
ANALYZE;
