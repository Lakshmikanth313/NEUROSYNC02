#!/usr/bin/env python3
"""Generate Markdown and Excel security reports from static and scanner evidence."""

import argparse
import json
import os
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter


SEVERITY_ORDER = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3, "UNKNOWN": 4}
SEVERITY_EMOJI = {
    "CRITICAL": "🔴 CRITICAL",
    "HIGH": "🟠 HIGH",
    "MEDIUM": "🟡 MEDIUM",
    "LOW": "⚪ LOW",
    "UNKNOWN": "UNKNOWN",
}


def read_json(path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return default


def normalize_severity(value, default="UNKNOWN"):
    value = str(value or default).upper()
    return {"MODERATE": "MEDIUM", "WARNING": "MEDIUM", "INFO": "LOW"}.get(value, value)


def dependency_findings(dependency_report):
    findings = []
    for scan in dependency_report.get("npm", []):
        for item in scan.get("packages", []):
            titles = [entry.get("title", "") for entry in item.get("advisories", [])]
            urls = [entry.get("url", "") for entry in item.get("advisories", []) if entry.get("url")]
            recommendation = "Upgrade the dependency or its parent package to a patched version, then rerun npm audit."
            if item.get("fix_available") is False:
                recommendation = "Review the dependency chain and replace or constrain the affected package; npm reports no automatic fix."
            elif isinstance(item.get("fix_available"), dict):
                recommendation = (
                    "Apply the npm-proposed fix after reviewing compatibility; "
                    f"npm proposes {item['fix_available'].get('name', 'a parent package')} "
                    f"{item['fix_available'].get('version', '')}."
                )
            findings.append(
                {
                    "id": f"NPM-{Path(scan.get('manifest', 'package')).parent}-{item.get('package', 'unknown')}",
                    "severity": normalize_severity(item.get("severity")),
                    "type": "Dependency vulnerability",
                    "file": scan.get("manifest", "package-lock.json"),
                    "endpoint": "N/A",
                    "description": (
                        f"{item.get('package')} {item.get('range', '')} is affected in the "
                        f"{scan.get('manifest', 'npm dependency tree')} dependency tree. "
                        + ("Advisories: " + "; ".join(titles) if titles else "See the advisory references.")
                    ),
                    "scenario": "A vulnerable dependency is reachable only if the affected package and code path are used with attacker-controlled input; reachability was not established by this lockfile scan.",
                    "impact": "Potential impact is advisory-specific and may include denial of service, command/argument injection, or other package-level behavior. Confirm whether the package is in production code or only a development dependency.",
                    "recommendation": recommendation,
                    "confidence": "Dependency scanner result; exploitability not verified",
                    "source": "npm audit",
                    "advisories": urls,
                }
            )

    for scan in dependency_report.get("python", []):
        for item in scan.get("packages", []):
            findings.append(
                {
                    "id": f"PY-{item.get('package', 'unknown')}-{item.get('id', '')}",
                    "severity": normalize_severity(item.get("severity"), "UNKNOWN"),
                    "type": "Python dependency vulnerability",
                    "file": scan.get("manifest", "requirements.txt"),
                    "endpoint": "N/A",
                    "description": f"{item.get('package')} {item.get('version')} is affected: {item.get('description', item.get('id', 'advisory details unavailable'))}",
                    "scenario": "Requires the affected dependency version and vulnerable behavior to be used; reachability was not established by the dependency scan.",
                    "impact": "See the upstream advisory; verify installed production versions and affected code paths.",
                    "recommendation": "Upgrade to a fixed version listed by pip-audit, update the dependency constraints, and rerun the scan.",
                    "confidence": "Dependency scanner result; exploitability not verified",
                    "source": "pip-audit",
                    "advisories": [item.get("id", "")],
                }
            )
    return findings


def owasp_findings(scan_dir):
    report = {}
    for path in (
        scan_dir / "dependency-check.json",
        scan_dir / "owasp" / "dependency-check-report.json",
    ):
        if path.is_file():
            report = read_json(path, {})
            break
    findings = []
    for dependency in report.get("dependencies", []):
        for vulnerability in dependency.get("vulnerabilities", []):
            severity = (
                vulnerability.get("severity")
                or vulnerability.get("cvssv4", {}).get("baseSeverity")
                or vulnerability.get("cvssv3", {}).get("baseSeverity")
                or "UNKNOWN"
            )
            package = dependency.get("fileName", "unknown")
            findings.append(
                {
                    "id": f"OWASP-{vulnerability.get('name', package)}",
                    "severity": normalize_severity(severity),
                    "type": "Dependency vulnerability",
                    "file": package,
                    "endpoint": "N/A",
                    "description": vulnerability.get(
                        "description",
                        vulnerability.get("name", "OWASP Dependency-Check finding"),
                    ),
                    "scenario": "Dependency scanner result; package reachability was not established.",
                    "impact": "See the upstream CVE/advisory for affected behavior.",
                    "recommendation": "Upgrade to a fixed version and rerun Dependency-Check.",
                    "confidence": "Dependency scanner result; exploitability not verified",
                    "source": "OWASP Dependency-Check",
                    "advisories": [vulnerability.get("name", "")],
                }
            )
    return findings


def scanner_findings(scan_dir):
    findings = []

    semgrep = read_json(scan_dir / "semgrep.json", {})
    for index, result in enumerate(semgrep.get("results", []), 1):
        extra = result.get("extra", {})
        metadata = extra.get("metadata", {})
        security_severity = metadata.get("security-severity")
        try:
            score = float(security_severity)
            severity = "CRITICAL" if score >= 9 else "HIGH" if score >= 7 else "MEDIUM" if score >= 4 else "LOW"
        except (TypeError, ValueError):
            severity = normalize_severity(extra.get("severity"), "MEDIUM")
            if severity not in SEVERITY_ORDER:
                severity = "MEDIUM"
        findings.append(
            {
                "id": f"SEMGREP-{result.get('check_id', index)}",
                "severity": severity,
                "type": "Static analysis",
                "file": f"{result.get('path', 'unknown')}:{result.get('start', {}).get('line', '?')}",
                "endpoint": "Review route/controller context",
                "description": extra.get("message", "Semgrep finding; inspect rule metadata."),
                "scenario": "Rule-based source finding; confirm reachability and input control in application context.",
                "impact": "Rule-dependent; see the Semgrep rule and CWE metadata.",
                "recommendation": "Apply the rule-specific remediation and add a regression test.",
                "confidence": "Automated SAST; manual validation required",
                "source": "Semgrep",
                "advisories": [],
            }
        )

    trivy = read_json(scan_dir / "trivy.json", {})
    for result in trivy.get("Results", []):
        for item in result.get("Vulnerabilities", []) or []:
            findings.append(
                {
                    "id": f"TRIVY-{item.get('VulnerabilityID', item.get('PkgName', 'unknown'))}",
                    "severity": normalize_severity(item.get("Severity")),
                    "type": "Dependency vulnerability",
                    "file": result.get("Target", "filesystem"),
                    "endpoint": "N/A",
                    "description": f"{item.get('PkgName')} {item.get('InstalledVersion')} is affected by {item.get('VulnerabilityID')}: {item.get('Title', '')}",
                    "scenario": "Reachability and runtime usage were not established by filesystem scanning.",
                    "impact": item.get("Description", "See the Trivy advisory."),
                    "recommendation": f"Upgrade to {item.get('FixedVersion') or 'a version outside the affected range'} and rerun Trivy.",
                    "confidence": "Filesystem scanner result; exploitability not verified",
                    "source": "Trivy",
                    "advisories": [item.get("PrimaryURL", "")],
                }
            )

    gitleaks = read_json(scan_dir / "gitleaks.json", [])
    if isinstance(gitleaks, dict):
        gitleaks = gitleaks.get("findings", gitleaks.get("Leaks", []))
    for index, item in enumerate(gitleaks, 1):
        findings.append(
            {
                "id": f"GITLEAKS-{item.get('RuleID', index)}",
                "severity": normalize_severity(item.get("Severity"), "HIGH"),
                "type": "Potential secret exposure",
                "file": f"{item.get('File', 'unknown')}:{item.get('StartLine', '?')}",
                "endpoint": "N/A",
                "description": f"Potential secret matched rule {item.get('RuleID', 'unknown')}; secret value intentionally omitted.",
                "scenario": "If valid and exposed in repository history, an unauthorized party could use the credential.",
                "impact": "Depends on the credential scope and whether it remains active.",
                "recommendation": "Revoke and rotate the credential, remove it from active configuration, and use a managed secret store. Do not copy secret values into reports.",
                "confidence": "Secret scanner result; validity not verified",
                "source": "Gitleaks",
                "advisories": [],
            }
        )

    dast = read_json(scan_dir / "dast.json", {})
    for index, item in enumerate(dast.get("findings", []), 1):
        findings.append(
            {
                "id": f"DAST-{index}",
                "severity": normalize_severity(item.get("severity")),
                "type": item.get("type", "Dynamic API check"),
                "file": "N/A",
                "endpoint": item.get("endpoint", "Unknown"),
                "description": item.get("description", "Safe GET-only DAST signal."),
                "scenario": "Read-only request produced a security signal; validate it in an authorized test environment.",
                "impact": "Potential unauthorized data access or unsafe response policy; response bodies are not included.",
                "recommendation": item.get("recommendation", "Review authorization and response headers for the endpoint."),
                "confidence": "Non-destructive dynamic signal; manual validation required",
                "source": "Safe GET-only DAST",
                "advisories": [],
            }
        )
    return findings


def markdown_table(rows, headers):
    lines = ["| " + " | ".join(headers) + " |", "| " + " | ".join("---" for _ in headers) + " |"]
    for row in rows:
        lines.append("| " + " | ".join(str(value).replace("|", "\\|").replace("\n", " ") for value in row) + " |")
    return "\n".join(lines)


def write_workbook(path, findings, endpoints, dependency_findings_list, counts, scan_status):
    workbook = Workbook()
    security = workbook.active
    security.title = "Security Findings"
    endpoint_sheet = workbook.create_sheet("Endpoint Inventory")
    dependency_sheet = workbook.create_sheet("Dependency Vulnerabilities")
    risk_sheet = workbook.create_sheet("Risk Summary")

    security_headers = [
        "Finding ID", "Severity", "Vulnerability Type", "File Path", "Line(s)", "Endpoint",
        "Description", "Exploitation Scenario", "Impact", "Recommended Fix", "Confidence", "Source",
    ]
    endpoint_headers = [
        "System", "Endpoint", "HTTP Method", "Authentication Required",
        "Expected Roles", "Controller/File Path",
    ]
    dependency_headers = [
        "Finding ID", "Severity", "Package", "Manifest", "Advisories",
        "Description", "Recommended Fix", "Source",
    ]
    security.append(security_headers)
    for item in findings:
        security.append(
            [
                item["id"], item["severity"], item["type"], item["file"],
                item.get("lines", ""), item["endpoint"], item["description"],
                item["scenario"], item["impact"], item["recommendation"],
                item["confidence"], item["source"],
            ]
        )
    endpoint_sheet.append(endpoint_headers)
    for item in endpoints:
        endpoint_sheet.append(
            [
                item.get("system", ""), item.get("endpoint", ""), item.get("method", ""),
                item.get("authentication_required", ""), item.get("expected_roles", ""),
                item.get("controller_file", ""),
            ]
        )
    dependency_sheet.append(dependency_headers)
    for item in dependency_findings_list:
        dependency_sheet.append(
            [
                item["id"], item["severity"], item["id"].split("-", 2)[-1],
                item["file"], "; ".join(item.get("advisories", [])),
                item["description"], item["recommendation"], item["source"],
            ]
        )

    risk_sheet.append(["Metric", "Value"])
    risk_rows = [
        ("Total findings (source + dependencies + available scanners)", len(findings)),
        ("Critical", counts.get("CRITICAL", 0)),
        ("High", counts.get("HIGH", 0)),
        ("Medium", counts.get("MEDIUM", 0)),
        ("Low", counts.get("LOW", 0)),
        ("Unknown severity", counts.get("UNKNOWN", 0)),
        ("Endpoint/resource entries", len(endpoints)),
        ("Provisional score / 100", max(0, 100 - min(70, 20 * counts.get("CRITICAL", 0) + 6 * counts.get("HIGH", 0) + 2 * counts.get("MEDIUM", 0) + counts.get("LOW", 0)))),
    ]
    risk_rows.extend((f"Scanner: {name}", status) for name, status in scan_status.items())
    for row in risk_rows:
        risk_sheet.append(row)

    widths = {
        "Security Findings": [22, 14, 32, 54, 38, 60, 85, 85, 75, 85, 45, 28],
        "Endpoint Inventory": [27, 55, 33, 38, 72, 68],
        "Dependency Vulnerabilities": [32, 14, 30, 48, 65, 85, 85, 24],
        "Risk Summary": [54, 100],
    }
    for sheet in workbook.worksheets:
        sheet.freeze_panes = "A2"
        sheet.auto_filter.ref = sheet.dimensions
        for index, width in enumerate(widths[sheet.title], 1):
            sheet.column_dimensions[get_column_letter(index)].width = width
        for cell in sheet[1]:
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = PatternFill("solid", fgColor="1F6D7A")
            cell.alignment = Alignment(vertical="center", wrap_text=True)
        sheet.row_dimensions[1].height = 32
        for row in sheet.iter_rows(min_row=2):
            for cell in row:
                cell.alignment = Alignment(vertical="top", wrap_text=True)
    workbook.save(path)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument("--output", type=Path, default=Path("Vulnerability Test Results"))
    parser.add_argument("--fail-on-critical", action="store_true")
    args = parser.parse_args()
    root = args.root.resolve()
    output = args.output if args.output.is_absolute() else root / args.output
    output.mkdir(parents=True, exist_ok=True)
    scan_dir = output / "scans"

    endpoints = read_json(scan_dir / "endpoint-inventory.json", [])
    if not endpoints:
        endpoints = read_json(output / "endpoint-inventory.json", [])
    if not endpoints:
        import subprocess

        subprocess.run(
            [
                sys.executable,
                str(root / "scripts" / "security" / "discover_endpoints.py"),
                "--root", str(root),
                "--output", str(scan_dir / "endpoint-inventory.json"),
            ],
            check=True,
        )
        endpoints = read_json(scan_dir / "endpoint-inventory.json", [])

    known = read_json(root / "scripts" / "security" / "known_findings.json", [])
    dependencies = read_json(scan_dir / "dependency-audit.json", {"npm": [], "python": []})
    dependency_items = dependency_findings(dependencies)
    owasp_items = owasp_findings(scan_dir)
    scanner_items = scanner_findings(scan_dir)
    dependency_sheet_items = dependency_items + owasp_items + [
        item for item in scanner_items if item["type"] == "Dependency vulnerability"
    ]
    findings = known + dependency_items + owasp_items + scanner_items
    findings.sort(key=lambda item: (SEVERITY_ORDER.get(item["severity"], 9), item["id"]))
    counts = Counter(item["severity"] for item in findings)
    scan_dir.mkdir(parents=True, exist_ok=True)
    (scan_dir / "findings-normalized.json").write_text(
        json.dumps(findings, indent=2), encoding="utf-8"
    )
    scan_status = {
        "npm audit": "See scans/dependency-audit.json",
        "pip-audit": "See scans/dependency-audit.json",
        "Semgrep": "Completed" if (scan_dir / "semgrep.json").is_file() else "Not run locally / pending CI",
        "Trivy": "Completed" if (scan_dir / "trivy.json").is_file() else "Not run locally / pending CI",
        "Gitleaks": "Completed" if (scan_dir / "gitleaks.json").is_file() else "Not run locally / pending CI",
        "OWASP Dependency-Check": "Completed" if (
            (scan_dir / "dependency-check.json").is_file()
            or (scan_dir / "owasp" / "dependency-check-report.json").is_file()
        ) else "Not run locally / pending CI",
        "Dependency Review": "GitHub pull-request action; not available locally",
        "DAST": "Skipped: no SECURITY_API_URL configured" if not (scan_dir / "dast.json").is_file() else read_json(scan_dir / "dast.json", {}).get("status", "See scans/dast.json"),
    }
    generated = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    score = max(0, 100 - min(70, 20 * counts["CRITICAL"] + 6 * counts["HIGH"] + 2 * counts["MEDIUM"] + counts["LOW"]))

    emoji_counts = " | ".join(
        f"{SEVERITY_EMOJI[severity]}: {counts[severity]}"
        for severity in ("CRITICAL", "HIGH", "MEDIUM", "LOW")
    )
    executive = [
        "# Executive Summary",
        "",
        f"Generated: {generated}",
        "",
        f"**Total findings:** {len(findings)} (includes code-review findings and package/advisory records from available lockfile scans).",
        "",
        f"Critical: {counts['CRITICAL']}  ",
        f"High: {counts['HIGH']}  ",
        f"Medium: {counts['MEDIUM']}  ",
        f"Low: {counts['LOW']}",
        "",
        f"**Overall Security Score:** {score}/100 (provisional heuristic; 100 minus severity-weighted open findings, capped at a 70-point penalty. Dependency reachability is not verified.)",
        "",
        "## Most Critical Risks",
        "",
    ]
    top = findings[:3]
    if top:
        executive.extend(
            f"{index}. **{item['severity']} — {item['type']}** (`{item['file']}`): {item['description']}"
            for index, item in enumerate(top, 1)
        )
    else:
        executive.append("No findings were reported by the available scans.")
    executive.extend(
        [
            "",
            "## Assessment Boundaries",
            "",
            "- Static review found a role-escalation risk in Supabase profile and care-team authorization.",
            "- npm audit reports include development dependencies; lockfile advisories are not proof that a vulnerable path is reachable in production.",
            "- Python requirement scan found no known vulnerabilities in the currently resolved versions; `server/requirements.txt` is not fully pinned.",
            "- Live DAST was not run because no API deployment URL was provided. The GitHub repository URL is not treated as an API target.",
            "- Semgrep, Trivy, Gitleaks, OWASP Dependency-Check, and GitHub Dependency Review are configured for CI; they were unavailable/not executed in this local host.",
            "",
            "See `security-review.md`, `dependency-report.md`, and the Excel workbooks for evidence and remediation.",
        ]
    )
    (output / "executive-summary.md").write_text("\n".join(executive) + "\n", encoding="utf-8")

    backend_summary = [
        ("Python REST API", "Flask, Flask-SQLAlchemy, SQLAlchemy ORM; SQLite by default with configurable PostgreSQL."),
        ("TypeScript REST API", "Express, Prisma ORM, SQLite; separate Node API and database from the Flask server."),
        ("Hosted backend services", "Supabase Auth, PostgREST/PostgreSQL with RLS, Storage, and four Edge Functions (Deno/TypeScript)."),
        ("Mobile client", "Android Java calls Supabase Auth, PostgREST, Storage, RPC, and Edge Functions; mobile client is not a backend."),
        ("Authentication", "Flask bcrypt + HS256 JWT, access/refresh cookies and persisted refresh sessions; Express bcryptjs + bearer JWT (30-day expiry, no server-side revocation noted); Supabase JWT."),
        ("Authorization", "Flask role/patient/assigned-clinician checks; Express authenticated route middleware and controller ownership checks; Supabase RLS and Edge Function checks."),
        ("Documentation", "Backend README and Supabase setup documentation; no OpenAPI/Swagger or GraphQL schema was identified in the static review."),
        ("Uploads", "No Flask/Express upload route found; Supabase private reports/exports buckets are configured in SQL policies."),
        ("Middleware and session", "Flask-CORS, Flask-Limiter, cookie controls, auth middleware; Express CORS/body parsers/JWT middleware; no Express cookie session."),
        ("Third-party integrations", "SMTP password reset; Supabase REST/Auth/Storage/Edge Functions. Firebase/OpenAI environment-variable names were present but no use was confirmed in reviewed Node source."),
    ]
    security_lines = [
        "# NeuroSync Backend Security Review",
        "",
        f"Generated: {generated}",
        "",
        "## Scope and Limitations",
        "",
        "Read-only static review of Flask, Express, Supabase SQL/Edge Functions, and available dependency lockfiles. No external host was contacted and no active DAST was run. The GitHub repository URL is not a deployed API endpoint. Deployment configuration, production secrets, applied Supabase migrations, and live RLS behavior remain unverified.",
        "",
        "The report reflects evidence available in this workspace. The workflow at `.github/workflows/security-review.yml` is designed to refresh scans on push, pull request, and manual dispatch.",
        "",
        "## Backend Inventory",
        "",
        markdown_table(backend_summary, ["Component", "Observed implementation"]),
        "",
        "API details are in `endpoint-inventory.xlsx`; route-level inventory is generated by `scripts/security/discover_endpoints.py`. Supabase PostgREST methods are client-call dependent and require verification against the deployed RLS/grants.",
        "",
        "## Findings Summary",
        "",
        markdown_table(
            [
                (index, SEVERITY_EMOJI.get(item["severity"], item["severity"]), item["file"], item.get("lines", "See file evidence"), item["type"], item["confidence"])
                for index, item in enumerate(findings, 1)
            ],
            ["#", "Severity", "File", "Lines", "Vulnerability", "Confidence"],
        ),
        "",
    ]
    for item in findings:
        security_lines.extend(
            [
                f"### {item['id']} — {item['severity']}: {item['type']}",
                "",
                f"- **File:** `{item['file']}`",
                f"- **Endpoint:** `{item['endpoint']}`",
                f"- **Description:** {item['description']}",
                f"- **Exploitation scenario:** {item['scenario']}",
                f"- **Impact:** {item['impact']}",
                f"- **Recommended fix:** {item['recommendation']}",
                f"- **Confidence/source:** {item['confidence']} / {item['source']}",
            ]
        )
        if item.get("advisories"):
            security_lines.append("- **Advisories:** " + ", ".join(item["advisories"]))
        security_lines.append("")

    security_lines.extend(
        [
            "## Authentication and Authorization",
            "",
            "Flask uses bcrypt password hashes, JWT verification, refresh-session records, and route-level role/patient checks. Express uses bcryptjs and bearer JWT middleware; token lifetime is 30 days and server-side revocation was not identified. Supabase policies and Edge Functions provide the third authorization boundary. Verify all three independently; the static review found profile-role self-assignment can flow into care-team role grants.",
            "",
            "## Input, Injection, Crypto, and Data Handling",
            "",
            "ORM-backed SQL access was observed in Flask/Prisma; no direct SQL string-concatenation sink or command/LDAP/template injection sink was confirmed in the reviewed route code. No REST file-upload handler or external-URL-fetch route was identified. Password hashing uses bcrypt/bcryptjs. Production JWT key quality, rotation, TLS termination, logs, CORS allowlists, and deployed proxy settings cannot be proven from source alone.",
            "",
            "## Configuration and Security Headers",
            "",
            "Flask CORS uses explicit origins in the reviewed configuration; Express uses permissive `cors()` defaults. Add explicit Express origin allowlists and validate credential behavior. A live response-header check was not possible. Flask's in-memory rate-limit storage may not coordinate across multiple workers; use a shared store for distributed deployment.",
            "",
            "## Dependency and Scanner Results",
            "",
            f"Current finding counts: {emoji_counts}. See `dependency-report.md` for lockfile advisories and scanner availability.",
            "",
            "## DAST Coverage",
            "",
            "No live API URL was supplied. The CI helper only performs bounded GET requests against an explicitly configured `SECURITY_API_URL`; it checks missing/invalid-token behavior and selected response headers. It does not submit mutations, brute-force credentials, guess object IDs, or send exploit payloads. Therefore IDOR, SQLi, SSRF, upload, rate-limit, JWT tampering, and role-boundary behavior still require an authorized staging test plan and valid test fixtures.",
            "",
            "## Remediation Priority",
            "",
            "1. Make clinician role assignment server-controlled and enforce verified clinician status at both care-team linking and therapist-write policies.",
            "2. Triage and patch the two Critical npm dependency advisories first; confirm production reachability, then update lockfiles and rerun npm audit.",
            "3. Patch High npm dependency findings, including Vite and Prisma advisories, after compatibility tests.",
            "4. Replace Express permissive CORS defaults with an explicit allowlist; validate security headers at the deployed reverse proxy.",
            "5. Pin Python dependencies and configure distributed rate-limit storage for multi-worker Flask deployment.",
        ]
    )
    (output / "security-review.md").write_text("\n".join(security_lines) + "\n", encoding="utf-8")

    dependency_lines = [
        "# Dependency Scan Report",
        "",
        f"Generated: {generated}",
        "",
        "npm audit scans package-lock workspaces, including development dependencies. The Python scan resolves the version ranges in `server/requirements.txt`; because that file is not a lockfile, its output is not an exact deployed environment inventory.",
        "",
        "| Workspace | Critical | High | Moderate | Low | Status |",
        "|---|---:|---:|---:|---:|---|",
    ]
    for scan in dependencies.get("npm", []):
        counts_for_scan = scan.get("counts", {})
        dependency_lines.append(
            f"| `{scan.get('manifest', 'unknown')}` | {counts_for_scan.get('critical', 0)} | {counts_for_scan.get('high', 0)} | {counts_for_scan.get('moderate', 0)} | {counts_for_scan.get('low', 0)} | {scan.get('status', 'unknown')} |"
        )
    for scan in dependencies.get("python", []):
        dependency_lines.append(
            f"| `{scan.get('manifest', 'unknown')}` | — | — | — | — | {scan.get('status', 'unknown')}; {len(scan.get('packages', []))} known vulnerability records |"
        )
    dependency_lines.extend(["", "## Package Advisories", ""])
    for item in dependency_sheet_items:
        dependency_lines.extend(
            [
                f"### {item['severity']} — {item['id']}",
                "",
                f"- **Manifest:** `{item['file']}`",
                f"- **Package:** {item['description']}",
                f"- **Scenario:** {item['scenario']}",
                f"- **Impact:** {item['impact']}",
                f"- **Remediation:** {item['recommendation']}",
            ]
        )
        if item.get("advisories"):
            dependency_lines.append("- **References:** " + ", ".join(item["advisories"]))
        dependency_lines.append("")
    dependency_lines.extend(
        [
            "## Other Scanners",
            "",
            markdown_table(
                [(name, status) for name, status in scan_status.items()],
                ["Scanner", "Execution status"],
            ),
            "",
            "No local Semgrep, Trivy, Gitleaks, OWASP Dependency-Check, or GitHub Dependency Review execution was available during this review. The workflow installs/runs these scans in CI where supported. No live DAST was run because no deployed API URL was supplied.",
        ]
    )
    (output / "dependency-report.md").write_text("\n".join(dependency_lines) + "\n", encoding="utf-8")

    setup = [
        "# Security Review Setup",
        "",
        "## Local dependency scans",
        "",
        "From the repository root, install `pip-audit` if needed and run:",
        "",
        "```powershell",
        "python scripts/security/detect_backends.py",
        "python scripts/security/discover_endpoints.py",
        "python -m pip install --user pip-audit",
        "python scripts/security/run_dependency_scans.py",
        "python scripts/security/generate_reports.py",
        "```",
        "",
        "The Excel report generator requires `openpyxl` (`python -m pip install openpyxl`).",
        "",
        "## GitHub Actions",
        "",
        "The workflow runs on push, pull request, and manual dispatch. Set repository variable `SECURITY_API_URL` only to an authorized staging/test API if you want its bounded GET-only checks. Do not use production patient data or place bearer tokens in workflow variables.",
        "",
        "Scanner failures are reported but do not fail the job by themselves; the final gate fails only when normalized Critical findings are present.",
    ]
    (output / "setup-instructions.md").write_text("\n".join(setup) + "\n", encoding="utf-8")

    write_workbook(output / "endpoint-inventory.xlsx", findings, endpoints, dependency_sheet_items, counts, scan_status)
    write_workbook(output / "findings.xlsx", findings, endpoints, dependency_sheet_items, counts, scan_status)
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        with open(summary_path, "a", encoding="utf-8") as summary_file:
            summary_file.write("\n".join(executive) + "\n")
    print(f"Generated reports under {output}; findings={len(findings)}; critical={counts['CRITICAL']}.")
    if args.fail_on_critical and counts["CRITICAL"] > 0:
        print("Critical findings are present; failing the configured critical-only gate.")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
