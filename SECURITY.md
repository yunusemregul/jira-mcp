# Security Policy

## Supported versions

Security fixes are provided for the latest published version.

## Reporting a vulnerability

Please report vulnerabilities privately to `yunemregul@gmail.com`. Include reproduction steps, impact, and any suggested mitigation. Do not include real Jira API tokens, issue data, or other credentials.

Please allow a reasonable period for investigation and remediation before public disclosure.

## Deployment boundary

Jira MCP is designed as a single-user local service. In HTTP mode, it binds to `127.0.0.1` by default. Its OAuth endpoints exist only for MCP client compatibility and auto-approve requests; they are not an authentication boundary. Do not expose the service to a network without adding an authenticated reverse proxy and transport security.

Public hosting is not supported: saved Jira accounts are not separated per user.

## stdio mode and the Claude Desktop extension

- stdio mode opens no port and has no Web UI or OAuth endpoints. The program that starts the server is the security boundary.
- The Jira site, email and token come only from environment variables. `sites.json` is never read or written, and missing or invalid settings never fall back to a saved account.
- The server keeps the token in memory, removes it from its own environment variables before any tool runs, and never writes it to disk or logs or returns it from a tool. This does not protect the token from other software running as the same operating system user.
- The extension marks the token as sensitive, so Claude Desktop is responsible for storing it. Other stdio clients may store it unencrypted.
- Comment drafts and downloaded attachments are saved to local files and can contain private Jira data.
- Access rights limit what this server's tools can do, but not the token itself. Other software running as the same user may be able to change them. Allowed tools act with the Jira permissions of the token's account, and can read and write local files with the user's permissions. Review tool calls before approving them, and revoke tokens you no longer use.
- The `.mcpb` file is not signed. Install it only from a source you trust. Its bundled dependencies change only when a newer file is installed.
