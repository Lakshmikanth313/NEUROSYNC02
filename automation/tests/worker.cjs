'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { parentPort, workerData } = require('node:worker_threads');
const assert = require('node:assert/strict');
const { Builder, By, Key, logging } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const { appUrl, getBaseUrl } = require('../config/environment.cjs');
const { AuthPage } = require('../pages/auth-page.cjs');

const outputRoot = workerData.outputRoot;
const workerId = workerData.workerId;
const waitMs = Number(process.env.E2E_WAIT_MS || 15000);
let driver;
let page;

async function writeLog(message) {
  const file = path.join(outputRoot, 'Logs', `worker-${workerId}.log`);
  await fs.appendFile(file, `${new Date().toISOString()} ${message}\n`, 'utf8');
}

async function setMode(mode) {
  await page.openMode(mode);
}

async function assertFieldError(field, expectedText) {
  const error = await page.error(field);
  assert.equal(await error.getText(), expectedText);
  const inputId = field === 'name' ? 'full-name' : field;
  const input = await page.field(inputId);
  assert.equal(await input.getAttribute('aria-invalid'), 'true');
  assert.equal(
    await input.getAttribute('aria-describedby'),
    await error.getAttribute('id')
  );
}

async function checkGuestPage() {
  await page.assertGuestPage();
  const headings = await driver.findElements(By.css('h2'));
  assert.equal(headings.length, 1, 'Expected exactly one public authentication heading.');
  const text = await headings[0].getText();
  assert.match(text, /Sign in to NeuroSync/);
  const privateHeading = await driver.findElements(
    By.xpath("//*[self::h1 or self::h2 or self::h3][contains(translate(normalize-space(.), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'patient roster') or contains(translate(normalize-space(.), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'rehab plan editor')]")
  );
  assert.equal(privateHeading.length, 0, 'Private workspace heading must not be visible to an anonymous visitor.');
}

async function runUiProbe(probe, mode) {
  await setMode(mode);
  const selectors = {
    brand: async () => assert.match(await driver.findElement(By.css('h1')).getText(), /NEURO\s*SYNC/i),
    heading: async () => assert.match(await driver.findElement(By.css('h2')).getText(), mode === 'login' ? /Sign in/ : /Create your account/),
    description: async () => assert.ok((await driver.findElement(By.xpath('//h2/following-sibling::p[1]')).getText()).trim().length > 0),
    form: async () => assert.equal((await driver.findElements(By.css('form'))).length, 1),
    'email-visible': async () => assert.equal(await (await page.field('email')).isDisplayed(), true),
    'email-label': async () => assert.equal(await driver.findElement(By.css('label[for="email"]')).getText(), 'Email address'),
    'email-type': async () => assert.equal(await (await page.field('email')).getAttribute('type'), 'email'),
    'email-required': async () => assert.equal(await (await page.field('email')).getAttribute('required'), 'true'),
    'email-autocomplete': async () => assert.equal(await (await page.field('email')).getAttribute('autocomplete'), 'email'),
    'password-visible': async () => assert.equal(await (await page.field('password')).isDisplayed(), true),
    'password-label': async () => assert.equal(await driver.findElement(By.css('label[for="password"]')).getText(), 'Password'),
    'password-required': async () => assert.equal(await (await page.field('password')).getAttribute('required'), 'true'),
    'password-autocomplete': async () => assert.ok(['current-password', 'new-password'].includes(await (await page.field('password')).getAttribute('autocomplete'))),
    'password-masked': async () => assert.equal(await (await page.field('password')).getAttribute('type'), 'password'),
    'submit-visible': async () => assert.equal(await driver.findElement(By.css('form button[type="submit"]')).isDisplayed(), true),
    'submit-type': async () => assert.equal(await driver.findElement(By.css('form button[type="submit"]')).getAttribute('type'), 'submit'),
    'submit-name': async () => assert.ok((await driver.findElement(By.css('form button[type="submit"]')).getText()).trim().length > 0),
    'buttons-named': async () => {
      const buttons = await driver.findElements(By.css('button'));
      for (const button of buttons) {
        const label = `${await button.getText()} ${await button.getAttribute('aria-label')}`.trim();
        assert.ok(label.length > 0, 'Every button must expose a text or ARIA name.');
      }
    },
    'inputs-labeled': async () => {
      const result = await driver.executeScript(
        "return [...document.querySelectorAll('input:not([type=hidden])')].every(input => input.labels && input.labels.length > 0);"
      );
      assert.equal(result, true);
    },
    'unique-ids': async () => {
      const unique = await driver.executeScript(
        "const ids=[...document.querySelectorAll('[id]')].map(e=>e.id); return new Set(ids).size===ids.length;"
      );
      assert.equal(unique, true);
    },
    'html-language': async () => assert.ok(await driver.executeScript('return document.documentElement.lang.length > 0')),
    favicon: async () => {
      const href = await driver.findElement(By.css('link[rel="icon"]')).getAttribute('href');
      assert.equal(href, new URL('favicon.svg', getBaseUrl()).href);
    },
    'stylesheet-loaded': async () => assert.ok(await driver.executeScript('return document.styleSheets.length > 0')),
    'script-loaded': async () => assert.ok(await driver.executeScript("return performance.getEntriesByType('resource').some(entry => entry.initiatorType === 'script')")),
    'no-horizontal-overflow': async () => {
      const width = await driver.executeScript('return [document.documentElement.clientWidth, document.documentElement.scrollWidth]');
      assert.ok(width[1] <= width[0] + 2, `Horizontal overflow: ${width[0]}px client, ${width[1]}px scroll.`);
    },
    'document-title': async () => assert.equal(await driver.getTitle(), 'NeuroSync')
  };
  assert.ok(selectors[probe], `Unknown UI probe: ${probe}`);
  await selectors[probe]();
}

