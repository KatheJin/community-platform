-- Earlier bounded excerpts cannot establish that an entire current post is unchanged.
-- These older reports may be dismissed and resubmitted before a new hide decision.
ALTER TABLE moderation_case ADD COLUMN evidence_hash bytea CHECK(octet_length(evidence_hash)=32);
ALTER TABLE moderation_case ADD CONSTRAINT complete_case_decision CHECK (
    (status='OPEN' AND reviewer IS NULL AND rationale IS NULL) OR
    (status<>'OPEN' AND reviewer IS NOT NULL AND rationale IS NOT NULL));
ALTER TABLE moderation_case ADD CONSTRAINT complete_case_appeal CHECK (
    (status IN ('APPEALED','UPHELD','RESTORED'))=(appeal IS NOT NULL));
ALTER TABLE moderation_case ADD CONSTRAINT complete_case_review CHECK (
    (status IN ('UPHELD','RESTORED'))=(second_reviewer IS NOT NULL)
    AND (second_reviewer IS NULL)=(resolution IS NULL));

CREATE FUNCTION notify_delegation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='DELETE' THEN
        INSERT INTO notification(recipient,community_id,kind) VALUES(OLD.handle,OLD.community_id,'ROLE_CHANGED');
    ELSE
        INSERT INTO notification(recipient,community_id,kind) VALUES(NEW.handle,NEW.community_id,'ROLE_CHANGED');
    END IF;
    RETURN NULL;
END $$;
CREATE TRIGGER delegation_notice AFTER INSERT OR DELETE ON role_assignment FOR EACH ROW EXECUTE FUNCTION notify_delegation();
CREATE TRIGGER duty_notice AFTER INSERT OR DELETE ON moderator_duty FOR EACH ROW EXECUTE FUNCTION notify_delegation();

CREATE FUNCTION notify_owner() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO notification(recipient,community_id,kind) VALUES
      (NEW.owner_handle,NEW.id,'ROLE_CHANGED'),(OLD.owner_handle,NEW.id,'ROLE_CHANGED');
    RETURN NULL;
END $$;
CREATE TRIGGER owner_notice AFTER UPDATE OF owner_handle ON community FOR EACH ROW WHEN (OLD.owner_handle<>NEW.owner_handle) EXECUTE FUNCTION notify_owner();
