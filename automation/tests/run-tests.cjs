'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { cases } = require('./case-catalog.cjs');
const { getBaseUrl } = require('../config/environment.cjs');

const OUTPUT_ROOT = path.resolve(process.env.TEST_RESULTS_DIR || 'Test Results');
const JSON_DIR = path.join(OUTPUT_ROOT, 'JSON');
const STARTED_AT = Date.now();

function blockedResults(reason) {
  return cases.map((testCase) => ({
    id: testCase.id,
    module: testCase.module,
    name: testCase.name,
    priority: testCase.priority,
    preconditions: testCase.preconditions,
    steps: testCase.steps,
    expected: testCase.expected,
    actual: `Not run: ${reason}`,
    status: 'BLOCKED',
    durationMs: 0,
    failureReason: reason,
    screenshot: '',
    browserLogs: [],
    stackTrace: ''
  }));
}

async function writeResults(results, metadata = {}) {
  await fs.mkdir(JSON_DIR, { recursive: true });
  const payload = {
    generatedAt: new Date().toISOString(),
    executionDurationMs: Date.now() - STARTED_AT,
    baseUrl: metadata.baseUrl || process.env.BASE_URL || null,
    executionMode: metadata.executionMode || 'live-pages',
    deploymentStatus: metadata.deploymentStatus || process.env.DEPLOYMENT_STATUS || 'NOT_VERIFIED',
    buildStatus: metadata.buildStatus || process.env.BUILD_STATUS || 'NOT_VERIFIED',
    results
  };
  await fs.writeFile(
    path.join(JSON_DIR, 'execution-results.json'),
    `${JSON.stringify(payload, null, 2)}\n`,
    'utf8'
  );
}

async function runWorker(workerId, workerCases, timeoutMs) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, 'worker.cjs'), {
      workerData: { workerId, cases: workerCases, outputRoot: OUTPUT_ROOT }
    });
    const timer = setTimeout(() => {
      void worker.terminate();
      reject(new Error(`Worker ${workerId} exceeded ${timeoutMs} ms.`));
    }, timeoutMs);
    worker.once('message', (message) => {
      clearTimeout(timer);
      resolve(message);
    });
    worker.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    worker.once('exit', (code) => {
      if (code !== 0) {
        clearTimeout(timer);
        reject(new Error(`Worker ${workerId} exited with code ${code}.`));
      }
    });
  });
}

async function main() {
  await fs.mkdir(OUTPUT_ROOT, { recursive: true });
  await fs.mkdir(path.join(OUTPUT_ROOT, 'Screenshots'), { recursive: true });
  await fs.mkdir(path.join(OUTPUT_ROOT, 'Logs'), { recursive: true });
  await fs.mkdir(JSON_DIR, { recursive: true });

  const blockedIndex = process.argv.indexOf('--blocked');
  if (blockedIndex !== -1) {
    const reason = process.argv[blockedIndex + 1] || 'Live deployment verification did not pass.';
    await writeResults(blockedResults(reason), {
      executionMode: 'blocked-before-browser',
      deploymentStatus: 'FAIL'
    });
    console.log(`Recorded ${cases.length} BLOCKED cases: ${reason}`);
    return;
  }

  const baseUrl = getBaseUrl();
  const workerCount = Math.max(
    1,
    Math.min(Number(process.env.E2E_WORKERS || 2), cases.length)
  );
  const buckets = Array.from({ length: workerCount }, () => []);
  cases.forEach((testCase, index) => buckets[index % workerCount].push(testCase));

  const messages = await Promise.all(
    buckets.map((bucket, index) =>
      runWorker(index + 1, bucket, Number(process.env.E2E_WORKER_TIMEOUT_MS || 15 * 60 * 1000))
    )
  );

  const results = messages.flatMap((message) => {
    if (!message.bootstrapError) return message.results;
    return message.cases.map((testCase) => ({
      ...testCase,
      actual: `Browser worker could not start: ${message.bootstrapError}`,
      status: 'BLOCKED',
      durationMs: 0,
      failureReason: message.bootstrapError,
      screenshot: '',
      browserLogs: [],
      stackTrace: message.bootstrapError
    }));
  }).sort((left, right) => left.id.localeCompare(right.id));

  await writeResults(results, {
    baseUrl,
    executionDurationMs: Date.now() - STARTED_AT,
    deploymentStatus: process.env.DEPLOYMENT_STATUS || 'PASS',
    buildStatus: process.env.BUILD_STATUS || 'PASS'
  });
  console.log(`Recorded ${results.length} live GitHub Pages test results with ${workerCount} browser workers.`);
}

if (process.argv.includes('--list-cases')) {
  process.stdout.write(`${JSON.stringify(cases, null, 2)}\n`);
} else {
  main().catch((error) => {
    console.error(error.stack || error);
    process.exitCode = 1;
  });
}
