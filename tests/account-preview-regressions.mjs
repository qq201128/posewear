import assert from 'node:assert/strict';
import {test} from 'node:test';
import http from 'node:http';
import {gzipSync} from 'node:zlib';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';

test('Preview account proxy decodes gzip, preserves session cookies and forwards writes', {timeout:60000}, async () => {
  let received;
  const backend=http.createServer((req,res)=>{
    received={url:req.url,method:req.method,origin:req.headers.origin,cookie:req.headers.cookie};
    res.writeHead(200,{'content-type':'application/json','content-encoding':'gzip','cache-control':'no-store',
      'set-cookie':['session=fixture; Path=/; HttpOnly; SameSite=Lax','preference=fixture; Path=/']});
    res.end(gzipSync(JSON.stringify({user:{username:'fixture'}})));
  });
  backend.listen(0,'127.0.0.1');await once(backend,'listening');
  const runtime=spawn(process.execPath,['scripts/preview.mjs'],{
    cwd:fileURLToPath(new URL('../',import.meta.url)),env:{...process.env,PORT:'0',POSEWEAR_API_ORIGIN:'http://127.0.0.1:'+backend.address().port},
    stdio:['ignore','pipe','pipe'],
  });
  try {
    const lines=createInterface({input:runtime.stdout});
    const origin=await new Promise((resolve,reject)=>{
      lines.on('line',line=>{const match=line.match(/http:\/\/127\.0\.0\.1:\d+/);if(match)resolve(match[0]);});
      runtime.once('error',reject);runtime.once('exit',code=>reject(new Error('Preview exited: '+code)));
    });
    const response=await fetch(origin+'/api/app/auth/login',{
      method:'POST',headers:{'content-type':'application/json',origin,cookie:'previous=session'},
      body:JSON.stringify({username:'fixture',password:'fixture-password'}),
    });
    assert.deepEqual(await response.json(),{user:{username:'fixture'}});
    assert.equal(response.headers.get('content-encoding'),null);
    assert.equal(response.headers.getSetCookie().length,2);
    assert.match(response.headers.get('cache-control'),/no-store/);
    assert.deepEqual(received,{url:'/api/app/auth/login',method:'POST',origin,cookie:'previous=session'});
  } finally {runtime.kill();backend.closeAllConnections();await new Promise(resolve=>backend.close(resolve));}
});
