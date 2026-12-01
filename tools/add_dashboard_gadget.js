import { z } from 'zod';
import { addDashboardGadget } from '../jira.js';
import { getSite, text, error, mcpLogStart, mcpLog } from './context.js';

const TOOL = 'add_dashboard_gadget';

export const tool = {
  name: TOOL,
  category: 'write',
  requires: ['dashboards'],
  description: 'Add a gadget to a Jira dashboard the user can edit. Pass either moduleKey or uri from get_dashboard_gadgets. This does not configure the gadget (for example, which filter it shows); tell the user to do that in Jira. Call list_sites first.',
  inputSchema: {
    siteId: z.string().describe('Site ID from list_sites'),
    dashboardId: z.string().describe('Dashboard ID, e.g. from create_dashboard'),
    moduleKey: z.string().optional().describe('Gadget moduleKey from get_dashboard_gadgets. Omit if using uri.'),
    uri: z.string().optional().describe('Gadget uri from get_dashboard_gadgets. Omit if using moduleKey.'),
    title: z.string().optional().describe('Title to show on the gadget'),
    color: z.enum(['blue', 'red', 'yellow', 'green', 'cyan', 'purple', 'gray', 'white']).optional().describe('Gadget color'),
    position: z.object({
      column: z.number().int().min(0).describe('Column, starting at 0'),
      row: z.number().int().min(0).describe('Row, starting at 0'),
    }).optional().describe('Where to place the gadget. Gadgets already there move down.'),
  },
  handler: async ({ siteId, dashboardId, moduleKey, uri, title, color, position }) => {
    if (Boolean(moduleKey) === Boolean(uri)) return error('Provide either moduleKey or uri from get_dashboard_gadgets.');

    const site = await getSite(siteId);
    if (!site) return error(`Site "${siteId}" not found. Call list_sites to get valid IDs.`);

    const runId = mcpLogStart({ tool: TOOL, siteName: site.name, preview: `dashboard ${dashboardId}: ${title ?? moduleKey ?? uri}` });
    try {
      const gadget = await addDashboardGadget(site, dashboardId, { moduleKey, uri, title, color, position });
      const out = [
        `Added gadget: ${gadget.title} (id: ${gadget.id}) to dashboard ${dashboardId}`,
        'It is not configured yet. Open the dashboard in Jira to choose its filter and other settings.',
        `URL: ${site.siteUrl}/jira/dashboards/${dashboardId}`,
      ].join('\n');
      mcpLog({ tool: TOOL, siteName: site.name, preview: `Added gadget ${gadget.id} to dashboard ${dashboardId}`, detail: out, runId });
      return text(out);
    } catch (e) {
      mcpLog({ tool: TOOL, siteName: site.name, preview: `Error: ${e.message}`, isError: true, runId });
      return error(e.message);
    }
  },
};
