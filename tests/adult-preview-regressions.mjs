import assert from 'node:assert/strict';
import {test} from 'node:test';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {isAdult} from '../src/content-access.js';

test('preview removes restricted metadata and validates sessions before catalogs and media',{timeout:60000},async()=>{
  const backend=http.createServer((req,res)=>{
    assert.equal(req.url,'/api/app/me/adult-access');
    const enabled=req.headers.cookie==='approved=1';
    res.writeHead(enabled?200:401,{'content-type':'application/json','cache-control':'no-store'});
    res.end(JSON.stringify({code:enabled?0:401,data:{enabled,user:enabled?{adultAccess:{status:'approved'}}:null}}));
  });
  backend.listen(0,'127.0.0.1');await once(backend,'listening');
  const staging=await mkdtemp(path.join(tmpdir(),'posewear-adult-preview-'));
  await mkdir(path.join(staging,'assets'));
  await writeFile(path.join(staging,'assets/poses.old.json'),JSON.stringify([{id:'safe'},{id:'hidden',a:1,i:'private-image'}]));
  await writeFile(path.join(staging,'assets/depths.old.json'),JSON.stringify({items:[{id:'safe'},{id:'unflagged',line:'全身·性感',angles:[{i:'private-depth-image'}]}]}));
  const runtime=spawn(process.execPath,['scripts/preview.mjs'],{cwd:fileURLToPath(new URL('../',import.meta.url)),
    env:{...process.env,PORT:'0',POSEWEAR_STAGING:staging,POSEWEAR_API_ORIGIN:'http://127.0.0.1:'+backend.address().port},stdio:['ignore','pipe','pipe']});
  try {
    const lines=createInterface({input:runtime.stdout});
    const origin=await new Promise((resolve,reject)=>{lines.on('line',line=>{const match=line.match(/http:\/\/127\.0\.0\.1:\d+/);if(match)resolve(match[0])});runtime.once('error',reject);runtime.once('exit',code=>reject(Error('preview exited '+code)))});
    for(const name of ['poses','depths','costumes','anime']){
      const reply=await fetch(origin+'/'+name+'.json'),value=await reply.json();
      assert.ok((Array.isArray(value)?value:value.items).every(item=>!isAdult(item)),'public '+name+' contains adult record');
      if(name==='poses'||name==='depths')assert.equal((Array.isArray(value)?value:value.items).length,98,'paired pose/depth visibility must match');
    }
    const old=await (await fetch(origin+'/assets/poses.old.json')).json();assert.deepEqual(old,[{id:'safe'}]);
    const oldDepth=await (await fetch(origin+'/assets/depths.old.json')).json();assert.deepEqual(oldDepth,{items:[{id:'safe'}]});
    const publicDepth=await (await fetch(origin+'/depths.json')).json();
    assert.ok(!JSON.stringify(publicDepth).includes('full_sexy_P001'),'public depth metadata leaks legacy adult pose');
    assert.equal((await fetch(origin+'/api/app/catalog/depths')).status,403);
    const privateDepth=await (await fetch(origin+'/api/app/catalog/depths',{headers:{cookie:'approved=1'}})).json();
    assert.equal(privateDepth.items.length,190);assert.ok(privateDepth.items.every(item=>item.a===1));
    const legacyDepth=privateDepth.items.find(item=>item.id==='full_sexy_P001');assert.ok(legacyDepth);
    assert.equal((await fetch(legacyDepth.angles[0].t)).status,403,'Unflagged legacy depth thumbnail must require approval');
    assert.equal((await fetch(legacyDepth.angles[0].i)).status,403,'Unflagged legacy depth full image must require approval');
    const denied=await fetch(origin+'/api/app/catalog/poses');assert.equal(denied.status,403);assert.equal(denied.headers.get('cache-control'),'no-store');
    const enabled=await fetch(origin+'/api/app/catalog/poses',{headers:{cookie:'approved=1'}});assert.equal(enabled.status,200);assert.equal(enabled.headers.get('vary'),'Cookie');
    const restricted=await enabled.json();assert.ok(restricted.length>0&&restricted.every(item=>item.a));
    const image=new URL(restricted[0].angles[0].t);assert.equal(image.origin,origin,'owned restricted image bypasses same-origin authorization');
    assert.equal((await fetch(image)).status,403);
    assert.equal((await fetch(origin+'/.private/poses.json')).status,404);
    assert.equal((await fetch(origin+'/P/i/unknown.webp')).status,404);
    assert.equal((await fetch(origin+'/p%5Ci%5Cunknown.webp')).status,404);
  }finally{
    runtime.kill();backend.closeAllConnections();await new Promise(resolve=>backend.close(resolve));
    if(path.dirname(path.resolve(staging))!==path.resolve(tmpdir())||!path.basename(staging).startsWith('posewear-adult-preview-'))throw Error('Unsafe temporary directory');
    await rm(staging,{recursive:true,force:true});
  }
});
