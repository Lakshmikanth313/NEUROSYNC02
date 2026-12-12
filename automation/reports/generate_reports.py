#!/usr/bin/env python3
import html
import json
import os
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter


ROOT = Path(__file__).resolve().parents[2]
RESULTS_ROOT = Path(os.environ.get("TEST_RESULTS_DIR", ROOT / "Test Results")).resolve()
JSON_PATH = RESULTS_ROOT / "JSON" / "execution-results.json"
HISTORY_PATH = RESULTS_ROOT / "History" / "executions.jsonl"
NAVY = "101827"
BLUE = "176B87"
CYAN = "32C5D2"
GREEN = "16845B"
RED = "B42318"
AMBER = "AA6C00"
WHITE = "FFFFFF"
LIGHT = "F2F6FA"


def read_payload():
    if not JSON_PATH.is_file():
        raise FileNotFoundError(f"Execution results not found: {JSON_PATH}")
    return json.loads(JSON_PATH.read_text(encoding="utf-8"))


def classify(results):
    return {
        "total": len(results),
        "passed": sum(row["status"] == "PASSED" for row in results),
        "failed": sum(row["status"] == "FAILED" for row in results),
        "skipped": sum(row["status"] == "SKIPPED" for row in results),
        "blocked": sum(row["status"] == "BLOCKED" for row in results),
    }


def module_metrics(results):
    grouped = defaultdict(list)
    for row in results:
        grouped[row["module"]].append(row)
    summary = []
    for module, rows in sorted(grouped.items()):
        passed = sum(row["status"] == "PASSED" for row in rows)
        failed = sum(row["status"] == "FAILED" for row in rows)
        summary.append({
            "module": module,
            "total": len(rows),
            "passed": passed,
            "failed": failed,
            "blocked": sum(row["status"] == "BLOCKED" for row in rows),
            "skipped": sum(row["status"] == "SKIPPED" for row in rows),
            "pass_rate": round(passed * 100 / len(rows), 2) if rows else 0,
            "duration_ms": sum(int(row.get("durationMs") or 0) for row in rows),
        })
    return summary


def load_history():
    if not HISTORY_PATH.is_file():
        return []
    records = []
    for line in HISTORY_PATH.read_text(encoding="utf-8").splitlines():
        try:
            row = json.loads(line)
            if isinstance(row, dict):
                records.append(row)
        except json.JSONDecodeError:
            continue
    return records[-30:]


def metrics(payload):
    rows = payload["results"]
    counts = classify(rows)
    executed = counts["passed"] + counts["failed"]
    critical = [row for row in rows if row.get("priority") == "Critical"]
    critical_failed = sum(row["status"] == "FAILED" for row in critical)
    total_ms = sum(int(row.get("durationMs") or 0) for row in rows)
    return {
        **counts,
        "executed": executed,
        "critical_total": len(critical),
        "critical_failed": critical_failed,
        "pass_percentage": round(counts["passed"] * 100 / counts["total"], 2) if counts["total"] else 0,
        "critical_failure_percentage": round(critical_failed * 100 / len(critical), 2) if critical else 0,
        "duration_ms": int(payload.get("executionDurationMs") or total_ms),
        "execution_date": payload.get("generatedAt") or datetime.now(timezone.utc).isoformat(),
        "deployment_status": payload.get("deploymentStatus", "NOT_VERIFIED"),
        "build_status": payload.get("buildStatus", "NOT_VERIFIED"),
        "base_url": payload.get("baseUrl") or os.environ.get("BASE_URL", ""),
    }


def style_sheet(sheet):
    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions
    for cell in sheet[1]:
        cell.fill = PatternFill("solid", fgColor=NAVY)
        cell.font = Font(color=WHITE, bold=True)
        cell.alignment = Alignment(vertical="center", wrap_text=True)
    sheet.row_dimensions[1].height = 30
    for column in range(1, sheet.max_column + 1):
        width = 14
        for row in range(2, min(sheet.max_row, 250) + 1):
            value = sheet.cell(row, column).value
            width = max(width, min(55, len(str(value or "")) + 2))
            sheet.cell(row, column).alignment = Alignment(vertical="top", wrap_text=True)
        sheet.column_dimensions[get_column_letter(column)].width = width


