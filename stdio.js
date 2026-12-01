import { tmpdir } from 'os';
import { join } from 'path';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { readEnvironmentSite } from './env-site.js';
import { createMcpInstance } from './mcp.js';
import { useFixedSite } from './storage.js';

export async function startStdio() {
  for (const method of ['log', 'info', 'debug']) console[method] = console.error;
  process.env.JIRA_MCP_FILES_DIR ||= join(tmpdir(), 'jira-mcp-attachments');

  try {
    const site = readEnvironmentSite();
    useFixedSite(() => site);
  } catch (e) {
    console.error(`[jira-mcp] ${e.message}`);
    useFixedSite(() => { throw new Error(e.message); });
  }

  const exit = () => process.exit(0);
  process.stdin.once('end', exit);
  process.stdin.once('close', exit);
  process.stdout.on('error', exit);

  await createMcpInstance().connect(new StdioServerTransport());
}
