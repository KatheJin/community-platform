# Running the functional forum

Check out experiment/forum-mvp, based on cab7559. Use Temurin 25, Docker Compose v2+, Node 24 or later, and the committed Maven and npm lockfiles. Commands below start local services on loopback only. The postgres Spring profile is required for accounts and forum operations.

## Windows

In the first PowerShell window, start from the experiment checkout. Choose a unique password in your password manager on first use. Enter the same value for this volume on subsequent starts.

```powershell
$env:JAVA_HOME = 'C:\JDK'
$env:COMMUNITY_DB_PASSWORD = [Net.NetworkCredential]::new('', (Read-Host 'MVP database password' -AsSecureString)).Password
docker compose up -d --wait postgres
$env:SPRING_PROFILES_ACTIVE = 'postgres'
cd backend
.\mvnw.cmd spring-boot:run
```

In a second window, start in the checkout's frontend directory.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [the workspace](http://127.0.0.1:15173). Register a lowercase handle and a 12–128 character password, sign in, create a community, then create a board and publish a post. Use another browser profile or private window for a second account. Join a public community through its page. For a private community its owner or administrator admits the existing account by exact handle under **Manage community**. Ownership and assigned privileges apply only in their community.

The experiment's Compose project is communityplatform-mvp. Its volume is communityplatform-mvp_pgdata. The PostgreSQL database and local bootstrap user are both communityplatform_mvp. Its default host port is 55433. The API and web defaults are 18081 and 15173. Set COMMUNITY_DB_PORT before starting Compose and Java to change the database port. Set COMMUNITY_API_PORT for both Java and Vite when changing the API port, and COMMUNITY_WEB_PORT for Vite when changing the web port. PostgreSQL consumes POSTGRES_PASSWORD only when initializing an empty volume.

Stop Java and Vite with Ctrl+C. From the checkout root run `docker compose stop postgres` to retain data. On POSIX shells export the equivalent variables and use `./mvnw`, `npm` and `npx`.

## Separate demonstration environment

From the checkout root open a fresh PowerShell. Set COMMUNITY_DB_PORT=55434 and COMMUNITY_API_PORT=18082 in that shell, set a separate database password as above, and run `docker compose -p communityplatform-demo up -d --wait postgres`. Start the postgres-profile backend from that shell. In the frontend shell set COMMUNITY_API_PORT=18082 and COMMUNITY_WEB_PORT=15174, then run the following from frontend.

```powershell
npm.cmd ci
npm.cmd run demo
npm.cmd run dev
```

The generator uses the loopback API and creates two unique handles, random passwords, a new community, a board, a post and a reply per invocation. It reads back the discussion before printing account credentials to that terminal. Keep those credentials private. The optional `--verify` flag suppresses credentials. CI runs this mode against its disposable stack. Use the printed community path at http://127.0.0.1:15174. Stop the demo database with `docker compose -p communityplatform-demo stop postgres` in its original environment.

## Verification commands

| Directory | Command on Windows | Dependencies |
| --- | --- | --- |
| backend | `.\mvnw.cmd test` | JDK 25, Maven dependencies |
| backend | `.\mvnw.cmd verify` | Also a running Docker engine; Failsafe uses disposable PostgreSQL 16 |
| frontend | `npm.cmd ci`, `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build` | Node 24+ |
| frontend | `npx.cmd playwright install chromium`, `npm.cmd run test:e2e` | Running postgres-profile API, available Vite port; Playwright starts its own Vite server |

Playwright creates real accounts and discussions. Point it at a disposable test or demo API. The CI connectivity job starts its own Compose stack and checks the Flyway checkpoint before testing. Error responses use 400 for invalid input, 401 for missing authentication on protected endpoints, 403 for forbidden actions or invalid CSRF, 404 for invisible/missing resources, and 409 for stale versions or incompatible state.
