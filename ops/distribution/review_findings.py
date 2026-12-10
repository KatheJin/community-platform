"""Derive a review ledger from the complete, image-ID-checked Trivy JSON files."""
import argparse
import csv
import json
from pathlib import Path


def exposure(image, target, pkg):
    if image == "web":
        return "Public HTTPS edge. Verify whether the affected module or library is loaded and whether requests reach the affected operation. Rate limits do not remove this risk."
    if image == "api":
        if target == "jar":
            return "Packaged JVM dependency. The same-origin edge forwards API requests to Spring, including authenticated writes in controlled mode. Check the affected class and invocation."
        return "OS component in the application container. Indirect exposure through the JVM/native libraries or local tools; requires a component-specific reachability review."
    if "gosu" in pkg.lower():
        return "Entrypoint privilege-drop helper. Analyze the helper's startup inputs separately from PostgreSQL's network listener."
    if "postgres" in pkg.lower() or "pgvector" in pkg.lower():
        return "Database component on the internal network. Controlled business traffic uses a restricted DML login; a separate one-shot process runs migrations as the owner. Check required SQL privileges, extension use and maintenance/restore inputs."
    return "Database image package. No published DB port. Check whether the server links this component, a maintenance tool invokes it, or a local foothold is required."


def ledger(directory, manifest_path):
    inventory = json.loads(manifest_path.read_text())["images"]
    for image in ("db", "api", "web"):
        scan = json.loads((directory / (image + ".json")).read_bytes())
        if scan["Metadata"]["ImageID"] != inventory[image]["image_id"]:
            raise ValueError(f"{image} report/image identity mismatch")
        for result in scan["Results"]:
            for v in result.get("Vulnerabilities") or []:
                cvss = {source: {k: value for k, value in data.items() if "Vector" in k}
                        for source, data in (v.get("CVSS") or {}).items()}
                yield dict(image=image, target=result["Target"], package=v["PkgName"],
                           installed=v["InstalledVersion"], fixed=v.get("FixedVersion") or None,
                           id=v["VulnerabilityID"], severity=v["Severity"], status=v.get("Status"),
                           title=v.get("Title"), impact=v.get("Description"), vectors=cvss,
                           advisory=v.get("PrimaryURL"), references=v.get("References") or [],
                           path=v.get("PkgPath"), scope=exposure(image, result.get("Type"), v["PkgName"]),
                           assessment="Reachability unverified; retain finding pending review.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    historical_path = Path(__file__).resolve().parents[2] / "docs/evidence/distribution-48343993349.csv"
    with historical_path.open(encoding="utf-8-sig", newline="") as source:
        prior = {(r["image"],r["cve"],r["package"],r["installed"]): r for r in csv.DictReader(source)}
    columns = ["image","severity","id","package","installed","fixed","advisory","reachability","mitigation","residual"]
    with args.output.open("w", encoding="utf-8") as report, (args.directory / "all-findings.csv").open(
            "w", newline="", encoding="utf-8") as all_rows:
        table = csv.DictWriter(all_rows, columns, extrasaction="ignore")
        table.writeheader()
        for row in ledger(args.directory, args.manifest):
            baseline = prior.get((row["image"],row["id"],row["package"],row["installed"]))
            row["reachability"] = baseline["exposure_in_this_demo"] if baseline else row["scope"]
            row["mitigation"] = ("Private DB connection, parameterized DML, separate migration identity; "
                                 "restrict host maintenance and authenticate recovery inputs." if row["image"] == "db"
                                 else "Validate inputs, restrict exposed paths and deploy reviewed updates.")
            row["residual"] = ("A fix is listed; validate the replacement in the supported image."
                               if row["fixed"] else "No fixed package listed by this scan. Track the vendor advisory.")
            table.writerow(row)
            print("SCAN_ROW", json.dumps([row[k] for k in columns[:7]]))
            if row["severity"] not in ("CRITICAL", "HIGH"):
                continue
            print(json.dumps(row, ensure_ascii=False), file=report)
            # Compact, defensive inventory remains available after artifacts expire.
            print("FINDING", json.dumps([row[k] for k in ("image","severity","id","package","installed","fixed","title")]))
