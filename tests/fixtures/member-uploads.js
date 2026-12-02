// Signed-in account and private-media API fixture for generation tests that upload files.
const {randomUUID} = require('node:crypto');
async function memberUploads(target) {
  const owner = 'member-upload-fixture', rows = new Map();
  let state, revision = 1, config, configRevision = 1;
  if(typeof target.evaluate==='function')config=await target.evaluate(()=>window.WB?{...WB._cfg}:null);
  await target.addInitScript(owner=>localStorage.setItem('pwAccountOwner',owner),owner);
  await target.route('**/api/app/**',async route=>{
    const request=route.request(),url=new URL(request.url()),pathname=url.pathname,method=request.method();
    const reply=(data,status=200)=>route.fulfill({status,json:{code:status===200?0:status,data,msg:'fixture request failed'}});
    if(pathname==='/api/app/me')return reply({user:{id:owner,username:owner,createdAt:'2026-12-01'}});
    if(pathname==='/api/app/auth/providers')return reply({linuxdo:{enabled:false}});
    if(pathname==='/api/app/me/state'){
      state ||= await request.frame().evaluate(()=>PoseWearAccountSync.capture());
      if(method==='PUT'){state=request.postDataJSON().state;revision++;}
      return reply({state,revision});
    }
    if(['/api/app/me/api-config','/api/app/me/api-key'].includes(pathname)){
      config ||= await request.frame().evaluate(()=>JSON.parse(localStorage.getItem('wbCfg')||'{}'));
      if(method==='PUT'){config={...config,...request.postDataJSON().config};configRevision++;}
      if(pathname.endsWith('/api-key'))return reply({key:config.key||''});
      const {key,...metadata}=config;
      return reply({revision:configRevision,config:{prov:'openai',field:'image[]',proto:'edits',proxy:false,...metadata,hasKey:!!key}});
    }
    if(pathname==='/api/app/me/free-generation')return reply({enabled:false,model:'',dailyLimit:0,used:0,reserved:0,remaining:0,resetsAt:'2026-12-03T00:00:00+08:00'});
    if(pathname==='/api/app/me/materials/resolve')return reply({list:request.postDataJSON().keys.map(key=>rows.get(key.slice(7))).filter(Boolean).map(entry=>entry.row)});
    if(pathname==='/api/app/me/materials'){
      if(method==='POST'){
        const form=await new Response(request.postDataBuffer(),{headers:{'content-type':request.headers()['content-type']}}).formData();
        const file=form.get('image'),type=form.get('type'),id=randomUUID(),base='/api/app/me/materials/'+id+'/media/';
        require('node:assert/strict').ok(file.size>0,'Use an in-memory file buffer so Playwright exposes multipart image bytes to the API fixture');
        const row={id,type,revision:1,disabled:false,payload:{id:'user_'+id,ti:file.name,cat:'',catEn:'',kw:'',zh:'',en:'',ja:'',t:base+'t',m:base+'m',i:base+'i',o:base+'o'}};
        rows.set(id,{row,image:Buffer.from(await file.arrayBuffer()),mime:file.type});return reply(row);
      }
      const list=[...rows.values()].map(entry=>entry.row).filter(row=>!url.searchParams.get('type')||row.type===url.searchParams.get('type'));
      return reply({list,total:list.length,page:1,pageSize:20});
    }
    const media=pathname.match(/^\/api\/app\/me\/materials\/([^/]+)\/media\/[tmio]$/);
    if(media){const entry=rows.get(media[1]);return entry?route.fulfill({body:entry.image,contentType:entry.mime,headers:{'cache-control':'no-store'}}):reply(null,404);}
    return route.fallback();
  });
}
module.exports={memberUploads};
