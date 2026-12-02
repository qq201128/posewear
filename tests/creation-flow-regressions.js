const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite, openStudioPanel, chooseStudioOption} = require('./fixtures/site');

const image = fs.readFileSync(path.join(__dirname,'fixtures/mk1.png'));
const base = {t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const catalogs = {
  'poses.json': [{...base,id:'pose',no:'P001',zh:'站姿',en:'standing',cat:'站姿',line:'全身',angles:[
    {...base,zh:'正面',en:'front view'}, {...base,zh:'侧面',en:'side view'},
  ]}],
  'costumes.json': Array.from({length:3},(_,index)=>({...base,id:'dress'+index,ti:'服装'+index,zh:'服装'+index,en:'outfit '+index,cat:'春季'})),
  'props.json': [{...base,id:'guitar',ti:'木吉他',zh:'木吉他',en:'wooden guitar',cat:'乐器',angles:[{...base,zh:'正面',en:'front view'}]}],
};

async function contextFor(browser,width,withKey=true) {
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',serveSite(catalogs));
  await require('./fixtures/member-uploads').memberUploads(context);
  await context.addInitScript(withKey=>{
    if(withKey)localStorage.wbCfg=JSON.stringify({prov:'openai',key:'sk-test-flow',proxy:false});
  },withKey);
  return context;
}

async function library(page,tab) {
  await require('./fixtures/site').navigateLibrary(page,tab);
  try { await page.locator('#grid .card').first().waitFor(); }
  catch(error) {
    console.error('Library state',await page.evaluate(()=>({tab:APP.st.tab,q:APP.st.q,filters:APP.st.f,size:APP.st.list.length,classes:document.body.className,empty:document.querySelector('#empty').textContent})));
    throw error;
  }
}

async function settings(page,width) {
  await openStudioPanel(page,'studioOptions');
}

async function selectCard(page,card,width) {
  if(width<=1023) {
    await card.locator('.mobile-card-menu summary').click();
    await card.locator('[data-mobile-action=sel]').click();
  } else await card.locator('[data-a=sel]').click();
}

async function journey(browser,width) {
  const context=await contextFor(browser,width);
  try {
    let requests=0;
    await context.route('**/api.openai.com/**',route=>{
      requests++;
      return route.fulfill({json:{data:[{b64_json:image.toString('base64')}]}});
    });
    const page=await context.newPage();
    page.setDefaultTimeout(10000);
    const errors=[];
    page.on('pageerror',error=>{errors.push(error.message);console.error('Page error:',error.message);});
    await page.goto(origin+'/#pose');
    const pose=page.locator('#grid .card').first();
    if(width<=1023) {
      await pose.locator('.phk').click();
      await page.locator('#lbSide [data-ai="1"]').click();
      await page.keyboard.press('Escape');
    } else await pose.locator('[data-a=ang][data-i="1"]').click();
    await pose.hover();
    if(width<=1023) {
      await selectCard(page,pose,width);
    } else await pose.locator('[data-a=try]').click();
    assert.equal(await page.evaluate(()=>APP.st.tab),'pose','Selecting a reference must keep the library open');
    assert.ok(await page.locator('#tray').isHidden(), 'Selecting references only updates the compact strip');
    assert.equal(await page.locator('#quickGeneration').getAttribute('open'),null);
    await library(page,'costume');
    await page.locator('#q').fill('服装');
    const outfit=page.locator('#grid .card').first();
    await outfit.hover();
    await selectCard(page,outfit,width);
    assert.equal(requests,0,'Picking references must not generate');
    await page.locator('#composeFab').click();
    await page.waitForFunction(()=>APP.st.tab==='studio'&&WB._W.garments.length===1);
    assert.deepEqual(await page.evaluate(()=>WB._W.poses.map(ref=>[ref.k,ref.ai])),[['p:pose',1]]);
    assert.ok(await page.locator('#tray').isHidden(),'Reference basket closes when creation starts');
    assert.ok(await page.locator('#studioStart').isHidden());
    await page.locator('#wbFile').setInputFiles({name:'person.png',mimeType:'image/png',buffer:fs.readFileSync(path.join(__dirname,'fixtures/person.png'))});
    await page.waitForFunction(()=>WB._W.persons.length===1);
    await page.locator('#wbPrompt').fill('Keep my exact composition and wording.');
    await settings(page,width);
    await chooseStudioOption(page,'wbAR','4:3');
    await chooseStudioOption(page,'wbN','2');
    await openStudioPanel(page,'studioReferences');
    await page.locator('#studioBrowse').click();
    await page.waitForFunction(()=>APP.st.tab==='costume');
    assert.equal(await page.locator('#q').inputValue(),'服装','Returning must restore the library search');
    assert.deepEqual(await page.evaluate(()=>APP.st.sel.filter(key=>!key.startsWith('r:user_'))),['c:dress0','p:pose']);
    assert.equal(await page.evaluate(()=>APP.st.sel.filter(key=>key.startsWith('r:user_')).length),1,'Uploaded subject is a reusable private reference');
    await library(page,'prop');
    await page.locator('#grid .card').first().hover();
    await selectCard(page,page.locator('#grid .card').first(),width);
    await page.locator('#composeFab').click();
    await page.waitForFunction(()=>APP.st.tab==='studio'&&WB._W.extraRefs.length===1);
    assert.equal(await page.locator('#wbPrompt').inputValue(),'Keep my exact composition and wording.');
    assert.equal(await page.locator('#wbAR').inputValue(),'4:3');
    assert.equal(await page.locator('#wbN').inputValue(),'2');
    assert.ok(await page.evaluate(()=>WB._W.persons[0].k.startsWith('r:user_')),'Uploaded private subject must survive adding references');
    await page.locator('#wbGo').click();
    await page.waitForFunction(()=>WB._W.results.length===2&&!WB._W.busy);
    assert.equal(requests,2);
    assert.match(await page.locator('#wbAfter').getAttribute('src'),/^blob:/);
    const stored=await page.evaluate(()=>WB.db.hist());
    assert.equal(stored.length,2);
    await require('./fixtures/site').navigatePersonal(page,'history');
    await page.locator('#histGrid .hist-card').first().waitFor();
    assert.equal(await page.locator('#histGrid .hist-card').count(),2);
    assert.deepEqual(errors,[]);
    console.log('PASS '+width+'px select → create → add references → generate → history');
  } finally {await context.close();}
}

async function limitsAndEmpty(browser) {
  const context=await contextFor(browser,1440,false);
  try {
    const page=await context.newPage();
    await page.goto(origin+'/#studio');
    await page.locator('#studioStart').waitFor({state:'attached'});
    assert.equal(await page.locator('#wbExamples').getAttribute('open'),null);
    assert.equal(await page.locator('#wbPrompt').inputValue(),'');
    await page.locator('#studioBrowse').click();
    await library(page,'costume');
    for(const card of await page.locator('#grid .card').all()) {
      await card.hover();
      await card.locator('[data-a=sel]').click();
    }
    await page.locator('#composeFab').click();
    await page.locator('#basketHint').filter({hasText:'最多选择 2 张'}).waitFor();
    assert.equal(await page.evaluate(()=>APP.st.tab),'costume');
    assert.equal(await page.evaluate(()=>APP.st.sel.length),3,'No reference may be silently discarded');
    await page.locator('#trayItems [data-k="c:dress2"]').click();
    await page.locator('#tgStudio').click();
    await page.waitForFunction(()=>APP.st.tab==='studio'&&WB._W.garments.length===2);
    assert.equal(await page.locator('#wbGo').textContent(),'生成');
    await page.locator('#wbGo').click();
    await page.locator('#cfg').waitFor({state:'visible'});
    console.log('PASS empty start, explicit limits and service setup action');
  } finally {await context.close();}
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    for(const width of [1440,390])await journey(browser,width);
    await limitsAndEmpty(browser);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
