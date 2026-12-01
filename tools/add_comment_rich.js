import { z } from 'zod';
import { addComment, resolveCommentBody } from '../jira.js';
import { draftPathFor, readDraft, saveDraft } from '../drafts.js';
import { getSite, text, error, mcpLogStart, mcpLog } from './context.js';

const TOOL = 'add_comment_rich';

export const tool = {
  name: TOOL,
  category: 'write',
  requires: ['addComments'],
  description:
    'Add a richly-formatted (ADF) comment to a Jira issue. Pass a full Atlassian Document Format doc as `adf` - { "version": 1, "type": "doc", "content": [...] } - supporting tables, panels, expands, code blocks, colored text, mentions, task lists, etc. Alternatively pass `file`, a local ADF JSON file. The created comment is also saved to a local file so later edits can be made with pull_comment / update_comment({ file }) instead of resending the whole body. For plain text, use add_comment instead. Call list_sites first to get siteId.',
  inputSchema: {
    siteId: z.string().describe('Site ID from list_sites'),
    key: z.string().describe('Issue key, e.g. SCC-6087'),
    file: z.string().optional().describe('Path to a local ADF JSON file to post as the comment. Takes precedence over adf.'),
    adf: z
      .object({
        version: z.number().optional().describe('ADF version (defaults to 1)'),
        type: z.literal('doc').describe("Must be 'doc'"),
        content: z.array(z.any()).describe('Array of ADF block nodes'),
      })
      .passthrough()
      .optional()
      .describe('ADF document object, e.g. { version: 1, type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "hi" }] }] }'),
  },
  handler: async ({ siteId, key, file, adf }) => {
    if (file == null && adf == null) return error('Provide either `adf` (ADF doc) or `file` (path to an ADF JSON file).');

    const site = await getSite(siteId);
    if (!site) return error(`Site "${siteId}" not found. Call list_sites to get valid IDs.`);

    const runId = mcpLogStart({ tool: TOOL, siteName: site.name, preview: `${key}: rich comment` });
    try {
      let source = adf;
      if (file != null) source = (await readDraft(file)).adf;

      const body = resolveCommentBody(source);
      const result = await addComment(site, key, body);

      let saved = null;
      try {
        saved = await saveDraft({
          path: file ?? draftPathFor(siteId, key, result.id),
          adf: body,
          meta: { siteId, key, commentId: result.id, updated: result.updated ?? null },
        });
      } catch {
        saved = null;
      }

      const out = saved
        ? `Rich comment added to ${key} (id: ${result.id})\nSaved to ${saved} - edit that file and push with update_comment({ file }).`
        : `Rich comment added to ${key} (id: ${result.id})`;
      mcpLog({ tool: TOOL, siteName: site.name, preview: `Rich comment added to ${key} (id: ${result.id})`, runId });
      return text(out);
    } catch (e) {
      mcpLog({ tool: TOOL, siteName: site.name, preview: `Error: ${e.message}`, isError: true, runId });
      return error(e.message);
    }
  },
};
