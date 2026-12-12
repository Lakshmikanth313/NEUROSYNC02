'use strict';

function getBaseUrl() {
  const raw = process.env.BASE_URL;
  if (!raw) {
    throw new Error('BASE_URL is required. Selenium is restricted to the live GitHub Pages site.');
  }

  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('BASE_URL must be a valid absolute URL.');
  }

  const repository = process.env.GITHUB_REPOSITORY;
  const match = repository && /^([^/]+)\/([^/]+)$/.exec(repository);
  const pathParts = url.pathname.split('/').filter(Boolean);
  const expectedOwner = match ? match[1] : url.hostname.replace(/\.github\.io$/i, '');
  const expectedRepository = match ? match[2] : pathParts.length === 1 ? pathParts[0] : '';
  const expectedHost = `${expectedOwner}.github.io`;
  const expectedPath = `/${expectedRepository}/`;
  const normalizedPath = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;

  if (
    url.protocol !== 'https:' ||
    !/^[a-z0-9-]+\.github\.io$/i.test(url.hostname) ||
    url.hostname.toLowerCase() !== expectedHost.toLowerCase() ||
    normalizedPath.toLowerCase() !== expectedPath.toLowerCase() ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      'BASE_URL must be the HTTPS GitHub Pages URL for GITHUB_REPOSITORY; localhost and preview URLs are forbidden.'
    );
  }

  url.pathname = normalizedPath;
  return url.href;
}

function appUrl(pathOrQuery = '') {
  const base = new URL(getBaseUrl());
  const target = new URL(pathOrQuery || '.', base);
  if (
    target.origin !== base.origin ||
    !target.pathname.toLowerCase().startsWith(base.pathname.toLowerCase())
  ) {
    throw new Error('Selenium navigation must remain inside BASE_URL.');
  }
  return target.href;
}

module.exports = { appUrl, getBaseUrl };
