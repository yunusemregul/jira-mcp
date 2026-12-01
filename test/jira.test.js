import assert from 'node:assert/strict';
import test from 'node:test';
import { collectMediaIds, createFilter, normalizeSiteUrl, safeBasename, searchIssues, textToAdf } from '../jira.js';

const site = {
  siteUrl: 'https://example.atlassian.net',
  username: 'user@example.com',
  token: 'test-token',
};

test('searchIssues uses enhanced JQL search and token pagination', async t => {
  const originalFetch = globalThis.fetch;
  let request;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return Response.json({ issues: [], isLast: true });
  };

  await searchIssues(site, 'project = TEST', { maxResults: 200, nextPageToken: 'next-1' });

  assert.equal(request.url, 'https://example.atlassian.net/rest/api/3/search/jql');
  assert.equal(request.options.method, 'POST');
  assert.deepEqual(JSON.parse(request.options.body), {
    jql: 'project = TEST',
    maxResults: 50,
    fields: ['summary', 'status', 'assignee', 'priority', 'issuetype', 'updated', 'fixVersions'],
    nextPageToken: 'next-1',
  });
  assert.match(request.options.headers.Authorization, /^Basic /);
});

test('createFilter posts the filter and reports field errors from Jira', async t => {
  const originalFetch = globalThis.fetch;
  let request;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return Response.json({ id: '10100' });
  };

  const filter = { name: 'Recent bugs', jql: 'project = TEST AND issuetype = Bug AND created >= -30d' };
  assert.equal((await createFilter(site, filter)).id, '10100');
  assert.equal(request.url, 'https://example.atlassian.net/rest/api/3/filter');
  assert.equal(request.options.method, 'POST');
  assert.deepEqual(JSON.parse(request.options.body), filter);

  globalThis.fetch = async () => Response.json(
    { errorMessages: [], errors: { filterName: 'Filter with same name already exists.' } },
    { status: 400 },
  );
  await assert.rejects(createFilter(site, filter), /filterName: Filter with same name already exists/);
});

test('normalizeSiteUrl accepts HTTPS and strips query and fragment', () => {
  assert.equal(normalizeSiteUrl('https://example.atlassian.net/path/?x=1#hash'), 'https://example.atlassian.net/path');
});

test('normalizeSiteUrl rejects insecure or credential-bearing URLs', () => {
  assert.throws(() => normalizeSiteUrl('http://example.atlassian.net'), /HTTPS/);
  assert.throws(() => normalizeSiteUrl('https://user:pass@example.atlassian.net'), /credentials/);
});

test('ADF helpers preserve text and collect media IDs', () => {
  assert.deepEqual(textToAdf('First\n\nSecond'), {
    type: 'doc',
    version: 1,
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'First' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'Second' }] },
    ],
  });
  const ids = collectMediaIds({ type: 'doc', content: [{ type: 'media', attrs: { id: 'media-1' } }] });
  assert.deepEqual([...ids], ['media-1']);
});

test('attachment filenames are safe on Windows and unchanged elsewhere', () => {
  assert.equal(safeBasename('Shot 10:30?.png', 'x', 'win32'), 'Shot 10_30_.png');
  assert.equal(safeBasename('CON.txt', 'x', 'win32'), '_CON.txt');
  assert.equal(safeBasename('report. ', 'x', 'win32'), 'report');
  assert.equal(safeBasename('..\\..\\a.txt', 'x', 'win32'), 'a.txt');
  assert.equal(safeBasename('Shot 10:30?.png', 'x', 'darwin'), 'Shot 10:30?.png');
});
