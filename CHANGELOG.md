# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows [Semantic Versioning](https://semver.org/).

## [1.5.0] - 2026-12-01

### Added

- Access rights for each site, enforced by the server on every tool call. Set them in the Web UI (with a **Read only** shortcut), the Claude Desktop extension settings, or the `JIRA_MCP_ALLOW_*` variables in stdio mode. `list_sites` shows them.
- `create_issue` and `update_issue` can set custom fields by name or ID. The new `get_custom_fields` tool lists the available fields, their types and allowed values.
- `create_dashboard`, `get_dashboard_gadgets` and `add_dashboard_gadget` tools. New dashboards are private by default. Gadget settings, such as which filter to show, must be chosen in Jira.
- `delete_comment` tool, off by default. It shows the comment first and deletes it only when called again with `confirmed: true`.
- `create_filter` tool: creates a saved Jira filter from a JQL query and reports whether it is private or shared.
- All tools now declare MCP annotations (`readOnlyHint`, `destructiveHint` and others), so clients such as Claude can separate read-only tools from write tools on their permission screen. `download_attachment` and `pull_comment` are not marked read-only because they can overwrite local files.

### Changed

- Editing existing comments with `update_comment` is now off by default, including for existing sites. Turn on **Edit Comments** to use it.
- `download_attachment` and `pull_comment` no longer replace existing files at a path the caller chooses unless **Overwrite Local Files** is on. Saved drafts can still be pulled again.

### Fixed

- Jira errors tied to a specific field, such as a duplicate filter name or a missing required field, now show Jira's explanation instead of only `HTTP 400`.

## [1.4.0] - 2026-12-01

### Added

- Claude Desktop extension (`.mcpb`) with a settings form for the Jira site URL, email and API token, built with `npm run build:mcpb`.
- `--stdio` mode, which opens no port or Web UI and exits when the client disconnects. It uses only `JIRA_MCP_SITE_URL`, `JIRA_MCP_EMAIL` and `JIRA_MCP_API_TOKEN`, and never reads `sites.json`. HTTP mode ignores these variables.
- `JIRA_MCP_FILES_DIR` sets the base folder for relative attachment paths. It defaults to a temp folder in stdio mode; HTTP mode still uses the working directory.

### Changed

- The README has separate setup sections for Claude Desktop, Claude Code and other clients, and recommends pinned versions for automatic startup.
- Updated production dependencies, including the MCP SDK and Zod, to versions with security fixes.

### Fixed

- On Windows, downloaded attachments whose names contain characters or reserved names that Windows does not allow are now saved under a safe name.

## [1.3.1] - 2026-08-21

### Changed

- Web UI shows the running server version next to the "Jira MCP" title, setup guide, and tools modal, sourced from `/healthz`.

## [1.3.0] - 2026-08-17

### Added

- `pull_comment` saves a comment's ADF body to a local JSON file so long comments can be edited in place instead of being resent in full.
- `update_comment` accepts `file`, reading the site, issue key and comment ID from the file and refusing to push when the comment changed on Jira since it was pulled (override with `force`).
- `add_comment_rich` accepts `file`, and saves the comment it created so it can be edited the same way.

## [1.2.0] - 2026-08-06

### Added

- `upload_attachment` tool: uploads one or more local files as attachments on an issue, bounded by `JIRA_MAX_ATTACHMENT_BYTES`

## [1.1.1] - 2026-07-29

### Changed

- `attachment_to_markdown` now distinguishes a missing converter from a failing one: unusable commands (`ENOENT`, `EACCES`, `EPERM`, `ENOTDIR`) fall through to the next candidate, while errors from markitdown itself surface immediately with its stderr
- A conversion that hits `JIRA_MARKITDOWN_TIMEOUT_MS` now reports the timeout and the setting to raise, instead of an opaque failure
- The "markitdown is not available" error now lists every command tried and how to install it, and notes that no other tool is affected
- Documented markitdown as an optional dependency in the README and `.env.example`, including the `JIRA_MARKITDOWN_*` settings

## [1.1.0] - 2026-07-29

### Added

- `download_attachment` tool: streams an attachment to a local file and returns its path, so clients can open or parse spreadsheets, PDFs, and documents directly instead of decoding base64
- `attachment_to_markdown` tool: converts an attachment (xlsx, docx, pptx, PDF, HTML, CSV, and more) to Markdown via Microsoft markitdown, with `uvx markitdown` fallback

## [1.0.0] - 2026-07-17

### Added

- Streamable HTTP and legacy SSE MCP transports
- Jira Cloud issue, comment, transition, project, and attachment tools
- Multiple-site Web UI and local activity log
- Local OAuth compatibility endpoints for MCP clients
- Loopback-only default binding and protected credential storage
- Automated tests, linting, CI, and trusted publishing workflow
