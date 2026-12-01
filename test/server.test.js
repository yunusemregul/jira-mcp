import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { PERMISSIONS } from '../permissions.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

test('server is loopback-only, redacts secrets, supports OAuth discovery and serves MCP', async t => {
  const dataDir = await mkdtemp(join(tmpdir(), 'jira-mcp-server-'));
  process.env.JIRA_MCP_DATA_DIR = dataDir;
  const { startServer } = await import(`../server.js?server-test=${Date.now()}`);
  const server = startServer({ host: '127.0.0.1', port: 0, logStartup: false });
  await once(server, 'listening');
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await rm(dataDir, { recursive: true, force: true });
  });

  const address = server.address();
  assert.equal(address.address, '127.0.0.1');
  const base = `http://127.0.0.1:${address.port}`;

  const createResponse = await fetch(`${base}/api/sites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Test Jira',
      siteUrl: 'https://example.atlassian.net',
      username: 'user@example.com',
      token: 'super-secret',
    }),
  });
  assert.equal(createResponse.status, 201);
  const created = await createResponse.json();
  assert.equal(created.hasToken, true);
  assert.equal('token' in created, false);

  const sites = await fetch(`${base}/api/sites`).then(response => response.json());
  assert.equal(sites[0].hasToken, true);
  assert.equal('token' in sites[0], false);

  const discovery = await fetch(`${base}/.well-known/oauth-authorization-server`).then(response => response.json());
  assert.match(discovery.authorization_endpoint, /\/authorize$/);
  const token = await fetch(`${base}/token`, { method: 'POST' }).then(response => response.json());
  assert.equal(token.access_token, 'mock-access-token');

  const client = new Client({ name: 'test-client', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));
  const tools = await client.listTools();
  assert.equal(tools.tools.length, 24);
  assert.ok(tools.tools.some(tool => tool.name === 'search_issues'));
  assert.ok(tools.tools.some(tool => tool.name === 'pull_comment'));
  assert.ok(tools.tools.some(tool => tool.name === 'download_attachment'));
  assert.ok(tools.tools.some(tool => tool.name === 'attachment_to_markdown'));
  assert.ok(tools.tools.some(tool => tool.name === 'upload_attachment'));
  const hints = Object.fromEntries(tools.tools.map(tool => [tool.name, tool.annotations]));
  const readOnly = tools.tools.filter(tool => tool.annotations.readOnlyHint).map(tool => tool.name).sort();
  assert.deepEqual(readOnly, [
    'attachment_to_markdown', 'get_attachments', 'get_comments', 'get_custom_fields', 'get_dashboard_gadgets', 'get_issue', 'get_projects',
    'get_transitions', 'list_sites', 'read_attachment', 'search_issues',
  ]);
  const destructive = tools.tools.filter(tool => tool.annotations.destructiveHint).map(tool => tool.name).sort();
  assert.deepEqual(destructive, [
    'delete_comment', 'download_attachment', 'pull_comment', 'transition_issue', 'update_comment', 'update_issue',
  ]);
  assert.deepEqual(hints.create_filter, {
    readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true,
  });
  assert.deepEqual(created.permissions, Object.fromEntries(PERMISSIONS.map(p => [p.key, p.default])));
  const call = async (name, args) => {
    const result = await client.callTool({ name, arguments: { siteId: created.id, ...args } });
    return result.content[0].text;
  };
  const update = permissions => fetch(`${base}/api/sites/${created.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test Jira', siteUrl: 'https://example.atlassian.net', username: 'user@example.com', permissions }),
  });
  assert.match(await call('update_comment', { key: 'A-1', commentId: '1', body: 'x' }), /Disabled permission: Edit Comments/);
  assert.match(await call('delete_comment', { key: 'A-1', commentId: '1', confirmed: true }), /Disabled permission: Delete Comments/);
  const draft = join(dataDir, 'draft.json');
  await writeFile(draft, JSON.stringify({ version: 1, type: 'doc', content: [] }));
  await writeFile(`${draft}.meta.json`, JSON.stringify({ siteId: created.id, key: 'A-1', commentId: '1' }));
  const fromDraft = await client.callTool({ name: 'update_comment', arguments: { file: draft } });
  assert.match(fromDraft.content[0].text, /Disabled permission: Edit Comments/);

  const readOnlyAccess = Object.fromEntries(PERMISSIONS.map(p => [p.key, p.key === 'read']));
  assert.equal((await update(readOnlyAccess)).status, 200);
  for (const [name, args, label] of [
    ['create_issue', { projectKey: 'A', summary: 'x', customFields: { Team: 'x' } }, 'Create Issues, Custom Fields'],
    ['update_issue', { key: 'A-1', summary: 'x' }, 'Update Issues'],
    ['update_issue', { key: 'A-1', customFields: { Team: 'x' } }, 'Custom Fields'],
    ['add_comment', { key: 'A-1', body: 'x' }, 'Add Comments'],
    ['transition_issue', { key: 'A-1', transitionId: '1', comment: 'x' }, 'Add Comments, Change Status'],
    ['upload_attachment', { key: 'A-1', filePaths: ['x'] }, 'Upload Attachments'],
    ['create_filter', { name: 'x', jql: 'project = A' }, 'Create Filters'],
    ['create_dashboard', { name: 'x' }, 'Create Dashboards'],
    ['add_dashboard_gadget', { dashboardId: '1', uri: 'x' }, 'Create Dashboards'],
  ]) {
    assert.ok((await call(name, args)).includes(`Disabled permission: ${label}.`), name);
  }
  const partial = await update({ read: false }).then(response => response.json());
  assert.equal(partial.permissions.read, false);
  assert.equal(partial.permissions.createIssues, false);
  assert.match(await call('get_issue', { key: 'A-1' }), /Disabled permission: Read/);
  assert.equal((await update({ filters: 'true' })).status, 400);
  assert.equal((await update({ unknown: true })).status, 400);
  await client.close();
});

test('site API rejects insecure URLs and invalid email addresses', async t => {
  const dataDir = await mkdtemp(join(tmpdir(), 'jira-mcp-validation-'));
  process.env.JIRA_MCP_DATA_DIR = dataDir;
  const { startServer } = await import(`../server.js?validation-test=${Date.now()}`);
  const server = startServer({ host: '127.0.0.1', port: 0, logStartup: false });
  await once(server, 'listening');
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await rm(dataDir, { recursive: true, force: true });
  });
  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/api/sites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Bad', siteUrl: 'http://example.test', username: 'invalid', token: 'secret' }),
  });
  assert.equal(response.status, 400);
});
