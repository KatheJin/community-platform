-- Supply tenant, post and reply (0 for the post itself). No excerpt enters the operator audit.
\set ON_ERROR_STOP on
BEGIN;
SELECT id FROM community WHERE id=:'tenant'::bigint FOR UPDATE;
WITH changed AS (
  UPDATE post SET hidden=true,version=version+1 WHERE :'reply'::bigint=0 AND community_id=:'tenant'::bigint
    AND id=:'post'::bigint AND NOT hidden AND NOT deleted RETURNING community_id,id
) INSERT INTO platform_event(action,target) SELECT 'hide_post',community_id||'/'||id FROM changed;
WITH changed AS (
  UPDATE reply SET hidden=true WHERE community_id=:'tenant'::bigint AND post_id=:'post'::bigint
    AND id=:'reply'::bigint AND NOT hidden RETURNING community_id,post_id,id
) INSERT INTO platform_event(action,target) SELECT 'hide_reply',community_id||'/'||post_id||'/'||id FROM changed;
COMMIT;
