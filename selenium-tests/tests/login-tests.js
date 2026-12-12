const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const { appUrl } = require('../../automation/config/environment.cjs');

const WAIT_MS = Number(process.env.SELENIUM_WAIT_MS || 10000);
const EMAIL_ERROR = 'Enter a valid email address.';
const PASSWORD_ERROR =
  'Use at least 8 characters, including an uppercase letter, a number, and a special character.';

function invalidEmails(count) {
  const values = [
    '',
    'plainaddress',
    '@example.com',
    'person@',
    'person@example',
    'person name@example.com',
    'person@@example.com'
  ];
  for (let index = 0; index < 21; index += 1) {
    values.push(`invalid-address-${index}`);
    values.push(`person${index}@example`);
    values.push(`person ${index}@example.com`);
  }
  return values.slice(0, count);
}

function createTestCases() {
  const cases = [];
  let sequence = 1;
  const add = (mode, area, title, kind, data, errorId, expectedError) => {
    cases.push({
      id: `AUTH-${String(sequence).padStart(3, '0')}`,
      mode,
      area,
      title,
      kind,
      data,
      errorId: errorId || '',
      expectedError: expectedError || '',
      priority: area === 'Responsive layout' ? 'Medium' : 'High',
      preconditions: 'NeuroSync is deployed and responds at the validated live BASE_URL.'
    });
    sequence += 1;
  };

  invalidEmails(70).forEach((email, index) => {
    add(
      'login',
      'Login email validation',
      `Reject malformed login email ${index + 1}`,
      'validation',
      { email, password: 'ValidPass1!' },
      'email-error',
      EMAIL_ERROR
    );
  });

  for (let index = 0; index < 35; index += 1) {
    add(
      'login',
      'Login password validation',
      `Require a password for login ${index + 1}`,
      'validation',
      { email: `patient-${index}@example.com`, password: '' },
      'password-error',
      'Enter your password.'
    );
  }

  invalidEmails(40).forEach((email, index) => {
    add(
      'signup',
      'Sign-up email validation',
      `Reject malformed sign-up email ${index + 1}`,
      'validation',
      {
        name: 'Selenium Test Patient',
        email,
        password: 'ValidPass1!',
        confirmPassword: 'ValidPass1!'
      },
      'email-error',
      EMAIL_ERROR
    );
  });

  const invalidPasswords = [];
  for (let index = 0; index < 18; index += 1) {
    invalidPasswords.push(String.fromCharCode(97 + index));
  }
  for (let index = 0; index < 18; index += 1) {
    invalidPasswords.push(`lowercase${index}!`);
  }
  for (let index = 0; index < 17; index += 1) {
    invalidPasswords.push(`Upper!Case${String.fromCharCode(97 + index)}`);
  }
  for (let index = 0; index < 17; index += 1) {
    invalidPasswords.push(`StrongPass${index}9`);
  }
  invalidPasswords.forEach((password, index) => {
    add(
      'signup',
      'Sign-up password requirements',
      `Reject password missing a security requirement ${index + 1}`,
      'validation',
      {
        name: 'Selenium Test Patient',
        email: `signup-password-${index}@example.com`,
        password,
        confirmPassword: password
      },
      'password-error',
      PASSWORD_ERROR
    );
  });

  for (let index = 0; index < 25; index += 1) {
    add(
      'signup',
      'Sign-up password confirmation',
      `Reject mismatched password confirmation ${index + 1}`,
      'validation',
      {
        name: 'Selenium Test Patient',
        email: `signup-mismatch-${index}@example.com`,
        password: 'StrongPass1!',
        confirmPassword: `StrongPass1!different${index}`
      },
      'confirmPassword-error',
      'Passwords do not match.'
    );
  }

  for (let index = 0; index < 15; index += 1) {
    add(
      'signup',
      'Sign-up name validation',
      `Reject whitespace-only full name ${index + 1}`,
      'validation',
      {
        name: ' '.repeat(index + 1),
        email: `signup-name-${index}@example.com`,
        password: 'StrongPass1!',
        confirmPassword: 'StrongPass1!'
      },
      'name-error',
      'Enter your full name.'
    );
  }

  invalidEmails(10).forEach((email, index) => {
    add(
      'forgot',
      'Password reset email validation',
      `Reject malformed reset email ${index + 1}`,
      'validation',
      { email },
      'email-error',
      EMAIL_ERROR
    );
  });

  const widths = [320, 360, 414, 768, 1280];
  const heights = [568, 720, 900, 1080];
  widths.forEach((width, widthIndex) => {
    heights.forEach((height, heightIndex) => {
      const modes = ['login', 'signup', 'forgot'];
      const mode = modes[(widthIndex + heightIndex) % modes.length];
      add(
        mode,
        'Responsive layout',
        `Keep ${mode} form usable at ${width}x${height}`,
        'viewport',
        { width, height },
        '',
        ''
      );
    });
  });

  for (let index = 0; index < 10; index += 1) {
    const field = index % 3 === 2 ? 'confirmPassword' : 'password';
    const mode = index % 3 === 0 || field === 'confirmPassword'
      ? 'signup'
      : 'login';
    if (field === 'confirmPassword') {
      add(
        mode,
        'Password visibility controls',
        `Toggle confirm-password visibility and preserve its value ${index + 1}`,
        'password-toggle',
        { field, value: `VisiblePass${index}!` },
        '',
        ''
      );
    } else {
      add(
        mode,
        'Password visibility controls',
        `Toggle password visibility and preserve its value ${index + 1}`,
        'password-toggle',
        { field, value: `VisiblePass${index}!` },
        '',
        ''
      );
    }
  }

  for (let index = 0; index < 5; index += 1) {
    add(
      'login',
      'Remember-me control',
      `Toggle remember-me checkbox ${index + 1} time(s)`,
      'remember-toggle',
      { toggles: index + 1 },
      '',
      ''
    );
  }

  return cases;
}

