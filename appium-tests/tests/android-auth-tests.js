const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { Builder, By } = require('selenium-webdriver');
const path = require('node:path');
const fs = require('node:fs');

const APPIUM_HOST = process.env.APPIUM_HOST || '127.0.0.1';
const APPIUM_PORT = Number(process.env.APPIUM_PORT || 4723);
const APPIUM_PATH = process.env.APPIUM_PATH || '/';
const APPIUM_URL = `http://${APPIUM_HOST}:${APPIUM_PORT}${APPIUM_PATH.startsWith('/') ? APPIUM_PATH : `/${APPIUM_PATH}`}`;
const APP_PACKAGE = process.env.APP_PACKAGE || 'com.neurosync.app.debug';
const APP_ACTIVITY =
  process.env.APP_ACTIVITY || 'com.neurosync.app.ui.auth.SplashActivity';
const APP_PATH = process.env.APP_PATH ? path.resolve(process.env.APP_PATH) : '';
const WAIT_MS = Number(process.env.APPIUM_WAIT_MS || 10000);

const EMAIL_ERROR = 'Enter a valid email address.';
const PASSWORD_REQUIRED = 'Password is required.';
const PASSWORD_RULES =
  'Use 8+ chars with 1 uppercase, 1 number, and 1 special character.';
const NAME_ERROR = 'Please enter your full name (at least 2 characters).';
const CONFIRM_ERROR = 'Passwords do not match.';

function buildInvalidEmails(count, prefix) {
  const patterns = [
    (index) => `invalid-address-${prefix}-${index}`,
    (index) => `patient-${prefix}-${index}@example`,
    (index) => `person ${prefix}-${index}@example.com`,
    (index) => `patient-${prefix}-${index}example.com`,
    (index) => `patient-${prefix}-${index}@.com`,
    (index) => `patient-${prefix}-${index}@@example.com`
  ];

  return Array.from({ length: count }, (_, index) =>
    patterns[index % patterns.length](index)
  );
}

function buildWeakPasswords(count) {
  const passwords = [
    '',
    'a',
    'Ab1!',
    'weakpass1!',
    'Weakpass!',
    'Weakpass1',
    'Weak1!a',
    'W1!'
  ];

  for (let index = 0; passwords.length < count; index += 1) {
    switch (index % 4) {
      case 0:
        passwords.push(`lowercasepass${index}1!`);
        break;
      case 1:
        passwords.push(`NoNumber${String.fromCharCode(97 + (index % 26))}!`);
        break;
      case 2:
        passwords.push(`NoSpecialPass${index}1/`);
        break;
      default:
        passwords.push(`Weak1!${String.fromCharCode(97 + (index % 26))}`);
        break;
    }
  }

  return passwords.slice(0, count);
}

