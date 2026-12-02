#!/usr/bin/env node
// Deployment for the retained bazarmenu.pages.dev hostname, not the Studio app.
// Tokens and service keys are provided only through server environments.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
if (args.some(a => !['--production', '--skip-build', '--secondary'].includes(a))) {
  console.error('Usage: node scripts/deploy-bazar.mjs [--production] [--skip-build] [--secondary]'); process.exit(1);
}
const secondary = args.includes('--secondary');
const expectedAccount = secondary ? 'a7e93af0db87714fb10d144fe12eda57' : '46f1f1c09abc3ea9814aa53265eac007';
const project = secondary ? 'bazar-menu-oficial' : 'bazarmenu';
if (!process.env.CLOUDFLARE_API_TOKEN || process.env.CLOUDFLARE_ACCOUNT_ID !== expectedAccount) {
  console.error('Provide CLOUDFLARE_API_TOKEN and the matching CLOUDFLARE_ACCOUNT_ID for ' + project); process.exit(1);
}
function run(command, argv, cwd) {
  const child = spawnSync(command, argv, { cwd, stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  if (child.error) throw child.error;
  if (child.status !== 0) throw new Error(command + ' failed: ' + child.status);
}
let stage;
try {
  if (!args.includes('--skip-build')) run('npm', ['run', 'build:bazar'], root);
  const dist = resolve(root, 'dist-bazar');
  if (!existsSync(join(dist, 'index.html'))) throw new Error('Missing Bazar artifact. Run npm run build:bazar first.');
  // Wrangler Pages needs a standard config filename. A separate staging root
  // prevents accidentally using the config with D1 bindings from another account.
  const parent = resolve(root, 'bazar-app/.wrangler'); mkdirSync(parent, { recursive: true });
  stage = mkdtempSync(join(parent, 'canonical-'));
  cpSync(dist, join(stage, 'dist'), { recursive: true });
  cpSync(resolve(root, 'bazar-app/functions'), join(stage, 'functions'), { recursive: true });
  const config = JSON.parse(readFileSync(resolve(root, secondary ? 'bazar-app/wrangler.jsonc' : 'bazar-app/wrangler.bazarmenu.jsonc'), 'utf8'));
  config.pages_build_output_dir = 'dist';
  writeFileSync(join(stage, 'wrangler.jsonc'), JSON.stringify(config, null, 2) + '\n');
  run('npx', ['--yes', 'wrangler@4.86.0', 'pages', 'deploy', 'dist', '--project-name', project, '--branch', args.includes('--production') ? 'main' : 'canonical-review', '--commit-dirty=true'], stage);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Deployment failed.'); process.exitCode = 1;
} finally {
  if (stage) rmSync(stage, { recursive: true, force: true });
}
