'use strict';

const { invalidEmails: sharedInvalidEmails, testData } = require('../data/test-data.cjs');

const CASE_COUNTS = {
  Authentication: 40,
  Authorization: 40,
  Navigation: 30,
  'UI Validation': 50,
  Forms: 50,
  'CRUD Operations': 50,
  'Input Validation': 40,
  'Error Handling': 20,
  'Session Management': 20,
  'File Upload': 20,
  Accessibility: 20,
  'Responsive Design': 20,
  'Performance Smoke Tests': 20,
  Regression: 50
};

const PREFIXES = {
  Authentication: 'AUTH',
  Authorization: 'AUTHZ',
  Navigation: 'NAV',
  'UI Validation': 'UI',
  Forms: 'FORM',
  'CRUD Operations': 'CRUD',
  'Input Validation': 'INPUT',
  'Error Handling': 'ERROR',
  'Session Management': 'SESSION',
  'File Upload': 'UPLOAD',
  Accessibility: 'A11Y',
  'Responsive Design': 'RESP',
  'Performance Smoke Tests': 'PERF',
  Regression: 'REG'
};

const SCENARIO_DETAILS = {
  'invalid-email': {
    steps: ['Open the requested authentication mode.', 'Enter the malformed email and otherwise valid fields.', 'Submit and inspect the email field error and ARIA state.'],
    expected: 'The malformed email is rejected before any authentication request; an inline error is associated with the email field.'
  },
  'missing-password': {
    steps: ['Open sign in.', 'Enter a valid-format email and leave the password empty.', 'Submit and inspect the password field error.'],
    expected: 'The empty password is rejected before any authentication request; the password field is marked invalid and describes its error.'
  },
  'password-mismatch': {
    steps: ['Open account creation.', 'Enter a valid-format name, email and password with a different confirmation.', 'Submit and inspect the confirmation error.'],
    expected: 'Account creation is not submitted and a password-mismatch error is associated with the confirmation field.'
  },
  'weak-password': {
    steps: ['Open account creation.', 'Enter a valid-format email and a password that violates the password policy.', 'Submit and inspect the password error.'],
    expected: 'The weak password is rejected before account creation and the password requirements error is shown accessibly.'
  },
  'password-toggle': {
    steps: ['Open account creation.', 'Enter a test value in the password field.', 'Show and hide the password, checking type, value and pressed state.'],
    expected: 'The password visibility control changes input type and ARIA state without changing the entered value.'
  },
  'remember-toggle': {
    steps: ['Open sign in.', 'Toggle Remember me the requested number of times.', 'Check the checkbox state after every toggle.'],
    expected: 'The Remember me checkbox state matches each user-initiated toggle.'
  },
  'guest-protected': {
    steps: ['Open BASE_URL with the requested non-auth query.', 'Check the authentication heading and current URL.', 'Check that private workspace content is absent.'],
    expected: 'A non-auth query cannot bypass sign-in; the visitor remains within BASE_URL and sees no private workspace.'
  },
  'mode-navigation': {
    steps: ['Open sign in.', 'Follow the visible account-creation and password-reset controls.', 'Verify the heading after every mode change.'],
    expected: 'Each supported authentication-mode transition renders its expected heading without leaving the live application.'
  },
  'ui-probe': {
    steps: ['Open the requested authentication mode.', 'Inspect the selected user-interface contract.', 'Record the observed result.'],
    expected: (data) => `The "${data.probe}" interface contract is present and satisfies its accessibility or rendering assertion.`
  },
  'guest-crud-denied': {
    steps: ['Open the live sign-in screen with the resource query.', 'Confirm the visitor remains unauthenticated.', 'Inspect for protected record forms and controls.'],
    expected: (data) => `No authenticated controls for "${data.operation}" or private record workspace are exposed to an anonymous visitor.`
  },
  'name-max-length': {
    steps: ['Open account creation.', 'Inspect the full-name input maximum length.'],
    expected: 'The full-name input advertises and enforces a maximum length of 120 characters.'
  },
  'email-max-length': {
    steps: ['Open account creation.', 'Inspect the email input maximum length.'],
    expected: 'The email input advertises and enforces a maximum length of 254 characters.'
  },
  'whitespace-email': {
    steps: ['Open sign in.', 'Enter a whitespace-only email value and a non-empty password.', 'Submit and inspect the email validation error.'],
    expected: 'Whitespace-only email is rejected client-side and is not sent to the authentication API.'
  },
  'empty-login': {
    steps: ['Open sign in.', 'Leave both fields empty and submit.', 'Inspect both field errors and their ARIA associations.'],
    expected: 'Both missing login fields receive an accessible validation error before any authentication request.'
  },
  'missing-reset-token': {
    steps: ['Open the live application without a reset token.', 'Open and leave the forgot-password view.', 'Return to sign in and verify authentication remains required.'],
    expected: 'An absent reset token does not crash the page or grant access; sign-in and reset-request navigation remain available.'
  },
  'invalid-session': {
    steps: ['Open the live application.', 'Store a synthetic invalid session token in browser storage.', 'Reload and inspect the authentication screen.'],
    expected: 'A synthetic invalid token does not authenticate the visitor or reveal a protected workspace.'
  },
  'guest-upload-denied': {
    steps: ['Open the public sign-in screen.', 'Inspect the DOM for file inputs and private upload workspace content.'],
    expected: 'File-upload controls are not exposed to an anonymous visitor.'
  },
  'accessibility-probe': {
    steps: ['Open the selected authentication mode.', 'Run the selected keyboard, label, heading or ARIA check.', 'Record the observed result.'],
    expected: (data) => `The "${data.probe}" accessibility check passes on the live authentication interface.`
  },
  'responsive-viewport': {
    steps: ['Open the live sign-in screen.', 'Set the browser viewport to the requested dimensions.', 'Check field visibility and horizontal overflow.'],
    expected: (data) => `At ${data.width}x${data.height}, the sign-in field remains visible and the page has no horizontal overflow.`
  },
  'performance-metric': {
    steps: ['Load the live authentication screen.', 'Read the requested browser performance metric.', 'Compare it with the configured smoke threshold.'],
    expected: (data) => `The "${data.metric}" metric is available or explicitly optional and remains within its configured smoke threshold.`
  },
  'login-regression': {
    steps: ['Open BASE_URL with a harmless regression query.', 'Wait for the public authentication form to render.', 'Verify sign-in remains visible and private content remains absent.'],
    expected: 'The live sign-in shell renders after a harmless query-string change without exposing authenticated content.'
  }
};

