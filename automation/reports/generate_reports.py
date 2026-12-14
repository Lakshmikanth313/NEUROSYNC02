import html
import json
import os
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill


ROOT = Path(os.environ.get("TEST_RESULTS_DIR", "Test Results"))
JSON_FILE = ROOT / "JSON" / "execution-results.json"
EXCEL_DIR = ROOT / "Excel"
HTML_DIR = ROOT / "HTML"
SUMMARY_DIR = ROOT / "Summary"

HEADERS = [
    "Test ID",
    "Module",
    "Test Name",
    "Status",
    "Execution Time (ms)",
    "Priority",
    "Preconditions",
    "Test Steps",
    "Expected Result",
    "Actual Result",
    "Failure Reason",
    "Screenshot",
]


def load_results():
    if not JSON_FILE.is_file():
        raise FileNotFoundError(f"Execution results were not created: {JSON_FILE}")
    with JSON_FILE.open(encoding="utf-8") as file:
        return json.load(file)


def status_counts(tests):
    return {
        "total": len(tests),
        "passed": sum(test["status"] == "PASSED" for test in tests),
        "failed": sum(test["status"] == "FAILED" for test in tests),
        "blocked": sum(test["status"] == "BLOCKED" for test in tests),
        "skipped": sum(test["status"] == "SKIPPED" for test in tests),
    }


def style_sheet(sheet):
    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions
    for cell in sheet[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="0F766E")
        cell.alignment = Alignment(vertical="top", wrap_text=True)
    for column in sheet.columns:
        letter = column[0].column_letter
        max_width = max((len(str(cell.value or "")) for cell in column), default=12)
        sheet.column_dimensions[letter].width = min(max(max_width + 2, 14), 52)
    for row in sheet.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = Alignment(vertical="top", wrap_text=True)


def rows_for(tests):
    return [
        [
            test.get("id", ""),
            test.get("module", ""),
            test.get("name", ""),
            test.get("status", ""),
            test.get("executionTimeMs", 0),
            test.get("priority", ""),
            test.get("preconditions", ""),
            test.get("steps", ""),
            test.get("expected", ""),
            test.get("actual", ""),
            test.get("failureReason", ""),
            test.get("screenshot", ""),
        ]
        for test in tests
    ]


def write_test_workbook(file_path, tests, title="Test Cases"):
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = title
    sheet.append(HEADERS)
    for row in rows_for(tests):
        sheet.append(row)
    style_sheet(sheet)
    workbook.save(file_path)


def write_main_workbook(payload, tests, counts):
    workbook = Workbook()
    executed = workbook.active
    executed.title = "Executed Test Cases"
    executed.append(["Test ID", "Module", "Test Name", "Status", "Execution Time", "Priority"])
    for test in tests:
        executed.append([
            test.get("id", ""),
            test.get("module", ""),
            test.get("name", ""),
            test.get("status", ""),
            test.get("executionTimeMs", 0),
            test.get("priority", ""),
        ])
    style_sheet(executed)

    for title, status in [
        ("Passed Tests", "PASSED"),
        ("Failed Tests", "FAILED"),
        ("Skipped Tests", "SKIPPED"),
    ]:
        sheet = workbook.create_sheet(title)
        sheet.append(HEADERS)
        for row in rows_for([test for test in tests if test.get("status") == status]):
            sheet.append(row)
        style_sheet(sheet)
    blocked = [test for test in tests if test.get("status") == "BLOCKED"]
    skipped_sheet = workbook["Skipped Tests"]
    for row in rows_for(blocked):
        skipped_sheet.append(row)
    if blocked:
        style_sheet(skipped_sheet)

    metrics = workbook.create_sheet("Execution Metrics")
    metrics.append(["Metric", "Value"])
    for label, value in [
        ("Total tests", counts["total"]),
        ("Passed", counts["passed"]),
        ("Failed", counts["failed"]),
        ("Skipped", counts["skipped"] + counts["blocked"]),
        ("Pass percentage", f"{(counts['passed'] / counts['total'] * 100):.1f}%" if counts["total"] else "0.0%"),
        ("Duration (seconds)", f"{payload.get('durationMs', 0) / 1000:.2f}"),
        ("Build status", payload.get("buildStatus", "UNKNOWN")),
        ("Deployment status", payload.get("deploymentStatus", "UNKNOWN")),
        ("Deployment URL", payload.get("baseUrl", "")),
    ]:
        metrics.append([label, value])
    style_sheet(metrics)

    defects = workbook.create_sheet("Defect Summary")
    defects.append(["Test ID", "Module", "Test Name", "Priority", "Failure Reason", "Screenshot"])
    for test in tests:
        if test.get("status") in ("FAILED", "BLOCKED"):
            defects.append([
                test.get("id", ""),
                test.get("module", ""),
                test.get("name", ""),
                test.get("priority", ""),
                test.get("failureReason", ""),
                test.get("screenshot", ""),
            ])
    style_sheet(defects)
    workbook.save(EXCEL_DIR / "Automation_Test_Report.xlsx")


