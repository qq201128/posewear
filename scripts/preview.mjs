import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Readable} from 'node:stream';
import {createHash} from 'node:crypto';
import {collections,catalogIndex,readCatalog} from './catalog-source.mjs';
import {localEngine, localRequest} from './local-engine.mjs';
import {isAdult as adultItem} from '../src/content-access.js';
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
const assetOrigin='https://pwimg.0vo.pro';
function ownedPath(value) {
  if(!value||value.startsWith('//'))return null;
  const url=new URL(value,assetOrigin+'/');
  return url.origin===assetOrigin?url.pathname.slice(1):null;
}
function protect(value,origin) {
  if(Array.isArray(value))return value.map(entry=>protect(entry,origin));
  if(!value||typeof value!=='object')return value;
  return Object.fromEntries(Object.entries(value).map(([key,entry])=>{
    const path=['t','m','i','o'].includes(key)&&typeof entry==='string'?ownedPath(entry):null;
    return [key,path?origin+'/'+path:protect(entry,origin)];
  }));
}
function subset(body,adult) {
  const value=JSON.parse(body),items=(Array.isArray(value)?value:value.items).filter(item=>adultItem(item)===adult).map(item=>adult?{...item,a:1}:item);
  return Buffer.from(JSON.stringify(Array.isArray(value)?items:{...value,items}));
}
async function authorized(req) {
  const reply=await fetch(new URL('/api/app/me/adult-access',api),{headers:{cookie:req.headers.cookie||''},signal:AbortSignal.timeout(10000),cache:'no-store'});
  if(reply.status===401||reply.status===403)return false;
  if(!reply.ok)throw Error('18+权限服务不可用（'+reply.status+'）');
  const result=await reply.json();return result.code===0&&result.data?.enabled===true;
}
let mediaPermissions;
async function mediaAccess(relative) {
  mediaPermissions??=(async()=>{
    const paths=new Map();
    const walk=(value,adult)=>{if(Array.isArray(value)){value.forEach(entry=>walk(entry,adult));return}if(!value||typeof value!=='object')return;
      for(const [key,entry]of Object.entries(value)){if(['t','m','i','o'].includes(key)&&typeof entry==='string'){const p=ownedPath(entry);if(p)paths.set(p,adult||paths.get(p)||false)}walk(entry,adult)}};
    for(const name of catalogFiles){const v=JSON.parse(await catalogBody(name));for(const item of Array.isArray(v)?v:v.items)walk(item,adultItem(item))}return paths;
  })();
  return (await mediaPermissions).get(relative);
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
    const body = subset(await catalogBody(c.file+'.json'),false);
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
    if(url.pathname.startsWith('/api/app/catalog/')){
      res.setHeader('cache-control','no-store');
      res.setHeader('vary','Cookie');
      const name=url.pathname.slice('/api/app/catalog/'.length)+'.json';
      if(req.method!=='GET'||!catalogFiles.has(name))return res.writeHead(404).end();
      if(!await authorized(req))return res.writeHead(403,{'content-type':'application/json'}).end(JSON.stringify({code:403,msg:'18+需登录、管理员批准并开启'}));
      return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(protect(JSON.parse(subset(await catalogBody(name),true)),origin)));
    }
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
    if(relative.includes('\\'))return res.writeHead(404).end();
    if(relative.split(/[\\/]/).some(part=>part.startsWith('.')))return res.writeHead(404).end();
    if(catalogFiles.has(relative.toLowerCase())){
      const body=subset(await catalogBody(relative.toLowerCase()),false);return res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'}).end(body);
    }
    if(/^(p|c|a|r|e|h|y|s|l|t|f|o|d)\//i.test(relative)){
      const adult=await mediaAccess(relative);
      if(adult===undefined)return res.writeHead(404).end();
      if(adult&&!await authorized(req))return res.writeHead(403,{'cache-control':'no-store'}).end();
    }
    let selected;
    const bases=relative.startsWith('admin/')?[path.join(root,'admin/dist')]:[source,staged,mediaDir];
    const rel=relative.startsWith('admin/')?(relative.slice(6)||'index.html'):relative;
    for(const base of bases){
      try{selected=await localFile(base,rel);break}
      catch(error){if(!['ENOENT','ENOTDIR','EISDIR'].includes(error.code))throw error}
    }
    if(!selected&&/^(p|c|a|r|e|h|y|s|l|t|f|o|d)\//i.test(relative)){
      const reply=await fetch(assetOrigin+'/'+relative,{method:req.method,signal:controller.signal,redirect:'error'});
      res.writeHead(reply.status,{'content-type':reply.headers.get('content-type')||'application/octet-stream','cache-control':'no-store'});
      if(reply.body)Readable.fromWeb(reply.body).pipe(res);else res.end();return;
    }
    if(!selected)return res.writeHead(404).end('Not found');
    let body=selected.body;
    if(relative.toLowerCase().startsWith('assets/')&&[...catalogFiles].some(name=>path.basename(relative).toLowerCase().startsWith(name.slice(0,-5)+'.')&&relative.toLowerCase().endsWith('.json')))body=subset(body,false);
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
