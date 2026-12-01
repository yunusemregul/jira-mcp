import assert from 'node:assert/strict';
import test from 'node:test';
import { textToAdf } from '../jira.js';
import { useFixedSite } from '../storage.js';
import { tool } from '../tools/delete_comment.js';

test('delete_comment shows the comment first and deletes only when confirmed', async t => {
  const originalFetch = globalThis.fetch;
  useFixedSite(() => ({ id: 's', name: 'Test', siteUrl: 'https://example.atlassian.net', username: 'a@b', token: 'x' }));
  t.after(() => { globalThis.fetch = originalFetch; useFixedSite(null); });
  const requests = [];
  globalThis.fetch = async (url, options) => {
    const method = options.method ?? 'GET';
    requests.push(`${method} ${new URL(url).pathname}`);
    if (method === 'DELETE') return new Response(null, { status: 204 });
    return Response.json({ id: '42', author: { displayName: 'Someone' }, created: '2026-12-01T10:00:00', body: textToAdf('Old note') });
  };
  const args = { siteId: 's', key: 'A-1', commentId: '42' };
  const path = '/rest/api/3/issue/A-1/comment/42';

  const preview = await tool.handler(args);
  assert.match(preview.content[0].text, /NOT deleted yet[\s\S]*Someone[\s\S]*Old note/);
  assert.deepEqual(requests, [`GET ${path}`]);

  const deleted = await tool.handler({ ...args, confirmed: true });
  assert.equal(deleted.content[0].text, 'Comment 42 deleted from A-1');
  assert.deepEqual(requests, [`GET ${path}`, `DELETE ${path}`]);
});
