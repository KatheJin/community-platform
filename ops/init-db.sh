#!/usr/bin/env bash
set -eu
psql --no-psqlrc --set=ON_ERROR_STOP=1 --username postgres --dbname communityplatform_beta <<'SQL'
\getenv app_password BETA_DB_PASSWORD
CREATE ROLE forum_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'app_password';
ALTER DATABASE communityplatform_beta OWNER TO forum_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO forum_app;
SQL
