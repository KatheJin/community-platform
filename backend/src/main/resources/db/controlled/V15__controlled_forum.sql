-- Installed only on the controlled deployment. Existing data and every new row
-- share the same counters. Conflicting updates serialize on the counter PK.
CREATE TABLE resource_usage (
    resource text NOT NULL, scope text NOT NULL, used bigint NOT NULL CHECK (used >= 0),
    PRIMARY KEY (resource, scope)
);
CREATE FUNCTION change_usage(kind text, bucket text, delta bigint, ceiling bigint)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE resulting bigint;
BEGIN
    INSERT INTO resource_usage VALUES (kind, bucket, 0) ON CONFLICT DO NOTHING;
    UPDATE resource_usage SET used=used+delta
        WHERE resource=kind AND scope=bucket RETURNING used INTO resulting;
    IF resulting > ceiling THEN
        RAISE EXCEPTION 'Resource quota exceeded' USING ERRCODE='P3001';
    END IF;
END $$;

-- Table and column identifiers are fixed by the migration. The transition table
-- aggregates a bulk insert once per scope and rolls back with the business rows.
CREATE FUNCTION track_usage() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE item record; factor int := CASE WHEN TG_OP='DELETE' THEN -1 ELSE 1 END;
BEGIN
    FOR item IN EXECUTE format('SELECT (%s)::text AS bucket,count(*) AS n FROM changed GROUP BY 1 ORDER BY 1',TG_ARGV[1])
    LOOP
        PERFORM change_usage(TG_ARGV[0], item.bucket, factor*item.n, TG_ARGV[2]::bigint);
    END LOOP;
    RETURN NULL;
END $$;

DO $$
DECLARE rule record; item record;
BEGIN
    FOR rule IN SELECT * FROM (VALUES
        ('account','accounts','0',10000), ('community','communities','0',100),
        ('community','owned','owner_handle',2), ('board','boards','0',1000),
        ('board','tenant_boards','community_id',10), ('post','posts','0',10000),
        ('post','tenant_posts','community_id',1000), ('reply','replies','0',50000),
        ('community_role','tenant_roles','community_id',32),
        ('role_assignment','grants','0',100000), ('notification','notifications','0',200000),
        ('audit_event','audit','0',200000), ('membership_intent','intents','0',50000),
        ('moderation_case','cases','0',50000), ('membership','memberships','0',100000),
        ('bookmark','bookmarks','0',100000)
    ) AS rules(tbl, kind, key, ceiling) LOOP
        EXECUTE format('LOCK TABLE %I IN SHARE ROW EXCLUSIVE MODE',rule.tbl);
        FOR item IN EXECUTE format('SELECT (%s)::text AS bucket,count(*) AS n FROM %I GROUP BY 1',rule.key,rule.tbl)
        LOOP
            PERFORM change_usage(rule.kind,item.bucket,item.n,rule.ceiling);
        END LOOP;
        EXECUTE format('CREATE TRIGGER %I AFTER INSERT ON %I REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION track_usage(%L,%L,%L)',
            rule.kind||'_added',rule.tbl,rule.kind,rule.key,rule.ceiling);
        EXECUTE format('CREATE TRIGGER %I AFTER DELETE ON %I REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION track_usage(%L,%L,%L)',
            rule.kind||'_removed',rule.tbl,rule.kind,rule.key,rule.ceiling);
    END LOOP;
END $$;

-- Only the offline operator can designate trusted stewards; no web endpoint writes these tables.
CREATE TABLE trusted_steward (handle varchar(32) PRIMARY KEY REFERENCES account);
CREATE TABLE protected_community (id bigint PRIMARY KEY REFERENCES community);
INSERT INTO protected_community
    SELECT c.id FROM community c JOIN membership m ON m.community_id=c.id AND m.handle='demo_curator'
    WHERE c.name IN ('Systems Workshop','Interface Studio','Field Notes');
INSERT INTO trusted_steward SELECT DISTINCT c.owner_handle FROM community c JOIN protected_community p USING(id);

CREATE FUNCTION transfer_usage() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS(SELECT 1 FROM protected_community WHERE id=NEW.id)
        AND NOT EXISTS(SELECT 1 FROM trusted_steward WHERE handle=NEW.owner_handle) THEN
        RAISE EXCEPTION 'Protected community requires a trusted steward' USING ERRCODE='P3002';
    END IF;
    -- Lock both owner keys in a consistent order before moving the slot.
    INSERT INTO resource_usage SELECT 'owned',k,0 FROM unnest(ARRAY[OLD.owner_handle,NEW.owner_handle]) k
        ORDER BY k ON CONFLICT DO NOTHING;
    PERFORM 1 FROM resource_usage WHERE resource='owned' AND scope IN (OLD.owner_handle,NEW.owner_handle) ORDER BY scope FOR UPDATE;
    PERFORM change_usage('owned',OLD.owner_handle,-1,2);
    PERFORM change_usage('owned',NEW.owner_handle,1,2);
    RETURN NEW;
END $$;
CREATE TRIGGER owned_transfer AFTER UPDATE OF owner_handle ON community
    FOR EACH ROW WHEN (OLD.owner_handle IS DISTINCT FROM NEW.owner_handle) EXECUTE FUNCTION transfer_usage();

-- Tenant identities cannot move after creation.
CREATE FUNCTION immutable_tenant() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Tenant cannot change' USING ERRCODE='23514';
END $$;
CREATE TRIGGER fixed_board_tenant BEFORE UPDATE OF community_id ON board
    FOR EACH ROW WHEN (OLD.community_id<>NEW.community_id) EXECUTE FUNCTION immutable_tenant();
CREATE TRIGGER fixed_post_tenant BEFORE UPDATE OF community_id ON post
    FOR EACH ROW WHEN (OLD.community_id<>NEW.community_id) EXECUTE FUNCTION immutable_tenant();
CREATE TRIGGER fixed_role_tenant BEFORE UPDATE OF community_id ON community_role
    FOR EACH ROW WHEN (OLD.community_id<>NEW.community_id) EXECUTE FUNCTION immutable_tenant();

ALTER TABLE post ADD CONSTRAINT controlled_post_length CHECK (char_length(body)<=2000);
ALTER TABLE reply ADD CONSTRAINT controlled_reply_length CHECK (char_length(body)<=2000);
CREATE TABLE platform_event (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    action text NOT NULL CHECK (action IN ('suspend','restore','hide_post','hide_reply')),
    target text NOT NULL, operator_name text NOT NULL DEFAULT session_user,
    recorded_at timestamptz NOT NULL DEFAULT now()
);
-- Only host-side operator scripts append events; no registration or role grant crosses this boundary.
ALTER TABLE account ADD COLUMN suspended boolean NOT NULL DEFAULT false;
-- Preserve queued work and existing embeddings; future writes do not generate new jobs.
UPDATE search_model SET enabled=false;
