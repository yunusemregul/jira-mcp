import { z } from 'zod';
import { adfToText, deleteComment, getComment } from '../jira.js';
import { getSite, text, error, mcpLogStart, mcpLog } from './context.js';

const TOOL = 'delete_comment';

export const tool = {
  name: TOOL,
  category: 'write',
  requires: ['read', 'deleteComments'],
  annotations: { destructiveHint: true },
  description: 'Permanently delete a comment from a Jira issue. This cannot be undone. Call it without confirmed first: nothing is deleted and the comment is returned. Show that comment to the user, and call again with confirmed: true only after they explicitly agree to delete it. Use get_comments to find the commentId. Call list_sites first to get siteId.',
  inputSchema: {
    siteId: z.string().describe('Site ID from list_sites'),
    key: z.string().describe('Issue key, e.g. SCC-6087'),
    commentId: z.string().describe('Comment ID (from get_comments)'),
    confirmed: z.boolean().optional().describe('Set to true only after the user has seen this comment and explicitly agreed to delete it'),
  },
  handler: async ({ siteId, key, commentId, confirmed = false }) => {
    const site = await getSite(siteId);
    if (!site) return error(`Site "${siteId}" not found. Call list_sites to get valid IDs.`);

    const runId = mcpLogStart({ tool: TOOL, siteName: site.name, preview: `${key}#${commentId}${confirmed ? '' : ' (preview)'}` });
    try {
      if (!confirmed) {
        const comment = await getComment(site, key, commentId);
        const out = [
          `NOT deleted yet. Comment ${commentId} on ${key}, by ${comment.author?.displayName ?? 'Unknown'} (${comment.created?.slice(0, 10) ?? 'unknown date'}):`,
          '',
          adfToText(comment.body).trim() || '(no text)',
          '',
          'Deleting it cannot be undone. Show it to the user, and call delete_comment again with confirmed: true only if they agree.',
        ].join('\n');
        mcpLog({ tool: TOOL, siteName: site.name, preview: `${key}#${commentId}: waiting for confirmation`, detail: out, runId });
        return text(out);
      }

      await deleteComment(site, key, commentId);
      const out = `Comment ${commentId} deleted from ${key}`;
      mcpLog({ tool: TOOL, siteName: site.name, preview: out, runId });
      return text(out);
    } catch (e) {
      mcpLog({ tool: TOOL, siteName: site.name, preview: `Error: ${e.message}`, isError: true, runId });
      return error(e.message);
    }
  },
};
