"""Bounded real HTTPS requests inside the disposable guest."""
from concurrent.futures import ThreadPoolExecutor
import http.cookiejar
import json
import math
import ssl
import statistics
import time
import urllib.error
import urllib.request
from pathlib import Path

TLS = ssl.create_default_context(cafile="/opt/test-tls/cert.pem")

class Client:
    def __init__(self):
        self.http = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPSHandler(context=TLS),
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        self.csrf = self.call("/api/auth/csrf")

    def call(self, path, body=None):
        req = urllib.request.Request("https://127.0.0.1" + path)
        if body is not None:
            req.data = json.dumps(body).encode()
            req.add_header("Content-Type", "application/json")
            req.add_header(self.csrf["header"], self.csrf["token"])
        with self.http.open(req, timeout=6) as response:
            return json.load(response)

def main():
    client = Client()
    assert client.call("/api/site") == {"demo": True}
    feed = client.call("/api/discussions")
    assert len(feed) == 8
    post = next(p for p in feed if p["community_name"] == "Systems Workshop")
    base = "/api/communities/"+str(post["community_id"])
    query = {"query":"restore","mode":"KEYWORD","page":0,"sort":"relevance","filter":"all"}
    for path,body in [("/api/auth/register",{}),(base+"/boards",{"name":"blocked","restricted":False})]:
        try: client.call(path,body)
        except urllib.error.HTTPError as exc: assert exc.code == 403
        else: raise AssertionError("Read-only write accepted")
    result = client.call(base+"/search",{**query,"mode":"HYBRID"})
    assert result["effectiveMode"] == "KEYWORD" and result["status"] == "MODEL_OFFLINE"
    def exercise(duration):
        c = Client()
        samples = []
        end = time.monotonic() + duration
        while time.monotonic() < end:
            i = len(samples) % 3
            start = time.monotonic()
            if i == 0: assert len(c.call("/api/discussions")) == 8
            elif i == 1: assert c.call(base+f"/posts/{post['id']}")["title"] == post["title"]
            else:
                hits = c.call(base+"/search",query)
                assert hits["effectiveMode"] == "KEYWORD" and any("restore" in p["title"].lower() for p in hits["items"])
            samples.append(1000*(time.monotonic()-start))
            time.sleep(0.65)
        return samples
    metrics = {}
    for users,duration in [(1,15),(4,90)]:
        with ThreadPoolExecutor(users) as pool:
            samples = sorted(v for seq in pool.map(exercise,[duration]*users) for v in seq)
        assert len(samples) >= users*5
        metrics[str(users)]={"seconds":duration,"requests":len(samples),"errors":0,
            "p50_ms":round(statistics.median(samples),2),"p95_ms":round(samples[math.ceil(len(samples)*.95)-1],2),"max_ms":round(max(samples),2)}
    Path("/tmp/requests.json").write_text(json.dumps(metrics))
if __name__=="__main__": main()
