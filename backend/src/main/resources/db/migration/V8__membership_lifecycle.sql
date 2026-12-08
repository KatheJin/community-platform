CREATE TABLE membership_intent (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    community_id bigint NOT NULL REFERENCES community,
    kind text NOT NULL CHECK (kind IN ('INVITE','REQUEST')),
    recipient varchar(32) NOT NULL REFERENCES account,
    issuer varchar(32) NOT NULL REFERENCES account,
    state text NOT NULL DEFAULT 'PENDING' CHECK (state IN ('PENDING','ACCEPTED','REJECTED','REVOKED','EXPIRED')),
    expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',
    CHECK ((kind='REQUEST')=(recipient=issuer)),
    UNIQUE (community_id,id)
);
CREATE UNIQUE INDEX intent_pending ON membership_intent(community_id,recipient,kind) WHERE state='PENDING';
CREATE INDEX intent_recipient ON membership_intent(recipient,id DESC);

-- Old offers must never revive after a departure, demotion, ban or new membership.
CREATE FUNCTION invalidate_membership_intents() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE tenant bigint; person text;
BEGIN
    IF TG_OP='DELETE' THEN tenant:=OLD.community_id; person:=OLD.handle;
    ELSE tenant:=NEW.community_id; person:=NEW.handle; END IF;
    UPDATE membership_intent SET state='REVOKED' WHERE community_id=tenant AND state='PENDING'
        AND (recipient=person OR (kind='INVITE' AND issuer=person));
    RETURN NULL;
END $$;
CREATE TRIGGER membership_intents_changed AFTER INSERT OR UPDATE OF role OR DELETE ON membership
FOR EACH ROW EXECUTE FUNCTION invalidate_membership_intents();