const TEST_CASES = createTestCases();
let driver;
let currentMode = '';

function buttonByText(text) {
  return By.xpath(`//button[normalize-space(.)=${JSON.stringify(text)}]`);
}

async function waitForLoginForm() {
  await driver.wait(until.elementLocated(By.id('email')), WAIT_MS);
  await driver.wait(until.elementLocated(By.css('button[type="submit"]')), WAIT_MS);
}

async function ensureMode(mode, reload = false) {
  if (!reload && currentMode === mode) return;

  await driver.get(appUrl(''));
  await waitForLoginForm();
  if (mode === 'signup') {
    await driver.findElement(buttonByText('Create account')).click();
    await driver.wait(until.elementLocated(By.id('full-name')), WAIT_MS);
  } else if (mode === 'forgot') {
    await driver.findElement(buttonByText('Forgot password?')).click();
    await driver.wait(until.elementLocated(By.id('email')), WAIT_MS);
    const heading = await driver.findElement(By.css('h2'));
    await driver.wait(
      until.elementTextContains(heading, 'Reset your password'),
      WAIT_MS
    );
  }
  currentMode = mode;
}

function inputId(field) {
  return field === 'name' ? 'full-name' : field;
}

async function fillForm(data) {
  for (const [field, value] of Object.entries(data)) {
    const element = await driver.findElement(By.id(inputId(field)));
    await element.clear();
    if (value) await element.sendKeys(value);
  }
}

async function runValidationCase(testCase) {
  await ensureMode(testCase.mode, true);
  await fillForm(testCase.data);
  await driver.findElement(By.css('button[type="submit"]')).click();

  const error = await driver.wait(
    until.elementLocated(By.id(testCase.errorId)),
    WAIT_MS
  );
  assert.equal(await error.getText(), testCase.expectedError);

  const fieldId = testCase.errorId === 'name-error'
    ? 'full-name'
    : testCase.errorId.replace(/-error$/, '');
  const field = await driver.findElement(By.id(fieldId));
  assert.equal(await field.getAttribute('aria-invalid'), 'true');
  assert.equal(
    await field.getAttribute('aria-describedby'),
    testCase.errorId
  );
}

