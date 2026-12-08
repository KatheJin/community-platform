# Running the multilingual search experiment

Use the semantic-search checkout. The default development Compose project is `communityplatform-search-dev`; its PostgreSQL 16 container listens on loopback port 55437. The HTTPS stack has a separate volume and project named `communityplatform-search`. Use these names only. No existing database is required. Select unoccupied application ports when running beside Beta.

## Local development (PowerShell)

Install Docker with Compose, JDK 25, Node with npm and 64-bit Python 3.12. From the checkout root, run the following in a development terminal. Keep the database password for subsequent starts of this volume. Enter it when prompted in each backend or Compose terminal. Its value is never stored in the repository.

```powershell
$env:COMMUNITY_DB_PASSWORD = Read-Host 'Experiment database password' -MaskInput
$env:COMMUNITY_API_PORT = '18087'
$env:COMMUNITY_WEB_PORT = '15177'
docker compose up -d --wait postgres
py -3.12 -m venv .search-venv
.\.search-venv\Scripts\python.exe -m pip install -r embedding/requirements.txt
.\.search-venv\Scripts\python.exe embedding/fetch_model.py .search-model
.\.search-venv\Scripts\python.exe embedding/contract_test.py .search-model
.\.search-venv\Scripts\python.exe embedding/runtime.py .search-model
```

The provisioning step downloads the two pinned public model artifacts (allow approximately 0.5 GB for the FP32 model plus package/cache space), verifies both hashes, and can be run again. The runtime binds only to 127.0.0.1:18394 and uses the local files. Use a separate terminal for the application:

```powershell
$env:COMMUNITY_DB_PASSWORD = Read-Host 'Experiment database password' -MaskInput
$env:COMMUNITY_API_PORT='18087'
$env:SPRING_PROFILES_ACTIVE='postgres'
$env:SEARCH_INDEX_ENABLED='true'
cd backend
.\mvnw.cmd spring-boot:run
```

In another terminal from the checkout root:

```powershell
$env:COMMUNITY_API_PORT='18087'
$env:COMMUNITY_WEB_PORT='15177'
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open http://127.0.0.1:15177, register a local account, create a community, board and posts. Open Search in the navigation, select that community, and compare modes with translations of a post's subject. Related discussions appear on the post page. The composer can check a draft before publication. Stop the server processes with Ctrl+C. `docker compose stop postgres` retains all experiment data. Windows PowerShell 5.1 users can supply credentials via their environment or a session-local credential prompt instead of PowerShell 7's Read-Host -MaskInput.

## Containerized TLS stack

Create a localhost certificate and key as described in the certificate-generation portion of the Beta runbook; supply `.beta-tls/cert.pem` and `.beta-tls/key.pem`. Set distinct `BETA_DB_ADMIN_PASSWORD` and `COMMUNITY_DB_PASSWORD` and provision the model into `.search-model` as above. Set `SEARCH_INDEX_ENABLED=true` then run `docker compose -p communityplatform-search -f compose.beta.yaml --profile semantic up --build -d --wait`. Open https://localhost:18447. The encoder shares only the API network namespace and model files are read-only. Omit the profile and disable the worker for keyword-only service. Restrict local host access, including processes allowed to connect to loopback. Keep database dumps protected like the original private content. Both provided database services suppress SQL text and parameter values in error logs. On a separately managed database keep statement and bind-value logging disabled for search traffic; proxies must also omit request bodies. Before applying a new revision the runtime verifies both local artifact hashes at startup.

`python ops/backup.py backup <new-file.dump>` saves this stack only. `python ops/backup.py restore <file.dump>` creates a new verification DB and prints its name. Both require the Compose environment and the pgvector package on the destination. For migration from Beta, restore a backup into a new experiment DB with pgvector installed and let the new release apply Flyway. Keep the original for rollback. Install the extension as a DBA before running migrations as a non-superuser.

## Index operations

Post writes enqueue the active model via a database trigger. Claiming, inference and conditional publication are separate. Expired running leases become eligible after two minutes. Temporary failures use bounded retry delays. Ordinary keyword search continues during recovery. The pending queue is persistent even when the worker is disabled. Search compares only ready jobs matching current post version.

Inspect aggregate state with `SELECT state,count(*) FROM search_job GROUP BY state`. Rebuild using `SELECT rebuild_search(model) FROM search_model WHERE enabled` in a maintenance window. The rebuild briefly locks the post table while reconciling jobs. To change model revision, pin and validate a new lock and matching encoder/Java model identifier, backfill the new model, and run its contract, quality and access tests. Never reuse an identifier with changed weights, prefix, pooling or chunking. Disable a retired identifier in search_model. Retain the old revision until rollback is no longer required. Search reads only the configured revision; an incomplete rebuild temporarily reduces semantic coverage.

Micrometer records forum.embedding.duration, forum.search.duration, forum.search.fallback, forum.search.index.retries and gauges for queued, ready, failed and oldest_seconds. Tags are bounded modes or operation kinds. Public health remains the only exposed Actuator web endpoint. Queue age measures the oldest unfinished change, including retries. There is no text, user, board or post identifier label.

## Reproduce the evaluation

The retrieval CI job provisions a fresh runner, model and database. It runs the CPU contract, uses the real Java endpoint for the IR matrix, and creates a fresh second database for the synthetic-vector scale experiment. Re-run evaluation/run-ci.sh only on a disposable Linux experiment runner with the same dependencies and jar as the workflow; it expects an empty fixture space. Run the browser test with SEARCH_REAL=1 against the running model, or omit it to verify keyword fallback. For Windows-only protocol checks run `python -X utf8 -m unittest discover -s evaluation` and, inside frontend, `npm.cmd test`. The GitHub runner also verifies the stock PG16 upgrade and restores an indexed vector collection. See [the protocol](../evaluation/README.md) for splits and metric definitions.
