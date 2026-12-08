#!/usr/bin/env bash
# Exercise a stock PG16 data directory with the pgvector PG16 server on a disposable runner.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true ]] || { echo 'Requires an isolated Actions runner'; exit 2; }
suffix="$(openssl rand -hex 10)"
volume="communityplatform-search-upgrade-${suffix}"
old="communityplatform-search-stock-${suffix}"
new="communityplatform-search-vector-${suffix}"
export POSTGRES_PASSWORD="$(openssl rand -hex 24)"
docker volume create --label "forum.search.experiment=${suffix}" "$volume" >/dev/null
start_db() {
  docker run --detach --name "$1" --network none --label "forum.search.experiment=${suffix}" \
    --mount "type=volume,source=${volume},target=/var/lib/postgresql/data" \
    -e POSTGRES_PASSWORD -e POSTGRES_INITDB_ARGS='--locale=C' "$2" >/dev/null
  for attempt in $(seq 1 60); do
    # During initialization the entrypoint temporarily accepts socket connections.
    if docker exec "$1" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then return; fi
    sleep 1
  done
  return 1
}
sql() { docker exec -i "$1" psql -X -U postgres -v ON_ERROR_STOP=1 -At; }
start_db "$old" postgres:16
[[ "$(echo 'show server_version_num' | sql "$old")" =~ ^16 ]]
echo "create table historical_search_marker(id int primary key,body text); insert into historical_search_marker values(41,'引き継ぎ');" | sql "$old" >/dev/null
docker stop --time 45 "$old" >/dev/null
start_db "$new" pgvector/pgvector:0.8.1-pg16
[[ "$(echo 'show server_version_num' | sql "$new")" =~ ^16 ]]
[[ "$(echo 'select body from historical_search_marker where id=41' | sql "$new")" == '引き継ぎ' ]]
echo "create extension vector; alter table historical_search_marker add column embedding vector(384);" | sql "$new" >/dev/null
[[ "$(echo "select extversion from pg_extension where extname='vector'" | sql "$new")" == '0.8.1' ]]
docker stop --time 45 "$new" >/dev/null
echo 'Stock PostgreSQL 16 data directory reopened with pgvector 0.8.1; original UTF-8 row and new vector type verified.'
