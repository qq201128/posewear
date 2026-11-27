import {readdir,readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const excluded=new Set(['.git','.local','.wrangler','node_modules','dist','dist-assets','assets-raw','__pycache__']);
const problems=[];
async function walk(dir){
  for(const entry of await readdir(dir,{withFileTypes:true})){
    if(excluded.has(entry.name))continue;
    const file=path.join(dir,entry.name);
    if(entry.isDirectory()){if(file===path.join(root,'data/runtime'))continue;await walk(file)}
    else if(entry.isFile()){
      if(entry.name.endsWith('.py'))problems.push(path.relative(root,file));
      if(/\.(?:m?js|go|json|ya?ml)$/.test(entry.name)&&!entry.name.endsWith('lock.json')){
        const text=await readFile(file,'utf8');
        if(/(?:exec\.Command|spawn(?:Sync)?|execFile(?:Sync)?)\s*\(\s*['"]python[0-9]*['"]/.test(text))problems.push(path.relative(root,file)+': interpreter invocation');
      }
    }
  }
}
await walk(root);
if(problems.length)throw Error('Unexpected legacy runtime:\n'+problems.join('\n'));
console.log('PASS: no project Python files or interpreter invocations');
