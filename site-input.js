import { normalizeSiteUrl } from './jira.js';
import { normalizePermissions } from './permissions.js';

function requiredString(value, label, maxLength) {
  const result = typeof value === 'string' ? value.trim() : '';
  if (!result) throw new Error(`${label} is required.`);
  if (result.length > maxLength) throw new Error(`${label} is too long.`);
  return result;
}

export function normalizeSiteInput(body, { requireToken = true } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid site payload.');
  const siteUrl = normalizeSiteUrl(requiredString(body.siteUrl, 'Site URL', 2048));
  const name = requiredString(body.name, 'Name', 100);
  const username = requiredString(body.username, 'Email', 320);
  if (!username.includes('@')) throw new Error('Email must be a valid Atlassian account email.');

  const token = typeof body.token === 'string' ? body.token.trim() : '';
  if (requireToken && !token) throw new Error('API token is required.');
  if (token.length > 4096) throw new Error('API token is too long.');

  return {
    siteUrl,
    name,
    username,
    ...(token ? { token } : {}),
    ...(body.permissions === undefined ? {} : { permissions: normalizePermissions(body.permissions) }),
  };
}
