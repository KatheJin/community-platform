# Running the release candidate

## Windows acceptance

Use a checkout of the RC branch. Requirements are Git, Python 3.10+, Docker Desktop with Linux containers, Compose v2 with `--wait`, disk space for images and a network connection on the first build. On Linux the launcher also uses `iproute2`. OpenSSL is optional locally; if absent, the launcher creates the test certificate inside a temporary network-disabled container.

```powershell
python ops/portfolio/release.py start
python ops/portfolio/release.py status
Start-Process https://localhost:18541
```

Explore the three sample communities anonymously. Switch languages, reload, change sort, open a board and filter by a tag. Try a hybrid search with the encoder off and check the fallback notice. The synthetic sample authors have no published passwords. To verify an authenticated journey:

```powershell
python ops/portfolio/release.py start --live --port 18542
Start-Process https://localhost:18542
```

Register two disposable accounts in separate browser profiles. As owner, create a community, board and tagged post. Join as the reader, reply and bookmark. In management, remove access to a private board and refresh the reader's bookmarks. Change the owner's password and verify that another signed-in browser asks for fresh credentials. The client's earlier manual acceptance concerned the pre-RC build; these are instructions for a new walkthrough.

```powershell
python ops/portfolio/release.py stop --live
python ops/portfolio/release.py stop
```

Stop is scoped to the selected portfolio project and retains volumes. Starting the demo again reapplies missing sample discussions by key. New or edited production data is never a seed target. For an entirely fresh demo, use an isolated VM or CI runner. The launcher checks Docker subnet allocations and host routes at creation. A port collision must be resolved by choosing a free `--port` on the first start or editing the saved portfolio configuration while that stack is stopped. Repeated starts reuse that file.

## Observability and optional encoder

`python ops/portfolio/release.py start --monitor` enables private Prometheus and Grafana; open http://127.0.0.1:18543 and use the stack-specific Grafana admin password in `.portfolio/portfolio_demo/stack.env`. The optional dashboard has UID `forum-rc`. Keep this file and the scrape token accessible only to the operator. Bind the admin UI to loopback; use a secure administrative tunnel if managing a remote machine. Never attach its credentials to a portfolio demonstration. [Dashboard definition](../../ops/portfolio/dashboard.json)

The standalone encoder is disabled by default. Only use `--semantic` after provisioning the exact pinned, hash-checked files under `.search-model/` via the search runbook. On a resource-limited host, keep the model off. Full text, keyword search, posts and membership work independently. [Encoder instructions](../search-runbook.md)

## Single-host Linux deployment plan

This is a deployment rehearsal and operator guide. A public endpoint, server and domain must be supplied separately by the owner.

1. On a dedicated Linux host, install Docker Engine, Compose v2, Python and iproute2. Clone the reviewed Git revision. Restrict access to the Docker socket, checkout, backups and generated secrets. Store the Git SHA, resolved image digests and backup ID before changing versions.
2. Run `python3 ops/portfolio/release.py init`. It allocates the isolated project configuration without starting services. For a writable installation add `--live` to every applicable command. Use an independent host or distinct project from development.
3. Install the real certificate chain in `.portfolio/portfolio_demo/tls/cert.pem` and its private key in `key.pem`. Both must exist before the first public start. Use an operator-managed certificate renewal process. The default 30-day localhost certificate is for local tests.
4. Keep the generated bind address at loopback for a rehearsal. Only after publication approval, set `PORTFOLIO_BIND=0.0.0.0` and `PORTFOLIO_PORT=443` in that project's `stack.env`. Limit security-group ingress to HTTPS and a separately controlled administration path. Keep database, application, scrape and encoder ports internal. If adding another proxy, review rate-limit identity and trusted headers.
5. Run `python3 ops/portfolio/release.py start`; inspect `status`, verify TLS hostname and `GET /api/health?probe=readiness`, open a discussion and verify protected actions. For an existing certificate update, reload the web container for this compose project after validating the pair. Monitor disk, database connections and HTTP errors. The sample single-host setup has one database and one application instance. An application restart requires users to sign in again.
6. Keep secrets out of Git, CI logs, shell history and image layers. Use OS access controls on the operator directory, encrypted storage for off-host backups and a policy for retention and restore rehearsals. A database password rotation needs matching PostgreSQL role changes and application configuration. Changing bootstrap environment variables alone does not rotate an existing role.

## Backup, restore and rollback

```sh
python ops/portfolio/release.py backup --file portfolio-before-upgrade.dump
python ops/portfolio/release.py restore --file portfolio-before-upgrade.dump
python ops/portfolio/release.py verify
```

Choose a new file for each backup. Restore creates and prints a new `portfolio_verify_*` database inside this isolated cluster. A failed restore leaves the candidate available for operator inspection. The writable installation requires `--live` and a separately named backup. `verify` restarts only the read-only demo's database and application and checks seeded content persistence. CI also compares row counts and sorted content digests for every public table across an isolated restore. Small-fixture hashing is intended for rehearsal.

For rollback, stop writes, retain the failing release's database and backup, and use the last compatible code and **pre-upgrade backup** in a fresh installation. Use a fresh target volume, initialized with its own credentials and empty database, restore the old snapshot to a new database, point the previous API at that restored database with an operator-owned Compose override, then run health, migration history and scoped data checks before switching the reverse proxy. Preserve both environments until review. Rehearse this cutover for the target host before accepting user data. Recovery from loss of the entire host also requires an independently stored dump, role/bootstrap configuration and TLS recovery material.

## Verification commands

```powershell
Push-Location backend
.\mvnw.cmd --batch-mode --no-transfer-progress verify
Pop-Location
Push-Location frontend
npm.cmd ci
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
Pop-Location
python ops/portfolio/api.py --check
python ops/portfolio/history_check.py
```

Testcontainers requires an available Docker engine. The complete authenticated Playwright run needs an isolated writable test database, Java API and Vite configuration. The connectivity job starts them on a disposable runner. The portfolio job separately drives Chromium against the built HTTPS image. Use the PR checks for both journeys on a shared development machine. [Workflow and exact environment](../../.github/workflows/ci.yml)
