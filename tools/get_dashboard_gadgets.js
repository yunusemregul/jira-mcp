import { z } from 'zod';
import { listAvailableGadgets } from '../jira.js';
import { getSite, text, error, mcpLogStart, mcpLog } from './context.js';

const TOOL = 'get_dashboard_gadgets';

export const tool = {
  name: TOOL,
  category: 'read',
  requires: ['read'],
  description: 'List the gadget types that can be added to Jira dashboards, with the moduleKey or uri that add_dashboard_gadget needs. Call list_sites first.',
  inputSchema: {
    siteId: z.string().describe('Site ID from list_sites'),
    query: z.string().optional().describe('Filter by gadget title'),
  },
  handler: async ({ siteId, query = '' }) => {
    const site = await getSite(siteId);
    if (!site) return error(`Site "${siteId}" not found. Call list_sites to get valid IDs.`);

    const runId = mcpLogStart({ tool: TOOL, siteName: site.name, preview: query || 'all gadgets' });
    try {
      const { gadgets = [] } = await listAvailableGadgets(site);
      const matches = gadgets.filter(g => g.title.toLowerCase().includes(query.trim().toLowerCase()));
      const lines = [`Available gadgets (${matches.length}):`];
      for (const gadget of matches) {
        lines.push(`  ${gadget.title}`, `    ${gadget.moduleKey ? `moduleKey: ${gadget.moduleKey}` : `uri: ${gadget.uri}`}`);
      }
      const out = lines.join('\n');
      mcpLog({ tool: TOOL, siteName: site.name, preview: `${matches.length} gadget(s)`, detail: out, runId });
      return text(out);
    } catch (e) {
      mcpLog({ tool: TOOL, siteName: site.name, preview: `Error: ${e.message}`, isError: true, runId });
      return error(e.message);
    }
  },
};
