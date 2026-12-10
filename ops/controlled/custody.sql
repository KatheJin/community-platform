-- Offline only, with independent pre-provisioned trusted accounts. Re-run safely before V15.
-- psql ... -v steward_a=HANDLE -v steward_b=HANDLE -f custody.sql
\set ON_ERROR_STOP on
BEGIN;
LOCK TABLE community IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE handover ON COMMIT DROP AS
SELECT c.id,c.name,c.owner_handle, CASE WHEN c.name='Field Notes' THEN :'steward_b' ELSE :'steward_a' END AS steward
FROM community c JOIN membership m ON m.community_id=c.id AND m.handle='demo_curator'
WHERE c.name IN ('Systems Workshop','Interface Studio','Field Notes');
SELECT count(*)=3 AND count(DISTINCT name)=3 AND count(DISTINCT steward)=2 AND bool_and(
    EXISTS(SELECT 1 FROM account a WHERE a.handle=steward AND a.handle NOT IN ('demo_curator','demo_reader'))
    AND (owner_handle='demo_curator' OR owner_handle=steward)) AS ready FROM handover \gset
\if :ready
INSERT INTO membership(community_id,handle,role) SELECT id,steward,'MEMBER' FROM handover
ON CONFLICT(community_id,handle) DO UPDATE SET role='MEMBER';
UPDATE community c SET owner_handle=h.steward FROM handover h WHERE c.id=h.id AND c.owner_handle<>h.steward;
DO $$ BEGIN
    IF EXISTS(SELECT 1 FROM community GROUP BY owner_handle HAVING count(*)>2) THEN
        RAISE EXCEPTION 'Resolve ownership before enabling controlled mode';
    END IF;
END $$;
COMMIT;
\else
DO $$ BEGIN RAISE EXCEPTION 'Expected three verified seed communities and two trusted accounts'; END $$;
\endif