def write_summary_workbook(payload, tests, counts):
    workbook = Workbook()
    summary = workbook.active
    summary.title = "Risk Summary"
    summary.append(["Metric", "Value"])
    summary_data = [
        ("Deployment URL", payload.get("baseUrl", "")),
        ("Build status", payload.get("buildStatus", "UNKNOWN")),
        ("Deployment status", payload.get("deploymentStatus", "UNKNOWN")),
        ("Total tests", counts["total"]),
        ("Passed", counts["passed"]),
        ("Failed", counts["failed"]),
        ("Blocked", counts["blocked"]),
        ("Skipped", counts["skipped"]),
        ("Pass rate", f"{(counts['passed'] / counts['total'] * 100):.1f}%" if counts["total"] else "0.0%"),
    ]
    for row in summary_data:
        summary.append(list(row))
    style_sheet(summary)

    modules = defaultdict(list)
    for test in tests:
        modules[test.get("module", "Uncategorized")].append(test)
    module_sheet = workbook.create_sheet("Module Results")
    module_sheet.append(["Module", "Total", "Passed", "Failed", "Blocked", "Pass Rate"])
    for module, module_tests in sorted(modules.items()):
        passed = sum(test.get("status") == "PASSED" for test in module_tests)
        total = len(module_tests)
        module_sheet.append([
            module,
            total,
            passed,
            sum(test.get("status") == "FAILED" for test in module_tests),
            sum(test.get("status") == "BLOCKED" for test in module_tests),
            f"{passed / total * 100:.1f}%" if total else "0.0%",
        ])
    style_sheet(module_sheet)
    workbook.save(EXCEL_DIR / "Summary_Report.xlsx")


def render_html(payload, tests, counts):
    rows = []
    for test in tests:
        screenshot = test.get("screenshot", "")
        screenshot_link = (
            f'<a href="../{html.escape(screenshot, quote=True)}">Screenshot</a>'
            if screenshot
            else ""
        )
        rows.append(
            "<tr>"
            f"<td>{html.escape(test.get('id', ''))}</td>"
            f"<td>{html.escape(test.get('module', ''))}</td>"
            f"<td>{html.escape(test.get('name', ''))}</td>"
            f"<td>{html.escape(test.get('status', ''))}</td>"
            f"<td>{test.get('executionTimeMs', 0)}</td>"
            f"<td>{html.escape(test.get('failureReason', ''))}</td>"
            f"<td>{screenshot_link}</td>"
            "</tr>"
        )
    percent = counts["passed"] / counts["total"] * 100 if counts["total"] else 0
    generated_at = datetime.now(timezone.utc).isoformat()
    content = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>NeuroSync live E2E report</title>