async function runAccessibilityProbe(probe, mode) {
  await setMode(mode);
  const checks = {
    labels: async () => {
      const valid = await driver.executeScript(
        "return [...document.querySelectorAll('input:not([type=hidden])')].every(input => input.labels && input.labels.length);"
      );
      assert.equal(valid, true);
    },
    'button-names': async () => {
      const buttons = await driver.findElements(By.css('button'));
      for (const button of buttons) {
        assert.ok(`${await button.getText()} ${await button.getAttribute('aria-label')}`.trim());
      }
    },
    'heading-order': async () => {
      const levels = await driver.executeScript(
        "return [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map(h => Number(h.tagName.slice(1)));"
      );
      assert.ok(levels.includes(1) && levels.includes(2));
      assert.ok(levels.indexOf(1) < levels.indexOf(2));
    },
    'focusable-fields': async () => {
      const fields = await driver.findElements(By.css('input'));
      for (const field of fields) {
        assert.notEqual(await field.getAttribute('tabindex'), '-1');
      }
    },
    'image-alt': async () => {
      const missing = await driver.executeScript(
        "return [...document.querySelectorAll('img')].filter(image => !image.hasAttribute('alt')).length;"
      );
      assert.equal(missing, 0);
    },
    'document-language': async () => assert.ok(await driver.executeScript('return document.documentElement.lang')),
    'error-live-region': async () => {
      await page.fill({ email: 'invalid', password: 'ValidPass1!' });
      await page.submit();
      const error = await page.error('email');
      assert.equal(await error.getAttribute('role'), 'alert');
    },
    'aria-invalid-state': async () => {
      await page.fill({ email: 'invalid', password: 'ValidPass1!' });
      await page.submit();
      assert.equal(await (await page.field('email')).getAttribute('aria-invalid'), 'true');
    },
    autocomplete: async () => {
      assert.equal(await (await page.field('email')).getAttribute('autocomplete'), 'email');
      assert.equal(await (await page.field('password')).getAttribute('autocomplete'), mode === 'login' ? 'current-password' : 'new-password');
    },
    'visible-focus-style': async () => {
      const email = await page.field('email');
      await email.sendKeys(Key.TAB);
      const focus = await driver.executeScript(
        "const element=document.activeElement; const style=getComputedStyle(element); return {id:element.id,outline:style.outlineStyle,shadow:style.boxShadow};"
      );
      assert.equal(focus.id, 'password');
      const visibleShadow = focus.shadow !== 'none' && !/rgba?\(0,\s*0,\s*0,\s*0(?:,\s*0)?\)/.test(focus.shadow);
      assert.ok(focus.outline !== 'none' || visibleShadow);
    }
  };
  assert.ok(checks[probe], `Unknown accessibility probe: ${probe}`);
  await checks[probe]();
}

