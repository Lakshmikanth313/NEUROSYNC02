'use strict';

const invalidEmails = [
  '', 'plainaddress', '@example.com', 'person@', 'person@example',
  'person name@example.com', 'person@@example.com', 'person@example.',
  ' person@example.com', 'person@example.com ', 'person@.', '@'
];

const testData = {
  displayName: 'E2E Test Patient',
  validPassword: 'ValidPass1!',
  validEmail(prefix, index) {
    return `${prefix}-${index}@example.com`;
  }
};

module.exports = { invalidEmails, testData };