function createTestCases() {
  const cases = [];
  let sequence = 1;

  function add(mode, area, title, kind, data, expectedMessage = '') {
    cases.push({
      id: `APP-${String(sequence).padStart(3, '0')}`,
      mode,
      area,
      title,
      kind,
      data,
      expectedMessage,
      priority: 'High',
      preconditions:
        'Android app installed on an Android emulator or device; Appium 4 server with UiAutomator2 is running.'
    });
    sequence += 1;
  }

  buildInvalidEmails(70, 'login').forEach((email, index) => {
    add(
      'login',
      'Login email validation',
      `Reject invalid login email ${index + 1}`,
      'validation',
      { email, password: 'ValidPass1!' },
      EMAIL_ERROR
    );
  });

  for (let index = 0; index < 30; index += 1) {
    add(
      'login',
      'Login password validation',
      `Require a login password ${index + 1}`,
      'validation',
      { email: `patient-${index}@example.com`, password: '' },
      PASSWORD_REQUIRED
    );
  }

  const invalidNames = [
    '',
    ' ',
    '  ',
    '   ',
    '    ',
    'A',
    ' A ',
    ...Array.from({ length: 23 }, (_, index) =>
      index % 2 === 0
        ? ` ${String.fromCharCode(65 + (index % 26))} `
        : `  ${String.fromCharCode(65 + (index % 26))}`
    )
  ];
  invalidNames.forEach((name, index) => {
    add(
      'signup',
      'Sign-up name validation',
      `Reject a name shorter than two non-space characters ${index + 1}`,
      'validation',
      {
        name,
        email: `name-check-${index}@example.com`,
        password: 'ValidPass1!',
        confirmPassword: 'ValidPass1!'
      },
      NAME_ERROR
    );
  });

  buildInvalidEmails(60, 'signup').forEach((email, index) => {
    add(
      'signup',
      'Sign-up email validation',
      `Reject invalid sign-up email ${index + 1}`,
      'validation',
      {
        name: 'Test Patient',
        email,
        password: 'ValidPass1!',
        confirmPassword: 'ValidPass1!'
      },
      EMAIL_ERROR
    );
  });

  buildWeakPasswords(60).forEach((password, index) => {
    add(
      'signup',
      'Sign-up password requirements',
      `Reject a password that does not meet the app requirements ${index + 1}`,
      'validation',
      {
        name: 'Test Patient',
        email: `weak-password-${index}@example.com`,
        password,
        confirmPassword: password
      },
      PASSWORD_RULES
    );
  });

  for (let index = 0; index < 20; index += 1) {
    add(
      'signup',
      'Sign-up password confirmation',
      `Reject mismatched password confirmation ${index + 1}`,
      'validation',
      {
        name: 'Test Patient',
        email: `mismatch-${index}@example.com`,
        password: 'ValidPass1!',
        confirmPassword: `OtherPass${index}2!`
      },
      CONFIRM_ERROR
    );
  }

  const roles = ['patient', 'therapist', 'caregiver'];
  for (let index = 0; index < 15; index += 1) {
    const taps = [
      roles[index % roles.length],
      roles[(index + 1) % roles.length],
      roles[(index + 2) % roles.length]
    ];
    add(
      'signup',
      'Sign-up role selection',
      `Select a role and verify the final selection ${index + 1}`,
      'role-selection',
      { taps, expectedRole: taps[taps.length - 1] }
    );
  }

  for (let index = 0; index < 10; index += 1) {
    const mode = index < 5 ? 'login' : 'signup';
    const field = mode === 'login' || index < 8 ? 'password' : 'confirmPassword';
    add(
      mode,
      'Password visibility controls',
      `Toggle ${field === 'confirmPassword' ? 'confirmation ' : ''}password visibility ${index + 1}`,
      'password-toggle',
      {
        field,
        iconIndex: field === 'confirmPassword' ? 1 : 0,
        value: `VisiblePass${index}1!`
      }
    );
  }

  const forgotActions = [
    'cancel',
    'invalid-email',
    'back',
    'reopen',
    'verify-copy'
  ];
  forgotActions.forEach((action, index) => {
    add(
      'login',
      'Password reset dialog',
      `Open and verify the password reset dialog ${index + 1}`,
      'forgot-dialog',
      { action, email: `not-an-email-${index}` }
    );
  });

  return cases;
}

const TEST_CASES = createTestCases();
let driver;

function byId(id) {
  return By.id(`${APP_PACKAGE}:id/${id}`);
}

function byText(text) {
  const xpathText = `'${text.replace(/'/g, `\\'`)}'`;
  return By.xpath(`//*[@text=${xpathText} or @content-desc=${xpathText}]`);
}

async function elementExists(locator) {
  return (await driver.findElements(locator)).length > 0;
}

async function waitForPresent(locator, timeout = WAIT_MS) {
  return driver.wait(
    async () => {
      const elements = await driver.findElements(locator);
      return elements.length > 0;
    },
    timeout,
    `Element was not found within ${timeout} ms: ${locator}`
  ).then(() => driver.findElement(locator));
}

