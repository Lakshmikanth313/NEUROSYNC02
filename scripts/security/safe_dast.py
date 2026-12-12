#!/usr/bin/env python3
"""Run low-impact GET-only API checks; never submits or changes application data."""

import argparse
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path


PRIVATE_GET_PATHS = (
    "/api/auth/me",
    "/api/v1/auth/me",
    "/api/v1/patients",
    "/api/v1/alerts",
    "/rest/v1/profiles?select=id&limit=1",
)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, response, code, message, headers, new_url):
        return None


def fetch(url, token=None, timeout=8):
    headers = {
        "Accept": "application/json",
        "User-Agent": "NeuroSync-Safe-Security-Check/1.0",
        "Origin": "https://untrusted.invalid",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(url, headers=headers, method="GET")
    opener = urllib.request.build_opener(NoRedirect)
    try:
        with opener.open(request, timeout=timeout) as response:
            body = response.read(8192)
            return response.status, dict(response.headers.items()), body[:4096].decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        body = error.read(8192)
        return error.code, dict(error.headers.items()), body[:4096].decode("utf-8", "replace")
    except (urllib.error.URLError, TimeoutError, OSError) as error:
        return None, {}, str(error)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default=os.environ.get("SECURITY_API_URL", ""))
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("Vulnerability Test Results/scans/dast.json"),
    )
    args = parser.parse_args()
    output = args.output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    if not args.base_url:
        output.write_text(
            json.dumps(
                {
                    "status": "skipped",
                    "reason": "SECURITY_API_URL was not configured; no deployed API URL was provided.",
                    "methods_used": [],
                    "findings": [],
                },
                indent=2,
            ),
            encoding="utf-8",
        )
        print("DAST skipped: SECURITY_API_URL is not set.")
        return

    parsed = urllib.parse.urlparse(args.base_url)
    if parsed.scheme not in {"https", "http"} or not parsed.netloc:
        raise SystemExit("SECURITY_API_URL must be an absolute HTTP(S) URL.")

    base = args.base_url.rstrip("/") + "/"
    findings = []
    checks = []
    for endpoint in ("/health",) + PRIVATE_GET_PATHS:
        url = urllib.parse.urljoin(base, endpoint.lstrip("/"))
        for label, token in (
            ("missing-token", None),
            ("invalid-token", "invalid.invalid.invalid"),
        ):
            status, headers, body = fetch(url, token=token)
            checks.append(
                {
                    "endpoint": endpoint,
                    "method": "GET",
                    "authorization_case": label,
                    "status_code": status,
                    "response_bytes_sampled": len(body.encode("utf-8")),
                    "security_headers": {
                        name: headers.get(name)
                        for name in (
                            "Strict-Transport-Security",
                            "Content-Security-Policy",
                            "X-Content-Type-Options",
                            "X-Frame-Options",
                            "Access-Control-Allow-Origin",
                            "Access-Control-Allow-Credentials",
                        )
                    },
                }
            )
            is_private = endpoint != "/health"
            if is_private and label in {"missing-token", "invalid-token"} and status == 200:
                findings.append(
                    {
                        "severity": "HIGH",
                        "type": "Potential missing authentication",
                        "endpoint": endpoint,
                        "description": f"Read-only GET returned HTTP 200 for {label}. Confirm whether this endpoint is intentionally public.",
                        "recommendation": "Require valid authentication and resource-level authorization for private data endpoints.",
                    }
                )
            origin = headers.get("Access-Control-Allow-Origin", "")
            credentials = headers.get("Access-Control-Allow-Credentials", "").lower()
            if origin == "*" and credentials == "true":
                findings.append(
                    {
                        "severity": "MEDIUM",
                        "type": "Unsafe CORS response",
                        "endpoint": endpoint,
                        "description": "The response combines wildcard Access-Control-Allow-Origin with credentials.",
                        "recommendation": "Use an explicit allowlist and do not combine wildcard origins with credentials.",
                    }
                )

    report = {
        "status": "completed",
        "scanned_at_utc": datetime.now(timezone.utc).isoformat(),
        "base_host": parsed.hostname,
        "methods_used": ["GET"],
        "limitations": [
            "No POST/PUT/PATCH/DELETE requests, account creation, token replay, brute force, IDOR guessing, or exploit payloads were sent.",
            "A 200 response is a triage signal, not proof of unauthorized data exposure; response bodies are not stored.",
        ],
        "checks": checks,
        "findings": findings,
    }
    output.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Completed {len(checks)} GET-only checks against {parsed.hostname}; findings={len(findings)}.")


if __name__ == "__main__":
    main()
