#!/usr/bin/env bash
set -eu
psql --no-psqlrc --set=ON_ERROR_STOP=1 --username postgres --dbname "$POSTGRES_DB" <<'SQL'
\getenv app_password BETA_DB_PASSWORD
CREATE EXTENSION vector;
CREATE ROLE forum_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'app_password';
\getenv app_db POSTGRES_DB
ALTER DATABASE :"app_db" OWNER TO forum_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO forum_app;
SQL
