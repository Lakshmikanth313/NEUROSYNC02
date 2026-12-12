'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve('.');
const historyFile = path.join(root, 'Test Results', 'History', 'executions.jsonl');
const repository = process.env.GITHUB_REPOSITORY;
const runId = process.env.GITHUB_RUN_ID || 'local';
const runAttempt = process.env.GITHUB_RUN_ATTEMPT || '1';

function git(args, options = {}) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options
  }).trim();
}

function main() {
  if (!repository || !fs.existsSync(historyFile)) {
    throw new Error('GitHub repository context and generated history file are required.');
  }

  try {
    git(['fetch', '--no-tags', 'origin', 'e2e-history']);
  } catch {
    console.log('No readable e2e-history branch was found; creating its initial history commit.');
  }
  let parent = '';
  try {
    parent = git(['rev-parse', '--verify', 'refs/remotes/origin/e2e-history']);
  } catch {
    parent = '';
  }

  const blob = git(['hash-object', '-w', historyFile]);
  const indexFile = path.join(os.tmpdir(), `neurosync-history-index-${runId}-${runAttempt}`);
  const env = {
    ...process.env,
    GIT_INDEX_FILE: indexFile,
    GIT_AUTHOR_NAME: 'github-actions[bot]',
    GIT_AUTHOR_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com',
    GIT_COMMITTER_NAME: 'github-actions[bot]',
    GIT_COMMITTER_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com'
  };

  if (parent) {
    git(['read-tree', `${parent}^{tree}`], { env });
  } else {
    git(['read-tree', '--empty'], { env });
  }
  git(['update-index', '--add', '--cacheinfo', `100644,${blob},history/executions.jsonl`], { env });
  const tree = git(['write-tree'], { env });
  const commitArgs = ['commit-tree', tree];
  if (parent) commitArgs.push('-p', parent);
  commitArgs.push('-m', `Update live E2E history for run ${runId}-${runAttempt}`);
  const commit = git(commitArgs, { env });
  git(['push', 'origin', `${commit}:refs/heads/e2e-history`]);
  console.log(`Persisted historical E2E evidence as ${commit}.`);
}

try {
  main();
} catch (error) {
  console.error(error.stderr ? error.stderr.toString() : error.message);
  process.exitCode = 1;
}
