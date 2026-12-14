const repository = process.env.GITHUB_REPOSITORY;
const runId = process.env.GITHUB_RUN_ID;
const token = process.env.GITHUB_TOKEN;

async function main() {
  if (!repository || !runId || !token) {
    throw new Error('GITHUB_REPOSITORY, GITHUB_RUN_ID, and GITHUB_TOKEN are required.');
  }

  const endpoint = `https://api.github.com/repos/${repository}/actions/runs/${runId}/artifacts?per_page=100`;
  for (let attempt = 1; attempt <= 12; attempt += 1) {
    const response = await fetch(endpoint, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
    if (!response.ok) {
      throw new Error(`Could not check Pages artifact availability (GitHub API ${response.status}).`);
    }

    const data = await response.json();
    const artifact = data.artifacts.find((item) => item.name === 'github-pages' && !item.expired);
    if (artifact) {
      console.log(`Pages artifact is available (ID ${artifact.id}, ${artifact.size_in_bytes} bytes).`);
      return;
    }

    console.log(`Pages artifact is not indexed yet (${attempt}/12).`);
    if (attempt < 12) await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  throw new Error('GitHub did not index the github-pages artifact within 60 seconds.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
