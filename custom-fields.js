import { textToAdf } from './jira.js';

const NAMED_TYPES = new Set(['version', 'component', 'group', 'priority']);

function convertItem(type, value) {
  if (value === null || typeof value === 'object') return value;
  if (type === 'option' || type === 'option-with-child') return { value: String(value) };
  if (type === 'user') return { accountId: String(value) };
  if (NAMED_TYPES.has(type)) return { name: String(value) };
  return value;
}

export function convertFieldValue(field, value) {
  if (value === null) return null;
  const { type, items, custom = '' } = field.schema ?? {};
  if (custom.endsWith(':textarea') && typeof value === 'string') return textToAdf(value);
  if (type === 'number' && typeof value === 'string') {
    const number = Number(value);
    if (!value.trim() || !Number.isFinite(number)) throw new Error(`Field "${field.name}" needs a number.`);
    return number;
  }
  if (type === 'array') {
    if (Array.isArray(value)) return value.map(item => convertItem(items, item));
    const wrap = items === 'option' || items === 'user' || items === 'string' || NAMED_TYPES.has(items);
    return wrap ? [convertItem(items, value)] : value;
  }
  return convertItem(type, value);
}

export function buildCustomFields(available, values) {
  const result = {};
  for (const [nameOrId, value] of Object.entries(values)) {
    const byId = available.filter(f => f.id === nameOrId);
    const matches = byId.length ? byId : available.filter(f => f.name.toLowerCase() === nameOrId.trim().toLowerCase());
    if (!matches.length) {
      throw new Error(`Custom field "${nameOrId}" cannot be set here. Call get_custom_fields to see the available fields.`);
    }
    if (matches.length > 1) {
      throw new Error(`Several custom fields are named "${nameOrId}". Use one of these IDs: ${matches.map(f => f.id).join(', ')}.`);
    }
    const [field] = matches;
    if (Object.hasOwn(result, field.id)) throw new Error(`Custom field "${field.name}" (${field.id}) was given more than once.`);
    result[field.id] = convertFieldValue(field, value);
  }
  return result;
}
