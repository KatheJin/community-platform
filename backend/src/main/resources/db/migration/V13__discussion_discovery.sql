ALTER TABLE post ADD COLUMN tags text[] NOT NULL DEFAULT '{}' CHECK (cardinality(tags)<=5);
CREATE TABLE bookmark (
    handle varchar(32) NOT NULL REFERENCES account(handle) ON DELETE CASCADE,
    community_id bigint NOT NULL,
    board_id bigint NOT NULL,
    post_id bigint NOT NULL,
    saved_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(handle,community_id,post_id),
    FOREIGN KEY(community_id,board_id,post_id) REFERENCES post(community_id,board_id,id) ON DELETE CASCADE
);
CREATE INDEX bookmark_by_reader ON bookmark(handle,saved_at DESC);
CREATE INDEX public_reply_activity ON reply(community_id,post_id,created_at DESC) WHERE NOT hidden;

CREATE FUNCTION discussion_feed(viewer text, tenant bigint)
RETURNS TABLE(id bigint, community_id bigint, community_name varchar, board_id bigint, board_name varchar,
    title varchar, author varchar, created_at timestamptz, pinned boolean, locked boolean, tags text,
    reply_count bigint, last_activity timestamptz)
LANGUAGE sql STABLE AS $feed$
    SELECT p.id,c.id,c.name,b.id,b.name,p.title,p.author,p.created_at,p.pinned,p.locked,
           array_to_string(p.tags,','),activity.n,greatest(p.created_at,activity.last_reply)
      FROM community c CROSS JOIN LATERAL board_access(c.id,viewer) b
      JOIN post p ON (p.community_id,p.board_id)=(c.id,b.id)
      CROSS JOIN LATERAL (SELECT count(*) n,max(r.created_at) last_reply FROM reply r
        WHERE r.community_id=p.community_id AND r.post_id=p.id AND NOT r.hidden) activity
     WHERE (tenant IS NULL OR c.id=tenant) AND NOT p.hidden AND NOT p.deleted
$feed$;
