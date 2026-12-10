# HTTP entry and standalone certificate renewal

The public hostname is forum.rongqianjin.com. A visitor in Hong Kong reported that explicit HTTPS worked while entering the bare name failed. The previous configuration published only HTTPS. A redirect helps clients that first try HTTP when DNS and TCP/80 are reachable.

## Traffic and resources

The existing NGINX container publishes IPv4 TCP/80 to its listener on 8080. GET and HEAD receive 308 to the configured HTTPS origin, preserving path and query. Unknown hosts receive 404. Ordinary POST requests receive 405. Only GET for a single HTTP-01 token reaches Certbot standalone, on TCP/81 at the private gateway of this project's bridge. Incoming request headers and body are omitted upstream. When standalone is offline the token path returns 404. API, static content and monitoring retain their HTTPS access rules. Initial HTTP is plaintext; share the HTTPS link and never submit credentials over HTTP.

The overlay reuses the existing worker, image, memory ceiling and certificate deploy hook. Certbot listens only during validation. The CA still connects to public port 80. [Certbot standalone and renewal options](https://eff-certbot.readthedocs.io/en/stable/using.html) · [Let's Encrypt HTTP-01](https://letsencrypt.org/docs/challenge-types/)

## Enable on a dedicated Ubuntu host

After candidate verification, use a maintenance window. Web recreation can briefly interrupt HTTPS. For first issuance on a fresh host, follow the original standalone-on-80 [runbook](ubuntu-demo.md) before enabling this overlay.

1. Stage the verified runtime including the updated demo script, http-redirect.py and compose.http.yaml under /srv/community-platform. Preserve .lowcost, its TLS files, credentials and original nginx.conf. Verify HTTPS on port 443. Run `certbot certificates` to identify the certificate name and all domains. These rules cover the stated hostname only. Use Certbot 2.3 or newer for reconfigure.
2. Check `ss -ltn` for conflicting listeners and confirm no issuance or renewal is running. Allow public IPv4 TCP/80 and 443. Permit the Web container to reach TCP/81 on this project's private bridge gateway if the host firewall requires it. Keep TCP/81 closed publicly. Check public DNS, including any AAAA record. This configuration serves IPv4 only.
3. In a root Bash shell, generate the overlay using the actual project bridge and test the effective NGINX configuration before replacing Web. The generated file opts subsequent demo commands into the overlay. The temporary config-test container publishes no ports.

```bash
set -euo pipefail
cd /srv/community-platform
domain=forum.rongqianjin.com
cert_name=forum.rongqianjin.com   # verify with certbot certificates
gateway=$(python3 ops/lowcost/http-redirect.py)
dc=(docker compose -p communityplatform-lowcost --env-file .lowcost/stack.env \
    -f compose.lowcost.yaml -f ops/lowcost/compose.http.yaml)
"${dc[@]}" run --rm --no-deps --pull never --entrypoint nginx web -t
bash ops/lowcost/demo web-recreate
curl -sSI --resolve "$domain:80:127.0.0.1" "http://$domain/search?q=test"
curl -fsS --resolve "$domain:443:127.0.0.1" "https://$domain/api/site"
```

4. Verify 308 and the exact HTTPS Location, then check the HTTPS demo response. Repeat both requests from an external client without --resolve. Reconfigure validates the new standalone binding against the staging CA before saving it. Exercise the existing deploy hook using the active certificate:

```bash
certbot reconfigure --cert-name "$cert_name" --standalone \
    --http-01-address "$gateway" --http-01-port 81
certbot renew --cert-name "$cert_name" --dry-run --run-deploy-hooks
```

Verify HTTPS after reload and the renewal timer's next run. Roll back on failure before leaving the host unattended. If the network changes, regenerate the overlay, recreate Web and reconfigure Certbot using the new gateway.

## Rollback

Move the generated marker aside, recreate Web with its original TLS configuration, then restore Certbot's former port. Keep the existing certificate, database, API and volume.

```bash
mv -- .lowcost/nginx-http.conf ".lowcost/nginx-http.disabled.$(date +%s)"
bash ops/lowcost/demo web-recreate
certbot reconfigure --cert-name "$cert_name" --standalone \
    --http-01-address 0.0.0.0 --http-01-port 80
certbot renew --cert-name "$cert_name" --dry-run --run-deploy-hooks
curl -fsS "https://$domain/api/site"
```

## Verification scope

Local tests check the canonical origin, preservation of the TLS configuration and rejection of invalid hostnames, networks and gateways. The Linux guest workflow exercises real NGINX and the ACME library's standalone HTTP-01 responder before, during and after a challenge. Both guest sizes then exercise the existing browser, load and recovery checks. The guest test uses a test token and certificate. On 2026-12-10 JST the operator verified bare-domain access in WeChat, Certbot reconfiguration, dry-run renewal and the deploy hook with the private gateway binding. An independent public probe verified the 308 Location and the HTTPS read-only controls. See the [Lightsail acceptance record](lightsail-acceptance.zh-CN.md) for the deployed image digest, verification links and remaining risks.
