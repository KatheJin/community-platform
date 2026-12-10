"""Real authenticated HTTPS clients, exclusively inside a disposable budget VM."""
import concurrent.futures
import http.cookiejar
import json
import math
import os
import sys
import subprocess
from pathlib import Path
import secrets
import ssl
import statistics
import time
import urllib.error
import urllib.parse
import urllib.request

assert Path("/opt/guest-budget-test").is_file()
ORIGIN = "https://localhost"
TLS = ssl.create_default_context(cafile="/opt/test-tls/cert.pem")


class Client:
    def __init__(self):
        self.http = urllib.request.build_opener(urllib.request.ProxyHandler({}),
            urllib.request.HTTPSHandler(context=TLS), urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        self.csrf()

    def call(self, path, method="GET", body=None, expect=200, paced=True):
        if paced:
            time.sleep(.22)
        headers = {}
        if method != "GET":
            headers[self.token["header"]] = self.token["token"]
        if isinstance(body, dict):
            headers["Content-Type"] = "application/json"
            body = json.dumps(body).encode()
        req = urllib.request.Request(ORIGIN+path, method=method, data=body, headers=headers)
        try:
            response = self.http.open(req, timeout=10)
        except urllib.error.HTTPError as exc:
            response = exc
        with response:
            assert response.status == expect, (method, path, response.status, expect)
            if expect == 429:
                assert int(response.headers["Retry-After"]) > 0
            data = response.read()
            return json.loads(data) if data and response.headers.get_content_type() in ("application/json","application/problem+json") else None

    def csrf(self):
        self.token = self.call("/api/auth/csrf")

    def login(self, handle, password, expect=204):
        self.call("/api/auth/login","POST",urllib.parse.urlencode(dict(username=handle,password=password)).encode(),expect)
        if expect == 204:
            self.csrf()


def prepare():
    a, b, guest = Client(), Client(), Client()
    prefix = "/api/communities"
    assert a.call("/api/site") == dict(controlled=True,demo=False,registration=True,writes=True)
    guest.call(prefix,"POST",dict(name="Disabled",restricted=False),401)
    passwords = [Path("/opt/test-tls/browser-password").read_text().strip(),secrets.token_urlsafe(24)]
    fd=os.open("/run/controlled-test-passwords",os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,"w") as f: json.dump(passwords,f)
    steward = Client()
    beta = Path("/run/ci-steward-beta")
    for handle, password, names in (("ci_alpha", passwords[0], {"Systems Workshop", "Interface Studio"}),
                                    ("ci_beta", beta.read_text(), {"Field Notes"})):
        steward.login(handle, password)
        assert {c["name"] for c in steward.call(prefix) if c["role"] == "OWNER"} == names
        steward.call("/api/auth/logout", "POST", {}, 204)
        steward.csrf()
    beta.unlink()
    handles = ["guest_first","guest_second"]
    # One invalid form and two independent real accounts exactly use the source window.
    guest.call("/api/auth/register","POST",dict(handle="unused_guest",password=passwords[0]),400)
    tickets = [client.call("/api/auth/registration-ticket")["ticket"] for client in (a,b)]
    time.sleep(2.2)
    for i,client in enumerate((a,b)):
        client.call("/api/auth/register","POST",dict(handle=handles[i],password=passwords[i],ticket=tickets[i]),201)
    guest.call("/api/auth/register","POST",dict(handle="unused_guest",password=passwords[0]),429)


def main():
    a, b, guest = Client(), Client(), Client()
    prefix = "/api/communities"
    handles = ["guest_first","guest_second"]
    path=Path("/run/controlled-test-passwords")
    passwords=json.loads(path.read_text())
    path.unlink()
    for i,client in enumerate((a,b)):
        client.login(handles[i],passwords[i])
    for _ in range(5):
        guest.login("unknown_guest","wrong",401)
    guest.login("unknown_guest","wrong",429)
    for c in a.call(prefix):
        if c["name"] in ("Systems Workshop","Interface Studio","Field Notes"):
            assert c["role"] == "GUEST"
            a.call(prefix+"/"+str(c["id"])+"/join","POST",{},200)
    cid=a.call(prefix,"POST",dict(name="Controlled private",restricted=True),201)["id"]
    base=prefix+"/"+str(cid)
    board=a.call(base+"/boards","POST",dict(name="Private area",restricted=False),200)["id"]
    posts=base+"/boards/"+str(board)+"/posts"
    post=a.call(posts,"POST",dict(title="Persistent post",body="A"*2000,tags=[]),200)["id"]
    thread=base+"/posts/"+str(post)
    guest.call(thread,expect=404)
    b.call(thread,expect=404)
    # Stable application quota/validation responses (and no durable partial writes).
    a.call(posts,"POST",dict(title="Too long",body="A"*2001,tags=[]),400)
    # Ordinary members can publish and reply in each original community.
    responder = Client()
    responder.login("browser_member", passwords[0])
    seed_names = {"Systems Workshop", "Interface Studio", "Field Notes"}
    seeds = [item for item in b.call(prefix) if item["name"] in seed_names]
    assert len(seeds) == 3 and {item["name"] for item in seeds} == seed_names
    discussions = []
    for community in seeds:
        shared = f"{prefix}/{community['id']}"
        for member in (b, responder):
            member.call(shared+"/join", "POST", {}, 200)
        board = next(board for board in b.call(shared+"/boards") if board["writable"] and not board["private"])
        published = b.call(f"{shared}/boards/{board['id']}/posts", "POST",
                           dict(title="Ordinary member discussion", body="A public contribution.", tags=[]))
        topic = f"{shared}/posts/{published['id']}"
        responder.call(topic+"/replies", "POST", dict(body="A member reply."))
        assert guest.call(topic)["replies"][0]["body"] == "A member reply."
        discussions.append(topic)
    topic = discussions[0]
    def workload(client):
        samples=[]
        for i in range(5):
            start=time.monotonic()
            if i%2==0:
                client.call(topic+"/replies","POST",dict(body="Persistent reply "+str(i)),200,paced=False)
            else:
                client.call(topic,paced=False)
            samples.append((time.monotonic()-start)*1000)
            time.sleep(.45)
        return samples
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        timings=sorted(x for group in pool.map(workload,(a,b)) for x in group)
    for _ in range(2):
        b.call(topic+"/replies","POST",dict(body="bounded reply"),200)
    b.call(topic+"/replies","POST",dict(body="bounded reply"),429)
    subprocess.run(["bash","ops/controlled/ci/saturate.sh"],check=True)
    # At full storage capacity existing records remain editable; new inserts must fail.
    denied=a.call(shared+"/boards/"+str(board["id"])+"/posts","POST",dict(title="No remaining slot",body="full",tags=[]),409)
    assert denied["code"]=="QUOTA_EXHAUSTED"
    def at_capacity(item):
        client, writer = item
        samples=[]
        end=time.monotonic()+20
        while time.monotonic()<end:
            start=time.monotonic()
            if writer:
                client.call("/api/profiles/me","PUT",dict(bio="Capacity sample "+str(len(samples)),visible=False),200,paced=False)
            else:
                client.call("/api/discussions",paced=False)
            samples.append(1000*(time.monotonic()-start))
            time.sleep(.7)
        return samples
    # Two independently authenticated writers and two anonymous reader sessions.
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        groups=list(pool.map(at_capacity,[(a,True),(b,True),(guest,False),(Client(),False)]))
    full=sorted(x for group in groups for x in group)
    assert all(len(group)>=5 for group in groups)
    a.call("/api/profiles/me","PUT",dict(bio="x"*140000,visible=False),413)
    def operator(action):
        args=["docker","compose","-p","communityplatform-lowcost","--env-file",".lowcost/stack.env",
              "-f","compose.lowcost.yaml","exec","-T","db","psql","-Xq","-U","postgres","-d","portfolio_demo",
              "-v","handle=guest_second","-v","action="+action]
        with open("ops/controlled/account-status.sql","rb") as script:
            subprocess.run(args,stdin=script,check=True)
    operator("suspend")
    assert b.call("/api/auth/me",expect=403)["code"]=="ACCOUNT_SUSPENDED"
    b.csrf()
    b.login(handles[1],passwords[1],401)
    operator("restore")
    b.call("/api/auth/me",expect=401)
    b.login(handles[1],passwords[1])
    for client in (a,b):
        client.call("/api/auth/logout","POST",{},204)
        client.call("/api/auth/me",expect=401)
    Path("/tmp/controlled-http.json").write_text(json.dumps(dict(clients=2,requests=len(timings),
        writes=6,reads=4,errors=0,at_capacity=dict(seconds=20,writes=len(groups[0])+len(groups[1]),reads=len(groups[2])+len(groups[3]),errors=0,p50_ms=round(statistics.median(full),2),p95_ms=round(full[math.ceil(.95*len(full))-1],2)),p50_ms=round(statistics.median(timings),2),p95_ms=round(timings[-1],2))))
    print("Authenticated concurrent HTTPS workload passed.", flush=True)

if __name__ == "__main__":
    if sys.argv[1:] == ["prepare"]:
        prepare()
    else:
        main()
