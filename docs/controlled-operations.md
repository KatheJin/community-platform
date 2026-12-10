# Controlled forum · operator runbook

Use a dedicated isolated clone of the deployment and a separately named volume while rehearsing. Keep the currently deployed read-only images, runtime files, configuration and verified pre-upgrade dump. The [Ubuntu guide](ubuntu-demo.md) covers TLS, internal networking, scan identity and isolated restore. The [HTTP guide](http-redirect.md) covers standalone renewal. Keep the model, Prometheus and Grafana off.

1. Install the scanned candidate runtime on an isolated host. Start the existing read-only configuration, seed once for a fresh installation, verify the three communities, and perform backup plus a complete restore comparison. Never seed a copy of a controlled business database.
2. Provision two named trusted operator-controlled accounts on the isolated staging system using normal registration through a loopback-only maintenance instance. Keep credential material off the command line. Verify both identities and community memberships before handover. For a real migration, provision verified accounts during a closed maintenance window. The following commands assume a root shell in the runtime directory, with the project name, database and env file from the existing runbook.

```bash
dc=(docker compose -p communityplatform-lowcost --env-file .lowcost/stack.env -f compose.lowcost.yaml)
# Set STEWARD_A and STEWARD_B to distinct existing, verified handles.
"${dc[@]}" exec -T db psql -X -U postgres -d portfolio_demo \
  -v steward_a="${STEWARD_A:?}" -v steward_b="${STEWARD_B:?}" <ops/controlled/custody.sql
touch .lowcost/controlled
bash ops/lowcost/demo start
```

3. Before enabling the marker on an upgraded installation, review the effective HTTPS `/api/` location in the saved NGINX configuration. Install the candidate configuration with `proxy_set_header X-Real-IP $remote_addr;`, regenerate the HTTP overlay for its bridge, validate `nginx -t` and reload Web. Keep the API port unpublished. The start command checks the saved configurations for the overwrite. The marker selects the controlled Compose overlay. V15 counts and validates existing rows, pins stewardship and installs quotas. Verify /api/site reports controlled=true, demo=true, registration=false and writes=false. Investigate a failed migration with the service closed. Preserve every account and discussion.
4. Exercise independent gates only on the isolated installation. FORUM_READ_ONLY, FORUM_REGISTRATION and FORUM_WRITES belong in its protected .lowcost/stack.env. Restart the API to apply a configuration change; the existing web, DB, TLS and volume remain in place. Emergency closure sets read-only true, registration false and writes false, then recreates the API. Do not change these switches on the public host until authorized.
5. For host-only moderation, pass an existing handle and action (suspend or restore) to ops/controlled/account-status.sql via the same psql invocation. Suspending rejects new logins and invalidates active sessions. For emergency content removal, pass numeric tenant, post and reply (0 for the post) to ops/controlled/hide.sql. The regular report, appeal and review interfaces remain available to authorized participants. Review operator actions in platform_event. Keep credentials, database ports and the Docker socket private.
6. Review resource_usage and free disk space during operations. Back up regularly and restore to a separate target. Verify every table's row count and content digest and verify login with a designated test account. Save the matching scanned runtime, protected configuration and the backup separately from the instance.

## Handoff before a public opening

While the site is closed, compare the protected community IDs and current owners with the three original communities in the pre-upgrade snapshot and the independently verified operator handles. Check that each owner can sign in to the isolated copy. Review administrators, moderator duties and delegated board grants for those communities. The following read-only inventory identifies the protected owners and whether each account is eligible.

```sql
SELECT c.id, c.name, c.owner_handle,
       (t.handle IS NOT NULL AND NOT a.suspended) AS eligible_owner
FROM protected_community p
JOIN community c USING (id)
JOIN account a ON a.handle = c.owner_handle
LEFT JOIN trusted_steward t ON t.handle = a.handle
ORDER BY c.id;
```

Keep the exact candidate archive, previous archive, both transport hashes and protected database/configuration backups on independent storage. Test recovery from that storage. Record the restore time, snapshot timestamp and the last accepted write. GitHub Actions artifacts expire on the dates listed in the evidence.

The 1 GiB VM and the 909 MiB host have different available memory. On a separately authorized host acceptance, record available memory, OOM/restarts, database connections, disk space for WAL and a restore, request latency and error rates during representative sign-in and write traffic. Keep registration and writes closed pending the host results, a named moderation contact and an explicit decision on the outstanding DB findings.

## Rollback

Close registration and writes first. Back up the current controlled database and verify a separate restore before changing anything. A read-only freeze using the same controlled schema retains all accepted writes. A binary/schema rollback uses the previous verified image set and a **separate restored pre-V15 database**; preserve the newer database and its subsequent writes for reconciliation. Never run an old writable application against V15 or roll back by deleting Flyway rows. Verify TLS, 308, read-only API, credential handling and content checksums before switching traffic. The whole-guest test exercises the compatibility profile. The separate rollback job imports both exact archived binaries, refuses a three-community owner during migration, compares the two restored databases, then serves the restored V14 snapshot with the prior release binary. Preserve the verified previous archive off-host: its short-lived Actions artifact can expire. If unavailable the rollback job fails closed.