async function runViewportCase(testCase) {
  await ensureMode(testCase.mode);
  await driver.manage().window().setRect({
    width: testCase.data.width,
    height: testCase.data.height
  });
  const email = await driver.findElement(By.id('email'));
  const submit = await driver.findElement(By.css('button[type="submit"]'));
  assert.equal(await email.isDisplayed(), true);
  assert.equal(await submit.isDisplayed(), true);
  const pageSize = await driver.executeScript(
    'return { clientWidth: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth };'
  );
  assert.ok(
    pageSize.scrollWidth <= pageSize.clientWidth + 2,
    `Unexpected horizontal overflow at ${testCase.data.width}x${testCase.data.height}`
  );
}

async function runPasswordToggleCase(testCase) {
  await ensureMode(testCase.mode, true);
  const field = testCase.data.field;
  const label = field === 'confirmPassword' ? 'confirm password' : 'password';
  const input = await driver.findElement(By.id(field));
  await input.clear();
  await input.sendKeys(testCase.data.value);

  let toggle = await driver.findElement(
    By.css(`button[aria-label="Show ${label}"]`)
  );
  assert.equal(await driver.executeScript('return arguments[0].type;', input), 'password');
  await toggle.click();
  assert.equal(await driver.executeScript('return arguments[0].type;', input), 'text');
  assert.equal(await driver.executeScript('return arguments[0].value;', input), testCase.data.value);
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');

  toggle = await driver.findElement(
    By.css(`button[aria-label="Hide ${label}"]`)
  );
  await toggle.click();
  assert.equal(await driver.executeScript('return arguments[0].type;', input), 'password');
  assert.equal(await driver.executeScript('return arguments[0].value;', input), testCase.data.value);
}

async function runRememberToggleCase(testCase) {
  await ensureMode('login');
  const checkbox = await driver.findElement(By.id('remember-me'));
  if (await checkbox.isSelected()) await checkbox.click();
  for (let index = 0; index < testCase.data.toggles; index += 1) {
    await checkbox.click();
    assert.equal(await checkbox.isSelected(), index % 2 === 0);
  }
}

if (process.argv.includes('--list-cases')) {
  process.stdout.write(`${JSON.stringify(TEST_CASES)}\n`);
} else {
  before(async () => {
    const options = new chrome.Options();
    if (process.env.SELENIUM_HEADLESS !== '0') {
      options.addArguments(
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--disable-dev-shm-usage'
      );
    }
    options.addArguments('--window-size=1440,1000');
    driver = await new Builder()
      .forBrowser('chrome')
      .setChromeOptions(options)
      .build();
    await driver.manage().setTimeouts({
      implicit: 0,
      pageLoad: 20000,
      script: 10000
    });
    await ensureMode('login');
  });

  after(async () => {
    if (driver) await driver.quit();
  });

  test(
    'NeuroSync login and authentication-form E2E matrix',
    { timeout: 60 * 60 * 1000 },
    async (context) => {
      for (const testCase of TEST_CASES) {
        await context.test(
          `${testCase.id}: ${testCase.title}`,
          async () => {
            if (testCase.kind === 'validation') {
              await runValidationCase(testCase);
            } else if (testCase.kind === 'viewport') {
              await runViewportCase(testCase);
            } else if (testCase.kind === 'password-toggle') {
              await runPasswordToggleCase(testCase);
            } else if (testCase.kind === 'remember-toggle') {
              await runRememberToggleCase(testCase);
            } else {
              assert.fail(`Unsupported test case kind: ${testCase.kind}`);
            }
          }
        );
      }
    }
  );

}
