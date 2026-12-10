# Controlled forum operations

Run commands from the imported, digest-verified runtime. Use a dedicated Linux host or disposable VM, a private terminal and a protected project directory. The Compose project is `communityplatform-lowcost`. A second installation with that name belongs on a different Docker engine. The [Ubuntu guide](ubuntu-demo.md) covers the original V14 runtime, TLS and storage. The [HTTP guide](http-redirect.md) covers HTTP-01 and renewal. Keep one API process and leave the encoder and monitoring stack off on the small host.

## Closed maintenance and custody

1. Record the current release/image IDs, certificate identity, disk space, available memory and database size. Preserve the prior release archive, its checksum, protected configuration, an encrypted pre-upgrade dump and its independent restore off host. Allow space for the current database, a full restore, WAL, both image sets and backups.
2. Restrict access to the operator for the maintenance window. Stop the old API. Leave the database on its internal network. Never recreate its volume. For a fresh installation of the read-only baseline use its normal start/seed procedure once. For a real upgrade keep existing data.
3. Independently verify the two people taking custody and the three community IDs. Choose two unused handles. Each operator enters a different password at a trusted, unrecorded interactive terminal. The tool inserts a new account and refuses to replace an existing one. A conflict requires resolving who controls the handle. Keep passwords in each operator's password manager.

```bash
dc=(docker compose -p communityplatform-lowcost --env-file .lowcost/stack.env -f compose.lowcost.yaml)
"${dc[@]}" stop api
"${dc[@]}" up --no-build --pull never -d --wait db
read -r -p 'First verified handle: ' STEWARD_A
read -r -p 'Second verified handle: ' STEWARD_B
python3 ops/controlled/steward.py "$STEWARD_A"
python3 ops/controlled/steward.py "$STEWARD_B"
"${dc[@]}" exec -T db psql -X -U postgres -d portfolio_demo \
  -v steward_a="$STEWARD_A" -v steward_b="$STEWARD_B" <ops/controlled/custody.sql
```

The transaction gives Systems Workshop and Interface Studio to the first handle and Field Notes to the second. It validates the three distinct seed names, account identities and two-community owner cap. A rerun of custody accepts already-transferred ownership by the same stewards. Account creation itself always requires an unused handle. Review existing administrators, moderator duties and delegated grants by tenant before admission.

4. Verify the saved NGINX HTTPS API configuration overwrites `X-Real-IP` with `$remote_addr`. Regenerate the HTTP overlay using the target's bridge, validate NGINX configuration and reload Web. Confirm only Web publishes ports. Keep these explicit settings in the protected `.lowcost/stack.env`. Set permissions to 0600 and use an operator shell without exported gate overrides.

```dotenv
FORUM_READ_ONLY=true
FORUM_REGISTRATION=false
FORUM_WRITES=false
```

5. Enable the controlled marker and start. The preparation step runs Flyway in a one-shot process with the existing schema owner, then installs the runtime grants. It generates a separate random `FORUM_RUNTIME_PASSWORD` in the protected env file. The long-running API uses `forum_runtime` with Flyway disabled. Registration and write gates apply after the API restarts. Treat the env file, backups and Docker socket as privileged. Stop and investigate if migrations, ownership checks or grants fail. Preserve both the previous snapshot and current database.

```bash
touch .lowcost/controlled
bash ops/lowcost/demo start
bash ops/lowcost/demo status
```

Check the authenticated TLS connection and `/api/site`. Expect `controlled=true, demo=true, registration=false, writes=false`. Confirm the following on the project database using the host operator login. Check the returned IDs against the pre-upgrade inventory. There should be three rows with the two named owners and every owner eligible.

```sql
SELECT c.id,c.name,c.owner_handle,
       t.handle IS NOT NULL AND NOT a.suspended AS eligible_owner
FROM protected_community p JOIN community c USING(id)
JOIN account a ON a.handle=c.owner_handle
LEFT JOIN trusted_steward t ON t.handle=a.handle ORDER BY c.id;
SELECT usename,count(*) FROM pg_stat_activity
WHERE datname=current_database() GROUP BY usename;
```

## Acceptance and staged opening

On an operator-only origin first set read-only false, registration false and writes false. Recreate only the API with the controlled Compose overlay. Have each steward sign in through HTTPS and confirm their actual communities. On the isolated copy enable writes with registration still closed to verify a member's post/reply, a private board denial, quota feedback and moderation. Exercise registration independently and return the copy to closed mode. Test the pipeline below on the recovery machine. Keep public registration and mutations closed until the named operator records host acceptance and security disposition. After that decision, enable existing-account writes first and registration separately. Capture the effective flags from `/api/site` after each change.

