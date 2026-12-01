import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PERMISSIONS, permissionEnvName } from '../permissions.js';
import { tools } from '../tools/index.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const readJson = path => JSON.parse(readFileSync(join(root, path), 'utf8'));
const pkg = readJson('package.json');
const { manifest_version, name, display_name, ...rest } = readJson('mcpb/manifest.template.json');
const permissionConfig = PERMISSIONS.map(p => [permissionEnvName(p.key).replace('JIRA_MCP_', '').toLowerCase(), p]);
rest.server.mcp_config.env = {
  ...rest.server.mcp_config.env,
  ...Object.fromEntries(permissionConfig.map(([id, p]) => [permissionEnvName(p.key), `\${user_config.${id}}`])),
};
rest.user_config = {
  ...rest.user_config,
  ...Object.fromEntries(permissionConfig.map(([id, p]) => [id, {
    type: 'boolean',
    title: `${p.group}: ${p.label}`,
    description: p.description,
    default: p.default,
    required: false,
  }])),
};
const manifest = {
  manifest_version,
  name,
  display_name,
  version: pkg.version,
  ...rest,
  compatibility: { ...rest.compatibility, runtimes: { node: pkg.engines.node } },
  tools: tools.map(tool => ({ name: tool.name, description: tool.description })),
};

const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error('Run this script with "npm run build:mcpb".');

const stage = join(root, 'dist', 'mcpb');
const output = join(root, 'dist', `jira-mcp-${pkg.version}.mcpb`);
rmSync(stage, { recursive: true, force: true });
rmSync(output, { force: true });
mkdirSync(stage, { recursive: true });

const runtimeFiles = [
  'bin/jira-mcp.mjs', 'tools', 'stdio.js', 'mcp.js', 'env-site.js', 'site-input.js',
  'storage.js', 'jira.js', 'drafts.js', 'permissions.js', 'custom-fields.js', 'package.json', 'package-lock.json', 'LICENSE',
];
for (const file of runtimeFiles) {
  cpSync(join(root, file), join(stage, file), {
    recursive: true,
    filter: source => !/[\\/]\.[^\\/]+$/.test(source),
  });
}
writeFileSync(join(stage, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

const run = (args, cwd) => execFileSync(process.execPath, args, { cwd, stdio: 'inherit' });
run([npmCli, 'ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], stage);

const mcpbRoot = dirname(dirname(createRequire(import.meta.url).resolve('@anthropic-ai/mcpb')));
const mcpbCli = join(mcpbRoot, 'dist', 'cli', 'cli.js');
run([mcpbCli, 'validate', join(stage, 'manifest.json')], root);
run([mcpbCli, 'pack', stage, output], root);
console.log(`Built ${output}`);
