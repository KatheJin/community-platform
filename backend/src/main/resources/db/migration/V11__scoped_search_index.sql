CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;

CREATE TABLE search_model (
    model text PRIMARY KEY,
    enabled boolean NOT NULL
);
INSERT INTO search_model VALUES ('e5-small-fd1525a9fd15316a2d503bf26ab031a61d056e98-mean192-v1',true);

CREATE TABLE search_job (
    community_id bigint NOT NULL,
    board_id bigint NOT NULL,
    post_id bigint NOT NULL,
    model text NOT NULL REFERENCES search_model,
    content_version integer NOT NULL,
    state text NOT NULL CHECK (state IN ('pending','running','ready','failed')),
    attempts integer NOT NULL DEFAULT 0,
    lease uuid,
    available_at timestamptz NOT NULL DEFAULT now(),
    requested_at timestamptz NOT NULL DEFAULT now(),
    indexed_at timestamptz,
    PRIMARY KEY (community_id,post_id,model),
    FOREIGN KEY (community_id,board_id,post_id) REFERENCES post(community_id,board_id,id) ON DELETE CASCADE,
    CHECK ((lease IS NOT NULL)=(state='running'))
);
CREATE INDEX search_work_due ON search_job(model,available_at,post_id) WHERE state<>'ready';

CREATE TABLE search_chunk (
    community_id bigint NOT NULL, board_id bigint NOT NULL, post_id bigint NOT NULL,
    model text NOT NULL, content_version integer NOT NULL, chunk_no integer NOT NULL CHECK(chunk_no>=0),
    embedding public.vector(384) NOT NULL, indexed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(community_id,post_id,model,chunk_no),
    FOREIGN KEY(community_id,post_id,model) REFERENCES search_job ON DELETE CASCADE,
    FOREIGN KEY(community_id,board_id,post_id) REFERENCES post(community_id,board_id,id) ON DELETE CASCADE
);

CREATE FUNCTION queue_search_post() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.hidden OR NEW.deleted THEN
        DELETE FROM search_job WHERE community_id=NEW.community_id AND post_id=NEW.id;
    ELSE
        INSERT INTO search_job(community_id,board_id,post_id,model,content_version,state)
        SELECT NEW.community_id,NEW.board_id,NEW.id,m.model,NEW.version,'pending' FROM search_model m WHERE m.enabled
        ON CONFLICT (community_id,post_id,model) DO UPDATE SET content_version=excluded.content_version,
           board_id=excluded.board_id,state='pending',attempts=0,lease=NULL,requested_at=now(),available_at=now(),indexed_at=NULL;
    END IF;
    RETURN NULL;
END $$;
CREATE TRIGGER search_post_change AFTER INSERT OR UPDATE OF version,title,body,hidden,deleted,board_id ON post
FOR EACH ROW EXECUTE FUNCTION queue_search_post();

CREATE FUNCTION rebuild_search(target_model text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO search_model VALUES(target_model,true) ON CONFLICT(model) DO UPDATE SET enabled=true;
    -- Administrative rebuild fences concurrent post mutations until the backfill commits.
    LOCK TABLE post IN SHARE ROW EXCLUSIVE MODE;
    INSERT INTO search_job(community_id,board_id,post_id,model,content_version,state)
    SELECT community_id,board_id,id,target_model,version,'pending' FROM post WHERE NOT hidden AND NOT deleted
    ON CONFLICT (community_id,post_id,model) DO UPDATE SET content_version=excluded.content_version,
        state='pending',attempts=0,lease=NULL,available_at=now(),requested_at=now(),indexed_at=NULL;
END $$;
SELECT rebuild_search('e5-small-fd1525a9fd15316a2d503bf26ab031a61d056e98-mean192-v1');
