-- The effective OWNER uses the MEMBER base row. Preserve it even under direct SQL changes.
ALTER TABLE community ADD COLUMN owner_base_role text GENERATED ALWAYS AS ('MEMBER'::text) STORED;
ALTER TABLE community ADD CONSTRAINT owner_is_active
    FOREIGN KEY (id,owner_handle,owner_base_role) REFERENCES membership(community_id,handle,role)
    DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE community DROP CONSTRAINT owner_is_member;
