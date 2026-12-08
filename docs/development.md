# Local development

Use the checked-out development branch, Java 25 (JAVA_HOME pointing to the JDK) and the committed Maven wrapper. On Windows use mvnw.cmd; on Linux/macOS use ./mvnw. From backend run the wrapper with test or spring-boot:run. The API defaults to http://127.0.0.1:18081. Override COMMUNITY_API_PORT before startup when necessary.

GET /actuator/health exposes aggregate status only. GET /api/health accepts the optional probe parameter overall (default), readiness or liveness. A healthy probe returns HTTP 200 with {"status":"UP"}; another status returns 503. Invalid parameters and MVC failures use application/problem+json with status, title and a safe detail. Use /api/health?probe=invalid to check validation. Probe responses disable caching.

Use INFO for lifecycle events, WARN for recoverable operational failures and ERROR for unexpected failures. Keep raw requests, query strings, tokens, connection credentials and post bodies out of logs. Client error details omit exception messages. Only health is exposed through Actuator.

The JUnit configuration selects Mockito's subclass mock maker. Current tests need no inline instrumentation or dynamically attached Java agent. Revisit startup agent configuration if future tests require inline mocking.

## PostgreSQL and Flyway

From the checkout root use Docker Compose v2+ with the project name communityplatform-dev from compose.yaml. Default loopback ports are 55432 (database), 18081 (API) and 15173 (Vite). If a port is occupied, choose a free one via COMMUNITY_DB_PORT, COMMUNITY_API_PORT or COMMUNITY_WEB_PORT. The data volume belongs exclusively to this Compose project.

Set COMMUNITY_DB_PASSWORD to a unique local password in the shell that starts both Compose and Maven. In PowerShell 7 use the following on first setup. Save the generated value in your own password manager and reuse it with the existing volume. PowerShell 5.1 users can set the variable from their password manager. Compose .env values are not automatically exported to Java.

```powershell
$env:COMMUNITY_DB_PASSWORD = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24))
docker compose up -d --wait postgres
$env:SPRING_PROFILES_ACTIVE = 'postgres'
cd backend
.\mvnw.cmd spring-boot:run
```

On POSIX shells export COMMUNITY_DB_PASSWORD and SPRING_PROFILES_ACTIVE=postgres and run the same Compose command, then ./mvnw spring-boot:run from backend. Stop the API with Ctrl+C. From the checkout root use docker compose stop postgres to retain data. Password changes for initialized volumes require updating the database role as well.

The default Spring environment starts without a database. With the postgres profile, Flyway validates and migrates before startup. The first migration creates only Flyway's history record. To verify in the running development container use docker compose exec postgres psql -U communityplatform_dev -d communityplatform_dev -c "SELECT version, success FROM flyway_schema_history". Integration tests allocate their own disposable container with a dynamic port.
