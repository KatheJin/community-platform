CREATE TABLE post (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    community_id bigint NOT NULL, board_id bigint NOT NULL,
    author varchar(32) NOT NULL REFERENCES account,
    title varchar(160) NOT NULL CHECK (btrim(title) <> ''),
    body varchar(16000) NOT NULL CHECK (btrim(body) <> ''),
    created_at timestamptz NOT NULL DEFAULT now(),
    version int NOT NULL DEFAULT 1,
    pinned boolean NOT NULL DEFAULT false, locked boolean NOT NULL DEFAULT false,
    hidden boolean NOT NULL DEFAULT false, deleted boolean NOT NULL DEFAULT false,
    search_document tsvector GENERATED ALWAYS AS (
        setweight(to_tsvector('simple',title),'A') || to_tsvector('simple',body)) STORED,
    UNIQUE (community_id,id),
    FOREIGN KEY (community_id,board_id) REFERENCES board(community_id,id)
);
CREATE INDEX post_board_order ON post(community_id,board_id,pinned DESC,id DESC) WHERE NOT hidden AND NOT deleted;
CREATE INDEX post_search ON post USING gin(search_document) WHERE NOT hidden AND NOT deleted;
CREATE TABLE reply (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    community_id bigint NOT NULL, post_id bigint NOT NULL, parent_id bigint,
    author varchar(32) NOT NULL REFERENCES account,
    body varchar(4000) NOT NULL CHECK (btrim(body) <> ''),
    created_at timestamptz NOT NULL DEFAULT now(), hidden boolean NOT NULL DEFAULT false,
    UNIQUE (community_id,post_id,id),
    FOREIGN KEY (community_id,post_id) REFERENCES post(community_id,id),
    FOREIGN KEY (community_id,post_id,parent_id) REFERENCES reply(community_id,post_id,id)
);
