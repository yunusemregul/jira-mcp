import { chmod, mkdir, readFile, rename, writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import { randomUUID } from 'crypto';
import { dirname, isAbsolute, join, resolve } from 'path';
import { homedir } from 'os';

const META_SUFFIX = '.meta.json';

function dataDir() {
  return process.env.JIRA_MCP_DATA_DIR || join(homedir(), '.jira-mcp');
}

export function draftsDir() {
  return join(dataDir(), 'drafts');
}

function slug(value) {
  return String(value ?? '').replace(/[^A-Za-z0-9._-]/g, '_').replace(/\.{2,}/g, '_') || 'unnamed';
}

export function draftPathFor(siteId, key, commentId) {
  const name = commentId == null ? `${slug(key)}-new-${randomUUID().slice(0, 8)}` : `${slug(key)}-${slug(commentId)}`;
  return join(draftsDir(), slug(siteId), `${name}.json`);
}

export function metaPathFor(path) {
  return `${path}${META_SUFFIX}`;
}

export function resolveDraftPath(path) {
  if (!path) throw new Error('A file path is required.');
  return isAbsolute(path) ? resolve(path) : resolve(draftsDir(), path);
}

async function writeAtomic(path, content) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const temporaryFile = join(dirname(path), `.${process.pid}-${randomUUID()}.tmp`);
  await writeFile(temporaryFile, content, { mode: 0o600 });
  await rename(temporaryFile, path);
  await chmod(path, 0o600);
}

export function assertAdfDoc(adf) {
  if (!adf || typeof adf !== 'object' || Array.isArray(adf)) {
    throw new Error('File must contain an ADF document object.');
  }
  if (adf.type !== 'doc') throw new Error("ADF body must be a document object: { version: 1, type: 'doc', content: [...] }");
  if (!Array.isArray(adf.content)) throw new Error('ADF doc must have a content array.');
  return adf;
}

export function assertDraftWritable(path) {
  const target = resolveDraftPath(path);
  const meta = metaPathFor(target);
  if (existsSync(target) !== existsSync(meta)) {
    throw new Error(`File already exists and is not a saved draft: ${existsSync(target) ? target : meta}. Choose another path, or ask the user to enable Overwrite Local Files.`);
  }
}

export async function saveDraft({ path, adf, meta = {} }) {
  const target = resolveDraftPath(path);
  assertAdfDoc(adf);
  await writeAtomic(target, `${JSON.stringify(adf, null, 2)}\n`);
  await writeAtomic(metaPathFor(target), `${JSON.stringify({ ...meta, savedAt: new Date().toISOString() }, null, 2)}\n`);
  return target;
}

export async function readDraft(path) {
  const target = resolveDraftPath(path);
  if (!existsSync(target)) throw new Error(`Draft file not found: ${target}`);

  let adf;
  try {
    adf = JSON.parse(await readFile(target, 'utf8'));
  } catch (e) {
    throw new Error(`Draft file is not valid JSON (${target}): ${e.message}`, { cause: e });
  }
  assertAdfDoc(adf);

  let meta = {};
  const metaFile = metaPathFor(target);
  if (existsSync(metaFile)) {
    try {
      meta = JSON.parse(await readFile(metaFile, 'utf8'));
    } catch {
      meta = {};
    }
  }
  return { path: target, adf, meta };
}
