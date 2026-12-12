#!/usr/bin/env python3
"""Build a route inventory for Flask, Express, and this app's Supabase APIs."""

import argparse
import json
import re
from pathlib import Path


PUBLIC_FLASK = {
    "/health",
    "/api/v1/auth/register",
    "/api/auth/signup",
    "/api/v1/auth/login",
    "/api/auth/login",
    "/api/auth/forgot-password",
    "/api/auth/reset-password",
}
FLASK_ROUTE = re.compile(
    r"@app\.route\(\s*['\"]([^'\"]+)['\"]\s*,\s*methods\s*=\s*\[([^\]]+)\]"
)
EXPRESS_MOUNT = re.compile(
    r"app\.use\(\s*['\"]([^'\"]+)['\"]\s*,\s*(\w+)\s*\)"
)
EXPRESS_ROUTE = re.compile(
    r"router\.(get|post|put|patch|delete)\(\s*['\"]([^'\"]*)['\"]"
)


def add(rows, system, endpoint, method, auth, roles, controller):
    rows.append(
        {
            "system": system,
            "endpoint": endpoint,
            "method": method.upper(),
            "authentication_required": auth,
            "expected_roles": roles,
            "controller_file": controller.replace("\\", "/"),
        }
    )


def discover(root):
    rows = []
    flask_path = root / "server" / "app.py"
    if flask_path.is_file():
        for line in flask_path.read_text(encoding="utf-8", errors="ignore").splitlines():
            match = FLASK_ROUTE.search(line)
            if not match:
                continue
            endpoint, methods = match.groups()
            for method in re.findall(r"['\"]([A-Z]+)['\"]", methods):
                if endpoint in PUBLIC_FLASK:
                    auth, roles = "No", "Public"
                elif endpoint.endswith("/logout"):
                    auth, roles = "Optional session/refresh cookie", "Authenticated session when present"
                elif endpoint in {"/api/auth/me", "/api/v1/auth/me"}:
                    auth, roles = "Yes", "Authenticated user"
                else:
                    auth, roles = "Yes", "Patient / assigned clinician / administrator; handler-dependent"
                add(rows, "Flask", endpoint, method, auth, roles, "server/app.py")

    server_ts = root / "server" / "src" / "server.ts"
    mounts = {}
    if server_ts.is_file():
        source = server_ts.read_text(encoding="utf-8", errors="ignore")
        for prefix, route_name in EXPRESS_MOUNT.findall(source):
            mounts[route_name] = prefix
        for method, endpoint in re.findall(
            r"app\.(get|post|put|patch|delete)\(\s*['\"]([^'\"]+)['\"]",
            source,
        ):
            add(
                rows,
                "Express",
                endpoint,
                method,
                "No" if endpoint == "/health" else "Review route middleware",
                "Public" if endpoint == "/health" else "Not statically inferred",
                "server/src/server.ts",
            )

    route_dir = root / "server" / "src" / "routes"
    if route_dir.is_dir():
        for route_file in sorted(route_dir.glob("*Routes.ts")):
            route_name = route_file.stem
            prefix = mounts.get(route_name)
            source = route_file.read_text(encoding="utf-8", errors="ignore")
            for method, route in EXPRESS_ROUTE.findall(source):
                endpoint = (prefix or "") + (route if route.startswith("/") else "/" + route)
                if not route:
                    endpoint = (prefix or "") + "/"
                is_public = route_name == "authRoutes" and route in {"/register", "/login"}
                auth = "No" if is_public else "Yes"
                roles = "Public" if is_public else (
                    "Authenticated user" if route_name == "authRoutes"
                    else "Patient / assigned therapist / administrator; controller-dependent"
                )
                add(
                    rows,
                    "Express",
                    endpoint,
                    method,
                    auth,
                    roles,
                    str(route_file.relative_to(root)),
                )

    edge_functions = {
        "acknowledge-alert": "Authenticated user; own or authorized alert",
        "care-team": "Patient / therapist / caregiver; role and consent checks",
        "delete-account": "Authenticated user; own account",
        "export-data": "Authenticated user; own account data",
    }
    functions_dir = root / "supabase" / "functions"
    if functions_dir.is_dir():
        for name, roles in edge_functions.items():
            source = functions_dir / name / "index.ts"
            if source.is_file():
                add(
                    rows,
                    "Supabase Edge Function",
                    f"/functions/v1/{name}",
                    "POST",
                    "Yes (Supabase bearer token)",
                    roles,
                    str(source.relative_to(root)),
                )

    for endpoint, method, roles in (
        ("/auth/v1/signup", "POST", "Public"),
        ("/auth/v1/token", "POST", "Public credentials"),
        ("/auth/v1/recover", "POST", "Public"),
        ("/auth/v1/logout", "POST", "Authenticated session"),
        ("/auth/v1/user", "PUT", "Authenticated user"),
    ):
        add(rows, "Supabase Auth", endpoint, method, "See expected roles", roles, "Android Supabase auth repository")

    tables = (
        "profiles", "patient_profiles", "consents", "care_team", "invite_codes",
        "alerts", "doctor_reports", "therapist_notes", "rehab_plans", "daily_logs",
        "exercise_sessions", "rom_measurements", "clinical_assessments",
        "recovery_index", "recovery_index_history",
    )
    for table in tables:
        add(
            rows,
            "Supabase PostgREST",
            f"/rest/v1/{table}",
            "GET/POST/PATCH/DELETE (call-site dependent)",
            "Yes (JWT)",
            "Supabase grants/RLS; owner, linked care team, and consent rules vary",
            "Android repository/data layer; exact call site varies",
        )
    for rpc in ("save_camera_session", "save_photo_measurement"):
        add(
            rows,
            "Supabase RPC",
            f"/rest/v1/rpc/{rpc}",
            "POST",
            "Yes (JWT)",
            "Supabase grants/RLS and server function checks",
            "Android repository/data layer",
        )
    add(
        rows,
        "Supabase Storage",
        "/storage/v1/object/reports/{path}",
        "PUT",
        "Yes (JWT)",
        "Storage RLS; patient/report path constraints",
        "Android report repository",
    )
    add(
        rows,
        "Supabase Storage",
        "/storage/v1/object/sign/reports",
        "POST",
        "Yes (JWT)",
        "Storage RLS; owner/authorized report access",
        "Supabase Edge Function / Android report repository",
    )

    unique = {}
    for row in rows:
        key = (row["system"], row["endpoint"], row["method"], row["controller_file"])
        unique[key] = row
    return sorted(unique.values(), key=lambda row: (row["system"], row["endpoint"], row["method"]))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("Vulnerability Test Results/scans/endpoint-inventory.json"),
    )
    args = parser.parse_args()
    root = args.root.resolve()
    output = args.output if args.output.is_absolute() else root / args.output
    output.parent.mkdir(parents=True, exist_ok=True)
    rows = discover(root)
    output.write_text(json.dumps(rows, indent=2), encoding="utf-8")
    print(f"Discovered {len(rows)} endpoint/resource entries; wrote {output}")


if __name__ == "__main__":
    main()