async function ensureLogin() {
  const continueButton = byId('btnContinue');
  const loginButton = byId('btnLogin');
  const backToLogin = byId('btnBackToLogin');
  const initialScreen = await driver.wait(
    async () => {
      if (await elementExists(continueButton)) return 'consent';
      if (await elementExists(loginButton)) return 'login';
      if (await elementExists(backToLogin)) return 'signup';
      return false;
    },
    30000,
    'The app did not reach a consent, login, or sign-up screen.'
  );

  if (initialScreen === 'consent') {
    const consent = await driver.findElement(byId('cbConsent'));
    if (!(await consent.isSelected())) {
      await consent.click();
    }
    await driver.findElement(continueButton).click();
  }

  if (initialScreen === 'signup') {
    await driver.findElement(backToLogin).click();
  }

  await waitForPresent(loginButton, 30000);
}

async function ensureSignup() {
  const nameInput = byId('etName');
  if (await elementExists(nameInput)) {
    await waitForPresent(nameInput);
    return;
  }

  await ensureLogin();
  await driver.findElement(byId('btnGoSignup')).click();
  await waitForPresent(nameInput);
}

async function setValue(id, value) {
  const input = await driver.findElement(byId(id));
  await input.clear();
  if (value) await input.sendKeys(value);
}

async function hideKeyboardIfShown() {
  const keyboardShown = await driver.executeScript('mobile: isKeyboardShown', {});
  if (keyboardShown) {
    await driver.executeScript('mobile: hideKeyboard', {});
  }
}

async function fillForm(mode, data) {
  if (mode === 'login') {
    await setValue('etEmail', data.email);
    await setValue('etPassword', data.password);
    return;
  }

  await setValue('etName', data.name);
  await setValue('etEmail', data.email);
  await setValue('etPassword', data.password);
  await setValue('etConfirmPassword', data.confirmPassword);
}

async function runValidationCase(testCase) {
  if (testCase.mode === 'login') {
    await ensureLogin();
  } else {
    await ensureSignup();
  }

  await fillForm(testCase.mode, testCase.data);
  await hideKeyboardIfShown();
  await driver.findElement(byId(testCase.mode === 'login' ? 'btnLogin' : 'btnSignup')).click();

  const error = await waitForPresent(byText(testCase.expectedMessage));
  assert.equal(await error.getText(), testCase.expectedMessage);
}

async function runRoleSelectionCase(testCase) {
  await ensureSignup();
  for (const role of testCase.data.taps) {
    await driver.findElement(byId(`btnRole${role[0].toUpperCase()}${role.slice(1)}`)).click();
  }

  const selected = await driver.findElement(
    byId(`btnRole${testCase.data.expectedRole[0].toUpperCase()}${testCase.data.expectedRole.slice(1)}`)
  );
  assert.equal(await selected.getDomAttribute('checked'), 'true');
}

async function runPasswordToggleCase(testCase) {
  if (testCase.mode === 'login') {
    await ensureLogin();
  } else {
    await ensureSignup();
  }

  const field = await driver.findElement(byId(testCase.data.field === 'confirmPassword'
    ? 'etConfirmPassword'
    : 'etPassword'));
  await field.clear();
  await field.sendKeys(testCase.data.value);
  assert.equal(await field.getDomAttribute('password'), 'true');

  const icons = await driver.findElements(By.className('android.widget.ImageButton'));
  assert.ok(testCase.data.iconIndex < icons.length, 'Password visibility button was not found.');
  const toggle = icons[testCase.data.iconIndex];
  await toggle.click();
  assert.equal(await field.getDomAttribute('password'), 'false');
  assert.equal(await field.getValue(), testCase.data.value);

  await toggle.click();
  assert.equal(await field.getDomAttribute('password'), 'true');
  assert.equal(await field.getValue(), testCase.data.value);
}

