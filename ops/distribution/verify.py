"""Tie each scan to the image config bytes in the archive that ships to the server."""
import json
import os
from pathlib import Path
import sys
from image_identity import TAGS, canonical, verify_archive


def verify(dist, inspected, packaging_commit, runtime_commit):
    images = {}
    reports = {}
    for name, tag in TAGS.items():
        reports[name] = json.loads((dist / "scans" / f"{name}.json").read_bytes())
        image, = [row for row in inspected if tag in map(canonical, row["RepoTags"])]
        if (image["Os"], image["Architecture"]) != ("linux", "amd64"):
            raise ValueError(f"Unexpected architecture for {tag}")
        images[name] = {"tag": tag, "inspect_id": image["Id"],
                        "image_id": reports[name]["Metadata"]["ImageID"], "platform": "linux/amd64",
                        "size_bytes": image["Size"], "registry_digests": image.get("RepoDigests") or []}

    with (dist / "images.tar.gz").open("rb") as stream:
        verify_archive(stream, images, TAGS)

    summary = ["## Distribution vulnerability scan", "",
               "| Image | Critical | High | Medium | Low | Unknown |",
               "| --- | ---: | ---: | ---: | ---: | ---: |"]
    for name, image in images.items():
        results = reports[name].get("Results") or []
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
    record = {"application_commit": packaging_commit,
              "runtime_commit": runtime_commit, "packaging_commit": packaging_commit,
              "reused_db_api_distribution": os.environ.get("DEMO_REUSE_BASE"), "images": images}
    (dist / "image-manifest.json").write_text(json.dumps(record, indent=2) + "\n")


if __name__ == "__main__":
    verify(Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_bytes()), sys.argv[3], sys.argv[4])
