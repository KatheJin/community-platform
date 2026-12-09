# Ubuntu deployment for forum.rongqianjin.com

**Approved distribution for the read-only demo:** use the archive from [run 48343993349](https://github.com/KatheJin/community-platform/actions/runs/48343993349/artifacts/16304653781). Verify the exact tar digest, image IDs and exposure conditions in the [distribution security decision](low-cost-security-48343993349.zh-CN.md). The measured 1 GiB guest for this archive had 960 MiB visible and at least 420 MiB available.

Use a dedicated Ubuntu 24.04 amd64 host. One vCPU and 1 GiB RAM is the smallest tested candidate for the read-only dataset. Enable no additional services on the strength of that measurement. [Measured budgets](low-cost-results.zh-CN.md) · [Security review](low-cost-review.md)

## 1. Download a scanned Actions distribution

For the Lightsail target, use a successful **Low-cost demo distribution** run on `experiment/low-cost-demo`. Use the packaging commit listed in the artifact manifest. Both guest sizes run the exact exported image archive. It checks the three archived config digests against the three scan report IDs and starts the demo on its disposable runner. Download the `forum-demo-linux-amd64-<run>-<attempt>` artifact. The ZIP includes `forum-demo.tar`, its SHA-256 file, the image inventory and full Trivy reports. Use the **tar** digest printed in the job summary when checking the tar. The separate Actions transport digest covers the outer ZIP.

On your workstation, inspect `scans/summary.md` and the affected packages, fixed versions and severities in the three JSON reports. Deploy only after reviewing outstanding risk. Copy the inner `forum-demo.tar` by authenticated SSH/SFTP to `/home/ubuntu/forum-demo.tar`. On the target enter `sudo -i`, set `BUNDLE=/home/ubuntu/forum-demo.tar`, then `read -rp 'Trusted tar SHA-256 from Actions: ' EXPECTED_SHA256` and continue at **2. Import on the target**. No GitHub credentials, build toolchain or scanner are required on the server.

The target has 909 MiB visible RAM, with 542 MiB reported available after Docker setup. The 1 GiB guest for the earlier budget rehearsal had 961 MiB visible. Verify disk and memory headroom during import and startup, and kernel OOM counters and container restarts afterwards. The capacity report applies to its recorded images; subsequent builds may have updated base layers.

### Build provenance

Run 48340582945 (b364b72) contained 20 critical and 192 high package findings. Hold that artifact from public deployment. For its replacement compare each full Trivy report and the separate high/critical review ledger against the original, including findings without a listed fix. Review outstanding risk before public startup. The normal PR regression, old PostgreSQL 16 volume upgrade, independent restore, both VM budgets and scanner identity checks are separate acceptance evidence.

For an isolated manual build use a full checkout of the reviewed commit, then run `bash ops/lowcost/build-images.sh /path/to/new-output` on a dedicated amd64 builder. This produces images and checksums only. The distribution workflow produces the scanned release bundle. A later build may resolve different base or package revisions; identify the actual approved build using its image IDs and tar digest. Keep the prior distribution off-host for recovery.

## 2. Import on the target

On a fresh target install Docker Engine with the Compose v2 plugin, Python 3, OpenSSL, iproute2, util-linux, curl and Certbot. Java, Maven, Node and model weights are unnecessary on this host. Check space for the archives, image layers, database growth, backups and one verification database. The experiment's 8 GiB virtual disk is not a production storage minimum. [Docker on Ubuntu and firewall considerations](https://docs.docker.com/engine/install/ubuntu/)

Run in a root Bash shell on the dedicated target. Set `BUNDLE` to the transferred file's absolute path and `EXPECTED_SHA256` to the trusted digest. Keep scripts, Compose and hooks root-owned. These first-install commands require a new application directory.

```bash
set -euo pipefail
umask 077
: "${BUNDLE:?set the archive path}" "${EXPECTED_SHA256:?set the trusted digest}"
test "$(uname -m)" = x86_64
docker compose version
df -h
staging=$(mktemp -d)
install -m 600 "$BUNDLE" "$staging/bundle.tar"
cd "$staging"
printf '%s  bundle.tar\n' "$EXPECTED_SHA256" | sha256sum -c -
tar -xf bundle.tar
cd forum-demo
sha256sum -c SHA256SUMS
docker load -i images.tar.gz
docker image inspect -f '{{.RepoTags}} {{.Id}} {{.Size}}' \
  communityplatform-db:pg16-demo communityplatform-api:portfolio-v0.1.0 \
  communityplatform-web:portfolio-v0.1.0 | diff - images.txt
mkdir -m 700 /srv/community-platform
tar -xzf runtime.tar.gz -C /srv/community-platform
cd /srv/community-platform
chmod 644 ops/portfolio/init-db.sh
bash ops/lowcost/demo init forum.rongqianjin.com
```

## 3. DNS, ingress and HTTPS

At the existing DNS provider for `rongqianjin.com`, point the **A record for forum** to the target IPv4 address. This configuration publishes IPv4. Add AAAA only after verifying IPv6 ingress. Restrict SSH to the operator. Allow TCP 443 for visitors and TCP 80 for standalone HTTP-01 issuance and renewal. Confirm public DNS resolution and port availability first. Verify ingress externally; Docker-published ports can bypass ordinary UFW rules.

In the same root shell on the target:

```bash
domain=forum.rongqianjin.com
: "${ACME_EMAIL:?set the real certificate recovery email}"
certbot certonly --standalone --agree-tos --email "$ACME_EMAIL" -d "$domain"
bash ops/lowcost/install-cert.sh "/etc/letsencrypt/live/$domain/fullchain.pem" \
  "/etc/letsencrypt/live/$domain/privkey.pem"
sed -i 's/^DEMO_BIND=127.0.0.1$/DEMO_BIND=0.0.0.0/;s/^DEMO_PORT=18544$/DEMO_PORT=443/' .lowcost/stack.env
systemctl enable docker
bash ops/lowcost/demo start
bash ops/lowcost/demo status
```

Install this root-owned executable hook at `/etc/letsencrypt/renewal-hooks/deploy/communityplatform-demo`. Enable the renewal timer for the installed Certbot distribution and run `certbot renew --dry-run`. Verify the public certificate serial and expiry after a real renewal. [Certbot renewals and hooks](https://eff-certbot.readthedocs.io/en/stable/using.html#renewing-certificates)

```sh
#!/bin/sh
set -eu
[ "$RENEWED_LINEAGE" = /etc/letsencrypt/live/forum.rongqianjin.com ] || exit 0
exec /bin/bash /srv/community-platform/ops/lowcost/install-cert.sh \
  "$RENEWED_LINEAGE/fullchain.pem" "$RENEWED_LINEAGE/privkey.pem"
```

## 4. Acceptance, backup and rollback

From a separate client, run `curl -fsS https://forum.rongqianjin.com/api/site` with normal TLS verification. Expect HTTP 200 and `{"demo":true}`. Browse a real post, refresh in each language, perform a keyword search, and verify a business write with a valid CSRF token is denied. Check that `/actuator/prometheus` returns 404. Only the HTTPS web service should have a published port. Observe actual available memory, disk, unexpected restarts and OOM events before increasing traffic. Public DNS, trusted TLS, ingress and sustained load require acceptance on the chosen server.

Mount private backup storage at `/mnt/forum-backups`. Install both templates from `ops/lowcost/systemd/` under `/etc/systemd/system/`, run `systemctl daemon-reload`, then `systemctl enable --now communityplatform-demo-backup.timer`. Check the latest service result **and the actual dump timestamp**; an unmounted destination skips the job. Set retention and protect an independent off-host copy and the configuration needed for recovery.

```bash
cd /srv/community-platform
dump="/mnt/forum-backups/forum-$(date -u +%Y%m%dT%H%M%SZ).dump"
bash ops/lowcost/demo backup "$dump"
bash ops/lowcost/demo restore "$dump"
```

Restore prints the name of a fresh verification database. Verify table counts, content and migration history before accepting it; each verification copy consumes disk. The live connection keeps using the original database. Containers use `unless-stopped`; an intentional project stop requires an explicit start.

Before upgrading, retain the exact current bundle, protected configuration, backup and restore result. For a compatible runtime rollback, stop this project, reload the prior images, verify their inventory, restore matching runtime files while preserving `.lowcost`, then start and repeat acceptance. For an incompatible schema, use a separate volume or host with the matching release. Restore and verify the data there, then authorize a controlled traffic switch. Avoid destructive resets of the original volume.