async function performanceValues() {
  return driver.executeScript(() => {
    const navigation = performance.getEntriesByType('navigation')[0];
    const resources = performance.getEntriesByType('resource');
    const paints = performance.getEntriesByType('paint');
    const scripts = resources.filter((entry) => entry.initiatorType === 'script');
    const styles = resources.filter((entry) => entry.initiatorType === 'link' || /\.css(?:$|\?)/i.test(entry.name));
    const images = resources.filter((entry) => /\.(png|jpe?g|gif|webp|svg)(?:$|\?)/i.test(entry.name));
    return {
      'navigation-duration': navigation ? navigation.duration : 0,
      'dom-content-loaded': navigation ? navigation.domContentLoadedEventEnd : 0,
      'dom-interactive': navigation ? navigation.domInteractive : 0,
      'response-time': navigation ? navigation.responseStart : 0,
      'resource-count': resources.length,
      'script-count': scripts.length,
      'stylesheet-count': styles.length,
      'dom-node-count': document.getElementsByTagName('*').length,
      'document-size': navigation ? navigation.transferSize : 0,
      'image-count': images.length,
      'load-event': navigation ? navigation.loadEventEnd : 0,
      'first-paint': paints.find((entry) => entry.name === 'first-paint')?.startTime ?? null,
      'first-contentful-paint': paints.find((entry) => entry.name === 'first-contentful-paint')?.startTime ?? null,
      'js-resource-duration': scripts.reduce((sum, entry) => sum + entry.duration, 0),
      'css-resource-duration': styles.reduce((sum, entry) => sum + entry.duration, 0),
      'long-task-count': performance.getEntriesByType('longtask').length,
      'largest-image-size': images.reduce((max, entry) => Math.max(max, entry.transferSize || 0), 0),
      'total-resource-duration': resources.reduce((sum, entry) => sum + entry.duration, 0),
      'app-ready-time': document.readyState === 'complete' && document.querySelector('form') ? performance.now() : 0,
      'heap-usage': performance.memory ? performance.memory.usedJSHeapSize : null
    };
  });
}