def detail_headers():
    return [
        "Test ID", "Module", "Test Name", "Status", "Execution Time (s)",
        "Priority", "Preconditions", "Test Steps", "Expected Result",
        "Actual Result", "Failure Reason", "Screenshot", "Browser Console Logs",
        "Stack Trace",
    ]


def row_values(row):
    return [
        row.get("id", ""),
        row.get("module", ""),
        row.get("name", ""),
        row.get("status", ""),
        round(int(row.get("durationMs") or 0) / 1000, 3),
        row.get("priority", ""),
        row.get("preconditions", ""),
        "\n".join(row.get("steps") or []),
        row.get("expected", ""),
        row.get("actual", ""),
        row.get("failureReason", ""),
        row.get("screenshot", ""),
        "\n".join(
            f'{entry.get("level", "")}: {entry.get("message", "")}'
            for entry in row.get("browserLogs") or []
        ),
        row.get("stackTrace", ""),
    ]


def add_details_sheet(workbook, name, rows):
    sheet = workbook.create_sheet(name)
    sheet.append(detail_headers())
    for row in rows:
        sheet.append(row_values(row))
    style_sheet(sheet)
    return sheet


def add_metrics_sheet(workbook, info, modules):
    sheet = workbook.create_sheet("Execution Metrics")
    sheet.append(["Metric", "Value"])
    entries = [
        ("Build Status", info["build_status"]),
        ("Deployment Status", info["deployment_status"]),
        ("Deployment URL", info["base_url"]),
        ("Execution Date", info["execution_date"]),
        ("Total Test Cases", info["total"]),
        ("Executed", info["executed"]),
        ("Passed", info["passed"]),
        ("Failed", info["failed"]),
        ("Skipped", info["skipped"]),
        ("Blocked", info["blocked"]),
        ("Pass Percentage", f'{info["pass_percentage"]}%'),
        ("Critical Test Cases", info["critical_total"]),
        ("Critical Failures", info["critical_failed"]),
        ("Critical Failure Percentage", f'{info["critical_failure_percentage"]}%'),
        ("Execution Duration (s)", round(info["duration_ms"] / 1000, 2)),
    ]
    for item in entries:
        sheet.append(list(item))
    style_sheet(sheet)
    defects = workbook.create_sheet("Defect Summary")
    defects.append(["Module", "Total", "Failed", "Critical Failures", "Blocked", "Top Failure Reason"])
    for module in modules:
        rows = [row for row in workbook._execution_rows if row["module"] == module["module"]]
        failure_reasons = Counter(row.get("failureReason", "") for row in rows if row["status"] == "FAILED")
        top_reason = failure_reasons.most_common(1)[0][0] if failure_reasons else ""
        defects.append([
            module["module"],
            module["total"],
            module["failed"],
            sum(row["status"] == "FAILED" and row.get("priority") == "Critical" for row in rows),
            module["blocked"],
            top_reason,
        ])
    style_sheet(defects)


def write_main_workbook(payload, info, modules):
    rows = payload["results"]
    workbook = Workbook()
    workbook._execution_rows = rows
    default_sheet = workbook.active
    default_sheet.title = "Executed Test Cases"
    default_sheet.append(detail_headers())
    for row in rows:
        default_sheet.append(row_values(row))
    style_sheet(default_sheet)
    add_details_sheet(workbook, "Passed Tests", [row for row in rows if row["status"] == "PASSED"])
    add_details_sheet(workbook, "Failed Tests", [row for row in rows if row["status"] == "FAILED"])
    add_details_sheet(workbook, "Skipped Tests", [row for row in rows if row["status"] == "SKIPPED"])
    add_details_sheet(workbook, "Blocked Tests", [row for row in rows if row["status"] == "BLOCKED"])
    add_metrics_sheet(workbook, info, modules)
    (RESULTS_ROOT / "Excel").mkdir(parents=True, exist_ok=True)
    workbook.save(RESULTS_ROOT / "Excel" / "Automation_Test_Report.xlsx")


