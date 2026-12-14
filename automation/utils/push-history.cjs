const fs = require('node:fs');
const path = require('node:path');

const apiRoot = 'https://api.github.com';
const repository = process.env.GITHUB_REPOSITORY;
const token = process.env.GITHUB_TOKEN;
const historyFile = path.resolve(process.env.TEST_RESULTS_DIR || 'Test Results', 'History', 'executions.jsonl');
const branch = 'e2e-history';

async function request(endpoint, options = {}) {
  const response = await fetch(`${apiRoot}${endpoint}`, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`GitHub API ${response.status} for ${endpoint}: ${body}`);
  return body ? JSON.parse(body) : {};
}

async function createBlob(content) {
  return request(`/repos/${repository}/git/blobs`, {
    method: 'POST',
    body: JSON.stringify({ content, encoding: 'utf-8' }),
  });
}

async function main() {
  if (!repository || !token) throw new Error('GITHUB_REPOSITORY and GITHUB_TOKEN are required to persist history.');
  if (!fs.existsSync(historyFile)) throw new Error(`Historical results are missing: ${historyFile}`);

  const content = fs.readFileSync(historyFile, 'utf8');
  let ref;
  try {
    ref = await request(`/repos/${repository}/git/ref/heads/${branch}`);
  } catch (error) {
    if (!String(error.message).includes('GitHub API 404')) throw error;
  }

  const blob = await createBlob(content);
  let parentSha;
  let baseTree;
  if (ref) {
    parentSha = ref.object.sha;
    const parent = await request(`/repos/${repository}/git/commits/${parentSha}`);
    baseTree = parent.tree.sha;
  }

  const tree = await request(`/repos/${repository}/git/trees`, {
    method: 'POST',
    body: JSON.stringify({
      ...(baseTree ? { base_tree: baseTree } : {}),
      tree: [{ path: 'history/executions.jsonl', mode: '100644', type: 'blob', sha: blob.sha }],
    }),
  });
  const commit = await request(`/repos/${repository}/git/commits`, {
    method: 'POST',
    body: JSON.stringify({
      message: `Record live E2E run ${process.env.GITHUB_RUN_ID || 'unknown'}`,
      tree: tree.sha,
      parents: parentSha ? [parentSha] : [],
    }),
  });

  if (ref) {
    await request(`/repos/${repository}/git/refs/heads/${branch}`, {
      method: 'PATCH',
      body: JSON.stringify({ sha: commit.sha, force: false }),
    });
  } else {
    await request(`/repos/${repository}/git/refs`, {
      method: 'POST',
      body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: commit.sha }),
    });
  }
  console.log(`Stored E2E history on ${branch}.`);
}

main().catch((error) => {
  console.error(`Could not persist E2E history: ${error.message}`);
  process.exitCode = 1;
});
