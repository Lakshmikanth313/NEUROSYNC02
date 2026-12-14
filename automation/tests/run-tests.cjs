const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

const repositoryRoot = path.resolve(__dirname, '..', '..');
const resultDirectory = path.resolve(repositoryRoot, process.env.TEST_RESULTS_DIR || 'Test Results');
const screenshotDirectory = path.join(resultDirectory, 'Screenshots');
const logDirectory = path.join(resultDirectory, 'Logs');
fs.mkdirSync(screenshotDirectory, { recursive: true });
fs.mkdirSync(logDirectory, { recursive: true });

function getBaseUrl() {
  const raw = process.env.BASE_URL;
  if (!raw) throw new Error('BASE_URL is required; tests only run against the live deployment.');

  const url = new URL(raw);
  if (url.protocol !== 'https:') throw new Error('BASE_URL must use HTTPS.');
  if (/^(localhost|.*\.localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\])$/i.test(url.hostname)) {
    throw new Error('BASE_URL must not point to localhost or a loopback address.');
  }
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url;
}

const cases = [
  {
    id: 'AUTH-001',
    module: 'Authentication',
    name: 'Login screen renders required controls',
    preconditions: 'Public GitHub Pages deployment is available; browser has no authenticated session.',
    steps: 'Open /login and inspect the heading, email/password inputs, submit button, and account links.',
    expected: 'Sign in heading, email and password inputs, submit button, create-account and password-reset links are visible.',
    run: async (driver, baseUrl) => {
      await openRoute(driver, baseUrl, 'login');
      await expectHeading(driver, 'Sign in to NeuroSync');
      assert.equal(await driver.findElement(By.id('login-email')).isDisplayed(), true);
      assert.equal(await driver.findElement(By.id('login-password')).isDisplayed(), true);
      assert.equal(await driver.findElement(By.css('form button[type="submit"]')).getText(), 'Sign In');
      assert.equal(await driver.findElement(By.css('a[href$="/signup"]')).isDisplayed(), true);
      assert.equal(await driver.findElement(By.css('a[href$="/forgot-password"]')).isDisplayed(), true);
    },
  },
  {
    id: 'AUTH-002',
    module: 'Authentication',
    name: 'Signup screen renders required controls',
    preconditions: 'Public GitHub Pages deployment is available; browser has no authenticated session.',
    steps: 'Open /signup and inspect the signup heading, identity, role, email, password, and confirmation inputs.',
    expected: 'Create account heading and all required signup inputs are visible without submitting data.',
    run: async (driver, baseUrl) => {
      await openRoute(driver, baseUrl, 'signup');
      await expectHeading(driver, 'Create NeuroSync Account');
      for (const id of ['signup-name', 'signup-email', 'signup-password', 'signup-confirm']) {
        assert.equal(await driver.findElement(By.id(id)).isDisplayed(), true, `Expected visible #${id} control.`);
      }
      assert.equal(await driver.findElements(By.css('form button[type="button"]')).then((buttons) => buttons.length), 3);
      assert.equal(await driver.findElement(By.css('form button[type="submit"]')).getText(), 'Create Account');
    },
  },
  {
    id: 'AUTH-003',
    module: 'Authentication',
    name: 'Password reset screen renders without sending an email',
    preconditions: 'Public GitHub Pages deployment is available; browser has no authenticated session.',
    steps: 'Open /forgot-password and inspect the reset heading, email input, and submit control.',
    expected: 'Reset your password heading, email input, and Send reset link button are visible; no request is submitted.',
    run: async (driver, baseUrl) => {
      await openRoute(driver, baseUrl, 'forgot-password');
      await expectHeading(driver, 'Reset your password');
      assert.equal(await driver.findElement(By.id('forgot-email')).isDisplayed(), true);
      assert.equal(await driver.findElement(By.css('form button[type="submit"]')).getText(), 'Send Reset Link');
    },
  },
  {
    id: 'AUTHZ-001',
    module: 'Authorization',
    name: 'Unauthenticated patient route redirects to sign in',
    preconditions: 'Fresh browser session with no NeuroSync authentication data.',
    steps: 'Open /dashboard and wait for the public authentication screen.',
    expected: 'The protected patient route redirects to /login and displays the Sign in heading.',
    run: async (driver, baseUrl) => {
      await openRoute(driver, baseUrl, 'dashboard');
      await driver.wait(async () => new URL(await driver.getCurrentUrl()).pathname.endsWith('/login'), 25000);
      await expectHeading(driver, 'Sign in to NeuroSync');
    },
  },
];

function routeUrl(baseUrl, route) {
  return new URL(route.replace(/^\/+/, ''), baseUrl);
}

async function openRoute(driver, baseUrl, route) {
  await driver.get(routeUrl(baseUrl, route).toString());
  await driver.wait(until.elementLocated(By.css('h1')), 25000);
}

async function expectHeading(driver, expected) {
  await driver.wait(async () => {
    const headings = await driver.findElements(By.css('h1'));
    if (headings.length === 0) return false;
    return (await headings[0].getText()).trim() === expected;
  }, 25000, `Expected heading "${expected}".`);
  const headings = await driver.findElements(By.css('h1'));
  assert.equal((await headings[0].getText()).trim(), expected);
}

function makeRecord(testCase, status, startedAt, extra = {}) {
  return {
    id: testCase.id,
    module: testCase.module,
    name: testCase.name,
    priority: 'Critical',
    preconditions: testCase.preconditions,
    steps: testCase.steps,
    expected: testCase.expected,
    actual: extra.actual || '',
    status,
    executionTimeMs: extra.executionTimeMs || 0,
    failureReason: extra.failureReason || '',
    stackTrace: extra.stackTrace || '',
    screenshot: extra.screenshot || '',
  };
}

