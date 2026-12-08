> This runbook describes the historical Beta branch. On the semantic-search branch use [the search runbook](search-runbook.md) and its isolated project, ports and volumes.

# Product beta runbook

## Windows development

Use experiment/forum-beta, Java 25, Node 24+ and Docker Compose v2. The development database has its own project communityplatform-beta-dev, database/user communityplatform_beta, volume communityplatform-beta-dev_pgdata and default loopback port 55435. Use the same project-specific password each time that volume starts. From the checkout:

```powershell
$env:JAVA_HOME = 'C:\JDK'
$env:COMMUNITY_DB_PASSWORD = [Net.NetworkCredential]::new('', (Read-Host 'Beta development database password' -AsSecureString)).Password
$env:SPRING_PROFILES_ACTIVE = 'postgres'
$env:COMMUNITY_DB_PORT = '55435'
$env:COMMUNITY_API_PORT = '18085'
docker compose up -d --wait postgres
cd backend
.\mvnw.cmd spring-boot:run
```

In a second PowerShell window in frontend:

```powershell
$env:COMMUNITY_API_PORT = '18085'
$env:COMMUNITY_WEB_PORT = '15175'
npm.cmd ci
npm.cmd run demo
npm.cmd run dev
```

Open http://127.0.0.1:15175. The optional demo command creates two random accounts and a real community, board, discussion and comment. It prints credentials only in the local terminal. Use --verify to suppress the credentials. Use two browser profiles to try an invitation, private application, or ownership transfer. The header language switch also updates dates and retains your preference after reload. Find invitations and application forms in Notifications. Staff handle pending offers under Manage community. Joined communities and recent posts are visible to their author. The bio appears to other signed-in users only after opt-in. Stop the processes with Ctrl+C and use docker compose stop postgres for the database.

## Complete container stack

Use a separate password for each of COMMUNITY_DB_PASSWORD and BETA_DB_ADMIN_PASSWORD. Also set them when invoking Compose or backup commands later. Keep them in a password manager. The stack publishes only https://localhost:18443 and runs Flyway on start. Choose BETA_HTTPS_PORT if occupied. The application role owns its database and migrations; it has no cluster administration privileges. Review separating schema migration credentials before deployment. Container image tags receive upstream updates; pin reviewed digests before releasing.

Place a matching certificate and private key in .beta-tls/cert.pem and .beta-tls/key.pem. For an isolated local rehearsal, from Git Bash or a POSIX shell:

```bash
umask 077
mkdir -p .beta-tls
# Generate in a fresh directory. Keep any existing pair.
test ! -e .beta-tls/key.pem && test ! -e .beta-tls/cert.pem && \
MSYS2_ARG_CONV_EXCL='*' openssl req -x509 -newkey rsa:2048 -nodes -days 7 -subj '/CN=localhost' \
  -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1' -out .beta-tls/cert.pem -keyout .beta-tls/key.pem
```

On Windows restrict the private key to your account. Supply passwords through process environment and run from the repository root:

```sh
docker compose -p communityplatform-beta -f compose.beta.yaml up --build -d --wait
curl --cacert .beta-tls/cert.pem https://localhost:18443/api/health
docker compose -p communityplatform-beta -f compose.beta.yaml stop
```

Nginx terminates TLS, serves the built SPA and forwards same-origin API requests. Keep the API and database on the internal Compose network. The session cookie is Secure, HttpOnly and SameSite=Lax. Logs contain method, status and duration. The browser needs a certificate it trusts for your local hostname. CI explicitly trusts only its temporary certificate. No public deployment is configured.

## Backup and verification

Use Python 3 from the repository root while the container stack is running. The destination parent directory must already exist on a filesystem supporting hard links, e.g. NTFS. Store dumps in private, access-controlled storage; they include account hashes and private content.

```sh
python ops/backup.py backup beta-local.dump
python ops/backup.py restore beta-local.dump
```

Backup refuses to overwrite an existing output. Restore creates and prints a fresh beta_verify_* database on the beta database service. It cannot replace the live database. A restoration failure retains the isolated database for diagnosis. CI compares every public table including migration history before running a disposable search and concurrency workload on the restored copy.

For development regression tests run the Maven Wrapper in backend (Windows: .\mvnw.cmd verify) and from frontend run npm.cmd run typecheck, npm.cmd test, npm.cmd run build and npm.cmd run test:e2e against a disposable real API. Install Chromium with npx.cmd playwright install chromium. CI runs the same suites on Ubuntu and publishes screenshots and PostgreSQL JSON plans separately.
