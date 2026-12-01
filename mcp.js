import { createRequire } from 'module';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerAllTools } from './tools/index.js';

export const { version } = createRequire(import.meta.url)('./package.json');

export function createMcpInstance(getClientLabel) {
  const mcp = new McpServer({ name: 'jira-mcp', version }, { timeout: 60000 });
  registerAllTools(mcp, getClientLabel);
  return mcp;
}
