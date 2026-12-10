import hashlib
import io
import json
import tarfile
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from verify import verify

from image_identity import TAGS, verify_archive


def fixture(*, oci=False, arch="amd64", tag=TAGS["web"], config=None,
            duplicate=None, target=None, damaged=False):
    raw = json.dumps({"os": "linux", "architecture": arch}).encode()
    digest = hashlib.sha256(raw).hexdigest()
    path = "blobs/sha256/" + digest if oci else digest + ".json"
    row = {"Config": target or path, "RepoTags": [tag]}
    manifest = json.dumps([row, row] if duplicate == "tag" else [row]).encode()
    parts = [(path, raw + b" " if damaged else raw), ("manifest.json", manifest)]
    if duplicate in ("config", "manifest"):
        parts.append(parts[0 if duplicate == "config" else 1])
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w") as tar:
        for name, data in (reversed(parts) if oci else parts):
            member = tarfile.TarInfo(name)
            member.size = len(data)
            tar.addfile(member, io.BytesIO(data))
    buf.seek(0)
    info = {"web": {"tag": TAGS["web"], "image_id": config or "sha256:" + digest,
                    "platform": "linux/amd64", "inspect_id": "storage-specific", "size_bytes": 0}}
    return verify_archive(buf, info, ["web"])


class ImageIdentityTest(unittest.TestCase):
    def test_classic_and_oci_layouts(self):
        self.assertEqual(fixture(), fixture(oci=True, tag="docker.io/library/" + TAGS["web"]))

    def test_reject_mismatches(self):
        for case in ({"arch": "arm64"}, {"tag": TAGS["db"]}, {"target": "other.json"},
                     {"damaged": True}, {"config": "sha256:" + "f" * 64},
                     {"duplicate": "tag"}, {"duplicate": "config"}, {"duplicate": "manifest"}):
            with self.subTest(case=case), self.assertRaises(ValueError):
                fixture(**case)

    def test_distribution_binds_three_reports_to_tagged_config_bytes(self):
        with TemporaryDirectory() as tmp:
            dist = Path(tmp)
            scans = dist / "scans"
            scans.mkdir()
            inspected = []
            manifest = []
            with tarfile.open(dist / "images.tar.gz", "w:gz") as archive:
                def add_json(name, value):
                    raw = json.dumps(value).encode()
                    entry = tarfile.TarInfo(name)
                    entry.size = len(raw)
                    archive.addfile(entry, io.BytesIO(raw))

                for service, tag in TAGS.items():
                    config = {"os": "linux", "architecture": "amd64", "config": {"Env": [service]}}
                    digest = hashlib.sha256(json.dumps(config).encode()).hexdigest()
                    path = "blobs/sha256/" + digest
                    add_json(path, config)
                    manifest.append({"Config": path, "RepoTags": ["docker.io/library/" + tag]})
                    inspected.append({"RepoTags": [tag], "Os": "linux", "Architecture": "amd64",
                                      "Id": "sha256:" + "1" * 64, "Size": 9876})
                    result = [{"Class": "os-pkgs", "Type": "debian"}]
                    if service == "api":
                        result.append({"Class": "lang-pkgs", "Type": "jar"})
                    (scans / (service + ".json")).write_text(json.dumps({
                        "Metadata": {"ImageID": "sha256:" + digest}, "Results": result}))
                add_json("manifest.json", manifest)
            verify(dist, inspected, "test", "test")
            inventory = json.loads((dist / "image-manifest.json").read_bytes())["images"]
            self.assertNotEqual(inventory["api"]["image_id"], inventory["api"]["inspect_id"])
            # A valid but different image report cannot be substituted for this tag.
            (scans / "web.json").write_bytes((scans / "db.json").read_bytes())
            with self.assertRaises(ValueError):
                verify(dist, inspected, "test", "test")
