-- Synthetic capacity fixture. The shell driver enforces the disposable whole-guest marker.
\set ON_ERROR_STOP on
INSERT INTO account(handle,password_hash)
SELECT 'load_'||n,'!' FROM generate_series(1,10000-(SELECT count(*) FROM account)) n;
BEGIN;
WITH added AS (
  INSERT INTO community(name,private,owner_handle)
  SELECT 'Capacity '||n,false,'load_'||n FROM generate_series(1,100-(SELECT count(*)::int FROM community)) n
  RETURNING id,owner_handle
) INSERT INTO membership SELECT id,owner_handle,'MEMBER' FROM added;
COMMIT;
INSERT INTO board(community_id,name,private)
SELECT c.id,'Capacity board '||n,false FROM community c
CROSS JOIN LATERAL generate_series(1,10-(SELECT count(*)::int FROM board WHERE community_id=c.id)) n;
-- Saturate one tenant and distribute the remaining posts across the other 99.
WITH tenants AS (SELECT c.*,row_number() OVER(ORDER BY id) AS ordinal FROM community c)
INSERT INTO post(community_id,board_id,author,title,body)
SELECT c.id,(SELECT min(id) FROM board WHERE community_id=c.id),c.owner_handle,'Capacity discussion '||n,
       'Synthetic capacity sample '||n FROM tenants c
CROSS JOIN LATERAL generate_series(1,(CASE WHEN ordinal=1 THEN 1000 WHEN ordinal<=91 THEN 91 ELSE 90 END)
                                     -(SELECT count(*) FROM post WHERE community_id=c.id)) n;
-- Leave one reply for two concurrent transactions to contest. Distribute replies.
CREATE TEMP TABLE targets AS SELECT row_number() over(order by id)-1 AS n,id,community_id,author FROM post;
CREATE UNIQUE INDEX ON targets(n);
SELECT format('INSERT INTO reply(community_id,post_id,author,body) SELECT p.community_id,p.id,p.author,%L||s FROM generate_series(%s,%s) s JOIN targets p ON p.n=s%%10000',
              'Synthetic reply ',n,least(n+999,needed))
FROM (SELECT (49999-count(*))::int AS needed FROM reply) remaining
CROSS JOIN LATERAL generate_series(1,needed,1000) n \gexec
ANALYZE;
