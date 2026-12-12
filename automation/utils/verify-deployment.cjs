'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { appUrl, getBaseUrl } = require('../config/environment.cjs');

const outputRoot = path.resolve(process.env.TEST_RESULTS_DIR || 'Test Results');
const attemptsAllowed = Number(process.env.DEPLOYMENT_VERIFY_ATTEMPTS || 10);
const waitMs = Number(process.env.DEPLOYMENT_VERIFY_INTERVAL_MS || 15000);
const checks = [];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assetPaths(markup) {
  const found = new Set();
  const tags = markup.match(/<(?:script|link)\b[^>]*>/gi) || [];
  for (const tag of tags) {
    if (!/\.(?:m?js|css)(?:[?#][^"' ]*)?(?=["'])/i.test(tag)) continue;
    const match = /\b(?:src|href)=["']([^"']+)["']/i.exec(tag);
    if (match) found.add(match[1]);
  }
  return [...found];
}

async function fetchWithTimeout(url) {
  return fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
    headers: { 'User-Agent': 'NeuroSync-Live-Pages-E2E/1.0' }
  });
}

async function main() {
  const baseUrl = getBaseUrl();
  let lastError = '';
  let homeResponse;

  for (let attempt = 1; attempt <= attemptsAllowed; attempt += 1) {
    try {
      homeResponse = await fetchWithTimeout(baseUrl);
      checks.push({
        name: 'home',
        attempt,
        status: homeResponse.status,
        finalUrl: homeResponse.url,
        ok: homeResponse.status === 200
      });
      if (homeResponse.status === 200) break;
      lastError = `BASE_URL returned HTTP ${homeResponse.status}.`;
    } catch (error) {
      checks.push({ name: 'home', attempt, ok: false, error: error.message });
      lastError = error.message;
    }
    if (attempt < attemptsAllowed) await sleep(waitMs);
  }

  if (!homeResponse || homeResponse.status !== 200) {
    throw new Error(lastError || 'The live Pages homepage did not return HTTP 200.');
  }

  const finalUrl = new URL(homeResponse.url);
  const base = new URL(baseUrl);
  if (finalUrl.origin !== base.origin || !finalUrl.pathname.toLowerCase().startsWith(base.pathname.toLowerCase())) {
    throw new Error(`Homepage redirected outside BASE_URL: ${homeResponse.url}`);
  }

  const contentType = homeResponse.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('text/html')) {
    throw new Error(`Homepage did not return HTML (Content-Type: ${contentType}).`);
  }

  const markup = await homeResponse.text();
  if (!/<div[^>]+id=["']root["']/i.test(markup)) {
    throw new Error('The deployment HTML is missing the React root element.');
  }
  if (/\/src\/main\.tsx|@vite\/client/i.test(markup)) {
    throw new Error('The deployment appears to contain a development-server HTML entry.');
  }
  checks.push({ name: 'html-root-and-production-entry', ok: true });

  const assets = assetPaths(markup);
  const jsAssets = assets.filter((asset) => /\.m?js(?:[?#]|$)/i.test(asset));
  const cssAssets = assets.filter((asset) => /\.css(?:[?#]|$)/i.test(asset));
  if (jsAssets.length === 0 || cssAssets.length === 0) {
    throw new Error(`Expected production JavaScript and CSS assets; found JS=${jsAssets.length}, CSS=${cssAssets.length}.`);
  }

  for (const asset of [...jsAssets, ...cssAssets]) {
    const url = new URL(asset, baseUrl);
    if (url.origin !== base.origin || !url.pathname.toLowerCase().startsWith(base.pathname.toLowerCase())) {
      throw new Error(`Production asset points outside BASE_URL: ${url.href}`);
    }
    const response = await fetchWithTimeout(url.href);
    const assetContentType = response.headers.get('content-type') || '';
    const expectedContent = /\.css(?:[?#]|$)/i.test(url.href) ? 'text/css' : 'javascript';
    checks.push({
      name: /\.css(?:[?#]|$)/i.test(url.href) ? 'css-asset' : 'javascript-asset',
      url: url.href,
      status: response.status,
      contentType: assetContentType,
      ok: response.status === 200 && assetContentType.toLowerCase().includes(expectedContent)
    });
    await response.arrayBuffer();
    if (response.status !== 200 || !assetContentType.toLowerCase().includes(expectedContent)) {
      throw new Error(`Asset failed status/content-type validation (HTTP ${response.status}, ${assetContentType}): ${url.href}`);
    }
  }

  const result = {
    status: 'PASS',
    baseUrl,
    checkedAt: new Date().toISOString(),
    checks,
    diagnostics: 'Homepage, production HTML, JavaScript assets and CSS assets returned HTTP 200.'
  };
  await writeResult(result);
  console.log(result.diagnostics);
}

async function writeResult(result) {
  const jsonDirectory = path.join(outputRoot, 'JSON');
  const logDirectory = path.join(outputRoot, 'Logs');
  await fs.mkdir(jsonDirectory, { recursive: true });
  await fs.mkdir(logDirectory, { recursive: true });
  await fs.writeFile(
    path.join(jsonDirectory, 'deployment-verification.json'),
    `${JSON.stringify(result, null, 2)}\n`,
    'utf8'
  );
  const log = [
    `Timestamp: ${result.checkedAt || new Date().toISOString()}`,
    `BASE_URL: ${result.baseUrl || process.env.BASE_URL || 'not configured'}`,
    `Status: ${result.status}`,
    `Diagnostics: ${result.diagnostics}`,
    JSON.stringify(result.checks || [], null, 2)
  ].join('\n');
  await fs.writeFile(path.join(logDirectory, 'deployment-verification.log'), `${log}\n`, 'utf8');
}

main().catch(async (error) => {
  const result = {
    status: 'FAIL',
    baseUrl: process.env.BASE_URL || '',
    checkedAt: new Date().toISOString(),
    checks,
    diagnostics: error.message || String(error)
  };
  await writeResult(result);
  console.error(`Deployment verification failed: ${result.diagnostics}`);
  process.exitCode = 1;
});
