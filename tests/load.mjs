import {writeFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';

const site=process.env.U;
if(!site)throw Error('Set U to a running isolated Go site');
const origin=process.env.POSEWEAR_SITE || new URL(site).origin;
const concurrency=Number(process.env.LOAD_CONCURRENCY || 100);
const duration=Number(process.env.LOAD_DURATION_MS || 600000);
if(!Number.isInteger(concurrency)||concurrency<1||concurrency>500||duration<1000)throw Error('Invalid load parameters');
const auth=await fetch(site+'/api/app/auth/register',{method:'POST',headers:{origin,'content-type':'application/json'},
  body:JSON.stringify({username:'load_'+randomBytes(6).toString('hex'),password:randomBytes(16).toString('hex')})});
if(!auth.ok)throw Error('Could not create isolated load-test account: HTTP '+auth.status);
const cookie=auth.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
if(!cookie)throw Error('Test login did not issue a session cookie');
const started=Date.now(),deadline=started+duration,buckets=new Uint32Array(10001);
let requests=0,failures=0,bytes=0,totalLatency=0,active=0,peakActive=0;
await Promise.all(Array.from({length:concurrency},async(_,worker)=>{
  let sequence=worker;
  while(Date.now()<deadline){
    const route=['/favicon.svg','/catalog-manifest.json','/api/app/me'][sequence++%3];
    const begin=performance.now();active++;peakActive=Math.max(peakActive,active);
    try{
      const response=await fetch(site+route,{headers:{cookie},signal:AbortSignal.timeout(10000)});
      bytes+=(await response.arrayBuffer()).byteLength;
      if(!response.ok)failures++;
    }catch{failures++}finally{active--;requests++;const elapsed=performance.now()-begin;totalLatency+=elapsed;buckets[Math.min(10000,Math.floor(elapsed))]++}
    await delay(50);
  }
}));
const percentile=p=>{let count=0;for(let i=0;i<buckets.length;i++){count+=buckets[i];if(count>=requests*p)return i}return 10000};
const elapsed=Date.now()-started;
const report={target:site,startedAt:new Date(started).toISOString(),durationMs:elapsed,concurrency,peakActive,
  requests,failures,bytes,requestsPerSecond:requests/(elapsed/1000),meanMs:totalLatency/requests,p95Ms:percentile(.95),p99Ms:percentile(.99)};
const output=process.env.LOAD_REPORT || '.local/load-test.json';
await writeFile(output,JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(failures)process.exitCode=1;