const cases = [];
const counters = Object.fromEntries(Object.keys(CASE_COUNTS).map((name) => [name, 0]));

function add(module, scenario, name, data = {}, priority = 'High', steps = []) {
  counters[module] += 1;
  const detail = SCENARIO_DETAILS[scenario];
  const expected = typeof detail.expected === 'function' ? detail.expected(data) : detail.expected;
  cases.push({
    id: `${PREFIXES[module]}-${String(counters[module]).padStart(3, '0')}`,
    module,
    name,
    scenario,
    data,
    priority,
    preconditions: 'The deployed GitHub Pages application is available at BASE_URL in a clean browser session.',
    steps: steps.length ? steps : detail.steps,
    expected
  });
}

const invalidEmails = sharedInvalidEmails;

invalidEmails.forEach((email, index) => {
  add('Authentication', 'invalid-email', `Reject malformed login email ${index + 1}`, {
    mode: 'login',
    email,
    password: testData.validPassword
  }, 'Critical');
});

for (let index = 0; index < 8; index += 1) {
  add('Authentication', 'missing-password', `Require login password ${index + 1}`, {
    mode: 'login',
    email: testData.validEmail('patient', index),
    password: ''
  }, 'Critical');
}

for (let index = 0; index < 10; index += 1) {
  add('Authentication', 'password-mismatch', `Reject mismatched signup passwords ${index + 1}`, {
    name: testData.displayName,
    email: testData.validEmail('signup', index),
    password: 'ValidPass1!',
    confirmPassword: `ValidPass1!mismatch${index}`
  }, 'Critical');
}

for (let index = 0; index < 5; index += 1) {
  add('Authentication', 'password-toggle', `Toggle password visibility ${index + 1}`, {
    mode: 'signup',
    field: 'password',
    value: `VisiblePass${index}!`
  }, 'High');
  add('Authentication', 'remember-toggle', `Toggle remember-me state ${index + 1}`, {
    toggles: index + 1
  }, 'High');
}

