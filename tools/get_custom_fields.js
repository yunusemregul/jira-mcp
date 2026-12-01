import { z } from 'zod';
import { getCreateCustomFields, getEditCustomFields } from '../jira.js';
import { getSite, text, error, mcpLogStart, mcpLog } from './context.js';

const TOOL = 'get_custom_fields';
const MAX_OPTIONS = 50;

function optionLabel(option) {
  const label = option.value ?? option.name ?? option.displayName ?? option.id ?? String(option);
  return option.children?.length ? `${label} > (${option.children.map(optionLabel).join(' | ')})` : label;
}

export const tool = {
  name: TOOL,
  category: 'read',
  requires: ['read'],
  description: 'List the custom fields that can be set, with their IDs, types, whether they are required, and allowed values. Pass key to update an existing issue, or projectKey and issueType to create one. Call this before passing customFields to update_issue or create_issue. Call list_sites first.',
  inputSchema: {
    siteId: z.string().describe('Site ID from list_sites'),
    key: z.string().optional().describe('Issue key for an existing issue, e.g. SCC-6087'),
    projectKey: z.string().optional().describe('Project key for a new issue, e.g. SCC'),
    issueType: z.string().optional().describe('Issue type name or ID for a new issue (default: Task)'),
  },
  handler: async ({ siteId, key, projectKey, issueType = 'Task' }) => {
    if (Boolean(key) === Boolean(projectKey)) return error('Provide either key (existing issue) or projectKey (new issue).');

    const site = await getSite(siteId);
    if (!site) return error(`Site "${siteId}" not found. Call list_sites to get valid IDs.`);

    const target = key ?? `${projectKey} ${issueType}`;
    const runId = mcpLogStart({ tool: TOOL, siteName: site.name, preview: target });
    try {
      const fields = key
        ? await getEditCustomFields(site, key)
        : await getCreateCustomFields(site, projectKey, issueType);
      const lines = [`Custom fields for ${target} (${fields.length}):`];
      for (const field of fields) {
        const type = field.schema?.items ? `${field.schema.type} of ${field.schema.items}` : field.schema?.type;
        lines.push(`  ${field.id}  ${field.name} [${type ?? 'unknown'}]${field.required ? ' (required)' : ''}`);
        const options = field.allowedValues ?? [];
        if (options.length) {
          const more = options.length > MAX_OPTIONS ? ` | ... ${options.length - MAX_OPTIONS} more` : '';
          lines.push(`    Allowed: ${options.slice(0, MAX_OPTIONS).map(optionLabel).join(' | ')}${more}`);
        }
      }
      const out = lines.join('\n');
      mcpLog({ tool: TOOL, siteName: site.name, preview: `${fields.length} field(s)`, detail: out, runId });
      return text(out);
    } catch (e) {
      mcpLog({ tool: TOOL, siteName: site.name, preview: `Error: ${e.message}`, isError: true, runId });
      return error(e.message);
    }
  },
};
