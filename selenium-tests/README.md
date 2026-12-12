# NeuroSync legacy login E2E cases

This legacy 300-case authentication matrix is restricted to the live GitHub Pages site. It cannot run against localhost, a Vite server, or a preview deployment.

Set the repository identity and production URL, then run:

```powershell
$env:GITHUB_REPOSITORY = 'owner/repository'
$env:BASE_URL = 'https://owner.github.io/repository/'
npm --prefix selenium-tests ci
npm --prefix selenium-tests test
```

`BASE_URL` is validated by `automation/config/environment.cjs`; the hostname and repository path must match `GITHUB_REPOSITORY`. The suite covers public login, signup, reset-form validation, responsive layout, and password controls. It does not create accounts or submit valid credentials.

List the case catalog without opening a browser:

```powershell
npm --prefix selenium-tests run list:cases
```

For the complete 470-case live Pages framework and CI reports, see `automation/README.md`.