```bash
ctl=("${dc[@]}" -f compose.controlled.yaml)
"${ctl[@]}" up --no-build --pull never -d --no-deps --force-recreate --wait api
free -m
df -h .
mapfile -t forum_services < <("${ctl[@]}" ps -q)
(( ${#forum_services[@]} > 0 )) && docker stats --no-stream "${forum_services[@]}"
"${ctl[@]}" ps
"${ctl[@]}" exec -T db psql -X -U postgres -d portfolio_demo -c \
  "select pg_size_pretty(pg_database_size(current_database())), (select count(*) from pg_stat_activity)"
```

Record baseline and peak memory, service restart counts, kernel/cgroup OOM events, disk/WAL growth, database connections, observed HTTPS p95 and unexpected 5xx around each stage and one peak period. Compare with the candidate's measured workload and the actual 909 MiB host. Freeze immediately for an OOM, inconsistent quotas or permissions, failed recovery, or repeated application/DB errors. Pause the staged opening if free space cannot cover a restore and WAL, unexpected restarts occur or latency and memory pressure persist. Investigate response times together with actual request rate. Keep minimal timestamp/status aggregates; exclude credentials, session cookies and request bodies.

## Emergency actions, recovery requests and retention

```bash
bash ops/controlled/freeze.sh
# Verify /api/site reports demo=true, registration=false and writes=false.
"${ctl[@]}" exec -T db psql -X -U postgres -d portfolio_demo \
  -v handle="$TARGET_HANDLE" -v action=suspend <ops/controlled/account-status.sql
"${ctl[@]}" exec -T db psql -X -U postgres -d portfolio_demo \
  -v tenant="$TENANT_ID" -v post="$POST_ID" -v reply="$REPLY_ID" <ops/controlled/hide.sql
```

Freeze stops the API before persisting all three closed flags and recreating that one service. If it fails, keep the API stopped while resolving the error. Confirm DB and volume identity before restarting. Set `REPLY_ID=0` to hide the whole post, otherwise use the exact reply ID in that tenant and post. Verify the public view and check the resulting `platform_event` target. Record a minimal incident reference separately, without quoting sensitive content. Suspension invalidates active sessions. An authorized operator can run `action=restore` after review. Routine reports, moderation decisions and appeals retain the existing community workflow.

Logged-in users can change their password using the existing password. Lost access requires independent proof established before the loss, such as existing verified operator custody. A handle, knowledge of a public post or a newly supplied email is insufficient. Without proof leave the credential and ownership untouched. For verified recovery, suspend if needed, document the decision and arrange a supervised reset using a separately reviewed offline process. The bootstrap command cannot replace a credential. No email recovery, universal reset password or public platform-admin endpoint is supplied.

For verified deletion requests record the scope and decision. Check ownership and transfer requirements, authorship, moderation evidence, retention obligations and outstanding backups. Suspend to stop access if requested. A suspension or hidden post still occupies its quota. There is no automatic account/content expiry or unattended destructive purge. Communicate exactly what was removed, retained or deferred. Keep a protected record of approved deletions and reapply them before reopening a restored historical snapshot. Apply the operator's retention policy to backups independently.

## Encrypted off-host backup and verified recovery

Use an existing recovery workstation and storage under the operator's control. Install `age` on both Linux machines. Generate the private identity on the recovery workstation, store an additional offline copy securely, and place only the public recipient file on the forum host. Keep a trusted record of both release archive hashes and store the archives independently before Actions retention expires.

```bash
# Recovery workstation
umask 077
age-keygen -o forum-recovery.key
age-keygen -y forum-recovery.key >forum-recipients.txt
# Forum host after installing ONLY the recipient file
bash ops/controlled/encrypted-backup.sh /mnt/forum-backups /etc/communityplatform/forum-recipients.txt
```

Each successful generation contains an encrypted consistent custom-format PostgreSQL dump, an independently encrypted configuration/TLS archive and SHA256SUMS. The script prints the manifest digest and path only after both files verify. Record that digest through a separate trusted channel. Freeze writes and configuration changes for a cutover snapshot. A routine live dump reflects its own database snapshot time. The config archive does not contain the off-host decryption key, Docker images, OS configuration or Certbot account/renewal state. Back up the latter separately with restricted access or plan authorized reissuance before cutover.

