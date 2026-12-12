# NeuroSync live GitHub Pages E2E

The Selenium runner is fail-closed: it requires `BASE_URL` to be an HTTPS GitHub Pages project URL matching `GITHUB_REPOSITORY`. It rejects localhost, arbitrary hosts, and preview URLs. Every browser navigation is resolved from that validated base URL.

```text
automation/
├── config/       BASE_URL validation and environment settings
├── data/         Safe, non-mutating test data
├── drivers/      Selenium Manager driver notes (no binary is vendored)
├── logs/         Runtime log output guidance
├── pages/        Page Object Model
├── reports/      Report output guidance
├── screenshots/  Failure screenshot output guidance
├── tests/        470-case catalog, parallel runner and browser worker
└── utils/        Deployment checks, CI gate and history
```

## What this pipeline covers

The generated catalog has 470 executable cases:

| Module | Cases |
|---|---:|
| Authentication | 40 |
| Authorization | 40 |
| Navigation | 30 |
| UI Validation | 50 |
| Forms | 50 |
| CRUD Operations | 50 |
| Input Validation | 40 |
| Error Handling | 20 |
| Session Management | 20 |
| File Upload | 20 |
| Accessibility | 20 |
| Responsive Design | 20 |
| Performance Smoke Tests | 20 |
| Regression | 50 |
| **Total** | **470** |

The currently public app surface is the authentication screen. Authorization, CRUD, and upload cases verify that protected controls are not exposed to an anonymous visitor. The suite does not create accounts, upload files, or mutate patient/clinical records on production. Extending those flows requires a dedicated seeded test tenant and explicit cleanup support.

## One-time GitHub Pages configuration

1. In the repository, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
2. Open **Settings → Actions → General → Workflow permissions** and allow **Read and write permissions**. The workflow needs `pages: write` and `id-token: write` to deploy and `contents: write` to persist the history branch.
3. Use the repository's default branch for production deployment. The `github-pages` environment is selected by the workflow; configure any required environment protection rules there.
4. Optionally add repository variable `BASE_URL` with the exact production Pages URL. If omitted, the workflow derives it from the owner and repository name. The workflow validates it against the repository and does not accept a preview URL.
5. If the deployed web app uses a separately hosted API, set repository variable `VITE_API_BASE_URL` to that public API origin and configure the API's CORS allowlist for the Pages origin. Do not put credentials in this variable.
6. No repository secrets are required for the safe public-surface suite. Do not add a real patient account. Authenticated CRUD and upload testing is intentionally not performed against production.
7. The repository's default-branch workflow deploys the static web client. The separate `all-tests.yml` workflow runs Android unit, backend, live Selenium, and Appium tests.

## Workflow behavior

- Every push (except the internal `e2e-history` branch), pull request, and manual dispatch runs the build, Oxlint static analysis, and deployment verification.
- A push or manual dispatch on the default branch builds with the repository-aware Vite base path and deploys to GitHub Pages.
- Pull requests and non-default branch pushes do not replace the production site or use preview URLs; they run Selenium against the currently deployed live Pages URL after verifying it.
- The deployment check retries the live homepage, confirms HTTP 200 and a production React root, then checks every generated JS and CSS asset returns HTTP 200. Selenium starts only after these checks pass.
- Two headless Chrome workers execute the 470 cases. WebDriver uses Selenium Manager for the matching driver. Failed cases record a screenshot, browser-console entries, failure message, and stack trace.
- Reports and the built site are uploaded with 30-day retention even when earlier steps fail. On a default-branch deployment run, a compact JSONL history is pushed to the separate `e2e-history` branch; that branch is excluded from workflow triggers. The dashboard renders the saved run trend.
- The final gate requires a successful build/deployment, all 470 case results, at least 95% pass rate across the full catalog, and no more than 5% failed Critical-priority cases.

The live Pages site is [https://lakshmikanth313.github.io/NEUROSYNC02/](https://lakshmikanth313.github.io/NEUROSYNC02/). Check the latest Actions run for current test results; Selenium runs only after the live deployment and its assets return HTTP 200.

## Running all four test suites and downloading Excel reports

The `.github/workflows/all-tests.yml` workflow runs Android unit tests, Node/Python backend tests, the 470 live Selenium cases, and Appium Android tests. It uploads evidence even when a suite fails.

After a workflow run, open **Actions → NeuroSync all test suites → the run → Artifacts** and download **`all-test-excel-reports`**. That bundle includes the four Selenium result workbooks (`Automation_Test_Report.xlsx`, `Failed_Test_Cases.xlsx`, `Passed_Test_Cases.xlsx`, and `Summary_Report.xlsx`) and the Selenium/Appium test-case workbooks. Individual test logs and Android/JUnit evidence are uploaded separately. Artifacts are retained for 30 days.

## Local execution (production URL only)

First deploy the app and confirm its Pages URL responds successfully. Then run from the project root in PowerShell:

```powershell
$env:GITHUB_REPOSITORY = 'owner/repository'
$env:BASE_URL = 'https://owner.github.io/repository/'
$env:E2E_WORKERS = '2'
npm --prefix automation ci
python -m pip install -r automation/requirements.txt
node automation/utils/verify-deployment.cjs
npm --prefix automation run test:live
python automation/reports/generate_reports.py
```

The example URL above is a template, not a local server. Substitute the actual GitHub Pages owner and repository. Do not point Selenium at a development server or preview deployment.

List all test definitions without starting Chrome:

```powershell
npm --prefix automation run list:cases
```

The older 300-case auth matrix is also restricted by the same `BASE_URL` validator:

```powershell
npm --prefix selenium-tests ci
npm --prefix selenium-tests test
```

## Generated evidence

The report generator writes:

```text
Test Results/
├── Excel/
│   ├── Automation_Test_Report.xlsx
│   ├── Failed_Test_Cases.xlsx
│   ├── Passed_Test_Cases.xlsx
│   └── Summary_Report.xlsx
├── HTML/
│   ├── execution-report.html
│   └── dashboard.html
├── Screenshots/
├── Logs/
├── JSON/
│   ├── deployment-verification.json
│   └── execution-results.json
├── History/
│   └── executions.jsonl
└── Summary/
    └── summary.md
```

The main workbook contains the six requested sheets plus **Blocked Tests** so blocked cases are distinct from skipped cases. Each test row includes its ID, module, name, status, duration, priority, preconditions, steps, expected/actual result, failure details, and screenshot reference.

## Troubleshooting

- **Pages returns 404:** confirm Pages source is GitHub Actions, the default-branch workflow completed its deploy step, and `BASE_URL` has the correct repository path and trailing slash.
- **Asset request fails:** inspect `Test Results/Logs/deployment-verification.log`; the verifier records the URL and HTTP result for each JS/CSS resource.
- **Selenium refuses to start:** check `BASE_URL` and `GITHUB_REPOSITORY`; the validator intentionally rejects local, preview, or mismatched origins.
- **No authenticated CRUD or upload tests:** these production-safe test cases intentionally confirm anonymous access is denied. Use a separate seeded non-production environment before adding mutating scenarios.
- **History branch cannot be updated:** verify workflow write permissions and repository branch protections. The 30-day workflow artifact remains available if history persistence is blocked.
- **Reports are blocked:** deployment verification must pass before Selenium runs. Review the deployment diagnostic and the GitHub Actions summary before retrying.