const protectedViews = [
  'dashboard', 'digital-twin', 'rehab-suite', 'risk-prediction', 'vitals',
  'symptoms', 'appointments', 'clinician-portal', 'patient-roster', 'profile'
];
for (let index = 0; index < 40; index += 1) {
  const view = protectedViews[index % protectedViews.length];
  const query = `?tab=${encodeURIComponent(view)}&e2e=${index + 1}`;
  add('Authorization', 'guest-protected', `Keep anonymous visitor out of ${view} view ${index + 1}`, {
    query,
    view
  }, 'Critical', ['Open the live app with the requested non-auth query.', 'Confirm the sign-in view remains active and private dashboard content is absent.']);
}

const navigationFlows = [
  ['signup', 'login'],
  ['forgot', 'login'],
  ['signup', 'login', 'forgot', 'login']
];
for (let index = 0; index < 30; index += 1) {
  add('Navigation', 'mode-navigation', `Navigate authentication modes ${index + 1}`, {
    flow: navigationFlows[index % navigationFlows.length]
  }, 'High', ['Open the sign-in view.', 'Follow the requested visible mode controls.', 'Verify each destination heading.']);
}

const uiProbes = [
  'brand', 'heading', 'description', 'form', 'email-visible',
  'email-label', 'email-type', 'email-required', 'email-autocomplete',
  'password-visible', 'password-label', 'password-required',
  'password-autocomplete', 'password-masked', 'submit-visible',
  'submit-type', 'submit-name', 'buttons-named', 'inputs-labeled',
  'unique-ids', 'html-language', 'favicon', 'stylesheet-loaded',
  'script-loaded', 'no-horizontal-overflow', 'document-title'
];
for (let index = 0; index < 50; index += 1) {
  add('UI Validation', 'ui-probe', `Validate ${uiProbes[index % uiProbes.length]} UI contract ${index + 1}`, {
    mode: index < 25 ? 'login' : 'signup',
    probe: uiProbes[index % uiProbes.length]
  }, 'Medium');
}

for (let index = 0; index < 20; index += 1) {
  add('Forms', 'invalid-email', `Reject invalid form email ${index + 1}`, {
    mode: index % 2 ? 'signup' : 'login',
    email: invalidEmails[index % invalidEmails.length],
    password: 'ValidPass1!',
    name: 'E2E Test Patient',
    confirmPassword: 'ValidPass1!'
  }, 'High');
}
for (let index = 0; index < 10; index += 1) {
  add('Forms', 'missing-password', `Reject empty password submission ${index + 1}`, {
    mode: 'login',
    email: `patient-${index}@example.com`,
    password: ''
  }, 'Critical');
}
for (let index = 0; index < 10; index += 1) {
  add('Forms', 'weak-password', `Reject weak signup password ${index + 1}`, {
    name: 'E2E Test Patient',
    email: `weak-${index}@example.com`,
    password: `weakpass${index}`,
    confirmPassword: `weakpass${index}`
  }, 'Critical');
}
for (let index = 0; index < 10; index += 1) {
  add('Forms', 'password-mismatch', `Require matching signup confirmation ${index + 1}`, {
    name: 'E2E Test Patient',
    email: `mismatch-${index}@example.com`,
    password: 'ValidPass1!',
    confirmPassword: `ValidPass1!different${index}`
  }, 'High');
}

const protectedOperations = ['create patient', 'edit profile', 'delete appointment', 'save rehab plan', 'upload record'];
for (let index = 0; index < 50; index += 1) {
  const operation = protectedOperations[index % protectedOperations.length];
  add('CRUD Operations', 'guest-crud-denied', `Do not expose ${operation} to an anonymous visitor ${index + 1}`, {
    operation,
    query: `?resource=${index + 1}`
  }, 'Critical', ['Open the public sign-in view.', 'Check that private record headings and authenticated workspace controls are absent.']);
}

