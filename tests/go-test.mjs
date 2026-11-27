import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
export function runGoTests(packages) {
  const result=spawnSync('go',['test','-count=1','-tags','nodynamic','-timeout','60s',...packages],{
    cwd:fileURLToPath(new URL('../backend/',import.meta.url)),stdio:'inherit',timeout:120000,
  });
  if(result.error)throw result.error;
  if(result.status!==0)throw Error('Go regression tests failed with status '+result.status);
}
