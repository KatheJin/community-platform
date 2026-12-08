-- This is the shared ranking implementation used by the API and the evaluation harness.
CREATE FUNCTION search_rank(tenant bigint, viewer text, selected_board bigint, needle text, method text,
    probe public.vector, active_model text, source_post bigint, source_version int, require_write boolean,
    minimum_cosine real, ordering text, post_filter text, skip_rows int, take_rows int)
RETURNS TABLE(id bigint, board_id bigint, board_name varchar, title varchar, summary text, author varchar,
    content_version int, score double precision, created_at timestamptz)
LANGUAGE sql STABLE AS $$
WITH boards AS MATERIALIZED (
    SELECT b.* FROM board_access(tenant,viewer) b WHERE selected_board IS NULL OR selected_board=b.id
), visible AS MATERIALIZED (
    SELECT p.id,p.board_id,b.name board_name,p.title,p.body,p.author,p.version,p.pinned,p.search_document,p.created_at
    FROM post p JOIN boards b ON b.id=p.board_id
    WHERE p.community_id=tenant AND NOT p.hidden AND NOT p.deleted AND (NOT require_write OR b.writable)
    AND (source_post IS NULL OR EXISTS (
        SELECT 1 FROM post src JOIN board_access(tenant,viewer) sb ON sb.id=src.board_id
        WHERE src.community_id=tenant AND src.id=source_post AND src.version=source_version AND NOT src.hidden AND NOT src.deleted))
    AND p.id IS DISTINCT FROM source_post AND (post_filter<>'locked' OR p.locked) AND (post_filter<>'pinned' OR p.pinned)
), terms AS (
    SELECT websearch_to_tsquery('simple',needle) q,lower(needle) literal
), lexical_scores AS (
    SELECT v.id,(ts_rank_cd(v.search_document,t.q)
      + CASE WHEN method='FTS' THEN 0 WHEN lower(v.title)=t.literal THEN 5
             WHEN strpos(lower(v.title),t.literal)>0 THEN 3 WHEN strpos(lower(v.body),t.literal)>0 THEN 1 ELSE 0 END) weight
    FROM visible v CROSS JOIN terms t WHERE method IN ('FTS','KEYWORD','HYBRID') AND needle<>''
    AND (v.search_document @@ t.q OR (method<>'FTS' AND (strpos(lower(v.title),t.literal)>0 OR strpos(lower(v.body),t.literal)>0)))
), semantic_scores AS (
    SELECT v.id,max(1-(c.embedding OPERATOR(public.<=>) probe)) weight FROM visible v
    JOIN search_job j ON j.community_id=tenant AND j.post_id=v.id AND j.model=active_model AND j.content_version=v.version AND j.state='ready'
    JOIN search_model m ON m.model=j.model AND m.enabled
    JOIN search_chunk c ON (c.community_id,c.board_id,c.post_id,c.model,c.content_version)=(tenant,v.board_id,v.id,active_model,v.version)
    WHERE method IN ('SEMANTIC','HYBRID') AND probe IS NOT NULL GROUP BY v.id
    HAVING max(1-(c.embedding OPERATOR(public.<=>) probe))>=minimum_cosine
), ranks AS (
    SELECT id,weight,row_number() OVER (ORDER BY weight DESC,id DESC) pos FROM lexical_scores
    UNION ALL SELECT id,weight,row_number() OVER (ORDER BY weight DESC,id DESC) pos FROM semantic_scores
), fused AS (
    SELECT id,CASE WHEN method='HYBRID' THEN sum(1.0/(60+pos))::float8 ELSE max(weight)::float8 END relevance FROM ranks GROUP BY id
)
SELECT v.id,v.board_id,v.board_name,v.title,left(v.body,220),v.author,v.version,f.relevance,v.created_at
FROM fused f JOIN visible v ON v.id=f.id
ORDER BY CASE WHEN ordering='newest' THEN v.id END DESC,CASE WHEN ordering='oldest' THEN v.id END ASC,CASE WHEN method='FTS' AND ordering='relevance' THEN v.pinned END DESC,CASE WHEN method='FTS' AND ordering='relevance' THEN v.id END DESC,f.relevance DESC,v.id DESC
LIMIT take_rows OFFSET skip_rows
$$;
