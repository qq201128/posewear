const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {origin,serveSite} = require('./fixtures/site');

const item = (id,adult=false) => ({id,no:id,cat:'站姿',line:'全身',zh:id,en:id,a:adult?1:0,
  angles:[{zh:'正面',en:'front',t:'/fixture.png',i:'/fixture.png',o:'/fixture.png'}]});
const safe=item('safe'),restricted=item('restricted',true);
const restrictedDepth={...item('unflagged-depth'),line:'全身·性感',pack:'gia-depth'};
const prefs={theme:'light',uiLocale:'zh',lang:'zh',tl:'zh',copyRefs:true,adult:false,ageConfirmedAt:null};

(async()=>{
  const browser=await chromium.launch();
  const context=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce',viewport:{width:1366,height:900}});
  try {
    const page=await context.newPage(),errors=[];page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',serveSite({'poses.json':[safe,restricted],'depths.json':{items:[safe,restrictedDepth]}}));
    let user=null,state={favorites:[],references:[],preferences:{...prefs}},revision=0,providerRequests=0,deny=false,unavailable=false;
    await page.route('**/api/app/**',route=>{
      const req=route.request(),p=new URL(req.url()).pathname,body=req.method()==='GET'?null:req.postDataJSON();
      const result=data=>route.fulfill({json:{code:0,data}}),forbidden=()=>route.fulfill({status:403,json:{code:403,msg:'审批未通过'}});
      if(p==='/api/app/me')return result({user});
      if(p==='/api/app/me/state'){if(body){state=body.state;revision++}return result({state,revision})}
      if(p==='/api/app/me/api-config')return result({revision:0,config:{prov:'openai',base:'',model:'',field:'image[]',proto:'edits',proxy:false,hasKey:false}});
      if(p==='/api/app/me/api-key')return result({key:''});
      if(p==='/api/app/me/adult-access'){
        if(unavailable)return route.fulfill({status:503,json:{code:503,msg:'permission service unavailable'}});
        if(!user)return forbidden();
        if(body){user.adultAccess.status='pending';return result({user})}
        return result({user,enabled:!deny&&user.adultAccess.status==='approved'&&state.preferences.adult});
      }
      if(p==='/api/app/me/adult-preference'){
        if(!user||body.enabled&&(user.adultAccess.status!=='approved'||deny))return forbidden();
        state.preferences.adult=body.enabled;state.preferences.ageConfirmedAt=Date.now();revision++;return result({user,state,revision});
      }
      if(p==='/api/app/catalog/poses')return !deny&&user?.adultAccess.status==='approved'&&state.preferences.adult?route.fulfill({json:[restricted]}):forbidden();
      if(p==='/api/app/catalog/depths')return !deny&&user?.adultAccess.status==='approved'&&state.preferences.adult?route.fulfill({json:{items:[restrictedDepth]}}):forbidden();
      if(p.startsWith('/api/app/catalog/'))return !deny&&user?.adultAccess.status==='approved'&&state.preferences.adult?route.fulfill({json:[]}):forbidden();
      if(p==='/api/app/auth/logout'){user=null;state.preferences.adult=false;return result({})}
      return route.fulfill({status:404,json:{code:404,msg:p}});
    });
    await page.route('**/api.openai.com/**',route=>{providerRequests++;return route.abort()});
    await context.addInitScript(()=>{localStorage.adult='true';localStorage.ageOk='true';localStorage.ageConfirmedAt='1'});
    await page.goto(origin+'/#pose');await page.waitForFunction(()=>window.APP&&PoseWearAccount.getSnapshot().status==='guest');
    assert.equal(await page.evaluate(()=>APP.st.adult),false,'forged local flags must fail closed');
    assert.equal(await page.locator('[data-k="p:restricted"]').count(),0);
    await page.evaluate(()=>APP.setTab('depth'));
    await page.waitForFunction(()=>APP.st.tab==='depth'&&!document.querySelector('#grid').classList.contains('gbusy'));
    assert.equal(await page.locator('[data-k="d:unflagged-depth"]').count(),0,'Missing/false adult flag cannot expose a restricted depth series');
    assert.equal(await page.evaluate(()=>!!APP.ITEMS['d:unflagged-depth']),false,'Restricted depth never reaches the usable item registry');
    assert.equal(await page.evaluate(item=>APP.ok(item),restrictedDepth),false);
    const depthDenied=await page.evaluate(async()=>{const out=await WB.quick({selection:{pose:[{k:'d:unflagged-depth',ai:0}]},prompt:'test'});return out.errs.length});
    assert.ok(depthDenied);assert.equal(providerRequests,0,'Restricted depth cannot be submitted for generation');
    await page.evaluate(()=>APP.setTab('pose'));
    await page.evaluate(()=>{APP.st.adult=true});
    assert.equal(await page.evaluate(()=>APP.ok({a:1})),false,'mutating app state cannot authorize content');
    await page.evaluate(()=>APP.setAdultAccess(false));
    assert.equal(await page.locator('#top #adultSw').count(),0);
    await page.locator('#personalMenu').click();
    assert.equal(await page.locator('#adultSw').isVisible(),false);
    await page.locator('#accountContentAccess > summary').click();
    await page.locator('#adultSw').click();assert.equal(await page.locator('#ageY').textContent(),'去登录');
    await page.locator('#ageY').click();await page.waitForFunction(()=>APP.st.tab==='account');
    user={id:'adult-member',username:'adult-member',createdAt:'2026-12-01',adultAccess:{status:'none'}};
    await page.evaluate(()=>PoseWearAccount.refresh());
    assert.equal(await page.locator('#adultSw').isVisible(),false,'Changing identity collapses content access');
    await page.locator('[data-account-section=preferences]').click();
    await page.locator('#accountContentAccess > summary').click();
    await page.locator('#adultSw').click();await page.locator('#ageY').click();
    await page.waitForFunction(()=>PoseWearAccount.getSnapshot().user.adultAccess.status==='pending');
    assert.equal(await page.evaluate(()=>APP.st.adult),false,'application cannot enable adult content');
    await page.locator('#ageY').click();assert.equal(await page.evaluate(()=>APP.st.adult),false,'pending refresh cannot enable adult content');
    await page.locator('#ageX').click();
    user.adultAccess.status='rejected';await page.evaluate(()=>PoseWearAccount.refresh());
    await assert.rejects(()=>page.evaluate(()=>PoseWearAccount.setAdultEnabled(true)),/审批未通过/);
    user.adultAccess.status='approved';await page.evaluate(()=>PoseWearAccount.refresh());
    assert.equal(await page.evaluate(()=>APP.st.adult),false,'approval does not automatically enable');
    await page.evaluate(()=>{localStorage.adult='true';APP.setAdultAccess(true)});
    assert.equal(await page.evaluate(()=>APP.st.adult),false,'approved member must enable the server preference');
    await page.locator('#adultSw').click();await page.locator('#ageY').click();
    await page.waitForFunction(()=>document.querySelector('#ageBox').hidden || document.querySelector('#ageY').disabled===false);
    await page.evaluate(async()=>{await APP.setTab('pose');await APP.load('pose')});
    await page.waitForFunction(()=>APP.ITEMS['p:restricted']&&APP.st.adult).catch(async error=>{console.error(await page.evaluate(()=>({snapshot:PoseWearAccount.getSnapshot(),adult:APP.st.adult,keys:Object.keys(APP.ITEMS),dialog:document.querySelector('#ageP').textContent,toast:document.querySelector('#toast').textContent})),errors);throw error});
    assert.equal(await page.evaluate(()=>APP.ok(APP.ITEMS['p:restricted'])),true);
    await page.evaluate(async()=>{APP.toggleSel('p:restricted');await WB.pick(APP.ITEMS['p:restricted'])});
    assert.equal(await page.evaluate(()=>WB._W.poses.length),1);
    await page.evaluate(async()=>{await APP.load('depth');await WB.pick(APP.ITEMS['d:unflagged-depth'])});
    assert.equal(await page.evaluate(()=>APP.ITEMS['d:unflagged-depth'].a),1,'Approved depth is normalized for saved references and history');
    await page.evaluate(()=>PoseWearAccount.setAdultEnabled(false));
    assert.equal(await page.evaluate(()=>!!APP.ITEMS['p:restricted']),false);
    assert.equal(await page.evaluate(()=>!!APP.ITEMS['d:unflagged-depth']),false,'Disabling 18+ also clears legacy unflagged depth');
    assert.equal(await page.evaluate(()=>WB._W.poses.length),0,'disable clears studio references');
    assert.equal(await page.evaluate(()=>APP.st.sel.includes('p:restricted')),false);
    const denied=await page.evaluate(async()=>{const out=await WB.quick({selection:{pose:[{k:'p:restricted',ai:0}]},prompt:'test'});return out.errs.map(error=>error.message)});
    assert.ok(denied.length);assert.equal(providerRequests,0,'denied references never reach provider');
    const restore=await page.evaluate(async()=>{try{await WB.restoreRecord({adult:true,inputs:{poses:[{k:'p:restricted'}]}});return false}catch{return true}});
    assert.equal(restore,true,'saved records cannot restore restricted references');
    await page.evaluate(()=>PoseWearAccount.setAdultEnabled(true));await page.evaluate(()=>APP.load('pose'));
    deny=true;user.adultAccess.status='none';
    await assert.rejects(()=>page.evaluate(()=>PoseWearAccount.verifyAdultAccess()),/关闭或撤销/);
    assert.equal(await page.evaluate(()=>APP.st.adult),false);assert.equal(await page.evaluate(()=>!!APP.ITEMS['p:restricted']),false);
    assert.equal(await page.evaluate(()=>APP.recordAllowed({adult:true})),false);
    user.adultAccess.status='approved';deny=false;state.preferences.adult=false;
    await page.evaluate(()=>PoseWearAccount.refresh());await page.evaluate(()=>PoseWearAccount.setAdultEnabled(true));
    unavailable=true;await assert.rejects(()=>page.evaluate(()=>PoseWearAccount.verifyAdultAccess()),/unavailable/);
    assert.equal(await page.evaluate(()=>APP.st.adult),false,'permission service failures must close access');
    unavailable=false;await page.evaluate(()=>PoseWearAccount.refresh());
    await page.evaluate(()=>PoseWearAccount.signOut());assert.equal(await page.evaluate(()=>APP.st.adult),false);
    assert.deepEqual(errors,[]);
    console.log('PASS: guest tampering, application, pending/rejected, approval/off, enabled access, disable, saved records, generation denial, revocation and logout');
  } finally {await context.close();await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