async function runCase(testCase) {
  switch (testCase.scenario) {
    case 'invalid-email':
      await setMode(testCase.data.mode);
      await page.fill({
        ...(testCase.data.name !== undefined ? { name: testCase.data.name } : {}),
        email: testCase.data.email,
        ...(testCase.data.password !== undefined ? { password: testCase.data.password } : {}),
        ...(testCase.data.confirmPassword !== undefined ? { confirmPassword: testCase.data.confirmPassword } : {})
      });
      await page.submit();
      await assertFieldError('email', 'Enter a valid email address.');
      return 'Malformed email was rejected with an accessible field error.';
    case 'missing-password':
      await setMode('login');
      await page.fill({ email: testCase.data.email, password: '' });
      await page.submit();
      await assertFieldError('password', 'Enter your password.');
      return 'Empty password was rejected before an authentication request.';
    case 'password-mismatch':
      await setMode('signup');
      await page.fill(testCase.data);
      await page.submit();
      await assertFieldError('confirmPassword', 'Passwords do not match.');
      return 'Mismatched confirmation was rejected before account creation.';
    case 'weak-password':
      await setMode('signup');
      await page.fill(testCase.data);
      await page.submit();
      await assertFieldError('password', 'Use at least 8 characters, including an uppercase letter, a number, and a special character.');
      return 'Password policy error was shown without submitting signup data.';
    case 'password-toggle': {
      await setMode('signup');
      const field = await page.field(testCase.data.field);
      await field.sendKeys(testCase.data.value);
      let button = await driver.findElement(By.css('button[aria-label="Show password"]'));
      await button.click();
      assert.equal(await field.getAttribute('type'), 'text');
      assert.equal(await field.getAttribute('value'), testCase.data.value);
      button = await driver.findElement(By.css('button[aria-label="Hide password"]'));
      await button.click();
      assert.equal(await field.getAttribute('type'), 'password');
      assert.equal(await field.getAttribute('value'), testCase.data.value);
      return 'Visibility toggled without changing the entered value.';
    }
    case 'remember-toggle': {
      await setMode('login');
      const checkbox = await page.field('remember-me');
      for (let index = 0; index < testCase.data.toggles; index += 1) {
        await checkbox.click();
        assert.equal(await checkbox.isSelected(), index % 2 === 0);
      }
      return 'Remember-me checkbox matched the expected toggled state.';
    }
    case 'guest-protected':
    case 'login-regression':
      await page.open(testCase.data.query);
      await checkGuestPage();
      return 'Anonymous visit remained on the public sign-in screen.';
    case 'mode-navigation': {
      await setMode('login');
      let mode = 'login';
      for (const next of testCase.data.flow) {
        if (next === 'signup' && mode === 'login') await page.button('Create account').click();
        else if (next === 'forgot' && mode === 'login') await page.button('Forgot password?').click();
        else if (next === 'login' && mode === 'signup') await page.button('Sign in').click();
        else if (next === 'login' && mode === 'forgot') await page.button('Back to sign in').click();
        else throw new Error(`Unsupported authentication transition: ${mode} -> ${next}`);
        await page.waitForHeading(next);
        mode = next;
      }
      return `Authentication mode flow completed: ${testCase.data.flow.join(' -> ')}.`;
    }
    case 'ui-probe':
      await runUiProbe(testCase.data.probe, testCase.data.mode);
      return `UI contract "${testCase.data.probe}" passed.`;
    case 'guest-crud-denied': {
      await page.open(testCase.data.query);
      await checkGuestPage();
      const formCount = await driver.findElements(By.css('form'));
      assert.equal(formCount.length, 1, 'Only the public authentication form may be visible.');
      const privateControls = await driver.findElements(
        By.css('input[name*="patient" i], input[name*="record" i], input[name*="appointment" i], input[name*="plan" i], input[type="file"]')
      );
      assert.equal(privateControls.length, 0, `Private CRUD control exposed for ${testCase.data.operation}.`);
      return `Anonymous visitor cannot access ${testCase.data.operation} controls.`;
    }
    case 'name-max-length':
      await setMode('signup');
      assert.equal(await (await page.field('full-name')).getAttribute('maxlength'), '120');
      return 'Full-name field enforces its configured maximum length.';
    case 'email-max-length':
      await setMode('signup');
      assert.equal(await (await page.field('email')).getAttribute('maxlength'), '254');
      return 'Email field enforces its configured maximum length.';
    case 'whitespace-email':
      await setMode('login');
      await page.fill({ email: testCase.data.email, password: testCase.data.password });
      await page.submit();
      await assertFieldError('email', 'Enter a valid email address.');
      return 'Whitespace-only email was rejected by client-side validation.';
    case 'empty-login':
      await setMode('login');
      await page.submit();
      await assertFieldError('email', 'Enter a valid email address.');
      await assertFieldError('password', 'Enter your password.');
      return 'Both required login fields report accessible validation errors.';
    case 'missing-reset-token':
      await page.open(testCase.data.query);
      await checkGuestPage();
      await page.button('Forgot password?').click();
      await page.waitForHeading('forgot');
      await page.button('Back to sign in').click();
      await page.waitForHeading('login');
      return 'Missing reset token did not bypass authentication or break navigation.';
    case 'invalid-session':
      await page.open();
      await driver.executeScript(
        'localStorage.setItem("neurosync_token", arguments[0]);',
        testCase.data.token
      );
      await driver.navigate().refresh();
      await checkGuestPage();
      return 'Synthetic invalid token did not grant access to a protected workspace.';
    case 'guest-upload-denied':
      await page.open(testCase.data.query);
      await checkGuestPage();
      assert.equal((await driver.findElements(By.css('input[type="file"]'))).length, 0);
      return 'No file-upload control is exposed to an anonymous visitor.';
    case 'accessibility-probe':
      await runAccessibilityProbe(testCase.data.probe, testCase.data.mode);
      return `Accessibility check "${testCase.data.probe}" passed.`;
    case 'responsive-viewport': {
      await page.open();
      await driver.manage().window().setRect({
        width: testCase.data.width,
        height: testCase.data.height
      });
      const dimensions = await driver.executeScript(
        'return [document.documentElement.clientWidth, document.documentElement.scrollWidth];'
      );
      assert.ok(
        dimensions[1] <= dimensions[0] + 2,
        `Horizontal overflow at ${testCase.data.width}x${testCase.data.height}.`
      );
      assert.equal(await (await page.field('email')).isDisplayed(), true);
      return `Sign-in form remained usable at ${testCase.data.width}x${testCase.data.height}.`;
    }
    case 'performance-metric': {
      await page.open();
      const values = await performanceValues();
      const value = values[testCase.data.metric];
      assert.notEqual(value, undefined, `Unknown performance metric: ${testCase.data.metric}`);
      if (value === null) {
        return `Metric "${testCase.data.metric}" is not exposed by this browser; recorded as a successful optional metric check.`;
      }
      const limits = {
        'navigation-duration': 45000,
        'dom-content-loaded': 30000,
        'dom-interactive': 30000,
        'response-time': 20000,
        'resource-count': 1000,
        'script-count': 100,
        'stylesheet-count': 100,
        'dom-node-count': 10000,
        'document-size': 10000000,
        'image-count': 200,
        'load-event': 45000,
        'first-paint': 30000,
        'first-contentful-paint': 30000,
        'js-resource-duration': 45000,
        'css-resource-duration': 45000,
        'long-task-count': 100,
        'largest-image-size': 5000000,
        'total-resource-duration': 90000,
        'app-ready-time': 45000,
        'heap-usage': 500000000
      };
      assert.ok(value <= limits[testCase.data.metric], `${testCase.data.metric}=${value} exceeded ${limits[testCase.data.metric]}.`);
      return `${testCase.data.metric}=${Math.round(value)} (limit ${limits[testCase.data.metric]}).`;
    }
    default:
      throw new Error(`Unsupported test scenario: ${testCase.scenario}`);
  }
}

