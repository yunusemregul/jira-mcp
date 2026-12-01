import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { assertDraftWritable } from '../drafts.js';
import { downloadAttachment } from '../jira.js';
import { PERMISSIONS, resolvePermissions } from '../permissions.js';
import { tools } from '../tools/index.js';

test('only destructive permissions are off by default, including for existing sites', () => {
  const off = Object.entries(resolvePermissions({})).filter(([, allowed]) => !allowed).map(([key]) => key);
  assert.deepEqual(off, ['editComments', 'deleteComments', 'overwriteFiles']);
  assert.equal(resolvePermissions({ permissions: { read: 'true' } }).read, false);
  assert.ok(Object.values(resolvePermissions({ permissions: null })).every(allowed => allowed === false));
});

test('every Jira tool declares known permissions', () => {
  const known = new Set(PERMISSIONS.map(p => p.key));
  for (const tool of tools.filter(t => t.name !== 'list_sites')) {
    const required = typeof tool.requires === 'function' ? tool.requires({}) : tool.requires;
    assert.ok(required?.length && required.every(key => known.has(key)), tool.name);
  }
});

test('existing local files are kept unless overwriting is allowed', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'jira-mcp-overwrite-'));
  const originalFetch = globalThis.fetch;
  t.after(async () => {
    globalThis.fetch = originalFetch;
    await rm(dir, { recursive: true, force: true });
  });
  globalThis.fetch = async () => new Response('new');
  const site = { siteUrl: 'https://example.atlassian.net', username: 'a@b', token: 'x' };
  const destPath = join(dir, 'file.txt');
  await writeFile(destPath, 'old');

  await assert.rejects(downloadAttachment(site, '1', { destPath, overwrite: false }), /already exists/);
  assert.equal(await readFile(destPath, 'utf8'), 'old');
  assert.throws(() => assertDraftWritable(destPath), /not a saved draft/);
  await writeFile(`${destPath}.meta.json`, '{}');
  assert.doesNotThrow(() => assertDraftWritable(destPath));
  await downloadAttachment(site, '1', { destPath, overwrite: true });
  assert.equal(await readFile(destPath, 'utf8'), 'new');
});