<style>
body{{font:16px system-ui,sans-serif;background:#0b1220;color:#e5edf5;margin:0;padding:24px}}
main{{max-width:1200px;margin:auto}}h1{{color:#5df2d6}}.cards{{display:flex;gap:12px;flex-wrap:wrap}}
.card{{background:#172438;border:1px solid #30445d;border-radius:12px;padding:16px;min-width:130px}}
table{{width:100%;border-collapse:collapse;margin-top:24px;background:#111b2b}}th,td{{padding:10px;border:1px solid #34445a;text-align:left;vertical-align:top}}
th{{background:#0f766e}}.failed,.blocked{{color:#ff9b9b}}.passed{{color:#5df2d6}}a{{color:#80dfff}}
</style></head><body><main>
<h1>Live GitHub Pages E2E Execution</h1>
<p>Deployment: <a href="{html.escape(payload.get('baseUrl', ''), quote=True)}">{html.escape(payload.get('baseUrl', ''))}</a></p>
<p>Build: {html.escape(payload.get('buildStatus', 'UNKNOWN'))} · Deployment verification: {html.escape(payload.get('deploymentStatus', 'UNKNOWN'))}</p>
<div class="cards">
<div class="card">Total<strong><br>{counts['total']}</strong></div>
<div class="card passed">Passed<strong><br>{counts['passed']}</strong></div>
<div class="card failed">Failed<strong><br>{counts['failed']}</strong></div>
<div class="card blocked">Blocked / skipped<strong><br>{counts['blocked'] + counts['skipped']}</strong></div>
<div class="card">Pass rate<strong><br>{percent:.1f}%</strong></div>
<div class="card">Duration<strong><br>{payload.get('durationMs', 0) / 1000:.2f}s</strong></div>
</div>
<table><thead><tr><th>ID</th><th>Module</th><th>Test</th><th>Status</th><th>Time (ms)</th><th>Failure</th><th>Evidence</th></tr></thead>
<tbody>{''.join(rows)}</tbody></table>
<p>Report generated {html.escape(generated_at)}. Selenium uses BASE_URL and does not start a local server.</p>
</main></body></html>"""
    (HTML_DIR / "execution-report.html").write_text(content, encoding="utf-8")
    (HTML_DIR / "dashboard.html").write_text(content, encoding="utf-8")


def write_markdown(payload, tests, counts):
    percent = counts["passed"] / counts["total"] * 100 if counts["total"] else 0
    lines = [
        "# Live GitHub Pages E2E Execution Summary",
        "",
        f"- Deployment URL: {payload.get('baseUrl', '')}",
        f"- Execution date: {payload.get('finishedAt', '')}",
        f"- Build status: {payload.get('buildStatus', 'UNKNOWN')}",
        f"- Deployment status: {payload.get('deploymentStatus', 'UNKNOWN')}",
        f"- Total test cases: {counts['total']}",
        f"- Passed: {counts['passed']}",
        f"- Failed: {counts['failed']}",
        f"- Blocked: {counts['blocked']}",
        f"- Skipped: {counts['skipped']}",
        f"- Pass percentage: {percent:.1f}%",
        f"- Duration: {payload.get('durationMs', 0) / 1000:.2f}s",
        "",
        "## Failed or blocked tests",
        "",
    ]
    issues = [test for test in tests if test.get("status") in ("FAILED", "BLOCKED")]
    if issues:
        for test in issues:
            lines.append(f"- **{test.get('id')} — {test.get('name')} ({test.get('status')})**: {test.get('failureReason', '')}")
    else:
        lines.append("- None")
    lines.extend(["", "## Artifacts", "", "- Excel: four workbooks generated", "- HTML: execution report and dashboard", "- JSON: execution results", "- Logs and failure screenshots: attached when available", ""])
    (SUMMARY_DIR / "summary.md").write_text("\n".join(lines), encoding="utf-8")


def main():
    EXCEL_DIR.mkdir(parents=True, exist_ok=True)
    HTML_DIR.mkdir(parents=True, exist_ok=True)
    SUMMARY_DIR.mkdir(parents=True, exist_ok=True)
    payload = load_results()
    tests = payload.get("tests", [])
    counts = status_counts(tests)

    write_main_workbook(payload, tests, counts)
    write_test_workbook(
        EXCEL_DIR / "Failed_Test_Cases.xlsx",
        [test for test in tests if test.get("status") == "FAILED"],
        "Failed Tests",
    )
    write_test_workbook(
        EXCEL_DIR / "Passed_Test_Cases.xlsx",
        [test for test in tests if test.get("status") == "PASSED"],
        "Passed Tests",
    )
    write_summary_workbook(payload, tests, counts)
    render_html(payload, tests, counts)
    write_markdown(payload, tests, counts)
    print(f"Generated four Excel workbooks and HTML/Markdown reports for {counts['total']} tests.")


if __name__ == "__main__":
    main()
