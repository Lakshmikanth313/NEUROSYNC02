#!/usr/bin/env python3
"""Run npm audit and pip-audit for discovered lockfiles/manifests."""

import argparse
import json
import os
import shutil
import subprocess
import sys
import sysconfig
from datetime import datetime, timezone
from pathlib import Path


EXCLUDED = {"node_modules", ".venv", "venv", ".git", "build", "dist"}


def parse_json_output(text):
    start = text.find("{")
    if start < 0:
        raise ValueError("scanner output did not contain JSON")
    return json.loads(text[start:])


def npm_lockfiles(root):
    found = []
    for current, directories, files in os.walk(root):
        directories[:] = [
            name
            for name in directories
            if name not in EXCLUDED and name != "Vulnerability Test Results"
        ]
        if "package-lock.json" in files:
            found.append(Path(current) / "package-lock.json")
    return sorted(found)


def scan_npm(root):
    results = []
    npm = shutil.which("npm")
    if not npm:
        return [{"status": "not-installed", "scanner": "npm audit"}]
    for lockfile in npm_lockfiles(root):
        cwd = lockfile.parent
        try:
            result = subprocess.run(
                [npm, "audit", "--json"],
                cwd=cwd,
                capture_output=True,
                text=True,
                timeout=300,
                check=False,
            )
            report = parse_json_output(result.stdout)
            packages = []
            for name, item in report.get("vulnerabilities", {}).items():
                advisories = [
                    advisory
                    for advisory in item.get("via", [])
                    if isinstance(advisory, dict)
                ]
                packages.append(
                    {
                        "package": name,
                        "severity": item.get("severity", "unknown").upper(),
                        "direct": item.get("isDirect", False),
                        "range": item.get("range", ""),
                        "advisories": [
                            {
                                "title": advisory.get("title", name),
                                "url": advisory.get("url", ""),
                                "range": advisory.get("range", ""),
                                "cves": advisory.get("cves", []),
                                "ghsa": advisory.get("ghsa", ""),
                            }
                            for advisory in advisories
                        ],
                        "fix_available": item.get("fixAvailable"),
                    }
                )
            results.append(
                {
                    "status": "completed",
                    "scanner": "npm audit",
                    "manifest": str(lockfile.relative_to(root)).replace("\\", "/"),
                    "exit_code": result.returncode,
                    "counts": report.get("metadata", {}).get("vulnerabilities", {}),
                    "packages": packages,
                }
            )
        except (OSError, subprocess.TimeoutExpired, ValueError, json.JSONDecodeError) as error:
            results.append(
                {
                    "status": "error",
                    "scanner": "npm audit",
                    "manifest": str(lockfile.relative_to(root)).replace("\\", "/"),
                    "error": str(error),
                }
            )
    return results


def pip_audit_executable():
    executable = shutil.which("pip-audit")
    if executable:
        return executable
    scripts = [Path(sysconfig.get_path("scripts"))]
    scripts.extend(Path(path) for path in os.environ.get("PATH", "").split(os.pathsep))
    scripts.append(Path.home() / "AppData" / "Roaming" / "Python" / f"Python{sys.version_info.major}{sys.version_info.minor}" / "Scripts")
    for directory in scripts:
        for name in ("pip-audit", "pip-audit.exe"):
            candidate = directory / name
            if candidate.is_file():
                return str(candidate)
    return None


def scan_python(root):
    requirements = [
        path
        for path in (root / "requirements.txt", root / "server" / "requirements.txt")
        if path.is_file()
    ]
    executable = pip_audit_executable()
    if not executable:
        return [
            {
                "status": "not-installed",
                "scanner": "pip-audit",
                "note": "Install pip-audit to scan Python requirements.",
            }
        ]
    results = []
    for manifest in requirements:
        try:
            result = subprocess.run(
                [executable, "-r", str(manifest), "--format", "json"],
                cwd=root,
                capture_output=True,
                text=True,
                timeout=600,
                check=False,
            )
            report = parse_json_output(result.stdout)
            packages = []
            for dependency in report.get("dependencies", []):
                for vulnerability in dependency.get("vulns", []):
                    packages.append(
                        {
                            "package": dependency.get("name", "unknown"),
                            "version": dependency.get("version", "unknown"),
                            "severity": vulnerability.get("aliases", ["UNKNOWN"])[0],
                            "id": vulnerability.get("id", ""),
                            "fix_versions": vulnerability.get("fix_versions", []),
                            "description": vulnerability.get("description", ""),
                        }
                    )
            results.append(
                {
                    "status": "completed",
                    "scanner": "pip-audit",
                    "manifest": str(manifest.relative_to(root)).replace("\\", "/"),
                    "exit_code": result.returncode,
                    "packages_scanned": len(report.get("dependencies", [])),
                    "packages": packages,
                    "note": "Unpinned requirements resolve the currently permitted versions; this is not a lockfile inventory.",
                }
            )
        except (OSError, subprocess.TimeoutExpired, ValueError, json.JSONDecodeError) as error:
            results.append(
                {
                    "status": "error",
                    "scanner": "pip-audit",
                    "manifest": str(manifest.relative_to(root)).replace("\\", "/"),
                    "error": str(error),
                }
            )
    return results


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("Vulnerability Test Results/scans/dependency-audit.json"),
    )
    args = parser.parse_args()
    root = args.root.resolve()
    output = args.output if args.output.is_absolute() else root / args.output
    output.parent.mkdir(parents=True, exist_ok=True)
    report = {
        "scanned_at_utc": datetime.now(timezone.utc).isoformat(),
        "npm": scan_npm(root),
        "python": scan_python(root),
    }
    output.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Wrote dependency scan results to {output}")
    for item in report["npm"] + report["python"]:
        print(
            f"{item.get('scanner')}: {item.get('manifest', 'n/a')} "
            f"status={item.get('status')}"
        )


if __name__ == "__main__":
    main()
