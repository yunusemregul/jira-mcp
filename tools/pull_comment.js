import { z } from 'zod';
import { getComment } from '../jira.js';
import { assertDraftWritable, draftPathFor, saveDraft } from '../drafts.js';
import { resolvePermissions } from '../permissions.js';
import { getSite, text, error, mcpLogStart, mcpLog } from './context.js';

const TOOL = 'pull_comment';

export const tool = {
  name: TOOL,
  category: 'read',
  requires: ['read'],
  annotations: { readOnlyHint: false, destructiveHint: true },
  description:
    'Fetch one Jira comment and save its ADF body to a local JSON file, then edit that file and push it back with update_comment({ file }). Use this instead of resending the whole comment on every edit: pull, change only the part you need in the file, push. Pulling again overwrites the file with the current remote content, so always pull right before editing. Call list_sites first to get siteId.',
  inputSchema: {
    siteId: z.string().describe('Site ID from list_sites'),
    key: z.string().describe('Issue key, e.g. SCC-6087'),
    commentId: z.string().describe('Comment ID (from get_comments)'),
    path: z
      .string()
      .optional()
      .describe('Where to write the file. Defaults to a managed path under ~/.jira-mcp/drafts. Relative paths resolve against that directory.'),
  },
  handler: async ({ siteId, key, commentId, path }) => {
    const site = await getSite(siteId);
    if (!site) return error(`Site "${siteId}" not found. Call list_sites to get valid IDs.`);

    const runId = mcpLogStart({ tool: TOOL, siteName: site.name, preview: `${key}#${commentId}` });
    try {
      const comment = await getComment(site, key, commentId);
      const adf = comment.body;
      if (!adf || adf.type !== 'doc') {
        throw new Error('Comment body is not an ADF document; it cannot be pulled to a file.');
      }

      if (path && !resolvePermissions(site).overwriteFiles) assertDraftWritable(path);

      const target = await saveDraft({
        path: path ?? draftPathFor(siteId, key, commentId),
        adf,
        meta: {
          siteId,
          key,
          commentId,
          updated: comment.updated ?? null,
          author: comment.author?.displayName ?? null,
        },
      });

      const out = [
        `Comment ${commentId} on ${key} written to:`,
        target,
        '',
        'Edit that file, then push it back with update_comment({ file: "<path>" }).',
        'siteId, key and commentId are remembered alongside the file, so they can be omitted on push.',
      ].join('\n');
      mcpLog({ tool: TOOL, siteName: site.name, preview: `${key}#${commentId} -> ${target}`, runId });
      return text(out);
    } catch (e) {
      mcpLog({ tool: TOOL, siteName: site.name, preview: `Error: ${e.message}`, isError: true, runId });
      return error(e.message);
    }
  },
};
