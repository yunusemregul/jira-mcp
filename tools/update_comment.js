import { z } from 'zod';
import { getComment, updateComment, resolveCommentBody } from '../jira.js';
import { readDraft, saveDraft } from '../drafts.js';
import { getSite, text, error, mcpLogStart, mcpLog } from './context.js';

const TOOL = 'update_comment';

export const tool = {
  name: TOOL,
  category: 'write',
  requires: ['editComments'],
  annotations: { destructiveHint: true },
  description:
    'Edit an existing comment on a Jira issue (PUT). Provide `file` (a local ADF JSON file produced by pull_comment - the cheapest way to make small edits to a long comment), or `adf` (a full rich ADF doc), or `body` (plain text). The given content replaces the existing comment. With `file`, siteId/key/commentId are read from the file unless you pass them, and the push is rejected if the comment changed on Jira since it was pulled. Use get_comments to find the commentId. Call list_sites first to get siteId.',
  inputSchema: {
    siteId: z.string().optional().describe('Site ID from list_sites. Optional when `file` carries it.'),
    key: z.string().optional().describe('Issue key, e.g. SCC-6087. Optional when `file` carries it.'),
    commentId: z.string().optional().describe('Comment ID (from get_comments). Optional when `file` carries it.'),
    file: z
      .string()
      .optional()
      .describe('Path to a local ADF JSON file (from pull_comment) whose content becomes the comment. Takes precedence over adf and body.'),
    force: z
      .boolean()
      .optional()
      .describe('With `file`, push even when the comment changed on Jira since it was pulled. Overwrites the newer remote version.'),
    body: z.string().optional().describe('New comment text (plain text) - replaces the existing content. Omit if using file or adf.'),
    adf: z
      .object({
        version: z.number().optional().describe('ADF version (defaults to 1)'),
        type: z.literal('doc').describe("Must be 'doc'"),
        content: z.array(z.any()).describe('Array of ADF block nodes'),
      })
      .passthrough()
      .optional()
      .describe('Rich ADF document object; replaces the comment content. Takes precedence over body.'),
  },
  handler: async ({ siteId, key, commentId, file, force = false, body, adf }) => {
    if (file == null && adf == null && body == null) {
      return error('Provide `file` (from pull_comment), `adf` (ADF doc) or `body` (plain text).');
    }

    let draft = null;
    if (file != null) {
      try {
        draft = await readDraft(file);
      } catch (e) {
        return error(e.message);
      }
      siteId ??= draft.meta.siteId;
      key ??= draft.meta.key;
      commentId ??= draft.meta.commentId;
    }

    if (!siteId) return error('siteId is required (not found in the file either).');
    if (!key) return error('key is required (not found in the file either).');
    if (!commentId) return error('commentId is required (not found in the file either).');

    const site = await getSite(siteId);
    if (!site) return error(`Site "${siteId}" not found. Call list_sites to get valid IDs.`);

    const preview = draft ? `file ${draft.path}` : adf ? 'rich comment' : String(body).slice(0, 60);
    const runId = mcpLogStart({ tool: TOOL, siteName: site.name, preview: `${key}#${commentId}: ${preview}` });
    try {
      if (draft && draft.meta.updated && !force) {
        const current = await getComment(site, key, commentId);
        if (current.updated && current.updated !== draft.meta.updated) {
          throw new Error(
            `Comment ${commentId} changed on Jira since it was pulled (remote ${current.updated}, local ${draft.meta.updated}). `
            + 'Run pull_comment again and redo the edit, or pass force: true to overwrite the newer version.',
          );
        }
      }

      const resolved = resolveCommentBody(draft ? draft.adf : (adf ?? body));
      const result = await updateComment(site, key, commentId, resolved);

      if (draft) {
        await saveDraft({
          path: draft.path,
          adf: draft.adf,
          meta: { ...draft.meta, siteId, key, commentId, updated: result.updated ?? null },
        });
      }

      const out = `Comment ${result.id} on ${key} updated${draft ? ` from ${draft.path}` : ''}`;
      mcpLog({ tool: TOOL, siteName: site.name, preview: out, runId });
      return text(out);
    } catch (e) {
      mcpLog({ tool: TOOL, siteName: site.name, preview: `Error: ${e.message}`, isError: true, runId });
      return error(e.message);
    }
  },
};
