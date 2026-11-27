import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
if (!args.length) throw new Error('Specify a posewear command');
if (args[0] === 'build') {
  if (!args.includes('--root')) args.push('--root', root);
  if (!args.includes('--out')) args.push('--out', path.join(root, 'dist'));
  if (!args.includes('--raw') && !args.includes('--snapshot')) args.push('--snapshot', path.join(root, 'data/bootstrap'));
}
if (args[0] === 'serve' && !args.includes('--root')) args.push('--root', path.join(root, 'dist'));
const result = spawnSync('go', ['run', '-tags', 'nodynamic', './cmd/posewear', ...args], {
  cwd: path.join(root, 'backend'), stdio: 'inherit',
  env: {...process.env, POSEWEAR_ROOT: root,
    POSEWEAR_SITE: process.env.POSEWEAR_SITE || 'http://127.0.0.1:8787',
    POSEWEAR_ASSET_HOST: process.env.POSEWEAR_ASSET_HOST || 'https://pwimg.0vo.pro'},
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
