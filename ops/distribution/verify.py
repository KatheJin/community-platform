"""Tie each scan to the image config bytes in the archive that ships to the server."""
import hashlib
import json
from pathlib import Path
import sys
import tarfile

TAGS = {
    "db": "pgvector/pgvector:0.8.1-pg16",
    "api": "communityplatform-api:portfolio-v0.1.0",
    "web": "communityplatform-web:portfolio-v0.1.0",
}


def verify(dist, inspected, packaging_commit, runtime_commit):
    images = {}
    for name, tag in TAGS.items():
        image, = [row for row in inspected if tag in row["RepoTags"]]
        if (image["Os"], image["Architecture"]) != ("linux", "amd64"):
            raise ValueError(f"Unexpected architecture for {tag}")
        images[name] = {"tag": tag, "image_id": image["Id"], "platform": "linux/amd64",
                        "size_bytes": image["Size"], "registry_digests": image.get("RepoDigests") or []}

    # Both classic docker-save and OCI-compatible Docker exports contain manifest.json.
    config_ids = {row["image_id"].removeprefix("sha256:") for row in images.values()}
    verified_paths = {}
    manifest = None
    with tarfile.open(dist / "images.tar.gz", "r|gz") as archive:
        for entry in archive:
            path = entry.name.removeprefix("./")
            if path == "manifest.json":
                manifest = json.load(archive.extractfile(entry))
            elif Path(path).name.removesuffix(".json") in config_ids and entry.isfile():
                verified_paths[path] = "sha256:" + hashlib.sha256(archive.extractfile(entry).read()).hexdigest()
    exported = {tag.removeprefix("docker.io/").removeprefix("library/"): verified_paths.get(row["Config"].removeprefix("./"))
                for row in (manifest or []) for tag in row.get("RepoTags") or []}
    if exported != {row["tag"]: row["image_id"] for row in images.values()}:
        raise ValueError("Saved image tags or configuration digests differ from the inspected images")

    summary = ["## Distribution vulnerability scan", "",
               "| Image | Critical | High | Medium | Low | Unknown |",
               "| --- | ---: | ---: | ---: | ---: | ---: |"]
    for name, image in images.items():
        report = json.loads((dist / "scans" / f"{name}.json").read_bytes())
        if report["Metadata"]["ImageID"] != image["image_id"]:
            raise ValueError(f"Scan identity mismatch for {name}")
        results = report.get("Results") or []
        if not any(result.get("Class") == "os-pkgs" for result in results):
            raise ValueError(f"No OS scan result for {name}")
        if name == "api" and not any(r.get("Type") == "jar" for r in results):
            raise ValueError("No JAR scan result for Spring API")
        counts = dict.fromkeys(["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"], 0)
        for result in results:
            for finding in result.get("Vulnerabilities") or []:
                counts[finding.get("Severity") or "UNKNOWN"] += 1
        summary.append("| " + image["tag"] + " | " + " | ".join(map(str, counts.values())) + " |")
    summary += ["", "Counts are reported package findings, including unfixed entries. Inspect each JSON report and its fixed versions before public startup. A successful build records completed scans; it does not approve unresolved vulnerabilities.", ""]
    (dist / "scans/summary.md").write_text("\n".join(summary))
    record = {"application_commit": "f055ba2501bff1112e2408ff340b22a31c98ac8e",
              "runtime_commit": runtime_commit, "packaging_commit": packaging_commit, "images": images}
    (dist / "image-manifest.json").write_text(json.dumps(record, indent=2) + "\n")


if __name__ == "__main__":
    verify(Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_bytes()), sys.argv[3], sys.argv[4])
