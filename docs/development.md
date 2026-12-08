# Local development

Use the checked-out development branch, Java 25 (JAVA_HOME pointing to the JDK) and the committed Maven wrapper. On Windows use mvnw.cmd; on Linux/macOS use ./mvnw. From backend run the wrapper with test or spring-boot:run. The API defaults to http://127.0.0.1:18081. Override COMMUNITY_API_PORT before startup when necessary.

GET /actuator/health exposes aggregate status only. GET /api/health accepts the optional probe parameter overall (default), readiness or liveness. A healthy probe returns HTTP 200 with {"status":"UP"}; another status returns 503. Invalid parameters and MVC failures use application/problem+json with status, title and a safe detail. Use /api/health?probe=invalid to check validation. Probe responses disable caching.

Use INFO for lifecycle events, WARN for recoverable operational failures and ERROR for unexpected failures. Keep raw requests, query strings, tokens, connection credentials and post bodies out of logs. Client error details omit exception messages. Only health is exposed through Actuator.

The JUnit configuration selects Mockito's subclass mock maker. Current tests need no inline instrumentation or dynamically attached Java agent. Revisit startup agent configuration if future tests require inline mocking.
