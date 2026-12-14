const fs = require('node:fs');
const path = require('node:path');

const outputDirectory = path.resolve(process.env.TEST_RESULTS_DIR || 'Test Results', 'Logs');
fs.mkdirSync(outputDirectory, { recursive: true });

function getBaseUrl() {
  const raw = process.env.BASE_URL;
  if (!raw) throw new Error('BASE_URL is required; Selenium and deployment checks must target the live site.');

  const url = new URL(raw);
  if (url.protocol !== 'https:') throw new Error('BASE_URL must use HTTPS.');
  if (/^(localhost|.*\.localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\])$/i.test(url.hostname)) {
    throw new Error('BASE_URL must not point to localhost or a loopback address.');
  }
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url;
}

async function fetchWithTimeout(url, timeoutMs = 20000) {
  return fetch(url, { signal: AbortSignal.timeout(timeoutMs), redirect: 'follow' });
}

async function main() {
  const lines = [];
  try {
    const baseUrl = getBaseUrl();
    const attempts = Number.parseInt(process.env.DEPLOYMENT_VERIFY_ATTEMPTS || '5', 10);
    const intervalMs = Number.parseInt(process.env.DEPLOYMENT_VERIFY_INTERVAL_MS || '5000', 10);
    let response;
    let lastError;

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        response = await fetchWithTimeout(baseUrl);
        if (response.ok) break;
        lastError = new Error(`Live page returned HTTP ${response.status}.`);
      } catch (error) {
        lastError = error;
      }
      lines.push(`Attempt ${attempt}/${attempts}: ${lastError.message}`);
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }

    if (!response || !response.ok) throw lastError || new Error('Live page did not return HTTP 200.');
    const html = await response.text();
    if (!html.includes('<div id="root"></div>')) throw new Error('The deployment HTML is missing the React root element.');

    const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css|svg))"/g)]
      .map((match) => match[1])
      .filter((asset) => asset.startsWith('/') || asset.startsWith('http'));
    const requiredAssets = assets.filter((asset) => /\.(?:js|css)(?:[?#]|$)/i.test(asset));
    if (requiredAssets.length < 2) throw new Error('The deployment HTML did not expose both JavaScript and CSS assets.');

    for (const asset of assets) {
      const assetUrl = new URL(asset, baseUrl);
      const assetResponse = await fetchWithTimeout(assetUrl);
      if (!assetResponse.ok) {
        throw new Error(`Static asset returned HTTP ${assetResponse.status}: ${assetUrl}`);
      }
      lines.push(`HTTP ${assetResponse.status} ${assetUrl}`);
    }

    lines.unshift(`PASS: live deployment verified at ${response.url}`);
    console.log(lines.join('\n'));
    fs.writeFileSync(path.join(outputDirectory, 'deployment-verification.log'), `${lines.join('\n')}\n`);
  } catch (error) {
    lines.push(`FAIL: ${error.message}`);
    fs.writeFileSync(path.join(outputDirectory, 'deployment-verification.log'), `${lines.join('\n')}\n`);
    console.error(lines.join('\n'));
    process.exitCode = 1;
  }
}

main();
