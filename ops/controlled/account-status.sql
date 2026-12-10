-- Offline (database operator) only. No HTTP administrative role or public bootstrap endpoint.
\set ON_ERROR_STOP on
BEGIN;
SELECT (:'action' IN ('suspend','restore') AND EXISTS (SELECT FROM account WHERE handle=:'handle')) AS valid \gset
\if :valid
WITH changed AS (
  UPDATE account SET suspended=(:'action'='suspend'),credential_version=credential_version+1
  WHERE handle=:'handle' AND suspended IS DISTINCT FROM (:'action'='suspend') RETURNING handle
) INSERT INTO platform_event(action,target) SELECT :'action',handle FROM changed;
COMMIT;
\else
DO $$ BEGIN RAISE EXCEPTION 'Expected an existing handle and action suspend or restore'; END $$;
\endif
