import { z } from 'zod';
import { createFilter } from '../jira.js';
import { getSite, text, error, mcpLogStart, mcpLog } from './context.js';

const TOOL = 'create_filter';

export const tool = {
  name: TOOL,
  category: 'write',
  requires: ['filters'],
  description: 'Create a saved Jira filter from a JQL query. Filter names must be unique for the user. The filter is shared according to the user\'s default share setting in Jira; the result reports whether it is private or shared. Use get_projects to resolve a project (space) name to its key, and run the JQL with search_issues first to check it. Call list_sites first to get siteId.',
  inputSchema: {
    siteId: z.string().describe('Site ID from list_sites'),
    name: z.string().trim().min(1).describe('Filter name'),
    jql: z.string().trim().min(1).describe('JQL query, e.g. "project = SCC AND issuetype = Bug AND created >= -30d ORDER BY created DESC"'),
    description: z.string().optional().describe('Filter description'),
    favourite: z.boolean().optional().describe('Add the filter to the user\'s favourites (default: false)'),
  },
  handler: async ({ siteId, name, jql, description, favourite }) => {
    const site = await getSite(siteId);
    if (!site) return error(`Site "${siteId}" not found. Call list_sites to get valid IDs.`);

    const runId = mcpLogStart({ tool: TOOL, siteName: site.name, preview: `${name}: ${jql}` });
    try {
      const filter = await createFilter(site, { name, jql, description, favourite });
      const shares = filter.sharePermissions;
      const sharing = !Array.isArray(shares) ? 'unknown'
        : shares.length ? `shared (${shares.map(s => s.type).join(', ')})`
          : 'private';
      const out = [
        `Created filter: ${filter.name} (id: ${filter.id})`,
        `JQL: ${filter.jql}`,
        `Sharing: ${sharing}`,
        `URL: ${site.siteUrl}/issues/?filter=${filter.id}`,
      ].join('\n');
      mcpLog({ tool: TOOL, siteName: site.name, preview: `Created filter ${filter.id}`, detail: out, runId });
      return text(out);
    } catch (e) {
      mcpLog({ tool: TOOL, siteName: site.name, preview: `Error: ${e.message}`, isError: true, runId });
      return error(e.message);
    }
  },
};
