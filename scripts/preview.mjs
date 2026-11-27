import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Readable} from 'node:stream';
import {createHash} from 'node:crypto';
import {collections,catalogIndex,readCatalog} from './catalog-source.mjs';
import {localEngine, localRequest} from './local-engine.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root,'src');
const staged = process.env.POSEWEAR_STAGING || path.join(root,'dist');
const snapshotDir = process.env.POSEWEAR_SNAPSHOT || path.join(root,'data/bootstrap');
const mediaDir = process.env.POSEWEAR_MEDIA || path.join(root,'data/runtime/media');
const port = Number(process.env.PORT || 8787);
const engine = localEngine(process.env);
const api = new URL(process.env.POSEWEAR_API_ORIGIN || 'http://127.0.0.1:8788');
if (!['127.0.0.1','localhost','[::1]'].includes(api.hostname)) throw Error('Development API origin must use loopback');
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json',
  '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const catalogFiles = new Set(Object.values(collections).map(c=>c.file+'.json'));
let remoteSnapshot;
async function catalogBody(name) {
  if (!process.env.POSEWEAR_CATALOG_URL) return fs.readFile(path.join(snapshotDir,name));
  remoteSnapshot ??= catalogIndex(process.env.POSEWEAR_CATALOG_URL);
  const index=await remoteSnapshot;
  return Buffer.from((await readCatalog(index,name.replace('.json',''))).text);
}
async function localFile(base, relative) {
  const file = path.resolve(base,relative);
  if (!file.startsWith(path.resolve(base)+path.sep)) throw Error('Path escapes preview root');
  const resolved = await fs.realpath(file);
  if (!resolved.startsWith(path.resolve(base)+path.sep)) throw Error('Symlink escapes preview root');
  return {file:resolved, body:await fs.readFile(resolved)};
}
async function manifest(site) {
  const files = {};
  for (const c of Object.values(collections)) {
    const body = await catalogBody(c.file+'.json');
    const data = JSON.parse(body);
    files[c.file]={url:'/'+c.file+'.json',sha256:createHash('sha256').update(body).digest('hex'),count:(Array.isArray(data)?data:data.items).length};
  }
  return {version:'source-preview',site,assetHost:'https://pwimg.0vo.pro',files};
}
async function forward(req,res,url,signal) {
  const reply = await fetch(url,{method:req.method,headers:req.headers,redirect:'manual',signal,
    ...(!['GET','HEAD'].includes(req.method)?{body:Readable.toWeb(req),duplex:'half'}:{})});
  const headers=Object.fromEntries(reply.headers);
  for(const key of ['content-length','content-encoding','transfer-encoding']) delete headers[key];
  const cookies=reply.headers.getSetCookie();if(cookies.length)headers['set-cookie']=cookies;
  res.writeHead(reply.status,headers);
  if(reply.body)Readable.fromWeb(reply.body).pipe(res);else res.end();
}
const server=http.createServer(async(req,res)=>{
  const controller=new AbortController();
  res.once('close',()=>{if(!res.writableEnded)controller.abort()});
  try{
    const address=server.address();const origin='http://'+req.headers.host;
    if(!['127.0.0.1:'+address.port,'localhost:'+address.port].includes(req.headers.host))return res.writeHead(400).end();
    const url=new URL(req.url,origin);
    if(url.pathname.startsWith('/api/local/')){
      const request=new Request(url,{method:req.method,headers:req.headers,signal:controller.signal,
        ...(!['GET','HEAD'].includes(req.method)?{body:Readable.toWeb(req),duplex:'half'}:{})});
      const reply=await localRequest(engine,request);res.writeHead(reply.status,Object.fromEntries(reply.headers));
      if(reply.body)Readable.fromWeb(reply.body).pipe(res);else res.end();return;
    }
    if(url.pathname.startsWith('/api/')){
      try{return await forward(req,res,new URL(url.pathname+url.search,api),controller.signal)}
      catch(error){if(controller.signal.aborted)return;res.writeHead(503,{'content-type':'application/json','cache-control':'no-store'});return res.end(JSON.stringify({code:503,data:null,msg:'Go 后端不可用：'+error.message}))}
    }
    if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
    if(url.pathname==='/catalog-manifest.json')return res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'}).end(JSON.stringify(await manifest(origin)));
    const relative=decodeURIComponent(url.pathname).replace(/^\/+/,'')||'index.html';
    if(catalogFiles.has(relative)){
      const body=await catalogBody(relative);return res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'}).end(body);
    }
    let selected;
    const bases=relative.startsWith('admin/')?[path.join(root,'admin/dist')]:[source,staged,mediaDir];
    const rel=relative.startsWith('admin/')?(relative.slice(6)||'index.html'):relative;
    for(const base of bases){
      try{selected=await localFile(base,rel);break}
      catch(error){if(!['ENOENT','ENOTDIR','EISDIR'].includes(error.code))throw error}
    }
    if(!selected)return res.writeHead(404).end('Not found');
    let body=selected.body;
    if(relative==='app.js')body=body.toString().replace("const AH='';","const AH='https://pwimg.0vo.pro/';");
    if(relative==='index.html'){
      body=body.toString().replaceAll('https://posewear.pages.dev',origin);
      if(engine)body=body.replace('<html ','<html data-local-engine="'+engine.name+'"'+(engine.preset?' data-local-preset="1"':'')+' ');
    }
    res.writeHead(200,{'content-type':mime[path.extname(selected.file)]||'application/octet-stream','cache-control':'no-store'});
    res.end(req.method==='HEAD'?undefined:body);
  }catch(error){if(controller.signal.aborted)return;console.error(error.message);if(!res.headersSent)res.writeHead(500);res.end('Preview failed: '+error.message)}
});
server.listen(port,'127.0.0.1',()=>console.log('PoseWear preview http://127.0.0.1:'+server.address().port+'/'));
