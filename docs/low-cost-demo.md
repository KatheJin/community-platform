# Small-host portfolio demo

This experimental deployment updates the images and dependencies of CommunityPlatform v0.1.0 (`f055ba2501bf`). It serves the React production build, Spring Boot API and a real PostgreSQL 16 database. Public visitors can open the seeded communities, posts and replies, filter content, search and change languages. Eight sample posts and eight replies across three communities are created transactionally in a dedicated volume. The pgvector extension remains available for Flyway compatibility. There is no encoder process, indexing scheduler, Prometheus or Grafana in this Compose project.

For the approved target hostname, offline distribution steps and public-launch acceptance, see the [Ubuntu operator guide](ubuntu-demo.md), [measured results](low-cost-results.zh-CN.md) and [security review](low-cost-review.md).

### Resource envelope

| Component | Limits and rationale |
| --- | --- |
| Java 25 | 416 MiB container, 64–160 MiB heap, Serial GC, 32 MiB direct buffers, 48 MiB reserved code cache, 512 KiB thread stacks. Native memory and mapped files also consume memory. The heap size alone cannot size the VM. |
| JDBC / HTTP | Hikari minimum 1, maximum 4, 3-second pool acquisition timeout; Tomcat 2–16 request threads. Five-minute anonymous session timeout. |
| PostgreSQL | 160 MiB container, 24 MiB shared buffers, 1 MiB work memory per operation, 16 MiB maintenance memory, 20 connections including operational headroom. Keep ordinary durability settings. |
| NGINX | 32 MiB container, one worker, HTTPS only, bounded request body, per-client and shared API request limits. Internal API, database and Actuator routes have no published port. |
| Host | Container ceilings total 608 MiB. The rest must accommodate the kernel, Docker, filesystem cache and operational tools. These are limits, **not observed consumption**. The benchmark requests one x86-64 vCPU and either 1024 or 2048 MiB RAM, without swap. |

### Build once, run from the resulting archive

On a **separate Linux amd64 builder** with Git, Docker, network access and space for build layers, clone this experimental branch. From its root run:

```sh
bash ops/lowcost/build-images.sh /tmp/communityplatform-image-export
```

This builds the Java and frontend images from the checked-out security revision and exports all three runtime images. CI uses the same builder outside the measured guest. Preserve the resulting image IDs and checksums together with the deployment commit. Transfer the files through an authenticated channel; compare the checksum manifest against the builder's trusted copy. The default workflow retains only small reports, not registry packages, image archives, keys or database dumps.

On a dedicated Linux amd64 host with Docker Engine, Compose v2, Python 3, OpenSSL, util-linux and iproute2, place this branch at `/srv/community-platform`. Protect the checkout and generated secrets with operator-only filesystem permissions. At the image archive directory run:

```sh
sha256sum -c SHA256SUMS
docker load -i images.tar.gz
docker image inspect -f '{{.RepoTags}} {{.Id}} {{.Size}}' communityplatform-db:pg16-demo communityplatform-api:portfolio-v0.1.0 communityplatform-web:portfolio-v0.1.0 | diff - images.txt
```

The runtime Compose file has no build directives. The launcher specifies `--no-build --pull never`. Reserve disk for Docker, image import and rollback, PostgreSQL and backup retention; 8 GiB is the synthetic guest's virtual disk size, not a production storage recommendation. Avoid simultaneously retaining multiple build caches on the public host.

### Domain, TLS and restarts

1. In the checkout, run `bash ops/lowcost/demo init forum.example.org`, substituting your domain. This creates a fresh `.lowcost` directory, credentials, an independent subnet and NGINX configuration; existing state is protected. The default published address is loopback on port 18544.
2. For a local-only rehearsal use `localhost` at initialization. Generate a local certificate with `openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=localhost -addext subjectAltName=DNS:localhost -keyout .lowcost/test-key.pem -out .lowcost/test-cert.pem` and install it with `bash ops/lowcost/install-cert.sh .lowcost/test-cert.pem .lowcost/test-key.pem`.
3. For an owner-authorized public setup, point the domain's A record at the host. Publish AAAA only if the IPv6 path is also configured. Obtain a trusted certificate, for example with Certbot standalone using port 80 for HTTP-01. Set `DEMO_BIND=0.0.0.0` and `DEMO_PORT=443` in the protected `.lowcost/stack.env`. Restrict host ingress to HTTPS, the ACME challenge path as needed, and an operator-only administration channel.
4. Install the initial certificate and enable the Docker daemon at boot:

```sh
cd /srv/community-platform
sudo bash ops/lowcost/install-cert.sh /etc/letsencrypt/live/forum.example.org/fullchain.pem /etc/letsencrypt/live/forum.example.org/privkey.pem
sudo systemctl enable --now docker
sudo bash ops/lowcost/demo start
sudo bash ops/lowcost/demo status
```

Use the same operator account for initialization and subsequent operations. The certificate installer checks expiry, hostname and matching keys; NGINX loads an atomically selected certificate pair. Only this demo's TLS directory is mounted. Register a Certbot deploy hook scoped to the certificate lineage, for example:

```sh
#!/bin/sh
set -eu
[ "$RENEWED_LINEAGE" = /etc/letsencrypt/live/forum.example.org ] || exit 0
exec /bin/bash /srv/community-platform/ops/lowcost/install-cert.sh "$RENEWED_LINEAGE/fullchain.pem" "$RENEWED_LINEAGE/privkey.pem"
```

Enable the platform's renewal timer and rehearse renewal for the real hostname. Keep the current and one previous certificate pair for rollback, then retire older private keys under the operator's retention policy. All three service containers have `unless-stopped` restart policies and rotated logs. The VM test restarts the Docker daemon. A deliberately stopped stack needs `demo start`. No production domain, certificate issuance or host deployment is claimed.

### Backup and restoration

```sh
sudo bash ops/lowcost/demo backup /mnt/forum-backups/demo-before-upgrade.dump
sudo bash ops/lowcost/demo restore /mnt/forum-backups/demo-before-upgrade.dump
```

Backups use PG custom format and publish a completed file under a new name. Restoration creates a fresh `lowcost_verify_*` database in this project. CI compares every public table's row count and sorted content digest between the original and restored database. For host-loss recovery, also retain the deployment revision, image manifest, protected configuration and certificate recovery materials independently of the VM. Restore into a fresh cluster, verify the data and prepare a controlled connection switch before reopening traffic.

Optional timer templates live in `ops/lowcost/systemd/`. Install the service and timer under `/etc/systemd/system/`, then run `systemctl daemon-reload` and `systemctl enable --now communityplatform-demo-backup.timer`. The template expects an existing mounted backup volume at `/mnt/forum-backups`; monitor skipped jobs and available space, set retention and keep independent off-host copies. Do not point this stack at a development volume.

### Optional interactive visitor design

The delivered default is read-only. The server denies public registration and business writes even with a valid CSRF token. The allowed POST routes are search and related-post lookup. The fixture authors have no shared public login.

For a later guided interview, provision an invitation out-of-band with a short expiry, one redemption and a fresh account per participant. Place that account in a fresh private **experience community** as a member. The server must restrict it to one board, deny community creation, invitations, membership, role, password and moderation operations outside the agreed flow, and enforce transactional quotas (e.g. three posts, ten replies, 30 minutes per trial). Limit active trials globally. On expiry revoke sessions, exclude expired tenant content from listings/search/notifications, then clean up only that trial's data. Verify concurrent redemption, cross-tenant denial, quota races, expiry and cleanup before offering this mode. A disposable separate instance is an alternative for a scheduled walkthrough. Enabling ordinary registration on the read-only project would not enforce these rules. No trial accounts or public administrator credentials are provisioned by this experiment.

### Reading budget results

The `Low-cost demo budget rehearsal` workflow runs on a public repository's standard hosted Linux runner. It does not invoke a cloud account, a larger runner, a self-hosted runner or an external model service. Both guest sizes boot the same OS disk from independent sparse copies of the same ext4 image. Each guest includes its own kernel, systemd, Docker, Docker Compose and the real runtime stack. Images arrive on disk; the restricted guest network permits the runner's forwarded HTTPS browser connection. Chromium runs on the runner. The timed HTTP driver runs inside the guest.

A case must boot without swap, load images, complete migrations/seed, serve real feed/detail/keyword results, reject writes with valid CSRF, demonstrate model-off fallback, pass a three-language Chromium reload check, run one client for 15 seconds and four for 90 seconds, restore and compare the database, and survive a Docker daemon restart. Clients pause 650 ms between requests; the latency includes local TLS and JSON handling. A case also requires zero kernel OOM kills and no unplanned restarts before the restart rehearsal. The second size is attempted even if the first guest fails. Results contain kernel, visible RAM, vCPU, cgroup memory peaks, minimum sampled MemAvailable, image-load/startup times, request counts and p50/p95. The build/export time includes registry access and compression; it is reported separately.

Use `1024.json` and `2048.json` from the same successful run. Missing or failed observations are not a server-sizing result. Small synthetic data, a short run, localhost traffic and a lean guest without cloud agents, an SSH service or ongoing package upgrades limit extrapolation. Select 1 GiB only after sufficient measured headroom including your real host's extra services; otherwise use a validated 2 GiB profile or defer sizing. Disk, traffic, IPv4, backups and the domain may each contribute to an actual provider bill even with little traffic.

The [first rehearsal](https://github.com/KatheJin/community-platform/actions/runs/48316876968) stopped during guest hostname resolution. Both VMs powered off while Chromium was connecting. The harness now installs the loopback mapping after filesystem export and verifies HTTPS from inside and outside the guest. A second serial port carries the browser result before Docker restart or shutdown. The restricted network and timed client workload remain in place.

For an incomplete case, inspect the size-specific diagnostics in the budget-results artifact. The runner uses debugfs after QEMU exits to recover the serial transcript, memory samples, OOM and live container snapshots, browser outcome and available rotated service logs. Hard stops can prevent the last records from reaching disk. The archive excludes VM disks, complete container configurations and private keys.
