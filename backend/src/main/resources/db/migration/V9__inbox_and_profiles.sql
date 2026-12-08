ALTER TABLE account ADD COLUMN bio varchar(320) NOT NULL DEFAULT '';
ALTER TABLE account ADD COLUMN bio_visible boolean NOT NULL DEFAULT false;

ALTER TABLE moderation_case ADD UNIQUE (community_id,id);

CREATE TABLE notification (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    recipient varchar(32) NOT NULL REFERENCES account,
    community_id bigint NOT NULL REFERENCES community,
    kind text NOT NULL CHECK(kind IN ('POST_REPLY','COMMENT_REPLY','INVITATION','REQUEST_ACCEPTED','REQUEST_REJECTED',
        'ROLE_CHANGED','REPORT_DECIDED','APPEAL_REVIEWED')),
    post_id bigint, reply_id bigint, intent_id bigint, case_id bigint,
    created_at timestamptz NOT NULL DEFAULT now(), read_at timestamptz,
    FOREIGN KEY(community_id,post_id) REFERENCES post(community_id,id),
    FOREIGN KEY(community_id,post_id,reply_id) REFERENCES reply(community_id,post_id,id),
    FOREIGN KEY(community_id,intent_id) REFERENCES membership_intent(community_id,id),
    FOREIGN KEY(community_id,case_id) REFERENCES moderation_case(community_id,id)
);
CREATE INDEX notification_inbox ON notification(recipient,id DESC);

CREATE FUNCTION notify_reply() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO notification(recipient,community_id,kind,post_id,reply_id)
    SELECT p.author,NEW.community_id,'POST_REPLY',NEW.post_id,NEW.id FROM post p
      WHERE p.id=NEW.post_id AND p.author<>NEW.author AND NOT EXISTS
        (SELECT 1 FROM reply parent WHERE parent.id=NEW.parent_id AND parent.author=p.author);
    INSERT INTO notification(recipient,community_id,kind,post_id,reply_id)
    SELECT r.author,NEW.community_id,'COMMENT_REPLY',NEW.post_id,NEW.id FROM reply r
      WHERE r.id=NEW.parent_id AND r.author<>NEW.author;
    RETURN NULL;
END $$;
CREATE TRIGGER notify_new_reply AFTER INSERT ON reply FOR EACH ROW EXECUTE FUNCTION notify_reply();

CREATE FUNCTION notify_intent() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='INSERT' AND NEW.kind='INVITE' THEN
        INSERT INTO notification(recipient,community_id,kind,intent_id) VALUES(NEW.recipient,NEW.community_id,'INVITATION',NEW.id);
    ELSIF NEW.kind='REQUEST' AND NEW.state IN ('ACCEPTED','REJECTED') AND TG_OP='UPDATE' THEN
        INSERT INTO notification(recipient,community_id,kind,intent_id) VALUES(NEW.recipient,NEW.community_id,'REQUEST_'||NEW.state,NEW.id);
    END IF;
    RETURN NULL;
END $$;
CREATE TRIGGER notify_intent_change AFTER INSERT OR UPDATE OF state ON membership_intent FOR EACH ROW EXECUTE FUNCTION notify_intent();

CREATE FUNCTION notify_base_role() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO notification(recipient,community_id,kind) VALUES(NEW.handle,NEW.community_id,'ROLE_CHANGED');
    RETURN NULL;
END $$;
CREATE TRIGGER notify_role_change AFTER UPDATE OF role ON membership FOR EACH ROW WHEN (OLD.role<>NEW.role) EXECUTE FUNCTION notify_base_role();

CREATE FUNCTION notify_case() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE event text;
BEGIN
    event:=CASE WHEN NEW.status IN ('HIDDEN','DISMISSED') THEN 'REPORT_DECIDED'
              WHEN NEW.status IN ('RESTORED','UPHELD') THEN 'APPEAL_REVIEWED' END;
    IF event IS NOT NULL THEN
        INSERT INTO notification(recipient,community_id,kind,case_id)
        VALUES(NEW.reporter,NEW.community_id,event,NEW.id),(NEW.author,NEW.community_id,event,NEW.id);
    END IF;
    RETURN NULL;
END $$;
CREATE TRIGGER notify_case_change AFTER UPDATE OF status ON moderation_case FOR EACH ROW EXECUTE FUNCTION notify_case();

-- All inbox operations use the same live visibility relation. Never return evidence or excerpts.
CREATE FUNCTION visible_notifications(viewer text) RETURNS TABLE(
    id bigint, kind text, community_id bigint, name varchar, post_id bigint, created_at timestamptz, unread boolean
) LANGUAGE sql STABLE AS $$
    SELECT n.id,n.kind,CASE WHEN n.kind<>'REQUEST_REJECTED' THEN c.id END,
        CASE WHEN n.kind<>'REQUEST_REJECTED' THEN c.name END,n.post_id,n.created_at,n.read_at IS NULL
    FROM notification n JOIN community c ON c.id=n.community_id
    LEFT JOIN membership m ON m.community_id=c.id AND m.handle=viewer
    LEFT JOIN membership_intent i ON i.id=n.intent_id
    LEFT JOIN moderation_case k ON k.id=n.case_id
    LEFT JOIN post p ON p.id=n.post_id LEFT JOIN reply r ON r.id=n.reply_id
    WHERE n.recipient=viewer AND CASE
        WHEN n.kind='REQUEST_REJECTED' THEN true
        WHEN n.kind='INVITATION' THEN i.state='PENDING' AND i.expires_at>statement_timestamp()
        WHEN m.handle IS NULL OR m.role='BANNED' THEN false
        WHEN n.post_id IS NOT NULL THEN NOT p.hidden AND NOT p.deleted AND NOT r.hidden
              AND EXISTS(SELECT 1 FROM board_access(c.id,viewer) b WHERE b.id=p.board_id)
        WHEN k.id IS NOT NULL THEN viewer IN (k.author,k.reporter)
              AND EXISTS(SELECT 1 FROM board_access(c.id,viewer) b WHERE b.id=k.board_id)
        ELSE true END
$$;
