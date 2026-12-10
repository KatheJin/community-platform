"""Verify Docker save config bytes against a trusted scan manifest without extracting layers."""
import argparse
import hashlib
import json
import re
import sys
import tarfile
from pathlib import Path

TAGS = {
    "db": "communityplatform-db:pg16-demo",
    "api": "communityplatform-api:portfolio-v0.1.0",
    "web": "communityplatform-web:portfolio-v0.1.0",
}


def canonical(tag):
    return tag.removeprefix("docker.io/").removeprefix("library/")


def verify_archive(stream, images, services):
    expected = {}
    configs = {}
    for service in services:
        image = images[service]
        digest = image["image_id"]
        if (image["tag"] != TAGS[service] or image["platform"] != "linux/amd64"
                or not re.fullmatch(r"sha256:[0-9a-f]{64}", digest)):
            raise ValueError(f"Invalid inventory for {service}")
        expected[image["tag"]] = digest
        hex_id = digest.split(":")[1]
        for path in (hex_id + ".json", "blobs/sha256/" + hex_id):
            configs[path] = digest

    manifest = None
    verified = {}
    with tarfile.open(fileobj=stream, mode="r|*") as tar:
        for entry in tar:
            path = entry.name.removeprefix("./")
            if path != "manifest.json" and path not in configs:
                continue
            if not entry.isfile() or not 0 < entry.size <= 8 * 1024 * 1024:
                raise ValueError(f"Invalid metadata member: {path}")
            raw = tar.extractfile(entry).read()
            if path == "manifest.json":
                if manifest is not None:
                    raise ValueError("Duplicate manifest")
                manifest = json.loads(raw)
            else:
                digest = "sha256:" + hashlib.sha256(raw).hexdigest()
                if path in verified or digest != configs[path]:
                    raise ValueError(f"Invalid config digest or duplicate: {path}")
                config = json.loads(raw)
                if (config.get("os"), config.get("architecture")) != ("linux", "amd64"):
                    raise ValueError(f"Unexpected image platform: {path}")
                verified[path] = digest
    if not isinstance(manifest, list):
        raise ValueError("Missing image manifest")
    exported = {}
    for item in manifest:
        for tag in item.get("RepoTags") or []:
            tag = canonical(tag)
            if tag in exported:
                raise ValueError(f"Ambiguous exported tag: {tag}")
            exported[tag] = verified.get(item["Config"].removeprefix("./"))
    if exported != expected:
        raise ValueError("Exported tags/config digests differ from the scan manifest")
    return exported


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("services", nargs="*", help="Default: db api web")
    args = parser.parse_args()
    inventory = json.loads(args.manifest.read_bytes())["images"]
    for tag, digest in verify_archive(sys.stdin.buffer, inventory, args.services or TAGS).items():
        print(tag, digest)