async function browserLogs() {
  try {
    const entries = await driver.manage().logs().get(logging.Type.BROWSER);
    return entries.map((entry) => ({
      level: entry.level.name,
      message: entry.message,
      timestamp: entry.timestamp
    }));
  } catch {
    return [];
  }
}

async function captureFailure(testCase, error) {
  const resultsDir = path.join(outputRoot, 'Screenshots');
  const screenshot = path.join(resultsDir, `${testCase.id}.png`);
  try {
    await fs.writeFile(screenshot, Buffer.from(await driver.takeScreenshot(), 'base64'));
  } catch (screenshotError) {
    await writeLog(`${testCase.id} screenshot capture failed: ${screenshotError.message}`);
  }
  return {
    screenshot: path.relative(outputRoot, screenshot).replace(/\\/g, '/'),
    browserLogs: await browserLogs(),
    stackTrace: error.stack || String(error)
  };
}

async function transientRetry(error) {
  return !['AssertionError', 'NoSuchElementError', 'InvalidSelectorError'].includes(error.name);
}

async function execute(testCase) {
  const result = {
    id: testCase.id,
    module: testCase.module,
    name: testCase.name,
    priority: testCase.priority,
    preconditions: testCase.preconditions,
    steps: testCase.steps,
    expected: testCase.expected,
    actual: '',
    status: 'FAILED',
    durationMs: 0,
    failureReason: '',
    screenshot: '',
    browserLogs: [],
    stackTrace: ''
  };
  const started = Date.now();
  let lastError;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      result.actual = await runCase(testCase);
      result.status = 'PASSED';
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      if (attempt === 1 && await transientRetry(error)) {
        await writeLog(`${testCase.id} retrying once after ${error.name}: ${error.message}`);
        continue;
      }
      break;
    }
  }
  if (lastError) {
    result.failureReason = lastError.message || String(lastError);
    Object.assign(result, await captureFailure(testCase, lastError));
    await writeLog(`${testCase.id} FAILED: ${result.failureReason}`);
  } else {
    await writeLog(`${testCase.id} PASSED: ${result.actual}`);
  }
  result.durationMs = Date.now() - started;
  return result;
}

async function main() {
  await fs.mkdir(path.join(outputRoot, 'Screenshots'), { recursive: true });
  await fs.mkdir(path.join(outputRoot, 'Logs'), { recursive: true });
  getBaseUrl();

  const options = new chrome.Options();
  options.addArguments(
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--window-size=1440,1000'
  );
  options.set('goog:loggingPrefs', { browser: 'ALL' });

  driver = await new Builder()
    .forBrowser('chrome')
    .setChromeOptions(options)
    .build();
  await driver.manage().setTimeouts({
    implicit: 0,
    pageLoad: 45000,
    script: 15000
  });
  page = new AuthPage(driver, waitMs);

  const results = [];
  for (const testCase of workerData.cases) {
    results.push(await execute(testCase));
  }
  parentPort.postMessage({ workerId, results });
}

main()
  .catch(async (error) => {
    await writeLog(`Worker bootstrap failed: ${error.stack || error}`);
    parentPort.postMessage({
      workerId,
      bootstrapError: error.message || String(error),
      cases: workerData.cases.map((testCase) => ({
        id: testCase.id,
        module: testCase.module,
        name: testCase.name,
        priority: testCase.priority,
        preconditions: testCase.preconditions,
        steps: testCase.steps,
        expected: testCase.expected
      }))
    });
  })
  .finally(async () => {
    if (driver) {
      try {
        await driver.quit();
      } catch {
        await writeLog('Browser close reported an error.');
      }
    }
  });