async function openForgotDialog() {
  await ensureLogin();
  await driver.findElement(byId('btnForgotPassword')).click();
  await waitForPresent(byText('Reset Password'));
  await waitForPresent(byText('We will send a password reset link to your email.'));
}

async function runForgotDialogCase(testCase) {
  await openForgotDialog();
  const action = testCase.data.action;

  if (action === 'invalid-email') {
    const input = await driver.findElement(By.className('android.widget.EditText'));
    await input.clear();
    await input.sendKeys(testCase.data.email);
    await hideKeyboardIfShown();
    await driver.findElement(byText('Send Link')).click();
    await waitForPresent(byText(EMAIL_ERROR), 5000);
    return;
  }

  if (action === 'back') {
    await driver.back();
  } else if (action === 'reopen') {
    await driver.findElement(byText('Cancel')).click();
    await openForgotDialog();
    await driver.findElement(byText('Cancel')).click();
  } else {
    await driver.findElement(byText('Cancel')).click();
  }

  await driver.wait(
    async () => !(await elementExists(byText('Reset Password'))),
    WAIT_MS,
    'The reset dialog did not close.'
  );
}

if (process.argv.includes('--list-cases')) {
  process.stdout.write(`${JSON.stringify(TEST_CASES)}\n`);
} else {
  before(async () => {
    if (APP_PATH && !fs.existsSync(APP_PATH)) {
      throw new Error(`APP_PATH does not exist: ${APP_PATH}`);
    }

    driver = await new Builder()
      .usingServer(APPIUM_URL)
      .withCapabilities({
        platformName: 'Android',
        'appium:automationName': 'UiAutomator2',
        'appium:deviceName': process.env.APPIUM_DEVICE_NAME || 'Android Emulator',
        'appium:appPackage': APP_PACKAGE,
        'appium:appActivity': APP_ACTIVITY,
        'appium:noReset': process.env.APPIUM_NO_RESET === 'true',
        'appium:newCommandTimeout': 180,
        ...(APP_PATH ? { 'appium:app': APP_PATH } : {})
      })
      // Selenium 4.51 requires a browser name; an empty name selects Appium's native-app session.
      .forBrowser('')
      .build();
    await driver.manage().setTimeouts({ implicit: 0, pageLoad: 20000, script: 10000 });

    await ensureLogin();
  });

  after(async () => {
    if (driver) await driver.quit();
  });

  test(
    'NeuroSync Android login and sign-up E2E case matrix',
    { timeout: 60 * 60 * 1000 },
    async (context) => {
      for (const testCase of TEST_CASES) {
        await context.test(
          `${testCase.id}: ${testCase.title}`,
          { timeout: 60000 },
          async () => {
            if (testCase.kind === 'validation') {
              await runValidationCase(testCase);
            } else if (testCase.kind === 'role-selection') {
              await runRoleSelectionCase(testCase);
            } else if (testCase.kind === 'password-toggle') {
              await runPasswordToggleCase(testCase);
            } else if (testCase.kind === 'forgot-dialog') {
              await runForgotDialogCase(testCase);
            } else {
              assert.fail(`Unsupported Appium case kind: ${testCase.kind}`);
            }
          }
        );
      }
    }
  );

  const loginEmail = process.env.E2E_LOGIN_EMAIL;
  const loginPassword = process.env.E2E_LOGIN_PASSWORD;
  test(
    'Optional authenticated login reaches a signed-in screen',
    { skip: !(loginEmail && loginPassword), timeout: 60000 },
    async () => {
      await ensureLogin();
      await setValue('etEmail', loginEmail);
      await setValue('etPassword', loginPassword);
      await hideKeyboardIfShown();
      await driver.findElement(byId('btnLogin')).click();
      await driver.wait(
        async () => !(await elementExists(byId('btnLogin'))),
        30000,
        'The app did not leave LoginActivity after the test login.'
      );
    }
  );
}
