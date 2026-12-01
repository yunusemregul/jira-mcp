export const PERMISSIONS = [
  { key: 'read', group: 'Read', label: 'Read', description: 'Search and view Jira data', badge: 'READ', default: true },
  { key: 'createIssues', group: 'Write', label: 'Create Issues', description: 'Open new issues', badge: 'CREATE', default: true },
  { key: 'updateIssues', group: 'Write', label: 'Update Issues', description: 'Change standard fields', badge: 'UPDATE', default: true },
  { key: 'customFields', group: 'Write', label: 'Custom Fields', description: 'Set when creating or updating', badge: 'CUSTOM', default: true },
  { key: 'addComments', group: 'Write', label: 'Add Comments', description: 'Post new comments', badge: 'COMMENT', default: true },
  { key: 'transitions', group: 'Write', label: 'Change Status', description: 'Run workflow transitions', badge: 'STATUS', default: true },
  { key: 'attachments', group: 'Write', label: 'Upload Attachments', description: 'Add local files to issues', badge: 'UPLOAD', default: true },
  { key: 'filters', group: 'Write', label: 'Create Filters', description: 'Save JQL filters', badge: 'FILTER', default: true },
  { key: 'dashboards', group: 'Write', label: 'Create Dashboards', description: 'Create and add gadgets', badge: 'DASHBOARD', default: true },
  { key: 'editComments', group: 'Destructive', label: 'Edit Comments', description: 'Replaces existing text', badge: 'EDIT COMMENT', default: false },
  { key: 'deleteComments', group: 'Destructive', label: 'Delete Comments', description: 'Cannot be undone; needs Read', badge: 'DELETE COMMENT', default: false },
  { key: 'overwriteFiles', group: 'Destructive', label: 'Overwrite Local Files', description: 'When saving to a chosen path', badge: 'OVERWRITE', default: false },
];

const KEYS = new Set(PERMISSIONS.map(p => p.key));

export function resolvePermissions(site) {
  const saved = site?.permissions;
  if (saved === undefined) return Object.fromEntries(PERMISSIONS.map(p => [p.key, p.default]));
  const valid = saved !== null && typeof saved === 'object' && !Array.isArray(saved);
  return Object.fromEntries(PERMISSIONS.map(p => [
    p.key,
    valid && (Object.hasOwn(saved, p.key) ? saved[p.key] === true : p.default),
  ]));
}

export function normalizePermissions(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Permissions must be an object.');
  for (const [key, allowed] of Object.entries(value)) {
    if (!KEYS.has(key)) throw new Error(`Unknown permission: ${key}.`);
    if (typeof allowed !== 'boolean') throw new Error(`Permission ${key} must be true or false.`);
  }
  return { ...value };
}

export function permissionEnvName(key) {
  return `JIRA_MCP_ALLOW_${key.replace(/[A-Z]/g, letter => `_${letter}`).toUpperCase()}`;
}

export function assertPermissions(site, required) {
  const allowed = resolvePermissions(site);
  const missing = PERMISSIONS.filter(p => required.includes(p.key) && !allowed[p.key]);
  if (!missing.length) return;
  throw new Error(
    `Not allowed on site "${site.name}". Disabled permission: ${missing.map(p => p.label).join(', ')}. `
    + 'Only the user should change this: in the Jira MCP Web UI (Edit site > Access Rights), '
    + 'or in the extension settings (environment variables in stdio mode) followed by a restart. Do not work around it.',
  );
}
