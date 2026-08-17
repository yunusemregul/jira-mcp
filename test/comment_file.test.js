import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const dataDir = mkdtempSync(join(tmpdir(), 'jira-mcp-commentfile-'));
process.env.JIRA_MCP_DATA_DIR = dataDir;

const { createSite } = await import('../storage.js');
const { tool: pullComment } = await import('../tools/pull_comment.js');
const { tool: updateComment } = await import('../tools/update_comment.js');
const { readDraft } = await import('../drafts.js');

process.on('exit', () => rmSync(dataDir, { recursive: true, force: true }));

const site = await createSite({
  name: 'Test',
  siteUrl: 'https://example.atlassian.net',
  username: 'user@example.com',
  token: 'secret',
});

function doc(text) {
  return { version: 1, type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] };
}

function pathFromOutput(result) {
  return result.content[0].text.split('\n')[1];
}

function mockFetch(t, handler) {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async (url, options) => {
    const body = await handler(String(url), options);
    return { ok: true, status: 200, statusText: 'OK', json: async () => body };
  };
}

test('pull writes the comment to a file, update pushes the edited file back', async t => {
  const requests = [];
  mockFetch(t, (url, options) => {
    requests.push({ url, method: options?.method ?? 'GET', body: options?.body });
    if (options?.method === 'PUT') return { id: '42', updated: 'T2' };
    return { id: '42', updated: 'T1', body: doc('original'), author: { displayName: 'Someone' } };
  });

  const pulled = await pullComment.handler({ siteId: site.id, key: 'SCC-1', commentId: '42' });
  assert.ok(!pulled.isError, JSON.stringify(pulled));
  const file = pathFromOutput(pulled);

  const before = await readDraft(file);
  assert.equal(before.adf.content[0].content[0].text, 'original');
  assert.equal(before.meta.updated, 'T1');

  const edited = doc('edited');
  const { saveDraft } = await import('../drafts.js');
  await saveDraft({ path: file, adf: edited, meta: before.meta });

  const pushed = await updateComment.handler({ file });
  assert.ok(!pushed.isError, JSON.stringify(pushed));
  assert.match(pushed.content[0].text, /Comment 42 on SCC-1 updated/);

  const put = requests.find(r => r.method === 'PUT');
  assert.ok(put, 'a PUT must have been issued');
  assert.equal(JSON.parse(put.body).body.content[0].content[0].text, 'edited');

  const after = await readDraft(file);
  assert.equal(after.meta.updated, 'T2', 'meta must advance so the next push is not seen as stale');
});

test('update refuses to push when the comment changed on Jira since it was pulled', async t => {
  mockFetch(t, (url, options) => {
    if (options?.method === 'PUT') return { id: '43', updated: 'T9' };
    return { id: '43', updated: 'T1', body: doc('original') };
  });

  const pulled = await pullComment.handler({ siteId: site.id, key: 'SCC-2', commentId: '43' });
  const file = pathFromOutput(pulled);

  let putIssued = false;
  mockFetch(t, (url, options) => {
    if (options?.method === 'PUT') { putIssued = true; return { id: '43', updated: 'T9' }; }
    return { id: '43', updated: 'T5', body: doc('someone else edited') };
  });

  const blocked = await updateComment.handler({ file });
  assert.ok(blocked.isError, 'stale push must be rejected');
  assert.match(blocked.content[0].text, /changed on Jira since it was pulled/);
  assert.equal(putIssued, false, 'nothing may be written when the check fails');

  const forced = await updateComment.handler({ file, force: true });
  assert.ok(!forced.isError, JSON.stringify(forced));
  assert.equal(putIssued, true);
});

test('update reports a missing file instead of silently doing nothing', async () => {
  const result = await updateComment.handler({ file: 'does-not-exist.json' });
  assert.ok(result.isError);
  assert.match(result.content[0].text, /not found/);
});
