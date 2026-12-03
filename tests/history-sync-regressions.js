const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {origin,serveSite}=require('./fixtures/site');
const image=fs.readFileSync(path.join(__dirname,'fixtures/mk1.png'));
const cloud=new Map();
let offline=false,dropNextUploadReply=false,uploadError='',mediaDownloads=0;
const preference={theme:'light',uiLocale:'zh',lang:'zh',tl:'zh',copyRefs:true,adult:false,ageConfirmedAt:null};

async function setup(browser,initial='alice') {
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let user=initial&&{id:initial,username:initial},disconnected=false;
  await page.addInitScript(()=>localStorage.setItem('introX','1'));
  await page.route(origin+'/**',serveSite());
  await page.route(origin+'/api/app/**',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname,method=req.method();
    const reply=(data,status=200)=>route.fulfill({status,json:{code:status===200?0:status,data,msg:'fixture error'}});
    if(p==='/api/app/auth/providers')return reply({linuxdo:{enabled:false}});
    if(p==='/api/app/me')return reply({user});
    if(p==='/api/app/auth/login'){user={id:req.postDataJSON().username,username:req.postDataJSON().username};return reply({user});}
    if(p==='/api/app/auth/logout'){user=null;return reply({});}
    if(!user)return reply(null,401);
    const owner=user.id;
    if(p==='/api/app/me/state')return reply({revision:1,state:{favorites:[],references:[],preferences:preference}});
    if(p==='/api/app/me/api-config')return reply({revision:1,config:{prov:'openai',hasKey:false}});
    if(p==='/api/app/me/api-key')return reply({key:''});
    if(p==='/api/app/me/free-generation')return reply({enabled:false,model:'',dailyLimit:0,remaining:0});
    if(p==='/api/app/me/materials/resolve')return reply({list:[]});
    if(p.startsWith('/api/app/me/history')) {
      if(offline||disconnected)return route.abort('internetdisconnected');
      const rows=cloud.get(owner)||new Map();cloud.set(owner,rows);
      if(p==='/api/app/me/history')return reply({list:[...rows.values()].map(({files,...row})=>row),next:''});
      if(method==='PUT'&&uploadError)return route.fulfill({status:503,json:{code:503,msg:uploadError}});
      const match=p.match(/^\/api\/app\/me\/history\/([^/]+)(?:\/media\/(image\d+))?$/);
      if(!match)return reply(null,404);
      const [,id,name]=match,previous=rows.get(id);
      if(name){if(!previous||previous.deleted)return reply(null,404);mediaDownloads++;return route.fulfill({body:previous.files[name],contentType:'image/png',headers:{'cache-control':'no-store'}});}
      let revision,operationId,t,metadata,files={};
      if(method==='PUT'){
        const form=await new Request(origin,{method:'POST',headers:{'content-type':req.headers()['content-type']},body:req.postDataBuffer()}).formData();
        metadata=JSON.parse(form.get('metadata'));revision=Number(form.get('revision'));operationId=form.get('operationId');t=metadata.t;
        for(const [key,value]of form)if(key.startsWith('image'))files[key]=Buffer.from(await value.arrayBuffer());
      }else({revision,operationId,t}=req.postDataJSON());
      if(previous?.operationId===operationId)return reply(previous);
      if((previous?.revision||0)!==revision)return reply(null,409);
      const row={id,t,revision:revision+1,operationId,deleted:method==='DELETE',metadata:metadata||null,files,
        media:Object.keys(files).map(name=>({name,url:'/api/app/me/history/'+id+'/media/'+name+'?revision='+(revision+1)}))};
      rows.set(id,row);
      if(method==='PUT'&&dropNextUploadReply){dropNextUploadReply=false;return route.abort('internetdisconnected');}
      return reply(row);
    }
    return reply(null,404);
  });
  await page.goto(origin+'/#history');
  await page.waitForFunction(()=>window.PoseWearAccount&&['guest','ready'].includes(PoseWearAccount.getSnapshot().status));
  return {context,page,errors,setOffline(value){disconnected=value;}};
}
async function settled(page){await page.waitForFunction(()=>PoseWearHistorySync.getSnapshot().status==='synced');}
async function record(page,t=1234567890.25){
  await page.evaluate(async({bytes,t})=>{
    const blob=new Blob([new Uint8Array(bytes)],{type:'image/png'});
    await WB.db.save({t,prompt:'keep this prompt',orig:null,prov:'openai',model:'fixture',label:'同步作品',mode:'tryon',adult:false,before:blob,after:blob,
      inputs:{persons:[{w:2,h:3},{blob}],garments:[{name:'private.jpg',blob}],poses:[],exprs:[],extraRefs:[],ar:'1:1',lang:'en',bm:'each'}});
  },{bytes:[...image],t});
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const first=await setup(browser,null),p=first.page;
    // A pre-upgrade account database keeps its name, record key and image bytes.
    await p.evaluate(async bytes=>{
      const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('lk-studio-user-alice',1);q.onupgradeneeded=()=>q.result.createObjectStore('h',{keyPath:'t'});q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
      await new Promise((resolve,reject)=>{const tx=db.transaction('h','readwrite');tx.objectStore('h').put({t:1000,mode:'gen',prompt:'old local record',after:new Blob([new Uint8Array(bytes)],{type:'image/png'})});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();
      await PoseWearAccount.signIn({username:'alice',password:'fixture'});
    },[...image]);
    await settled(p);assert.equal(cloud.get('alice').size,1,'migrated existing member record');
    await p.evaluate(async()=>{const [r]=await WB.db.hist();await WB.db.tx('readwrite',s=>{s.clear();s.put({...r,prompt:'replacement in one transaction'});});});
    await settled(p);
    const replaced=[...cloud.get('alice').values()].find(r=>r.t===1000);
    assert.equal(replaced.deleted,false);assert.equal(replaced.metadata.prompt,'replacement in one transaction');
    await record(p);await settled(p);
    const stored=[...cloud.get('alice').values()].find(r=>r.t===1234567890.25);
    assert.ok(stored);assert.deepEqual(stored.files.image0,image);assert.deepEqual(stored.files.image1,image);
    assert.equal(stored.metadata.inputs.garments[0].blob.$pwHistoryBlob,'image3');
    const second=await setup(browser),p2=second.page;await settled(p2);
    const restored=await p2.evaluate(async()=>{const r=(await WB.db.hist()).find(r=>r.t===1234567890.25);return {prompt:r.prompt,after:[...new Uint8Array(await r.after.arrayBuffer())],garment:[...new Uint8Array(await r.inputs.garments[0].blob.arrayBuffer())]};});
    assert.equal(restored.prompt,'keep this prompt');assert.deepEqual(Buffer.from(restored.after),image);assert.deepEqual(Buffer.from(restored.garment),image);
    const downloaded=mediaDownloads;await p2.evaluate(()=>PoseWearHistorySync.sync());await settled(p2);
    assert.equal(mediaDownloads,downloaded,'unchanged records do not download images again');
    await p2.evaluate(()=>WB.db.del(1234567890.25));await settled(p2);
    await p.evaluate(()=>PoseWearHistorySync.sync());await settled(p);
    assert.equal(await p.evaluate(async()=>(await WB.db.hist()).some(r=>r.t===1234567890.25)),false,'remote deletion propagates');
    // Explicit undo can restore a known tombstone, whereas stale uploads cannot.
    await record(p);await settled(p);await p2.evaluate(()=>PoseWearHistorySync.sync());await settled(p2);
    assert.equal(await p2.evaluate(async()=>(await WB.db.hist()).length),2);
    second.setOffline(true);
    await p2.evaluate(async()=>{const r=(await WB.db.hist()).find(r=>r.t===1234567890.25);await WB.db.put({...r,label:'offline stale edit'});});
    await p2.waitForFunction(()=>PoseWearHistorySync.getSnapshot().status==='error');
    await p.evaluate(()=>WB.db.del(1234567890.25));await settled(p);
    second.setOffline(false);await p2.evaluate(()=>PoseWearHistorySync.sync());await settled(p2);
    assert.equal(await p2.evaluate(async()=>(await WB.db.hist()).some(r=>r.t===1234567890.25)),false,'offline stale edit cannot resurrect remote deletion');
    dropNextUploadReply=true;await record(p,2500);
    await p.waitForFunction(()=>PoseWearHistorySync.getSnapshot().status==='error');
    const committed=[...cloud.get('alice').values()].find(r=>r.t===2500);
    assert.ok(committed,'server committed before connection dropped');
    await p.evaluate(()=>PoseWearHistorySync.sync());await settled(p);
    assert.equal([...cloud.get('alice').values()].find(r=>r.t===2500).revision,1,'lost upload response retry is idempotent');
    uploadError="Error 1064 (42000): SQL syntax near 'OFFSET ?' at line 1";
    await record(p,2600);
    await p.waitForFunction(()=>PoseWearHistorySync.getSnapshot().status==='error');
    await p.evaluate(()=>APP.setTab('account'));
    assert.equal(await p.locator('#accountMemberSync').getAttribute('data-status'),'error','history failure cannot show a healthy account badge');
    assert.equal(await p.locator('#accountSync').textContent(),'生成记录同步失败');
    assert.equal(await p.locator('#accountServiceError').textContent(),uploadError,'server error stays visible');
    assert.equal(await p.locator('#accountRetry').isVisible(),true);
    assert.equal(await p.evaluate(async()=>(await WB.db.hist()).some(r=>r.t===2600)),true,'failed SQL upload keeps local history');
    assert.equal([...cloud.get('alice').values()].some(r=>r.t===2600),false);
    for(const width of [1440,390,320])for(const locale of ['zh','en','ja','vi']) {
      await p.setViewportSize({width,height:1000});await p.evaluate(locale=>PWLocale.select(locale),locale);
      assert.equal(await p.locator('#accountSync').textContent(),await p.evaluate(()=>PWLocale.t('生成记录同步失败')));
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`account sync error overflow ${width}/${locale}`);
    }
    await p.setViewportSize({width:1440,height:1000});await p.evaluate(()=>PWLocale.select('zh'));
    uploadError='';await p.locator('#accountRetry').click();await settled(p);
    await p.waitForFunction(()=>document.querySelector('#accountMemberSync').dataset.status==='idle');
    assert.equal(await p.locator('#accountServiceError').textContent(),'');
    assert.equal(await p.locator('#accountRetry').isHidden(),true);
    assert.equal([...cloud.get('alice').values()].some(r=>r.t===2600&&!r.deleted),true,'account retry uploads preserved history');
    await p.evaluate(()=>APP.setTab('history'));
    offline=true;await record(p,2000);await p.evaluate(()=>PoseWearHistorySync.sync());
    await p.waitForFunction(()=>PoseWearHistorySync.getSnapshot().status==='error');
    assert.equal(await p.evaluate(async()=>(await WB.db.hist()).some(r=>r.t===2000)),true,'offline record stays local');
    assert.equal(await p.locator('.history-sync').first().textContent().then(t=>t.includes('待同步操作已保留')),true);
    offline=false;await p.evaluate(()=>dispatchEvent(new Event('online')));await settled(p);
    assert.ok([...cloud.get('alice').values()].some(r=>r.t===2000&&!r.deleted));
    await p2.evaluate(()=>WB.db.clear());await settled(p2);await p.evaluate(()=>PoseWearHistorySync.sync());await settled(p);
    // The other device had not downloaded the just-created offline record before
    // clearing, so it clears only records it actually knew about.
    assert.deepEqual((await p.evaluate(async()=>(await WB.db.hist()).map(r=>r.t))).sort(),[2000,2500,2600]);
    await p.evaluate(async()=>{await PoseWearAccount.signOut();await PoseWearAccount.signIn({username:'bob',password:'fixture'});});await settled(p);
    assert.equal(await p.evaluate(async()=>(await WB.db.hist()).length),0,'account cache isolated');
    assert.equal(cloud.get('bob').size,0,'no old account records uploaded to next account');
    const guest=await setup(browser,null);await record(guest.page,3333);assert.equal(guest.page&&await guest.page.evaluate(()=>PoseWearHistorySync.getSnapshot().status),'guest');
    assert.equal(cloud.get('alice').has('3333'),false);
    for(const width of [1440,390,320])for(const locale of ['zh','en','ja','vi']){
      await p.setViewportSize({width,height:1000});await p.evaluate(locale=>PWLocale.select(locale),locale);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`history overflow ${width}/${locale}`);
    }
    assert.deepEqual([...first.errors,...second.errors,...guest.errors],[]);
    console.log('PASS history migration, image and parameter synchronization, delete/undo/clear, offline retry, guest/member isolation and responsive locales');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
