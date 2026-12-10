#!/usr/bin/env bash
set -euo pipefail
test -e /opt/guest-budget-test && test -e /opt/controlled-budget-test
q(){ docker compose -p communityplatform-lowcost --env-file .lowcost/stack.env -f compose.lowcost.yaml exec -T db psql -XqAt -v ON_ERROR_STOP=1 -U postgres -d portfolio_demo "$@"; }
q <ops/controlled/ci/fill.sql
last="insert into reply(community_id,post_id,author,body) select community_id,id,author,'Final slot' from post order by id limit 1"
q -c "$last" >/tmp/race-a 2>&1 & first=$!
q -c "$last" >/tmp/race-b 2>&1 & second=$!
winners=0
if wait "$first"; then ((winners+=1)); else grep -q 'Resource quota exceeded' /tmp/race-a; fi
if wait "$second"; then ((winners+=1)); else grep -q 'Resource quota exceeded' /tmp/race-b; fi
test "$winners" = 1
test "$(q -c 'select (select count(*) from account),(select count(*) from community),(select count(*) from board),(select count(*) from post),(select count(*) from reply)')" = '10000|100|1000|10000|50000'
q <ops/controlled/ci/boundaries.sql
