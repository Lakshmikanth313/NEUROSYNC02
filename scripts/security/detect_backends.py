#!/usr/bin/env python3
"""Detect common backend technologies without reading environment secret files."""

import json
import os
from pathlib import Path


def read_json(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def detect(root):
    results = []

    def add(language, framework, manifest, scope="backend"):
        results.append(
            {
                "language": language,
                "framework": framework,
                "manifest": manifest.replace("\\", "/"),
                "scope": scope,
            }
        )

    python_manifests = [
        path
        for path in (root / "requirements.txt", root / "server" / "requirements.txt")
        if path.is_file()
    ]
    python_manifests.extend(
        path for path in (root / "pyproject.toml", root / "Pipfile") if path.is_file()
    )
    if python_manifests:
        contents = "\n".join(
            path.read_text(encoding="utf-8", errors="ignore").lower()
            for path in python_manifests
        )
        framework = next(
            (
                name
                for needle, name in (
                    ("flask", "Flask"),
                    ("django", "Django"),
                    ("fastapi", "FastAPI"),
                )
                if needle in contents
            ),
            "Python web backend (framework not inferred)",
        )
        for path in python_manifests:
            add("Python", framework, str(path.relative_to(root)))

    package_files = []
    for current, directories, files in os.walk(root):
        directories[:] = [
            name
            for name in directories
            if name not in {"node_modules", ".venv", "venv", ".git", "build", "dist", "Vulnerability Test Results"}
        ]
        if "package.json" in files:
            package_files.append(Path(current) / "package.json")

    for package_path in sorted(package_files):
        package = read_json(package_path)
        dependencies = {
            **package.get("dependencies", {}),
            **package.get("devDependencies", {}),
        }
        framework = next(
            (
                name
                for dependency, name in (
                    ("express", "Express"),
                    ("@nestjs/core", "NestJS"),
                    ("fastify", "Fastify"),
                    ("koa", "Koa"),
                )
                if dependency in dependencies
            ),
            None,
        )
        if framework:
            add(
                "JavaScript/TypeScript",
                framework,
                str(package_path.relative_to(root)),
            )
        elif "react" in dependencies or "vite" in dependencies:
            add(
                "JavaScript/TypeScript",
                "React/Vite frontend",
                str(package_path.relative_to(root)),
                "frontend",
            )

    for pattern, language, framework in (
        ("**/build.gradle", "Java/Kotlin", "Gradle"),
        ("**/build.gradle.kts", "Kotlin", "Gradle"),
        ("**/pom.xml", "Java", "Maven"),
        ("**/go.mod", "Go", "Go modules"),
        ("**/*.csproj", "C#", "ASP.NET / .NET"),
        ("**/composer.json", "PHP", "Composer / framework not inferred"),
        ("**/Gemfile", "Ruby", "Ruby / framework not inferred"),
    ):
        for path in root.glob(pattern):
            if any(part in {"node_modules", ".venv", "build", "dist"} for part in path.parts):
                continue
            add(language, framework, str(path.relative_to(root)), "platform/dependency")

    if (root / "supabase" / "functions").is_dir():
        add(
            "TypeScript",
            "Supabase Edge Functions (Deno)",
            "supabase/functions",
            "serverless backend",
        )
    return results


def main():
    root = Path(os.environ.get("SECURITY_REPO_ROOT", Path(__file__).resolve().parents[2])).resolve()
    report = {"root": str(root), "technologies": detect(root)}
    output = root / "Vulnerability Test Results" / "scans" / "backend-inventory.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))

    github_output = os.environ.get("GITHUB_OUTPUT")
    if github_output:
        backend_names = sorted(
            {
                item["framework"]
                for item in report["technologies"]
                if item["scope"] in {"backend", "serverless backend"}
            }
        )
        with open(github_output, "a", encoding="utf-8") as stream:
            stream.write(f"backend_count={len(backend_names)}\n")
            stream.write("backends=" + ",".join(backend_names) + "\n")


if __name__ == "__main__":
    main()
