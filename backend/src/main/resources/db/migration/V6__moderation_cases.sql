ALTER TABLE post ADD UNIQUE (community_id,board_id,id);
CREATE TABLE moderation_case (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    community_id bigint NOT NULL, board_id bigint NOT NULL, post_id bigint NOT NULL, reply_id bigint,
    reporter varchar(32) NOT NULL REFERENCES account, author varchar(32) NOT NULL REFERENCES account,
    evidence varchar(1000) NOT NULL, reason varchar(500) NOT NULL,
    status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','DISMISSED','HIDDEN','APPEALED','UPHELD','RESTORED')),
    reviewer varchar(32) REFERENCES account, rationale varchar(500),
    appeal varchar(500), second_reviewer varchar(32) REFERENCES account, resolution varchar(500),
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (reviewer IS NULL OR (reviewer<>author AND reviewer<>reporter)),
    CHECK (second_reviewer IS NULL OR (second_reviewer<>reviewer AND second_reviewer<>author AND second_reviewer<>reporter)),
    FOREIGN KEY (community_id,board_id,post_id) REFERENCES post(community_id,board_id,id),
    FOREIGN KEY (community_id,post_id,reply_id) REFERENCES reply(community_id,post_id,id)
);
CREATE UNIQUE INDEX one_open_report ON moderation_case(community_id,post_id,coalesce(reply_id,0),reporter) WHERE status='OPEN';
CREATE INDEX cases_by_board ON moderation_case(community_id,board_id,id DESC);
