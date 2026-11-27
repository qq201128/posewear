import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const directory = new URL('./', import.meta.url);
// These suites serve source files and fixtures directly or start their own loopback server.
const offlineSuites = [
  'account-backend-regressions.mjs',
  'account-preview-regressions.mjs',
  'build-post-regressions.mjs',
  'creation-flow-regressions.js',
  'gallery-regressions.js',
  'library-navigation-regressions.js',
  'locale-regressions.js',
  'local-engine-regressions.mjs',
  'local-workspace-regressions.mjs',
  'mcp-regressions.mjs',
  'polish-regressions.js',
  'pose-pair-regressions.js',
  'pose-picker-regressions.js',
  'provider-connection-regressions.js',
  'reference-regressions.js',
  'studio-layout-regressions.js',
  'theme-regressions.js',
  'tray-position-regressions.js',
  'yixu-layout-regressions.js',
  'v16-proxy.mjs',
];
const suites = process.argv.includes('--offline') ? offlineSuites : readdirSync(directory)
  .filter(name => name !== 'admin-browser-regressions.mjs')
  .filter(name => /^v\d+(?:-.*)?\.m?js$/.test(name) || /-regressions\.(?:m?js|cjs)$/.test(name)).sort();
const failed = [];
for (const suite of suites) {
  console.log('\n'+suite);
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(suite, directory))], {stdio:'inherit', ...(suite === 'account-backend-regressions.mjs' ? {timeout:60000} : {})});
  if (result.status !== 0) failed.push(suite);
}
console.log(`\n${suites.length - failed.length} / ${suites.length} suites passed`);
if (failed.length) {
  console.error('Failed suites: '+failed.join(', '));
  process.exitCode = 1;
}