for (let index = 0; index < 15; index += 1) {
  add('Input Validation', 'invalid-email', `Reject malformed input variant ${index + 1}`, {
    mode: 'signup',
    email: `bad address ${index}@example.com`,
    name: 'E2E Test Patient',
    password: 'ValidPass1!',
    confirmPassword: 'ValidPass1!'
  }, 'High');
}
for (let index = 0; index < 10; index += 1) {
  add('Input Validation', 'name-max-length', `Enforce full-name maximum length ${index + 1}`, {
    length: 121 + index
  }, 'Medium');
}
for (let index = 0; index < 10; index += 1) {
  add('Input Validation', 'email-max-length', `Enforce email maximum length ${index + 1}`, {
    length: 255 + index
  }, 'Medium');
}
for (let index = 0; index < 5; index += 1) {
  add('Input Validation', 'whitespace-email', `Reject whitespace email variant ${index + 1}`, {
    mode: 'login',
    email: ' '.repeat(index + 1),
    password: 'ValidPass1!'
  }, 'High');
}

for (let index = 0; index < 10; index += 1) {
  add('Error Handling', 'empty-login', `Show field errors for empty login ${index + 1}`, {}, 'High');
}
for (let index = 0; index < 10; index += 1) {
  add('Error Handling', 'missing-reset-token', `Handle absent reset token safely ${index + 1}`, {
    query: `?e2e-reset-check=${index + 1}`
  }, 'High');
}

for (let index = 0; index < 20; index += 1) {
  add('Session Management', 'invalid-session', `Reject invalid local session token ${index + 1}`, {
    token: `invalid-e2e-token-${index + 1}`
  }, 'Critical', ['Set a synthetic invalid token in the browser storage.', 'Reload the live app.', 'Confirm the anonymous sign-in screen is shown.']);
}

for (let index = 0; index < 20; index += 1) {
  add('File Upload', 'guest-upload-denied', `Keep upload controls private for anonymous visitor ${index + 1}`, {
    query: `?upload-check=${index + 1}`
  }, 'High', ['Open the public sign-in view.', 'Confirm no file input or private upload workspace is exposed.']);
}

const accessibilityProbes = [
  'labels', 'button-names', 'heading-order', 'focusable-fields',
  'image-alt', 'document-language', 'error-live-region', 'aria-invalid-state',
  'autocomplete', 'visible-focus-style'
];
for (let index = 0; index < 20; index += 1) {
  add('Accessibility', 'accessibility-probe', `Check ${accessibilityProbes[index % accessibilityProbes.length]} accessibility ${index + 1}`, {
    probe: accessibilityProbes[index % accessibilityProbes.length],
    mode: index % 2 ? 'signup' : 'login'
  }, 'Medium');
}

const viewports = [
  [320, 568], [360, 640], [375, 667], [390, 844], [414, 896],
  [480, 800], [600, 900], [768, 1024], [800, 600], [900, 700],
  [1024, 768], [1280, 720], [1366, 768], [1440, 900], [1600, 900],
  [1920, 1080], [360, 740], [412, 915], [768, 900], [1024, 900]
];
viewports.forEach(([width, height], index) => {
  add('Responsive Design', 'responsive-viewport', `Render without horizontal overflow at ${width}x${height}`, {
    width,
    height
  }, 'Medium');
});

const performanceMetrics = [
  'navigation-duration', 'dom-content-loaded', 'dom-interactive',
  'response-time', 'resource-count', 'script-count', 'stylesheet-count',
  'dom-node-count', 'document-size', 'image-count', 'load-event',
  'first-paint', 'first-contentful-paint', 'js-resource-duration',
  'css-resource-duration', 'long-task-count', 'largest-image-size',
  'total-resource-duration', 'app-ready-time', 'heap-usage'
];
performanceMetrics.forEach((metric) => {
  add('Performance Smoke Tests', 'performance-metric', `Measure ${metric}`, { metric }, 'Medium');
});

for (let index = 0; index < 50; index += 1) {
  add('Regression', 'login-regression', `Verify live sign-in shell regression ${index + 1}`, {
    query: `?regression=${index + 1}`
  }, index < 20 ? 'Critical' : 'High');
}

if (cases.length !== 470) {
  throw new Error(`Expected 470 generated test cases, found ${cases.length}.`);
}
for (const [module, expected] of Object.entries(CASE_COUNTS)) {
  if (counters[module] !== expected) {
    throw new Error(`${module} generated ${counters[module]} cases instead of ${expected}.`);
  }
}

module.exports = { CASE_COUNTS, cases };
