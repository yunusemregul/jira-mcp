import { createHash } from 'crypto';
import { normalizeSiteInput } from './site-input.js';

const SETTINGS = [
  ['JIRA_MCP_SITE_URL', 'Jira site URL'],
  ['JIRA_MCP_EMAIL', 'Atlassian account email'],
  ['JIRA_MCP_API_TOKEN', 'Atlassian API token'],
];

function settingValue(value) {
  const trimmed = (value ?? '').trim();
  return /^\$\{[^}]*\}$/.test(trimmed) ? '' : trimmed;
}

export function readEnvironmentSite(env = process.env) {
  const [siteUrl, username, token] = SETTINGS.map(([name]) => settingValue(env[name]));
  delete env.JIRA_MCP_API_TOKEN;

  const values = [siteUrl, username, token];
  const missing = SETTINGS.filter((_, i) => !values[i]).map(([name, label]) => `${label} (${name})`);
  if (missing.length) {
    throw new Error(`Jira MCP is not configured. Missing: ${missing.join(', ')}. Fill in the extension settings (or set these environment variables), then restart the server.`);
  }

  try {
    const site = normalizeSiteInput({ siteUrl, name: 'Jira', username, token });
    const { hostname } = new URL(site.siteUrl);
    const id = `env-${createHash('sha256').update(site.siteUrl).digest('hex').slice(0, 12)}`;
    return { id, ...site, name: hostname.slice(0, 100) };
  } catch (e) {
    const reason = e.code === 'ERR_INVALID_URL'
      ? 'Jira site URL is not a valid URL. Use the form https://your-company.atlassian.net.'
      : e.message;
    throw new Error(`Jira MCP settings are invalid: ${reason} Correct the extension settings (or environment variables), then restart the server.`, { cause: e });
  }
}
