import importlib.util
import unittest
from pathlib import Path

ops = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("redirect", ops / "http-redirect.py")
redirect = importlib.util.module_from_spec(spec)
spec.loader.exec_module(redirect)
base = (ops.parents[1] / "frontend/nginx.conf").read_text()
subnet = "10.232.7.0/24"


def network(gateway="10.232.7.254", project="communityplatform-lowcost", driver="bridge"):
    return {"Driver": driver, "Labels": {"com.docker.compose.project": project},
            "IPAM": {"Config": [{"Subnet": subnet, "Gateway": gateway}]}}


class RedirectConfigTest(unittest.TestCase):
    def test_adds_only_http_servers_to_existing_config(self):
        domain = "forum.rongqianjin.com"
        out, gateway = redirect.render(base, domain, subnet, network())
        prefix, suffix = base.split("http {")
        self.assertTrue(out.startswith(prefix + "http {"))
        self.assertTrue(out.endswith(suffix))
        self.assertEqual(gateway, "10.232.7.254")
        self.assertEqual(out.count("return 308 https://" + domain + "$request_uri;"), 1)
        self.assertIn("proxy_pass http://10.232.7.254:81;", out)
        self.assertIn("proxy_pass_request_headers off;", out)
        self.assertIn("proxy_pass_request_body off;", out)

    def test_invalid_host_and_unexpected_network_fail_closed(self):
        for domain, net, cidr in [
            ("bad;host", network(), subnet), ("", network(), subnet),
            ("forum.test", network(project="another"), subnet),
            ("forum.test", network(driver="host"), subnet),
            ("forum.test", network(), "10.232.8.0/24"),
            ("forum.test", network("10.233.0.1"), subnet),
            ("forum.test", network("10.232.7.255"), subnet),
        ]:
            with self.subTest(domain=domain, net=net, cidr=cidr), self.assertRaises(ValueError):
                redirect.render(base, domain, cidr, net)

    def test_unexpected_base_is_rejected(self):
        with self.assertRaises(ValueError):
            redirect.render("events {}", "forum.test", subnet, network())
