-- Offline (database operator) only. No HTTP administrative role or public bootstrap endpoint.
\set ON_ERROR_STOP on
BEGIN;
SELECT (:'action' IN ('suspend','restore') AND EXISTS (SELECT FROM account WHERE handle=:'handle')) AS valid \gset
\if :valid
UPDATE account SET suspended=(:'action'='suspend'),credential_version=credential_version+1
WHERE handle=:'handle' AND suspended IS DISTINCT FROM (:'action'='suspend');
COMMIT;
\else
ROLLBACK;
\quit 1
\endif