async function captureFailureEvidence(driver, testCase) {
  const safeId = testCase.id.replace(/[^A-Za-z0-9_-]/g, '_');
  const screenshotPath = path.join(screenshotDirectory, `${safeId}.png`);
  const logPath = path.join(logDirectory, `${safeId}.log`);
  const evidence = [];

  if (driver) {
    try {
      fs.writeFileSync(screenshotPath, await driver.takeScreenshot(), 'base64');
      evidence.push(`Screenshot: ${path.relative(resultDirectory, screenshotPath)}`);
    } catch (error) {
      evidence.push(`Screenshot capture failed: ${error.message}`);
    }
    try {
      const logs = await driver.manage().logs().get('browser');
      evidence.push('Browser console logs:');
      evidence.push(...logs.map((entry) => `${entry.level.name}: ${entry.message}`));
    } catch (error) {
      evidence.push(`Browser console logs unavailable: ${error.message}`);
    }
  } else {
    evidence.push('Browser was not available; screenshot and browser logs could not be collected.');
  }

  fs.writeFileSync(logPath, `${evidence.join('\n')}\n`);
  return path.relative(resultDirectory, screenshotPath);
}

function saveResults(baseUrl, startedAt, results, fatalError = '') {
  const finishedAt = new Date().toISOString();
  const totalDurationMs = results.reduce((sum, item) => sum + item.executionTimeMs, 0);
  const passed = results.filter((item) => item.status === 'PASSED').length;
  const failed = results.filter((item) => item.status === 'FAILED').length;
  const blocked = results.filter((item) => item.status === 'BLOCKED').length;
  const payload = {
    baseUrl: baseUrl ? baseUrl.toString() : process.env.BASE_URL || '',
    startedAt,
    finishedAt,
    durationMs: totalDurationMs,
    buildStatus: process.env.BUILD_STATUS || 'UNKNOWN',
    deploymentStatus: process.env.DEPLOYMENT_STATUS || 'UNKNOWN',
    fatalError,
    summary: { total: results.length, passed, failed, blocked, skipped: 0 },
    tests: results,
  };
  const jsonDirectory = path.join(resultDirectory, 'JSON');
  fs.mkdirSync(jsonDirectory, { recursive: true });
  fs.writeFileSync(path.join(jsonDirectory, 'execution-results.json'), `${JSON.stringify(payload, null, 2)}\n`);
  return payload;
}

async function main() {
  const startedAt = new Date().toISOString();
  const forcedBlocked = process.argv.includes('--blocked');
  const blockedReason = process.argv.slice(process.argv.indexOf('--blocked') + 1).join(' ').trim();
  let baseUrl;
  let driver;
  const results = [];

  try {
    baseUrl = getBaseUrl();
  } catch (error) {
    for (const testCase of cases) {
      results.push(makeRecord(testCase, 'BLOCKED', Date.now(), { failureReason: error.message }));
    }
    saveResults(baseUrl, startedAt, results, error.message);
    console.error(error.message);
    process.exitCode = 1;
    return;
  }

  if (forcedBlocked) {
    const reason = blockedReason || 'A required live test prerequisite was unavailable.';
    for (const testCase of cases) {
      results.push(makeRecord(testCase, 'BLOCKED', Date.now(), { failureReason: reason }));
    }
    saveResults(baseUrl, startedAt, results, reason);
    console.error(reason);
    process.exitCode = 1;
    return;
  }

  const chromeOptions = new chrome.Options().addArguments(
    '--headless=new',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--window-size=1440,1000',
  );

  try {
    driver = await new Builder().forBrowser('chrome').setChromeOptions(chromeOptions).build();
    await driver.manage().setTimeouts({ pageLoad: 45000, script: 15000, implicit: 0 });
  } catch (error) {
    for (const testCase of cases) {
      results.push(makeRecord(testCase, 'BLOCKED', Date.now(), {
        failureReason: `Could not start headless Chrome: ${error.message}`,
        stackTrace: error.stack || '',
      }));
    }
    saveResults(baseUrl, startedAt, results, 'Could not start headless Chrome.');
    console.error(error.stack || error.message);
    process.exitCode = 1;
    return;
  }

  for (const testCase of cases) {
    const caseStarted = Date.now();
    try {
      await driver.manage().deleteAllCookies();
      await driver.get(baseUrl.toString());
      await driver.executeScript('window.localStorage.clear(); window.sessionStorage.clear();');
      await testCase.run(driver, baseUrl);
      results.push(makeRecord(testCase, 'PASSED', caseStarted, {
        actual: 'Observed the expected page content and controls.',
        executionTimeMs: Date.now() - caseStarted,
      }));
      console.log(`PASS ${testCase.id} ${testCase.name}`);
    } catch (error) {
      const screenshot = await captureFailureEvidence(driver, testCase);
      results.push(makeRecord(testCase, 'FAILED', caseStarted, {
        actual: error.message,
        failureReason: error.message,
        stackTrace: error.stack || '',
        screenshot,
        executionTimeMs: Date.now() - caseStarted,
      }));
      console.error(`FAIL ${testCase.id} ${testCase.name}: ${error.message}`);
    }
  }

  try {
    await driver.quit();
  } catch (error) {
    console.error(`Could not close Chrome cleanly: ${error.message}`);
  }

  const payload = saveResults(baseUrl, startedAt, results);
  console.log(`Results: ${payload.summary.passed}/${payload.summary.total} passed; ${payload.summary.failed} failed.`);
  if (payload.summary.failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
