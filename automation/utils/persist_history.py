import json
import os
from pathlib import Path


root = Path(os.environ.get("TEST_RESULTS_DIR", "Test Results"))
results_path = root / "JSON" / "execution-results.json"
history_path = root / "History" / "executions.jsonl"

if not results_path.is_file():
    raise FileNotFoundError(f"Execution results were not created: {results_path}")

with results_path.open(encoding="utf-8") as file:
    results = json.load(file)

history_path.parent.mkdir(parents=True, exist_ok=True)
existing = []
if history_path.is_file():
    existing = [line for line in history_path.read_text(encoding="utf-8").splitlines() if line.strip()]

run_id = os.environ.get("GITHUB_RUN_ID", "local")
run_attempt = os.environ.get("GITHUB_RUN_ATTEMPT", "1")
entry = {
    "runId": run_id,
    "runAttempt": run_attempt,
    "finishedAt": results.get("finishedAt"),
    "baseUrl": results.get("baseUrl"),
    "buildStatus": results.get("buildStatus"),
    "deploymentStatus": results.get("deploymentStatus"),
    "summary": results.get("summary", {}),
}

deduplicated = []
for line in existing:
    try:
        if (json.loads(line).get("runId"), json.loads(line).get("runAttempt")) != (run_id, run_attempt):
            deduplicated.append(line)
    except json.JSONDecodeError:
        continue
deduplicated.append(json.dumps(entry, separators=(",", ":")))
history_path.write_text("\n".join(deduplicated) + "\n", encoding="utf-8")
print(f"Historical record stored for run {run_id}, attempt {run_attempt}.")
