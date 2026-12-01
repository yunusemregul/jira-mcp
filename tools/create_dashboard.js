import { z } from 'zod';
import { createDashboard } from '../jira.js';
import { getSite, text, error, mcpLogStart, mcpLog } from './context.js';

const TOOL = 'create_dashboard';

export const tool = {
  name: TOOL,
  category: 'write',
  requires: ['dashboards'],
  description: 'Create an empty Jira dashboard. It is private unless shareWithLoggedInUsers is true; set that only when the user explicitly asks to share it. Use add_dashboard_gadget to add gadgets. Call list_sites first to get siteId.',
  inputSchema: {
    siteId: z.string().describe('Site ID from list_sites'),
    name: z.string().trim().min(1).describe('Dashboard name'),
    description: z.string().optional().describe('Dashboard description'),
    shareWithLoggedInUsers: z.boolean().optional().describe('Let every logged-in user of the Jira site view the dashboard (default: false, private)'),
  },
  handler: async ({ siteId, name, description, shareWithLoggedInUsers = false }) => {
    const site = await getSite(siteId);
    if (!site) return error(`Site "${siteId}" not found. Call list_sites to get valid IDs.`);

    const runId = mcpLogStart({ tool: TOOL, siteName: site.name, preview: name });
    try {
      const dashboard = await createDashboard(site, {
        name,
        description,
        sharePermissions: shareWithLoggedInUsers ? [{ type: 'authenticated' }] : [],
        editPermissions: [],
      });
      const shares = dashboard.sharePermissions;
      const sharing = !Array.isArray(shares) ? 'unknown'
        : shares.length ? `shared (${shares.map(s => s.type).join(', ')})`
          : 'private';
      const out = [
        `Created dashboard: ${dashboard.name} (id: ${dashboard.id})`,
        `Sharing: ${sharing}`,
        `URL: ${site.siteUrl}/jira/dashboards/${dashboard.id}`,
      ].join('\n');
      mcpLog({ tool: TOOL, siteName: site.name, preview: `Created dashboard ${dashboard.id}`, detail: out, runId });
      return text(out);
    } catch (e) {
      mcpLog({ tool: TOOL, siteName: site.name, preview: `Error: ${e.message}`, isError: true, runId });
      return error(e.message);
    }
  },
};
