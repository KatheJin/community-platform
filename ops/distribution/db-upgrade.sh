#!/usr/bin/env bash
# Disposable data-directory compatibility check; both processes have no network.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted ]]
old=pgvector/pgvector:0.8.1-pg16@sha256:33198da2828a14c30348d2ccb4750833d5ed9a44c88d840a0e523d7417120337
new=communityplatform-db:pg16-demo
docker pull "$old"
volume=$(docker volume create)
name=forum-upgrade-"$GITHUB_RUN_ID"-"$GITHUB_RUN_ATTEMPT"
start(){
  docker run --name "$name" --network none -e "POSTGRES_PASSWORD=$(openssl rand -hex 24)" \
    -v "$volume:/var/lib/postgresql/data" -d "$1" >/dev/null
  for _ in {1..60}; do
    if docker exec "$name" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then return; fi
    sleep 1
  done
  return 1
}
sql(){ docker exec -i "$name" psql -XqAt -v ON_ERROR_STOP=1 -U postgres; }
start "$old"
sql <<'SQL'
CREATE EXTENSION vector;
CREATE TABLE sample (id int PRIMARY KEY, v vector(3));
INSERT INTO sample VALUES (1,'[1,0,0]'),(2,'[0,1,0]');
CREATE INDEX sample_cos ON sample USING hnsw(v vector_cosine_ops);
SQL
before=$(sql <<< "SELECT extversion FROM pg_extension WHERE extname='vector'")
docker stop "$name" >/dev/null
docker rm "$name" >/dev/null
start "$new"
[[ $(sql <<< "SELECT extversion FROM pg_extension WHERE extname='vector'") == "$before" ]]
sql <<< "ALTER EXTENSION vector UPDATE"
[[ $(sql <<< "SELECT current_setting('server_version_num')::int / 10000") == 16 ]]
[[ $(sql <<< "SELECT count(*) FROM sample") == 2 ]]
[[ $(sql <<< "SET enable_seqscan=off; SELECT id FROM sample ORDER BY v <=> '[0,1,0]' LIMIT 1") == 2 ]]
sql <<< "SELECT version(),extversion FROM pg_extension WHERE extname='vector'"
docker stop "$name" >/dev/null
docker rm "$name" >/dev/null
docker volume rm "$volume" >/dev/null
