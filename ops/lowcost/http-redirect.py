"""Prepare the opt-in IPv4 redirect using the deployed project's actual bridge gateway."""
import argparse
import ipaddress
import json
import os
import re
import subprocess
import tempfile
from pathlib import Path


def render(base, domain, subnet, network):
    if not re.fullmatch(r"(?=.{1,253}$)(?:[a-z0-9](?:[-a-z0-9]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[-a-z0-9]{0,61}[a-z0-9])?", domain):
        raise ValueError("Invalid canonical DNS name")
    if (network["Driver"] != "bridge" or
            network["Labels"].get("com.docker.compose.project") != "communityplatform-lowcost"):
        raise ValueError("Expected the low-cost demo bridge")
    matching = [n for n in network["IPAM"]["Config"] if n.get("Subnet") == subnet]
    if len(matching) != 1:
        raise ValueError("Configured project subnet differs from the live bridge")
    gw = ipaddress.IPv4Address(matching[0]["Gateway"])
    net = ipaddress.IPv4Network(subnet)
    if not net.is_private or gw not in net or gw in (net.network_address, net.broadcast_address):
        raise ValueError("Expected a private IPv4 bridge gateway")
    anchor = "http {"
    if base.count(anchor) != 1:
        raise ValueError("Unexpected base NGINX configuration")
    # Keep the existing TLS server intact. Only HTTP-01 tokens reach standalone.
    servers = f"""
    server {{
        listen 8080 default_server;
        server_name _;
        return 404;
    }}
    server {{
        listen 8080;
        server_name {domain};
        client_header_timeout 10s;
        location ~ ^/\\.well-known/acme-challenge/[A-Za-z0-9_-]+$ {{
            if ($request_method != GET) {{ return 405; }}
            if ($args != "") {{ return 404; }}
            limit_req zone=forum burst=10 nodelay;
            limit_req_status 429;
            proxy_pass_request_body off;
            proxy_pass_request_headers off;
            proxy_set_header Content-Length "";
            proxy_set_header Host {domain};
            proxy_connect_timeout 2s;
            proxy_read_timeout 5s;
            proxy_pass http://{gw}:81;
            access_log off;
            error_log /dev/stderr crit;
            proxy_intercept_errors on;
            error_page 502 503 504 =404 @no_challenge;
        }}
        location @no_challenge {{ return 404; }}
        location /.well-known/acme-challenge/ {{ return 404; }}
        location / {{
            if ($request_method !~ ^(GET|HEAD)$) {{ return 405; }}
            return 308 https://{domain}$request_uri;
        }}
    }}
"""
    return base.replace(anchor, anchor + servers, 1), str(gw)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    state = Path(".lowcost")
    settings = dict(line.split("=", 1) for line in (state / "stack.env").read_text().splitlines())
    if settings.get("DEMO_PORT") != "443":
        raise SystemExit("Configure the public HTTPS listener on port 443 first")
    network, = json.loads(subprocess.check_output(
        ["docker", "network", "inspect", "communityplatform-lowcost_default"]))
    conf, gw = render((state / "nginx.conf").read_text(), (state / "domain").read_text().strip(),
                      settings["DEMO_SUBNET"], network)
    with tempfile.NamedTemporaryFile(mode="w", dir=state, delete=False) as temp:
        temp.write(conf)
    os.replace(temp.name, state / "nginx-http.conf")
    print(gw)


if __name__ == "__main__":
    main()
