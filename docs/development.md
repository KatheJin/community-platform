# Foundation development notes

For the functional experiment use [the MVP runbook](mvp-development.md). The following environment names describe the foundation branch.

Use the checked-out development branch, Java 25 (JAVA_HOME pointing to the JDK) and the committed Maven wrapper. On Windows use mvnw.cmd; on Linux/macOS use ./mvnw. From backend run the wrapper with test or spring-boot:run. The API defaults to http://127.0.0.1:18081. Override COMMUNITY_API_PORT before startup when necessary.

GET /actuator/health exposes aggregate status and the two public probe group names. It omits component names and diagnostic details. GET /api/health accepts the optional probe parameter overall (default), readiness or liveness. A healthy probe returns HTTP 200 with {"status":"UP"}; another status returns 503. Invalid parameters and MVC failures use application/problem+json with status, title and a safe detail. Use /api/health?probe=invalid to check validation. Probe responses disable caching.

Use INFO for lifecycle events, WARN for recoverable operational failures and ERROR for unexpected failures. Keep raw requests, query strings, tokens, connection credentials and post bodies out of logs. Client error details omit exception messages. Only health is exposed through Actuator.

Surefire loads the Boot-managed Mockito jar as a startup agent in the test JVM. This supports inline mocking on Java 25 without dynamic self-attachment. The application JVM does not need the agent.

## PostgreSQL and Flyway

From the checkout root use Docker Compose v2+ with the project name communityplatform-dev from compose.yaml. Default loopback ports are 55432 (database), 18081 (API) and 15173 (Vite). If a port is occupied, choose a free one via COMMUNITY_DB_PORT, COMMUNITY_API_PORT or COMMUNITY_WEB_PORT. The data volume belongs exclusively to this Compose project.

Set COMMUNITY_DB_PASSWORD to a unique local password in the shell that starts both Compose and Maven. Use the following once in Windows PowerShell 5.1 or PowerShell 7. Store the generated value in your password manager and set the same environment variable on later starts with this volume. Compose .env values are not automatically exported to Java.

```powershell
$bytes = New-Object byte[] 24
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
$env:COMMUNITY_DB_PASSWORD = [Convert]::ToBase64String($bytes)
docker compose up -d --wait postgres
$env:SPRING_PROFILES_ACTIVE = 'postgres'
cd backend
.\mvnw.cmd spring-boot:run
```

On POSIX shells export COMMUNITY_DB_PASSWORD and SPRING_PROFILES_ACTIVE=postgres and run the same Compose command, then ./mvnw spring-boot:run from backend. Stop the API with Ctrl+C. From the checkout root use docker compose stop postgres to retain data. Password changes for initialized volumes require updating the database role as well.

The default Spring environment starts without a database. With the postgres profile, Flyway validates and migrates before startup. The first migration creates only Flyway's history record. To verify in the running development container use docker compose exec postgres psql -U communityplatform_dev -d communityplatform_dev -c "SELECT version, success FROM flyway_schema_history". Integration tests allocate their own disposable container with a dynamic port.

## Browser workspace

Use Node 24 or newer. From frontend, install dependencies with npm ci, then npm run dev. In Windows PowerShell use npm.cmd in place of npm. Open http://127.0.0.1:15173/status with the API running. Choose **Check again** to request a fresh status; stopping the API must produce an error on the next check.

Vite serves the client on loopback and proxies /api/ to the loopback backend. Export the same COMMUNITY_API_PORT for both processes when overriding it. No cross-origin browser permission is required. Production hosting must route /api/ to the backend and other browser routes to index.html. Vite's development proxy is not part of the production bundle.

## Regression commands

| Working directory | Windows PowerShell | Purpose |
| --- | --- | --- |
| backend | `.\mvnw.cmd test` | Context, MVC validation, health responses, error contracts and CORS |
| backend | `.\mvnw.cmd verify` | The same tests plus packaging and Testcontainers PostgreSQL migration checks; Docker must be running |
| frontend | `npm.cmd ci` | Install the committed dependency lock |
| frontend | `npm.cmd run typecheck` | Strict TypeScript configuration and source checks |
| frontend | `npm.cmd test` | API client success, failure, malformed data and cancellation |
| frontend | `npm.cmd run build` | Type checks and Vite production output |
| frontend | `npx.cmd playwright install chromium`, then `npm.cmd run test:e2e` | Start Vite and exercise the UI against an already running backend; stop any other instance of Vite first |

Use ./mvnw, npm and npx on Linux. Foundation CI runs Node 24 and Temurin 25. Inspect PostgreSQL integration results under backend/target/failsafe-reports and JUnit results under backend/target/surefire-reports.

For a quick manual check with the API running, run `curl.exe -i http://127.0.0.1:18081/api/health` and `curl.exe -i "http://127.0.0.1:18081/api/health?probe=invalid"`. Expect 200 and 400 respectively. Run `curl.exe -i http://127.0.0.1:15173/api/health` with Vite running to exercise the proxy.
