"""Exercise the real NGINX and Certbot's standalone HTTP-01 responder in a disposable VM."""
import http.client
import json
import ssl
import sys
import threading

from acme import challenges, standalone


def fetch(method, path, host="localhost"):
    conn = http.client.HTTPConnection("127.0.0.1", 80, timeout=5)
    try:
        conn.request(method, path, headers={"Host": host})
        response = conn.getresponse()
        return response.status, response.getheader("Location"), response.read()
    finally:
        conn.close()


def check_tls():
    tls = ssl.create_default_context(cafile="/opt/test-tls/cert.pem")
    conn = http.client.HTTPSConnection("localhost", 443, context=tls, timeout=5)
    try:
        conn.request("GET", "/api/site")
        response = conn.getresponse()
        assert response.status == 200 and json.loads(response.read()) == {"demo": True}
    finally:
        conn.close()


def main(gateway):
    for method in ("GET", "HEAD"):
        path = "/search?q=a%20b&lang=ja"
        assert fetch(method, path)[:2] == (308, "https://localhost" + path)
    assert fetch("GET", "/", "wrong.invalid")[0] == 404
    assert fetch("POST", "/api/auth/register")[0] == 405
    assert fetch("GET", "/.well-known/acme-challenge/extra/part")[0] == 404
    chall = challenges.HTTP01(token=b"guest-only-challenge")
    validation = chall.encode("token") + ".guest-proof"
    resources = {standalone.HTTP01RequestHandler.HTTP01Resource(chall, None, validation)}
    assert fetch("GET", chall.path)[0] == 404
    with standalone.HTTP01Server((gateway, 81), resources) as server:
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            assert fetch("GET", chall.path) == (200, None, validation.encode())
            assert fetch("GET", chall.path, "wrong.invalid")[0] == 404
            assert fetch("POST", chall.path)[0] == 405
            assert fetch("GET", chall.path + "?q=private")[0] == 404
            assert fetch("GET", "/api/site")[:2] == (308, "https://localhost/api/site")
            check_tls()
        finally:
            server.shutdown()
            worker.join()
    assert fetch("GET", chall.path)[0] == 404
    check_tls()
    print("Redirect, standalone HTTP-01 forwarding and independent TLS checks passed.")


if __name__ == "__main__":
    main(sys.argv[1])