Transfer the complete generation to existing independent storage over authenticated SSH or by removable media. For example, from a network that can reach the workstation use `scp -rp "$GENERATION" "$BACKUP_DEST/"` with a verified host key and a destination limited to encrypted backups. Alternatively, use a restricted SFTP reader with access only to completed ciphertext. A copy on the forum instance alone is insufficient. Compare the destination to the independently retained digest. Choose a retention window, frequency and accountable operator before opening. Daily copies imply up to about 24 hours of loss only when transfer succeeds daily. Track the last *off-host verified* timestamp, free space and restore duration. Keep the previous good generation when a transfer or recovery fails.

To use the existing mounted-disk systemd timer for encrypted generations, install a service drop-in overriding the existing plaintext ExecStart, then reload systemd and check a real transferred generation. Keep the mount condition. Adapt paths to the installed runtime.

```ini
[Service]
ExecStart=
ExecStart=/bin/bash ops/controlled/encrypted-backup.sh /mnt/forum-backups /etc/communityplatform/forum-recipients.txt
```

On a separate recovery machine, in a private directory on encrypted storage, run the following with a previously verified runtime. Require the successful exit and the RECOVERED marker. Keep the plaintext recovery directory private and remove it after the retention decision. The recovery identity remains off the source host.

```bash
bash ops/controlled/recover-backup.sh "$GENERATION" "$IDENTITY" "$EXPECTED_MANIFEST_SHA256" "$NEW_PRIVATE_DIR"
test -f "$NEW_PRIVATE_DIR/RECOVERED"
```

On a **new, isolated, empty Docker engine**, restore the recovered protected configuration to the candidate runtime, select loopback-only port bindings and closed gates, and check for subnet conflicts. Start only the DB and confirm that the fresh volume belongs exclusively to the recovery project. Run the one-shot preparation on this empty placeholder to create the cluster roles required by the dump. Keep a copy of the recovered config and compare its credential verifiers by logging in through the recovered application. The following commands are for this recovery engine only.

```bash
dc=(docker compose -p communityplatform-lowcost --env-file .lowcost/stack.env -f compose.lowcost.yaml)
# The database entrypoint reads this public initialization script as the postgres user.
chmod 0644 ops/portfolio/init-db.sh
python3 ops/controlled/prepare-db.py
verification_db=$(bash ops/lowcost/demo restore "$NEW_PRIVATE_DIR/database.dump")
[[ $verification_db =~ ^lowcost_verify_[0-9a-f]{16}$ ]] || exit 1
# Inspect the restored database before selecting it. The API must still be stopped.
"${dc[@]}" exec -T db psql -X -v ON_ERROR_STOP=1 -U postgres -d "$verification_db" -c \
  "select version,success from flyway_schema_history order by installed_rank desc limit 1"
"${dc[@]}" exec -T db psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
  -v restored="$verification_db" <<'SQL'
BEGIN;
ALTER DATABASE portfolio_demo RENAME TO recovery_empty_placeholder;
ALTER DATABASE :"restored" RENAME TO portfolio_demo;
COMMIT;
SQL
touch .lowcost/controlled
bash ops/lowcost/demo start
```

Preserve the placeholder until recovery acceptance. The recovery engine may have a different bridge gateway. Regenerate the HTTP overlay for its actual bridge before checking redirects or enabling HTTP-01. Check the dump inventory, every table's count and content digest against a closed reference snapshot where available, the three owners, quotas, login and protected grants. Record functional checks in addition to checksums. The rollback rehearsal exercises rejection of a different private key and damaged ciphertext. Exercise the same transfer to an actual second device before approving release.

## Rollback

Freeze, take and independently verify a post-upgrade encrypted backup, and preserve the entire controlled database. Staying read-only on the same schema preserves all accepted writes. For binary rollback import the verified previous release and use a **separate restored pre-V15 database** and its matching protected config. Keep the post-upgrade snapshot available for reconciliation. Never seed a restored business database. For a full recovery, bring up the recovered database and API with a separately verified runtime on an isolated engine, stop all API writers before any database switch and keep the old instance/volume for reversal. Validate TLS, HTTP 308, current certificate, flags, login policy and content checksums. The V14 snapshot cannot serve subsequent V15 writes. Record the exact write cutoff and communicate the reconciliation decision before returning traffic.
