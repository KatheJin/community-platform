ALTER TABLE membership ADD UNIQUE (community_id,handle,role);
CREATE TABLE moderator_duty (
    community_id bigint NOT NULL, board_id bigint NOT NULL, handle varchar(32) NOT NULL,
    role text NOT NULL DEFAULT 'MODERATOR' CHECK (role='MODERATOR'),
    PRIMARY KEY (community_id,board_id,handle),
    FOREIGN KEY (community_id,board_id) REFERENCES board(community_id,id),
    FOREIGN KEY (community_id,handle,role) REFERENCES membership(community_id,handle,role) ON DELETE CASCADE
);

ALTER FUNCTION board_access(bigint,text) RENAME TO role_board_access;
CREATE FUNCTION board_access(tenant bigint, viewer text)
RETURNS TABLE(id bigint,name varchar,private boolean,writable boolean,moderatable boolean)
LANGUAGE sql STABLE AS $$
    SELECT x.id,x.name,x.private,bool_or(x.writable),bool_or(x.moderatable)
    FROM (
        SELECT * FROM role_board_access(tenant,viewer)
        UNION ALL
        SELECT b.id,b.name,b.private,true,true
        FROM moderator_duty d JOIN board b ON (b.community_id,b.id)=(d.community_id,d.board_id)
        WHERE d.community_id=tenant AND d.handle=viewer
    ) x GROUP BY x.id,x.name,x.private
$$;
