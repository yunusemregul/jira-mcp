# Jira MCP

[![npm version](https://img.shields.io/npm/v/%40yunusemregul%2Fjira-mcp.svg)](https://www.npmjs.com/package/@yunusemregul/jira-mcp)
[![CI](https://github.com/yunusemregul/jira-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/yunusemregul/jira-mcp/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/node-%3E%3D22.14-brightgreen.svg)](https://nodejs.org/)
[![License](https://img.shields.io/badge/license-MIT%20%2B%20Commons%20Clause-yellow.svg)](LICENSE)

A local [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server for Jira Cloud. It lets AI clients such as Codex and Claude search issues, inspect descriptions and comments, create or update issues, add rich comments, transition statuses, and read attachments.

Jira access uses an Atlassian account email and API token. There are two ways to run it, both on your own machine:

- **Claude Desktop extension (stdio):** one Jira site, set in Claude Desktop's extension settings. It opens no port and does not save the token itself.
- **HTTP server:** multiple sites, managed in a local Web UI and saved in `~/.jira-mcp/sites.json`. It binds to `127.0.0.1` by default.

Instructions: [Claude Desktop](#claude-desktop) · [Claude Code](#claude-code) · [Other clients](#other-clients)

## Features

- Claude Desktop extension (`.mcpb`) and stdio mode
- Streamable HTTP MCP endpoint with legacy SSE compatibility
- Local Web UI for configuring multiple Jira Cloud sites
- JQL search using Jira Cloud's enhanced `/rest/api/3/search/jql` API
- Issue creation, updates, comments, rich ADF comments, and transitions
- Attachment discovery and bounded inline image downloads
- Tool and client activity log
- Write-only API tokens in the Web UI/API
- User-only config directory and file permissions
- Local MCP OAuth compatibility endpoints for clients that require discovery

## Requirements

- Node.js 22.14 or newer (provided by Claude Desktop for the extension if its built-in version is new enough)
- A Jira Cloud site
- An Atlassian account email and API token from [Atlassian account security](https://id.atlassian.com/manage-profile/security/api-tokens)
- Optional: [Microsoft markitdown](https://github.com/microsoft/markitdown) for the `attachment_to_markdown` tool

### Optional: markitdown

`attachment_to_markdown` is the one tool that shells out to an external program — [markitdown](https://github.com/microsoft/markitdown), a Python tool. Install it either way:

```bash
pip install "markitdown[all]"   # puts "markitdown" on PATH
# or install uv, and "uvx markitdown" is fetched on demand
```

Already have it in a virtualenv? Point at it directly instead:

```bash
JIRA_MARKITDOWN_CMD="/opt/venv/bin/markitdown"
```

If none of these are present, `attachment_to_markdown` returns an error naming each command it tried and how to install it. **Nothing else is affected** — the server starts normally and every other tool, including `download_attachment`, works with no Python installed.

## Claude Desktop

For Claude Desktop on Windows and macOS. Open a `.mcpb` file and fill in a form. You do not need a terminal, Node.js, npm, `mcp-remote`, a startup script, config editing or a separately running server.

The extension runs **on your computer**, inside Claude Desktop. It is not a solution for cloud sessions, claude.ai in a browser or the mobile apps. A custom connector cannot replace it, because Claude connects to those from Anthropic's servers, which cannot reach your `localhost`.

### 1. Get an Atlassian API token

1. Sign in to [Atlassian account security](https://id.atlassian.com/manage-profile/security/api-tokens) with the account you use for Jira.
2. Click **Create API token**, not the option with scopes. Scoped tokens use a different API address, which this server does not support.
3. Enter a name and expiry date, create the token, and copy it. Atlassian shows it only once. If you cannot create one, ask your Atlassian administrator.

### 2. Install

1. Update Claude Desktop, then save the `jira-mcp-<version>.mcpb` file you were given, from a source you trust. Do not unzip it.
2. Double-click the file. If it does not open in Claude Desktop, drag it into the Claude Desktop window, or use **Install Extension…** in the Extensions **Advanced settings**. To find Extensions, go to **Settings > Desktop app > Manage** (or **Settings > Extensions** in the older layout). On Windows this works without finding any config file, including for the Microsoft Store build.
3. Install the extension and fill in the form:
   - **Jira site URL**: only the start of your Jira address, such as `https://your-company.atlassian.net`. Leave out anything after `.atlassian.net`, such as `/jira/...` or `/browse/...`.
   - **Atlassian account email**: the email you use to sign in to Jira.
   - **Atlassian API token**: the token from step 1.
4. Enable the extension, start a new chat and ask: *"List my Jira sites, then list my Jira projects."* Listing sites only checks the settings. Listing projects also checks that Jira accepts your login.

On work computers, an administrator may need to allow custom extensions.

### Update

Open the newer `.mcpb` file the same way, and check your settings afterwards. Do not rely on automatic updates for a file you installed yourself. To replace an expired token, create a new one, enter it in the extension's settings, then turn the extension off and on. If you uninstall the extension, also revoke its token on the Atlassian page.

### Troubleshooting

| Problem | What to do |
|---|---|
| The file does not open, or Windows asks for an app | Use **Install Extension…** as described in step 2. Check that the file name still ends in `.mcpb`. |
| Installation is blocked | Ask your Claude or IT administrator whether custom extensions are allowed. |
| Incompatible Node.js version | Update Claude Desktop. The extension needs Node.js 22.14 or newer, and older versions of Claude Desktop may include an older one. |
| No Jira tools | Check that the extension is on and all three fields are filled in, then fully quit and reopen Claude Desktop. |
| "Not configured" or "settings are invalid" | Correct the setting named in the message, then turn the extension off and on. |
| HTTP 401, or no projects listed | Check the email, then create a new token without scopes. It may have expired. |
| HTTP 404 | Check that the site URL has nothing after `.atlassian.net`. Jira also returns this for issues your account cannot see. |
| `fetch failed` | Check your internet connection, VPN and proxy. Your IT team may need to allow access to your Jira site. |
| "markitdown is not available" | Only `attachment_to_markdown` needs it. See [Optional: markitdown](#optional-markitdown), or use `download_attachment`. |
| Something else | Open the server's log from the local MCP servers section of Claude Desktop's settings. Remove private Jira information before sharing it. |

## Claude Code

Claude Code can connect to the HTTP server, which supports multiple saved sites. Node.js is required. Start the server and keep it running:

```bash
npx --yes @yunusemregul/jira-mcp@1.5.0
```

Open `http://127.0.0.1:18433`, add a Jira site, email and API token, then register the server:

```bash
claude mcp add --transport sse jira-mcp http://127.0.0.1:18433/mcp/sse
```

This works only when Claude Code runs on the same machine, not in cloud sessions.

To update, stop the server and start it with the new version number. If it does not connect, check that the server is running and that `http://127.0.0.1:18433/healthz` responds.

## Other clients

### HTTP

Start the HTTP server as shown for Claude Code. You can also install a pinned version globally:

```bash
npm install --global @yunusemregul/jira-mcp@1.5.0
jira-mcp
```

For Codex, run:

```bash
codex mcp add jira-mcp --url http://127.0.0.1:18433/mcp
```

Or add this to `~/.codex/config.toml`:

```toml
[mcp_servers.jira-mcp]
url = "http://127.0.0.1:18433/mcp"
```

For other Streamable HTTP clients:

```json
{
  "mcpServers": {
    "jira-mcp": {
      "url": "http://127.0.0.1:18433/mcp"
    }
  }
}
```

Some MCP clients require OAuth discovery even for a local server. Jira MCP exposes the same auto-approve compatibility endpoints as `hac-mcp`. They do not authenticate or authorize Jira access; the loopback bind is the security boundary.

### stdio

`--stdio` needs version 1.4.0 or newer. Set your client's command to `npx` with the arguments `--yes`, `@yunusemregul/jira-mcp@1.5.0` and `--stdio`. Pass the three `JIRA_MCP_*` settings from [stdio settings](#stdio-settings-and-precedence) as environment variables. Your client may store them unencrypted.

### Pin the version

Use an exact version for anything that starts automatically, not `@latest`. With `@latest`, new code can run with access to your Jira account without you choosing to update. Update by changing the version number after reading the [changelog](CHANGELOG.md).

### Command-line options

```text
Options:
      --stdio   Serve MCP over stdin/stdout without HTTP, a port or the Web UI
  -p, --port    Port to listen on (default: 18433, env: PORT)
      --host    Host to bind (default: 127.0.0.1, env: HOST)
  -v, --version Print version
  -h, --help    Show help
```

## Available tools

| Tool | Description |
|---|---|
| `list_sites` | List configured Jira sites without exposing credentials |
| `get_projects` | List or filter accessible Jira projects |
| `search_issues` | Search issues with JQL and token-based pagination |
| `get_issue` | Read issue details, comments, custom text fields, and attachments |
| `get_custom_fields` | List the custom fields that can be set on an issue or issue type, with allowed values |
| `create_issue` | Create an issue, including custom fields |
| `create_filter` | Create a saved filter from a JQL query |
| `create_dashboard` | Create an empty dashboard, private by default |
| `get_dashboard_gadgets` | List the gadget types that can be added to dashboards |
| `add_dashboard_gadget` | Add a gadget to a dashboard; its settings, such as the filter, are chosen in Jira |
| `update_issue` | Update summary, description, priority, assignee, labels, or custom fields |
| `add_comment` | Add a plain-text comment |
| `add_comment_rich` | Add an Atlassian Document Format comment |
| `get_comments` | Read comments |
| `pull_comment` | Save a comment's ADF to a local file for editing |
| `update_comment` | Replace an existing comment, from an edited file or inline content |
| `delete_comment` | Permanently delete a comment, after showing it and asking for confirmation |
| `get_attachments` | List issue attachments and referenced media IDs |
| `read_attachment` | Read a bounded attachment; images are returned inline |
| `download_attachment` | Download an attachment to a local file and return its path for direct parsing |
| `attachment_to_markdown` | Convert an attachment (xlsx, docx, pptx, PDF, HTML, CSV…) to Markdown via Microsoft markitdown |
| `upload_attachment` | Upload local files (screenshots, logs, documents) as issue attachments |
| `get_transitions` | List available status transitions |
| `transition_issue` | Transition an issue, optionally with a comment |

### Access rights

Each site has its own access rights, which the server checks on every tool call. In HTTP mode, change them in the Web UI under **Edit > Access Rights**. They apply as soon as you save, and **Read only** turns off everything except reading. In Claude Desktop, use the extension's settings, then turn the extension off and on. Other stdio clients can set the variables below to `true` or `false`. HTTP mode ignores these variables.

| Right | Covers | Default | stdio variable |
|---|---|---|---|
| Read | List, search and read Jira data, including attachments | On | `JIRA_MCP_ALLOW_READ` |
| Create Issues | `create_issue` | On | `JIRA_MCP_ALLOW_CREATE_ISSUES` |
| Update Issues | Standard fields in `update_issue` | On | `JIRA_MCP_ALLOW_UPDATE_ISSUES` |
| Custom Fields | Custom fields in `create_issue` and `update_issue` | On | `JIRA_MCP_ALLOW_CUSTOM_FIELDS` |
| Add Comments | `add_comment`, `add_comment_rich` and comments added by `transition_issue` | On | `JIRA_MCP_ALLOW_ADD_COMMENTS` |
| Change Status | `transition_issue` | On | `JIRA_MCP_ALLOW_TRANSITIONS` |
| Upload Attachments | `upload_attachment` | On | `JIRA_MCP_ALLOW_ATTACHMENTS` |
| Create Filters | `create_filter` | On | `JIRA_MCP_ALLOW_FILTERS` |
| Create Dashboards | `create_dashboard`, and adding gadgets to dashboards the account can edit with `add_dashboard_gadget` | On | `JIRA_MCP_ALLOW_DASHBOARDS` |
| Edit Comments | `update_comment`, which replaces existing text | **Off** | `JIRA_MCP_ALLOW_EDIT_COMMENTS` |
| Delete Comments | `delete_comment`, which cannot be undone and also needs **Read** | **Off** | `JIRA_MCP_ALLOW_DELETE_COMMENTS` |
| Overwrite Local Files | Lets `download_attachment` and `pull_comment` replace existing files at a path the caller chooses. Saved drafts can always be pulled again. | **Off** | `JIRA_MCP_ALLOW_OVERWRITE_FILES` |

These defaults also apply to sites saved by older versions, so **editing comments is off after upgrading** until you turn it on. `list_sites` shows what is allowed on each site.

Access rights limit this server's tools, not the Jira token. They do not stop other programs running as the same user, including AI clients with shell access, from changing the settings or using a saved token.

### Tool annotations

Every tool declares MCP annotations, which clients such as Claude can use to group tools on their permission screen and decide when to ask for approval. They are hints: they neither grant nor block access. The access rights above and the token's Jira permissions decide what a tool can do.

- **Read-only:** tools that only list, search or read.
- **Write:** tools that create or change Jira data. `update_issue`, `update_comment`, `transition_issue` and `delete_comment` are also marked destructive because they replace or remove existing data.
- `download_attachment` and `pull_comment` only read from Jira, but are marked as destructive write tools because they can overwrite local files.

## Editing long comments

Resending a whole ADF document on every small change is slow and error-prone. Instead, work on a file:

1. `pull_comment` writes the comment's ADF to `~/.jira-mcp/drafts/<site>/<KEY>-<commentId>.json`, pretty-printed so a single block can be edited on its own.
2. Edit only the part you want to change in that file.
3. `update_comment({ file })` pushes it back. The site, issue key and comment ID are remembered next to the file, so they can be omitted.

The pull records the comment's `updated` timestamp. If somebody else edited the comment in the meantime, the push is rejected rather than silently overwriting their change; pull again and redo the edit, or pass `force: true`. `add_comment_rich` also saves what it posted, so a freshly created comment can be edited the same way without pulling first.

## Configuration

The CLI accepts these optional environment variables:

| Variable | Default | Purpose |
|---|---:|---|
| `HOST` | `127.0.0.1` | HTTP bind host |
| `PORT` | `18433` | HTTP port |
| `JIRA_REQUEST_TIMEOUT_MS` | `30000` | Jira HTTP request timeout |
| `JIRA_MAX_ATTACHMENT_BYTES` | `20971520` | Maximum attachment download size (applies to `read_attachment` and `download_attachment`) |
| `JIRA_MCP_DATA_DIR` | `~/.jira-mcp` | Config directory; primarily useful for tests/isolated runs |
| `JIRA_MCP_FILES_DIR` | stdio: `jira-mcp-attachments` in the OS temp directory; HTTP: working directory | Base folder for relative attachment upload and download paths |
| `JIRA_MARKITDOWN_CMD` | `markitdown` (falls back to `uvx markitdown`) | Command used by `attachment_to_markdown` |
| `JIRA_MARKITDOWN_TIMEOUT_MS` | `120000` | `attachment_to_markdown` conversion timeout |
| `JIRA_MARKITDOWN_MAX_CHARS` | `200000` | Max Markdown characters returned by `attachment_to_markdown` |

### stdio settings and precedence

| Variable | Purpose |
|---|---|
| `JIRA_MCP_SITE_URL` | Jira site URL, HTTPS only |
| `JIRA_MCP_EMAIL` | Atlassian account email |
| `JIRA_MCP_API_TOKEN` | Atlassian API token |

- **`--stdio` (including the extension)** uses only these variables and never reads or writes `sites.json`. If one is missing or invalid, tools that access Jira and `list_sites` return an error naming the problem. The server never falls back to a saved account.
- **HTTP mode** uses only `sites.json` and ignores these three variables.

In stdio mode, the site ID is based on the site URL. It stays the same across restarts and changes with the URL, so the site remembered in a draft from another Jira site is rejected. Comment drafts are still saved under `~/.jira-mcp/drafts`.

## Release Notes

**v1.5.0** - Access rights for each site, custom fields, filters, dashboards and comment deletion. Editing and deleting comments are off by default.

**v1.4.0** - Claude Desktop extension (`.mcpb`) and `--stdio` mode.

**v1.3.1** - Web UI shows the running server version next to the "Jira MCP" title, setup guide, and tools modal.

See [CHANGELOG.md](CHANGELOG.md) for the full version history.

## Security

- Keep the default loopback bind. Setting `HOST=0.0.0.0` exposes an unauthenticated local MCP service and Web UI; only do this behind a trusted authenticated reverse proxy.
- In stdio mode, the server opens no port. It keeps the token in memory, removes it from its own environment variables so child processes do not inherit it, and never writes it to disk or logs. Claude Desktop stores the token because the extension marks it as sensitive; Anthropic documents that such values are encrypted with the operating system's secure storage.
- In HTTP mode, API tokens are stored locally in plaintext because the server must use them. The config directory is forced to mode `0700` and `sites.json` to `0600` on POSIX systems.
- API responses never return saved tokens. When editing a site, leave the token field blank to retain the existing token.
- Jira site URLs must use HTTPS and cannot embed credentials.
- The local OAuth compatibility endpoints auto-approve clients and are not a security mechanism.
- Attachment downloads default to a 20 MiB limit.

See [SECURITY.md](SECURITY.md) for reporting vulnerabilities.

## Development

```bash
npm ci
npm run verify
npm start
```

### Build the Claude Desktop extension

```bash
npm ci
npm run build:mcpb
```

This creates `dist/jira-mcp-<version>.mcpb`, which is ignored by Git. The build:

- copies only the listed runtime files and installs production dependencies from `package-lock.json`;
- takes the manifest's version and Node.js requirement from `package.json`, and its tool list from `tools/`, so they stay in sync;
- validates and packs with the pinned official `@anthropic-ai/mcpb` tool.

Edit `mcpb/manifest.template.json` to change the form. The same source and lockfile give the same bundle contents, but archive timestamps change the `.mcpb` checksum on each build. The bundle is not signed.

`npm run verify` runs ESLint and the Node test suite. `npm publish` runs the same checks automatically through `prepublishOnly`.

## Publishing

The npm package name is `@yunusemregul/jira-mcp`. The first publish must be performed interactively after enabling npm 2FA:

```bash
npm login
npm run verify
npm publish --access public
```

After the package exists, configure npm Trusted Publishing for `.github/workflows/publish.yml`. Subsequent `v<package-version>` tags publish from GitHub Actions using OIDC and npm provenance without a long-lived write token.

## License

MIT License with the Commons Clause condition. See [LICENSE](LICENSE).
