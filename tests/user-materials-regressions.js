const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {chromium} = require('playwright');
const {origin,serveSite} = require('./fixtures/site');
const image = fs.readFileSync(path.join(__dirname,'fixtures/mk1.png'));
const records = new Map(), uploads = [];
const preference = {theme:'light',uiLocale:'zh',lang:'zh',tl:'zh',copyRefs:true,adult:false,ageConfirmedAt:null};
const states = new Map();
let delayUpload = false;

async function setup(browser, initial = null) {
  const context = await browser.newContext({viewport:{width:1440,height:1100}}), page = await context.newPage();
  let user = initial && {id:initial,username:initial,createdAt:'2026-12-01'};
  const errors = []; page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>localStorage.setItem('introX','1'));
  await page.route(origin+'/**',serveSite());
  await page.route(origin+'/api/app/**',async route=>{
    const request = route.request(), url = new URL(request.url()), pathname = url.pathname, method = request.method();
    const reply = (data,status=200)=>route.fulfill({status,json:{code:status===200?0:status,data,msg:'fixture error'}});
    if (pathname==='/api/app/auth/providers') return reply({linuxdo:{enabled:false}});
    if (pathname==='/api/app/auth/login') {user={id:request.postDataJSON().username,username:request.postDataJSON().username};return reply({user});}
    if (pathname==='/api/app/auth/logout') {user=null;return reply({});}
    if (pathname==='/api/app/me') return reply({user});
    if (!user) return reply(null,401);
    const owner = user.id;
    const state = states.get(owner)||{revision:1,state:{favorites:[],references:[],preferences:{...preference}}};states.set(owner,state);
    if (pathname==='/api/app/me/state') {if(method==='PUT'){state.revision++;state.state=request.postDataJSON().state;}return reply(state);}
    if (pathname==='/api/app/me/api-config') return reply({revision:1,config:{prov:'openai',field:'image[]',proto:'edits',hasKey:false}});
    if (pathname==='/api/app/me/api-key') return reply({key:''});
    if (pathname==='/api/app/me/free-generation') return reply({enabled:false,model:'',dailyLimit:0,used:0,reserved:0,remaining:0,resetsAt:'2026-12-03T00:00:00+08:00'});
    if (pathname==='/api/app/me/history') return reply({list:[],next:''});
    if (pathname==='/api/app/me/materials/resolve') {
      const keys = request.postDataJSON().keys;
      return reply({list:[...records.values()].filter(row=>row.owner===owner&&!row.removedAt&&!row.disabled&&keys.includes(({portrait:'r:',costume:'c:',pose:'p:'})[row.type]+row.payload.id))});
    }
    if (pathname==='/api/app/me/materials') {
      if (method==='POST') {
        const body = request.postDataBuffer(), kind = body.toString().match(/name="type"\r\n\r\n(\w+)/)?.[1];
        assert.ok(body.includes(image),'original file bytes reach backend');
        assert.ok(['portrait','costume','pose'].includes(kind)); uploads.push({owner,kind});
        if(delayUpload)await new Promise(resolve=>setTimeout(resolve,350));
        const id=randomUUID(),base='/api/app/me/materials/'+id+'/media/';
        const row={id,owner,type:kind,revision:1,disabled:false,payload:{id:'user_'+id,ti:kind==='portrait'?'face':'dress',cat:'',catEn:'',kw:'',zh:'',en:'',ja:'',t:base+'t',m:base+'m',i:base+'i',o:base+'o'}};
        if(kind==='pose'){row.payload.ti='pose';row.payload.line='';row.payload.lineEn='';row.payload.angles=[{zh:'上传视角',en:'Uploaded view',ja:'アップロード画像',t:base+'t',m:base+'m',i:base+'i',o:base+'o'}];}
        records.set(id,row);return reply(row);
      }
      const list=[...records.values()].filter(row=>row.owner===owner&&!row.removedAt&&(!url.searchParams.get('type')||row.type===url.searchParams.get('type')));
      return reply({list,total:list.length,page:1,pageSize:20});
    }
    const match=pathname.match(/^\/api\/app\/me\/materials\/([^/]+)(?:\/media\/(\w+))?$/);
    if(match){
      const row=records.get(match[1]);if(!row||row.owner!==owner||row.removedAt)return reply(null,404);
      if(match[2])return row.disabled?reply(null,404):route.fulfill({body:image,contentType:'image/png',headers:{'cache-control':'no-store'}});
      const input=request.postDataJSON();if(input.revision!==row.revision)return reply(null,409);
      row.revision++;
      if(method==='DELETE'){row.removedAt=new Date().toISOString();return reply({});}
      Object.assign(row.payload,input.payload);return reply(row);
    }
    return reply(null,404);
  });
  await page.goto(origin+(initial?'/#account':'/#studio'));
  await page.waitForFunction(()=>window.PoseWearAccount && ['guest','ready'].includes(PoseWearAccount.getSnapshot().status));
  return {context,page,errors};
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const first=await setup(browser),page=first.page;
    await page.evaluate(()=>document.getElementById('wbFile').click());
    await page.waitForFunction(()=>document.body.dataset.tab==='account');assert.equal(uploads.length,0);
    await page.evaluate(()=>PoseWearAccount.signIn({username:'alice',password:'fixture-password'}));
    await page.evaluate(()=>APP.setTab('studio'));
    const file={name:'test.jpg',mimeType:'image/jpeg',buffer:image};
    await page.locator('#wbFile').setInputFiles(file);
    await page.waitForFunction(()=>WB._W.persons.length===1);
    await page.locator('#wbGFile').setInputFiles(file);
    await page.waitForFunction(()=>WB._W.garments.length===1);
    await page.locator('#wbPoFile').setInputFiles(file);await page.waitForFunction(()=>WB._W.poses.length===1);
    assert.deepEqual(uploads.map(row=>row.kind),['portrait','costume','pose']);
    assert.ok(await page.evaluate(()=>WB._W.poses[0].k.startsWith('p:user_')&&APP.ITEMS[WB._W.poses[0].k].angles.length===1));
    for(const width of [1440,390,320])for(const locale of ['zh','en','ja','vi']){
      await page.setViewportSize({width,height:1100});await page.evaluate(locale=>PWLocale.select(locale),locale);
      await page.evaluate(()=>document.getElementById('studioReferences').open=true);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`pose upload overflow ${width}/${locale}`);
    }
    await page.setViewportSize({width:1440,height:1100});await page.evaluate(()=>PWLocale.select('zh'));
    assert.ok(await page.evaluate(()=>WB._W.persons[0].k.startsWith('r:user_')&&!WB._W.persons[0].blob));
    const copied=await page.evaluate(async()=>{let output;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{output=text;}}});await WB.copyStudioBrief('test prompt',WB._W,'en');return output;});
    assert.ok(copied.includes('Attach this image separately.'));assert.ok(!copied.includes('/api/app/me/materials'));
    await page.evaluate(()=>APP.setTab('account'));
    await page.locator('[data-account-section=materials]').click();
    await page.waitForSelector('#myMaterialGrid [data-edit]');await page.locator('#myMaterialGrid [data-edit]').click();
    await page.locator('#myMaterialEdit [name=ti]').fill('Private portrait');
    await page.locator('#myMaterialEdit [name=en]').fill('portrait reference');
    await page.locator('#myMaterialEdit [type=submit]').click();
    await page.waitForFunction(()=>!document.getElementById('myMaterialEdit').open);
    assert.equal([...records.values()].find(row=>row.type==='portrait').payload.en,'portrait reference');
    for(const width of [1440,390,320])for(const locale of ['zh','en','ja','vi']){
      await page.setViewportSize({width,height:1100});await page.evaluate(locale=>PWLocale.select(locale),locale);
      await page.locator('#myMaterials').scrollIntoViewIfNeeded();
      assert.equal(await page.locator('#myMaterials').isVisible(),true,'my materials visible on mobile');
      await page.waitForFunction(()=>{const bounds=document.querySelector('[data-account-section=materials]').getBoundingClientRect();return bounds.x>=0 && bounds.right<=innerWidth+1;});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`overflow ${width}/${locale}`);
    }
    const output=path.join(__dirname,'../.local/user-materials-qa');fs.mkdirSync(output,{recursive:true});
    await page.screenshot({path:path.join(output,'mobile.png'),fullPage:true});
    await page.setViewportSize({width:1440,height:1100});await page.evaluate(()=>PWLocale.select('zh'));
    await page.screenshot({path:path.join(output,'desktop.png'),fullPage:true});
    const second=await setup(browser,'alice');await second.page.evaluate(()=>APP.setTab('account'));
    await second.page.locator('[data-account-section=materials]').click();
    await second.page.waitForSelector('#myMaterialGrid [data-use]');assert.equal(await second.page.locator('#myMaterialGrid strong').textContent(),'Private portrait');
    await second.page.locator('#myMaterialType').selectOption('costume');
    await second.page.waitForFunction(()=>document.querySelector('#myMaterialGrid strong')?.textContent==='dress');
    await second.page.locator('#myMaterialGrid [data-use]').click();await second.page.waitForFunction(()=>WB._W.garments.length===1);
    await second.page.evaluate(()=>WB.openPicker('portrait'));
    await second.page.locator('[data-private-source=private]').click();
    await second.page.waitForSelector('#pkG [data-k^="r:user_"]');await second.page.locator('#pkX').click();
    await second.page.evaluate(()=>APP.setTab('account'));await second.page.locator('#myMaterialType').selectOption('pose');
    await second.page.waitForFunction(()=>document.querySelector('#myMaterialGrid strong')?.textContent==='pose');
    await second.page.locator('#myMaterialGrid [data-use]').click();await second.page.waitForFunction(()=>WB._W.poses.length===1);
    assert.ok(await second.page.evaluate(()=>document.getElementById('wbPrompt').value.includes('uploaded pose reference')),'private pose included in generation prompt');
    await second.page.evaluate(()=>WB.openPicker('pose'));await second.page.locator('[data-private-source=private]').click();
    await second.page.waitForSelector('#pkG [data-k^="p:user_"]');await second.page.locator('#pkX').click();
    const third=await setup(browser,'bob');await third.page.evaluate(()=>APP.setTab('account'));
    await third.page.locator('[data-account-section=materials]').click();
    await third.page.waitForSelector('#myMaterials');assert.equal(await third.page.locator('#myMaterialGrid [data-use]').count(),0);
    await second.page.evaluate(()=>APP.setTab('account'));await second.page.locator('#myMaterialType').selectOption('costume');
    await second.page.waitForSelector('#myMaterialGrid [data-remove]');second.page.once('dialog',dialog=>dialog.accept());await second.page.locator('#myMaterialGrid [data-remove]').click();
    await second.page.waitForFunction(()=>document.getElementById('myMaterialGrid').childElementCount===0);
    assert.ok([...records.values()].some(row=>row.type==='costume'&&row.removedAt),'removed server record retained');
    delayUpload=true;await page.evaluate(()=>APP.setTab('studio'));
    await page.locator('#wbGFile').setInputFiles(file);await page.waitForFunction(()=>window.PoseWearUserMaterials);
    await page.evaluate(async()=>{await PoseWearAccount.signOut();await PoseWearAccount.signIn({username:'bob',password:'fixture-password'});});
    await page.waitForTimeout(450);
    assert.equal(await page.evaluate(()=>WB._W.garments.length+WB._W.persons.length),0,'old upload not added to next account');
    assert.equal(await page.evaluate(()=>Object.values(APP.ITEMS).some(row=>row.pwPrivate)),false,'old private cache cleared');
    assert.deepEqual([...first.errors,...second.errors,...third.errors],[]);
    console.log('PASS private uploads, original bytes, reusable references, editable fields, cross-device state, account isolation, removal retention, four locales and mobile layout');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
