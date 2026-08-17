import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { draftPathFor, draftsDir, metaPathFor, readDraft, saveDraft } from '../drafts.js';

const doc = { version: 1, type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hello' }] }] };

async function withDataDir(t) {
  const dataDir = await mkdtemp(join(tmpdir(), 'jira-mcp-drafts-'));
  const previous = process.env.JIRA_MCP_DATA_DIR;
  process.env.JIRA_MCP_DATA_DIR = dataDir;
  t.after(async () => {
    if (previous == null) delete process.env.JIRA_MCP_DATA_DIR;
    else process.env.JIRA_MCP_DATA_DIR = previous;
    await rm(dataDir, { recursive: true, force: true });
  });
  return dataDir;
}

test('saveDraft writes pretty ADF plus a sidecar, readDraft returns both', async t => {
  const dataDir = await withDataDir(t);

  const path = draftPathFor('site1', 'SCC-1', '99');
  assert.ok(path.startsWith(join(dataDir, 'drafts')));

  const written = await saveDraft({ path, adf: doc, meta: { siteId: 'site1', key: 'SCC-1', commentId: '99', updated: 'T1' } });

  const raw = await readFile(written, 'utf8');
  assert.ok(raw.includes('\n  "type": "doc"'), 'ADF must be pretty-printed so single blocks can be edited');
  assert.equal((await stat(written)).mode & 0o777, 0o600);
  assert.equal((await stat(metaPathFor(written))).mode & 0o777, 0o600);

  const draft = await readDraft(written);
  assert.deepEqual(draft.adf, doc);
  assert.equal(draft.meta.commentId, '99');
  assert.equal(draft.meta.updated, 'T1');
  assert.ok(draft.meta.savedAt);
});

test('readDraft resolves relative paths against the drafts directory', async t => {
  await withDataDir(t);
  await saveDraft({ path: join(draftsDir(), 'rel.json'), adf: doc, meta: {} });

  const draft = await readDraft('rel.json');
  assert.deepEqual(draft.adf, doc);
});

test('readDraft rejects missing files, bad JSON and non-ADF content', async t => {
  await withDataDir(t);

  await assert.rejects(readDraft('nope.json'), /not found/);

  await assert.rejects(
    saveDraft({ path: join(draftsDir(), 'x.json'), adf: { type: 'paragraph' } }),
    /document object/,
  );
  await assert.rejects(
    saveDraft({ path: join(draftsDir(), 'x.json'), adf: { type: 'doc' } }),
    /content array/,
  );
});

test('draftPathFor keeps unsafe input inside the drafts directory', async t => {
  await withDataDir(t);
  const path = draftPathFor('../evil', 'SCC-1/../../etc', '9');
  assert.ok(!path.includes('..'), path);
  assert.ok(path.startsWith(`${draftsDir()}/`), path);
});