def write_single_workbook(path, title, rows):
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = title[:31]
    sheet.append(detail_headers())
    for row in rows:
        sheet.append(row_values(row))
    style_sheet(sheet)
    path.parent.mkdir(parents=True, exist_ok=True)
    workbook.save(path)


def write_summary_workbook(path, info, modules, failures):
    workbook = Workbook()
    metrics_sheet = workbook.active
    metrics_sheet.title = "Summary"
    metrics_sheet.append(["Metric", "Value"])
    for label, value in [
        ("Build Status", info["build_status"]),
        ("Deployment Status", info["deployment_status"]),
        ("Deployment URL", info["base_url"]),
        ("Execution Date", info["execution_date"]),
        ("Total Test Cases", info["total"]),
        ("Executed", info["executed"]),
        ("Passed", info["passed"]),
        ("Failed", info["failed"]),
        ("Skipped", info["skipped"]),
        ("Blocked", info["blocked"]),
        ("Pass Percentage", f'{info["pass_percentage"]}%'),
        ("Critical Failures", f'{info["critical_failed"]}/{info["critical_total"]}'),
        ("Execution Duration (s)", round(info["duration_ms"] / 1000, 2)),
    ]:
        metrics_sheet.append([label, value])
    style_sheet(metrics_sheet)

    module_sheet = workbook.create_sheet("Module Summary")
    module_sheet.append(["Module", "Total", "Passed", "Failed", "Blocked", "Pass Rate", "Duration (s)"])
    for module in modules:
        module_sheet.append([
            module["module"], module["total"], module["passed"], module["failed"],
            module["blocked"], f'{module["pass_rate"]}%', round(module["duration_ms"] / 1000, 2)
        ])
    style_sheet(module_sheet)
    add_details_sheet(workbook, "Failed Tests", failures)
    (RESULTS_ROOT / "Excel").mkdir(parents=True, exist_ok=True)
    workbook.save(path)


def write_html(payload, info, modules):
    html_root = RESULTS_ROOT / "HTML"
    html_root.mkdir(parents=True, exist_ok=True)
    rows = payload["results"]
    status_colors = {"PASSED": GREEN, "FAILED": RED, "SKIPPED": AMBER, "BLOCKED": AMBER}
    table_rows = []
    for row in rows:
        color = status_colors.get(row["status"], BLUE)
        screenshot = ""
        if row.get("screenshot"):
            href = "../" + row["screenshot"].replace("\\", "/")
            screenshot = f'<a href="{html.escape(href)}">Screenshot</a>'
        table_rows.append(
            "<tr>"
            f'<td>{html.escape(row.get("id", ""))}</td>'
            f'<td>{html.escape(row.get("module", ""))}</td>'
            f'<td>{html.escape(row.get("name", ""))}</td>'
            f'<td><span class="status" style="--status:#{color}">{html.escape(row.get("status", ""))}</span></td>'
            f'<td>{html.escape(row.get("failureReason", "") or row.get("actual", ""))}</td>'
            f'<td>{screenshot}</td>'
            "</tr>"
        )
    module_rows = []
    for module in modules:
        module_rows.append(
            f'<div class="module"><span>{html.escape(module["module"])}</span>'
            f'<span>{module["passed"]}/{module["total"]} · {module["pass_rate"]}%</span>'
            f'<progress max="100" value="{module["pass_rate"]}"></progress></div>'
        )
    recent = load_history()
    trend = recent + [{
        "date": info["execution_date"],
        "passed": info["passed"],
        "failed": info["failed"],
        "blocked": info["blocked"],
        "pass_percentage": info["pass_percentage"],
    }]
    trend_labels = [str(row.get("date", ""))[:10] for row in trend[-12:]]
    trend_values = [int(row.get("passed", 0)) for row in trend[-12:]]
    trend_max = max([1] + trend_values)
    trend_bars = "".join(
        f'<div class="bar" title="{html.escape(label)}: {value} passed" style="height:{max(4, int(value * 100 / trend_max))}%">'
        f'<span>{value}</span><small>{html.escape(label)}</small></div>'
        for label, value in zip(trend_labels, trend_values)
    )
    page = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>NeuroSync Live E2E Report</title>
