#!/usr/bin/env bash
set -euo pipefail
umask 077
export COMMUNITY_DB_PASSWORD="$(openssl rand -hex 24)"
export COMMUNITY_AUTH_REGISTRATIONSPERMINUTE=120 COMMUNITY_AUTH_LOGINSPERMINUTE=120
export SPRING_PROFILES_ACTIVE=postgres SEARCH_INDEX_ENABLED=true
export SEARCH_EXPERIMENT=1 SEARCH_DSN="postgresql://communityplatform_search:${COMMUNITY_DB_PASSWORD}@127.0.0.1:55437/communityplatform_search"
mkdir -p .search-results
docker compose up -d --wait postgres
python embedding/runtime.py .search-model > "$RUNNER_TEMP/encoder.log" 2>&1 &
export ENCODER_PID=$!
java -jar api-build/*.jar > "$RUNNER_TEMP/search-api.log" 2>&1 &
api_pid=$!
trap 'kill "$api_pid" "$ENCODER_PID" 2>/dev/null || true; docker compose down' EXIT
if ! curl --retry 40 --retry-connrefused --retry-delay 1 -fsS http://127.0.0.1:18081/api/health; then
  tail -100 "$RUNNER_TEMP/search-api.log"; exit 1
fi
python -m unittest discover -s evaluation
if [[ "${SEARCH_FULL_EXPERIMENT:-1}" == "1" ]]; then
  python evaluation/measure.py
  python evaluation/restore.py
  python evaluation/large_real.py
  python evaluation/scale.py
  python evaluation/evidence.py
fi
(cd frontend && SEARCH_REAL=1 npm run test:e2e -- search.spec.ts private-board.spec.ts)
