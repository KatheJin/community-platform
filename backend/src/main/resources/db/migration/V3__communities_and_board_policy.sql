CREATE TABLE community (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name varchar(80) NOT NULL CHECK (btrim(name) <> ''),
    private boolean NOT NULL,
    owner_handle varchar(32) NOT NULL REFERENCES account
);
CREATE TABLE membership (
    community_id bigint NOT NULL REFERENCES community,
    handle varchar(32) NOT NULL REFERENCES account,
    role text NOT NULL CHECK (role IN ('MEMBER','MODERATOR','ADMINISTRATOR','BANNED')),
    PRIMARY KEY (community_id,handle)
);
ALTER TABLE community ADD CONSTRAINT owner_is_member
    FOREIGN KEY (id,owner_handle) REFERENCES membership(community_id,handle) DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX membership_by_handle ON membership(handle,community_id);
CREATE TABLE board (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    community_id bigint NOT NULL REFERENCES community,
    name varchar(80) NOT NULL CHECK (btrim(name) <> ''),
    private boolean NOT NULL,
    UNIQUE (community_id,id)
);
CREATE TABLE community_role (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    community_id bigint NOT NULL REFERENCES community,
    name varchar(60) NOT NULL CHECK (btrim(name) <> ''),
    board_id bigint,
    capability text NOT NULL CHECK (capability IN ('READ','WRITE','MODERATE')),
    FOREIGN KEY (community_id,board_id) REFERENCES board(community_id,id),
    UNIQUE (community_id,id), UNIQUE (community_id,name)
);
CREATE TABLE role_assignment (
    community_id bigint NOT NULL, handle varchar(32) NOT NULL, role_id bigint NOT NULL,
    PRIMARY KEY (community_id,handle,role_id),
    FOREIGN KEY (community_id,handle) REFERENCES membership ON DELETE CASCADE,
    FOREIGN KEY (community_id,role_id) REFERENCES community_role(community_id,id) ON DELETE CASCADE
);
CREATE TABLE audit_event (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    community_id bigint NOT NULL REFERENCES community,
    actor varchar(32) NOT NULL REFERENCES account,
    action text NOT NULL,
    target text NOT NULL,
    occurred_at timestamptz NOT NULL DEFAULT now()
);

-- One predicate for board lists, direct lookup, search and review queues.
CREATE FUNCTION board_access(tenant bigint, viewer text)
RETURNS TABLE (id bigint, name varchar, private boolean, writable boolean, moderatable boolean)
LANGUAGE sql STABLE AS $$
    SELECT b.id,b.name,b.private,
           coalesce(a.staff OR (m.handle IS NOT NULL AND (NOT b.private OR grants.power >= 2)),false),
           coalesce(a.staff OR grants.power >= 3,false)
    FROM community c JOIN board b ON b.community_id=c.id
    LEFT JOIN membership m ON m.community_id=c.id AND m.handle=viewer
    CROSS JOIN LATERAL (SELECT coalesce(c.owner_handle=viewer OR m.role='ADMINISTRATOR',false) AS staff) a
    LEFT JOIN LATERAL (
      SELECT max(CASE r.capability WHEN 'MODERATE' THEN 3 WHEN 'WRITE' THEN 2 ELSE 1 END) AS power
      FROM role_assignment x JOIN community_role r ON (r.community_id,r.id)=(x.community_id,x.role_id)
      WHERE x.community_id=c.id AND x.handle=m.handle
        AND (r.board_id=b.id OR (r.board_id IS NULL AND NOT b.private))
    ) grants ON true
    WHERE c.id=tenant AND m.role IS DISTINCT FROM 'BANNED'
      AND (NOT c.private OR m.handle IS NOT NULL)
      AND (NOT b.private OR a.staff OR grants.power >= 1)
$$;
