'use strict';

const { By, until } = require('selenium-webdriver');
const { appUrl, getBaseUrl } = require('../config/environment.cjs');

const MODE_HEADINGS = {
  login: 'Sign in to NeuroSync',
  signup: 'Create your account',
  forgot: 'Reset your password',
  reset: 'Choose a new password'
};

class AuthPage {
  constructor(driver, timeoutMs = 15000) {
    this.driver = driver;
    this.timeoutMs = timeoutMs;
  }

  async open(pathOrQuery = '') {
    await this.driver.get(appUrl(pathOrQuery));
    await this.driver.wait(until.elementLocated(By.css('h1')), this.timeoutMs);
    await this.driver.wait(
      until.elementLocated(By.css('form button[type="submit"]')),
      this.timeoutMs
    );
    return this;
  }

  async openMode(mode) {
    await this.open();
    if (mode === 'signup') {
      await this.button('Create account').click();
    } else if (mode === 'forgot') {
      await this.button('Forgot password?').click();
    } else if (mode === 'reset') {
      throw new Error('Reset mode requires a resetToken query parameter.');
    } else if (mode !== 'login') {
      throw new Error(`Unknown authentication mode: ${mode}`);
    }
    await this.waitForHeading(mode);
    return this;
  }

  async waitForHeading(mode) {
    const heading = await this.driver.wait(
      until.elementLocated(By.css('h2')),
      this.timeoutMs
    );
    await this.driver.wait(
      until.elementTextContains(heading, MODE_HEADINGS[mode]),
      this.timeoutMs
    );
    return heading;
  }

  button(text) {
    return this.driver.findElement(
      By.xpath(`//button[normalize-space(.)=${JSON.stringify(text)}]`)
    );
  }

  async field(id) {
    return this.driver.findElement(By.id(id));
  }

  async fill(values) {
    for (const [field, value] of Object.entries(values)) {
      const id = field === 'name' ? 'full-name' : field;
      const element = await this.field(id);
      await element.clear();
      if (value) await element.sendKeys(value);
    }
  }

  async submit() {
    await this.driver.findElement(By.css('form button[type="submit"]')).click();
  }

  async error(field) {
    const id = field === 'name' ? 'name-error' : `${field}-error`;
    return this.driver.wait(until.elementLocated(By.id(id)), this.timeoutMs);
  }

  async assertGuestPage() {
    await this.waitForHeading('login');
    const url = new URL(await this.driver.getCurrentUrl());
    const base = new URL(getBaseUrl());
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) {
      throw new Error(`Unexpected navigation outside BASE_URL: ${url.href}`);
    }
  }
}

module.exports = { AuthPage, MODE_HEADINGS };