<style>
:root{{--bg:#f4f7fb;--card:#fff;--ink:#17212f;--muted:#607080;--line:#dce4ed;--blue:#176b87;--green:#16845b;--red:#b42318;--amber:#aa6c00}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--ink);font:14px/1.5 Segoe UI,Arial,sans-serif}}
header{{background:#101827;color:white;padding:28px max(24px,calc((100vw - 1200px)/2))}}header h1{{margin:0;font-size:26px}}header p{{color:#c7d4e2}}
main{{max-width:1200px;margin:24px auto;padding:0 20px}}.grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px}}
.card{{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:18px;margin-bottom:16px;box-shadow:0 4px 16px #1322380a}}
.metric strong{{font-size:26px;display:block}}.metric span,.muted{{color:var(--muted)}}h2{{margin:0 0 14px;font-size:19px}}
.modules{{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px}}.module{{display:grid;grid-template-columns:1fr auto;gap:4px 8px}}progress{{grid-column:1/-1;width:100%;height:10px;accent-color:var(--blue)}}
.trend{{height:220px;display:flex;align-items:end;gap:10px;border-bottom:1px solid var(--line);padding:10px 0}}.bar{{position:relative;background:linear-gradient(180deg,#32c5d2,#176b87);min-width:32px;flex:1;max-width:72px;border-radius:6px 6px 0 0;color:white;text-align:center}}.bar span{{position:absolute;top:3px;left:0;right:0;font-size:11px}}.bar small{{position:absolute;bottom:-24px;left:0;right:0;color:var(--muted);font-size:10px}}
.table-wrap{{overflow:auto}}table{{border-collapse:collapse;width:100%;min-width:850px}}th,td{{border-bottom:1px solid var(--line);padding:9px;text-align:left;vertical-align:top}}th{{background:#eaf0f6;position:sticky;top:0}}.status{{color:white;background:var(--status);padding:3px 8px;border-radius:99px;font-weight:700;font-size:11px}}a{{color:var(--blue)}}
@media(max-width:600px){{header{{padding:22px}}main{{padding:0 12px}}.card{{padding:14px}}}}
</style></head>
<body><header><h1>NeuroSync Live GitHub Pages E2E Report</h1>
<p>Build: {html.escape(info["build_status"])} · Deployment: {html.escape(info["deployment_status"])} · BASE_URL: {html.escape(info["base_url"])}</p>
<p>Execution: {html.escape(info["execution_date"])}</p></header><main>
<section class="grid">
<div class="card metric"><strong>{info["total"]}</strong><span>Total cases</span></div>
<div class="card metric"><strong>{info["passed"]}</strong><span>Passed</span></div>
<div class="card metric"><strong>{info["failed"]}</strong><span>Failed</span></div>
<div class="card metric"><strong>{info["skipped"]}</strong><span>Skipped</span></div>
<div class="card metric"><strong>{info["blocked"]}</strong><span>Blocked</span></div>
<div class="card metric"><strong>{info["pass_percentage"]}%</strong><span>Pass rate of total cases</span></div>
<div class="card metric"><strong>{info["duration_ms"] / 1000:.1f}s</strong><span>Aggregate test duration</span></div>
</section>
<section class="card"><h2>Passing tests by execution</h2><div class="trend">{trend_bars or '<p class="muted">No run history available.</p>'}</div></section>
<section class="card"><h2>Module results</h2><div class="modules">{''.join(module_rows)}</div></section>
<section class="card"><h2>Test details</h2><div class="table-wrap"><table><thead><tr><th>ID</th><th>Module</th><th>Test name</th><th>Status</th><th>Result / failure</th><th>Evidence</th></tr></thead><tbody>{''.join(table_rows)}</tbody></table></div></section>
</main></body></html>"""
    (html_root / "execution-report.html").write_text(page, encoding="utf-8")
    (html_root / "dashboard.html").write_text(page, encoding="utf-8")


def write_markdown(payload, info, modules, failures):
    summary_dir = RESULTS_ROOT / "Summary"
    summary_dir.mkdir(parents=True, exist_ok=True)
    top_failed_modules = sorted(
        (module for module in modules if module["failed"]),
        key=lambda module: module["failed"],
        reverse=True,
    )[:5]
    top_passing = sorted(modules, key=lambda module: (module["pass_rate"], module["passed"]), reverse=True)[:5]
    lines = [
        "# Live GitHub Pages E2E Execution Summary",
        "",
        f'- **Deployment URL:** {info["base_url"] or "Not configured"}',
        f'- **Execution Date:** {info["execution_date"]}',
        f'- **Build Status:** {info["build_status"]}',
        f'- **Deployment Status:** {info["deployment_status"]}',
        f'- **Total Test Cases:** {info["total"]}',
        f'- **Executed:** {info["executed"]}',
        f'- **Passed:** {info["passed"]}',
        f'- **Failed:** {info["failed"]}',
        f'- **Skipped:** {info["skipped"]}',
        f'- **Blocked:** {info["blocked"]}',
        f'- **Pass Percentage:** {info["pass_percentage"]}%',
        f'- **Critical Test Failures:** {info["critical_failed"]}/{info["critical_total"]} ({info["critical_failure_percentage"]}%)',
        f'- **Execution Duration:** {info["duration_ms"] / 1000:.2f} seconds',
        "",
        "## Top failed modules",
        "",
        "| Module | Failed | Total |",
        "|---|---:|---:|",
    ]
    lines.extend(f'| {module["module"]} | {module["failed"]} | {module["total"]} |' for module in top_failed_modules)
    if not top_failed_modules:
        lines.append("| None | 0 | 0 |")
    lines.extend(["", "## Failed tests", ""])
    if failures:
        for row in failures:
            lines.append(f'- **{row["id"]} — {row["name"]}:** {row.get("failureReason", "No failure reason recorded")}')
    else:
        lines.append("No failed tests.")
    lines.extend(["", "## Top passing modules", "", "| Module | Pass rate | Passed / total |", "|---|---:|---:|"])
    lines.extend(
        f'| {module["module"]} | {module["pass_rate"]}% | {module["passed"]}/{module["total"]} |'
        for module in top_passing
    )
    lines.extend([
        "",
        "## Artifacts Generated",
        "",
        "- ✓ Excel reports: `Excel/`",
        "- ✓ HTML reports: `HTML/`",
        "- ✓ Screenshot directory: `Screenshots/` (captured for failed tests)",
        "- ✓ Logs: `Logs/`",
        "- ✓ JSON results: `JSON/execution-results.json`",
        "- ✓ This summary: `Summary/summary.md`",
        "",
        "## Safety and execution scope",
        "",
        "Selenium is restricted to the live GitHub Pages origin configured by `BASE_URL`. The suite does not use localhost, preview URLs, signup requests, or mutating patient-record actions. CRUD and upload checks verify that unauthenticated visitors cannot reach protected controls.",
    ])
    (summary_dir / "summary.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main():
    payload = read_payload()
    rows = payload.get("results", [])
    info = metrics(payload)
    modules = module_metrics(rows)
    failures = [row for row in rows if row["status"] == "FAILED"]
    excel = RESULTS_ROOT / "Excel"
    excel.mkdir(parents=True, exist_ok=True)
    write_main_workbook(payload, info, modules)
    write_single_workbook(excel / "Failed_Test_Cases.xlsx", "Failed Test Cases", failures)
    write_single_workbook(
        excel / "Passed_Test_Cases.xlsx",
        "Passed Test Cases",
        [row for row in rows if row["status"] == "PASSED"],
    )
    write_summary_workbook(excel / "Summary_Report.xlsx", info, modules, failures)
    write_html(payload, info, modules)
    write_markdown(payload, info, modules, failures)
    print(
        f'Generated reports for {info["total"]} cases: '
        f'{info["passed"]} passed, {info["failed"]} failed, '
        f'{info["skipped"]} skipped, {info["blocked"]} blocked.'
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"Report generation failed: {error}", file=sys.stderr)
        raise
