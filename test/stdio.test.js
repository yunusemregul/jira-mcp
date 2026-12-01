import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { readEnvironmentSite } from '../env-site.js';

const cli = fileURLToPath(new URL('../bin/jira-mcp.mjs', import.meta.url));
const TOKEN = 'dummy-token-value';
const settings = {
  JIRA_MCP_SITE_URL: 'https://example.atlassian.net/',
  JIRA_MCP_EMAIL: 'user@example.com',
  JIRA_MCP_API_TOKEN: TOKEN,
};

async function runSession(t, env, calls) {
  const dataDir = await mkdtemp(join(tmpdir(), 'jira-mcp-stdio-'));
  t.after(() => rm(dataDir, { recursive: true, force: true }));
  await writeFile(join(dataDir, 'sites.json'), JSON.stringify([
    { id: 'saved', name: 'Saved account', siteUrl: 'https://saved.example', username: 'a@b', token: 'saved-token' },
  ]));
  const base = { ...process.env };
  for (const name of Object.keys(settings)) delete base[name];
  const child = spawn(process.execPath, [cli, '--stdio'], {
    env: { ...base, JIRA_MCP_DATA_DIR: dataDir, PORT: 'invalid', ...env },
  });
  t.after(() => child.kill());
  const exited = once(child, 'exit');
  let stdout = '';
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk; });
  const replies = new Map();
  const waiting = new Map();
  child.stdout.on('data', chunk => {
    stdout += chunk;
    for (const line of stdout.split('\n').slice(0, -1)) {
      const message = JSON.parse(line);
      replies.set(message.id, message);
      waiting.get(message.id)?.(message);
    }
  });
  const send = message => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  const request = (id, method, params) => new Promise(resolve => {
    waiting.set(id, resolve);
    send({ id, method, params });
  });

  const init = await request(1, 'initialize', {
    protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' },
  });
  assert.equal(init.result.serverInfo.name, 'jira-mcp');
  send({ method: 'notifications/initialized' });
  const list = await request(2, 'tools/list', {});
  const results = [];
  for (const [i, call] of calls.entries()) results.push((await request(i + 3, 'tools/call', call)).result);

  child.stdin.end();
  const [code] = await exited;
  assert.equal(code, 0);
  for (const line of stdout.trim().split('\n')) assert.equal(JSON.parse(line).jsonrpc, '2.0');
  assert.deepEqual(await readdir(dataDir), ['sites.json']);
  assert.equal(existsSync(join(dataDir, 'drafts')), false);
  return { tools: list.result.tools, results, stdout, stderr };
}

test('stdio uses only the environment site and exits when stdin closes', { timeout: 20_000 }, async t => {
  const { id } = readEnvironmentSite({ ...settings });
  const session = await runSession(t, { ...settings, JIRA_MCP_ALLOW_EDIT_COMMENTS: 'true', JIRA_MCP_ALLOW_FILTERS: 'false' }, [
    { name: 'list_sites', arguments: {} },
    { name: 'get_projects', arguments: { siteId: 'saved' } },
    { name: 'update_comment', arguments: { siteId: id, key: 'A-1', commentId: '1', file: 'missing.json' } },
    { name: 'upload_attachment', arguments: { siteId: id, key: 'A-1', filePaths: ['missing.txt'] } },
    { name: 'create_filter', arguments: { siteId: id, name: 'x', jql: 'project = A' } },
  ]);
  assert.equal(session.tools.length, 24);
  assert.ok(session.tools.every(tool => typeof tool.annotations?.readOnlyHint === 'boolean'));
  const [sites, saved, draft, upload, filter] = session.results.map(result => result.content[0].text);
  assert.ok(sites.includes(id));
  assert.match(sites, /https:\/\/example\.atlassian\.net/);
  assert.doesNotMatch(sites, /Saved account/);
  assert.match(saved, /Site "saved" not found/);
  assert.match(filter, /Disabled permission: Create Filters/);
  assert.match(draft, /Draft file not found/);
  assert.ok(upload.includes(join(tmpdir(), 'jira-mcp-attachments', 'missing.txt')));
  assert.equal(session.stderr, '');
  assert.equal(`${session.stdout}${session.stderr}`.includes(TOKEN), false);
});

test('stdio reports missing settings without falling back to saved sites', { timeout: 20_000 }, async t => {
  const session = await runSession(t, { JIRA_MCP_API_TOKEN: TOKEN }, [
    { name: 'list_sites', arguments: {} },
    { name: 'get_projects', arguments: { siteId: 'saved' } },
  ]);
  for (const result of session.results) {
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /Missing: Jira site URL .*Atlassian account email/);
  }
  assert.match(session.stderr, /not configured/);
  assert.equal(`${session.stdout}${session.stderr}`.includes(TOKEN), false);
});

test('environment settings are validated and the token is removed from the environment', () => {
  const env = { ...settings };
  const site = readEnvironmentSite(env);
  assert.equal(site.token, TOKEN);
  assert.equal(site.siteUrl, 'https://example.atlassian.net');
  assert.equal('JIRA_MCP_API_TOKEN' in env, false);
  assert.equal(readEnvironmentSite({ ...settings }).id, site.id);
  assert.notEqual(readEnvironmentSite({ ...settings, JIRA_MCP_SITE_URL: 'https://other.atlassian.net' }).id, site.id);

  assert.deepEqual(readEnvironmentSite({
    ...settings, JIRA_MCP_ALLOW_READ: 'false', JIRA_MCP_ALLOW_FILTERS: '${user_config.allow_filters}',
  }).permissions, { read: false });

  const invalid = (overrides, pattern) => assert.throws(() => readEnvironmentSite({ ...settings, ...overrides }), pattern);
  invalid({ JIRA_MCP_SITE_URL: 'example.atlassian.net' }, /not a valid URL/);
  invalid({ JIRA_MCP_SITE_URL: 'http://example.atlassian.net' }, /must use HTTPS/);
  invalid({ JIRA_MCP_SITE_URL: 'https://u:p@example.atlassian.net' }, /must not contain credentials/);
  invalid({ JIRA_MCP_ALLOW_READ: 'no' }, /JIRA_MCP_ALLOW_READ must be true or false/);
  invalid({ JIRA_MCP_EMAIL: 'invalid' }, /valid Atlassian account email/);
  invalid({ JIRA_MCP_API_TOKEN: '${user_config.api_token}' }, /Missing: Atlassian API token/);
});
