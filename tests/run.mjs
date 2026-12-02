import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const directory = new URL('./', import.meta.url);
// These suites serve source files and fixtures directly or start their own loopback server.
const offlineSuites = [
  'library-controls-regressions.js',
  'studio-composer-regressions.js',
  'personal-navigation-regressions.js',
  'adult-access-regressions.js',
  'adult-preview-regressions.mjs',
  'account-backend-regressions.mjs',
  'account-preview-regressions.mjs',
  'account-guest-regressions.js',
  'account-member-regressions.js',
  'user-materials-regressions.js',
  'user-materials-admin-regressions.mjs',
  'members-admin-regressions.mjs',
  'account-oauth-regressions.js',
  'build-post-regressions.mjs',
  'creation-flow-regressions.js',
  'gallery-regressions.js',
  'pose-library-regressions.js',
  'costume-library-regressions.js',
  'portrait-library-regressions.js',
  'scene-library-regressions.js',
  'recent-regressions.js',
  'favorites-regressions.js',
  'history-regressions.js',
  'history-sync-regressions.js',
  'library-navigation-regressions.js',
  'locale-regressions.js',
  'local-engine-regressions.mjs',
  'local-workspace-regressions.mjs',
  'mcp-regressions.mjs',
  'polish-regressions.js',
  'pose-pair-regressions.js',
  'pose-picker-regressions.js',
  'provider-connection-regressions.js',
  'free-generation-regressions.js',
  'material-download-regressions.js',
  'pose-guidance-regressions.js',
  'reference-regressions.js',
  'reference-overlays-regressions.js',
  'ui-16-21-regressions.js',
  'ui-16-21-state-regressions.js',
  'mobile-ui-regressions.js',
  'ui-flow-regressions.js',
  'studio-layout-regressions.js',
  'studio-empty-regressions.js',
  'studio-choices-regressions.js',
  'studio-board-regressions.js',
  'studio-result-regressions.js',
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
