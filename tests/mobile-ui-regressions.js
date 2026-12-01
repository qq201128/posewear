const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const {origin,serveSite,openStudioPanel,chooseStudioOption}=require('./fixtures/site');
const output=path.resolve(__dirname,'../.local/ui-22-24-qa');
const img={t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const catalogs={
  'poses.json':Array.from({length:5},(_,i)=>({id:'pose'+i,no:String(i),zh:'站姿'+i,en:'standing '+i,cat:'站姿',line:'全身',angles:['正面','侧面'].map(zh=>({...img,zh,en:zh}))})),
  'portraits.json':[{...img,id:'person',zh:'人像',en:'Portrait',ti:'人像',sec:'正脸',kw:'adult woman, portrait'}],
  'costumes.json':Array.from({length:12},(_,i)=>({...img,id:'coat'+i,ti:'服装参考'+i,zh:'服装参考'+i,en:i%2?'shirt spring':'coat winter',kw:i%2?'white shirt':'black coat',cat:i%2?'春季':'冬季'})),
};
async function accountApi(page) {
  let user=null;
  await page.route('**/api/app/**',route=>{
    const url=new URL(route.request().url()), body=route.request().postDataJSON();
    if(url.pathname==='/api/app/me')return route.fulfill({json:{code:0,data:{user}}});
    if(url.pathname==='/api/app/auth/login'){user={id:'mobile-user',username:body.username,createdAt:'2026-01-01T00:00:00Z'};return route.fulfill({json:{code:0,data:{}}});}
    if(url.pathname==='/api/app/auth/logout'){user=null;return route.fulfill({json:{code:0,data:{}}});}
    if(url.pathname==='/api/app/me/state')return route.fulfill({json:{code:0,data:{revision:1,state:{favorites:[],references:[],preferences:{theme:'light',uiLocale:'zh',lang:'zh',adult:false}}}}});
    if(url.pathname==='/api/app/me/api-config')return route.fulfill({json:{code:0,data:{revision:1,config:{prov:'openai',base:'',model:'gpt-image-1',field:'image[]',proto:'edits',proxy:false,hasKey:false}}}});
    if(url.pathname==='/api/app/me/api-key')return route.fulfill({json:{code:0,data:{key:''}}});
    return route.fulfill({status:404,json:{code:404,msg:'Unexpected test request'}});
  });
}
async function bounds(page,selector) {
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'No horizontal page overflow');
  const issues=await page.locator(selector).evaluateAll(els=>els.filter(el=>el.getClientRects().length).flatMap(el=>{
    const r=el.getBoundingClientRect();return r.left < -1 || r.right>innerWidth+1 || el.scrollWidth>el.clientWidth+2 ? [{id:el.id||el.className,left:r.left,right:r.right,scroll:el.scrollWidth,width:el.clientWidth}] : [];
  }));assert.deepEqual(issues,[],selector);
}
async function library(page,width) {
  assert.ok(await page.locator('#workspaceDock #composeFab').isVisible(),'Empty basket has a creation action');
  assert.equal(await page.locator('#trayFabN').textContent(),'0');
  const cards=await page.locator('#grid .card').evaluateAll(els=>els.slice(0,2).map(el=>el.getBoundingClientRect().toJSON()));
  assert.ok(cards[1].x>cards[0].x&&Math.abs(cards[1].y-cards[0].y)<1,'Two columns');
  await bounds(page,'#top .brand,#top .tabs,#top .tools,.mobile-library-sort,.mobile-category-row,#composeFab');
  await page.locator('[data-mobile-sort=id]').click();assert.equal(await page.evaluate(()=>APP.st.sort),'id');
  await page.locator('.mobile-categories [data-v=上衣]').click();
  assert.equal(await page.evaluate(()=>APP.st.f.garment),'上衣');
  assert.equal(await page.locator('#grid .card').count(),6);
  await page.locator('.mobile-categories [data-v=""]').click();
  await page.locator('#grid .mobile-card-favorite').first().click();
  assert.equal(await page.evaluate(()=>APP.st.fav.size),1);
  await page.locator('#grid .mobile-card-menu summary').first().click();
  await page.locator('#grid .mobile-card-menu[open] [data-mobile-action=sel]').click();
  assert.equal(await page.locator('#trayFabN').textContent(),'1');
  await page.locator('#trayFab').click();assert.ok(await page.locator('#tray').isVisible());
  await page.locator('#trayMin').click();
  await page.locator('.mobile-grid-toggle').click();
  assert.equal(await page.locator('body').getAttribute('data-mobile-list'),'true');
  await page.locator('.mobile-grid-toggle').click();
  await page.locator('#q').fill('no matching reference');
  await page.locator('#qDone').click();await page.locator('#empty').waitFor();
  await page.locator('#reset').click();await page.locator('#qDone').click();
  assert.equal(await page.evaluate(()=>APP.st.q),'');
  await page.locator('#composeFab').click();
  await page.waitForFunction(()=>APP.st.tab==='studio');
}
async function studio(page) {
  await page.locator('#wbPrompt').fill('Keep this mobile draft');
  await page.locator('#studioPreviewTab').click();
  await page.waitForFunction(()=>document.querySelector('#studio').classList.contains('phone-preview-active'));
  assert.ok(await page.locator('#studioEditor').isHidden());
  await page.locator('#mobilePhoneImage').evaluate(img=>img.decode());
  assert.equal(await page.locator('#mobilePhoneCount').textContent(),'1/1');
  await bounds(page,'.mobile-phone,#mobileStudioActions,#mobileGenerate,#mobilePreviewMode');
  const phone=await page.locator('.mobile-phone').boundingBox(), actions=await page.locator('#mobileStudioActions').boundingBox();
  if(await page.evaluate(()=>innerHeight>700))assert.ok(phone.y+phone.height<=actions.y+2,'Phone clears fixed generation action');
  await page.locator('#mobilePhoneExpand').click();assert.ok(await page.locator('#mobilePhoneLightbox').isVisible());
  await page.keyboard.press('Escape');assert.ok(await page.locator('#mobilePhoneLightbox').isHidden());
  await page.locator('#mobilePhoneFavorite').click();
  assert.equal(await page.locator('#mobilePhoneFavorite').getAttribute('aria-pressed'),'false');
  await page.locator('#mobilePreviewMode').selectOption('board');await page.locator('#wbBoardCards').waitFor();
  await page.locator('#mobilePreviewMode').selectOption('phone');
  await page.locator('#mobileGenerate').click();assert.ok(await page.locator('#cfg').isVisible(),'Real configuration opens before generating');
  await page.keyboard.press('Escape');
  await page.locator('#mobilePhoneBack').click();assert.equal(await page.locator('#wbPrompt').inputValue(),'Keep this mobile draft');
  await page.evaluate(()=>APP.setTab('account'));
}
async function account(page) {
  await page.waitForFunction(()=>document.querySelector('#mobileCreationCount').textContent==='0');
  assert.equal(await page.locator('#mobileReferenceCount').textContent(),'1');
  assert.ok(await page.locator('.mobile-membership-banner button').isDisabled());
  assert.ok(await page.locator('.mobile-notifications').isDisabled());
  assert.equal(await page.locator('#top #adultSw').count(),0);
  assert.equal(await page.locator('#adultSw').isVisible(),false);
  await page.locator('#mobileAccountSettings > summary').click();
  assert.equal(await page.locator('#adultSw').isVisible(),false,'Content access needs a separate expansion');
  await page.locator('#accountContentAccess > summary').click();
  assert.ok(await page.locator('#adultSw').isVisible());
  await bounds(page,'#accountContentAccess summary,#accountContentAccess .account-row,#adultSw');
  await page.locator('#adultSw').click();
  assert.equal(await page.locator('#ageY').textContent(),'去登录');
  await page.locator('#ageX').click();
  await page.locator('#accountApiOpen').click();assert.ok(await page.locator('#cfg').isVisible());await page.keyboard.press('Escape');
  await page.locator('#mobileAccountSettings > summary').click();
  await page.locator('#mobileAccountHelp').click();assert.ok(await page.locator('#helpBox').isVisible());await page.keyboard.press('Escape');
  await page.locator('#mobileAccountAbout').click();assert.ok(await page.locator('#privBox').isVisible());await page.keyboard.press('Escape');
  await page.locator('#mobileAccountSettings > summary').click();
  for(const locale of ['zh','en','ja','vi']) {
    await page.evaluate(value=>PWLocale.select(value),locale);
    await bounds(page,'#mobileAccountContent button:visible,#mobileAccountContent h2,#accountMobileLogin,#mobileAccountContent a:visible');
    await bounds(page,'#accountContentAccess summary,#accountContentAccess .account-row,#adultSw');
  }
  await page.evaluate(()=>PWLocale.select('zh'));
  if(page.viewportSize().width===390) {
    await page.waitForFunction(()=>!document.querySelector('#toast').classList.contains('on'));
    await page.evaluate(()=>{document.activeElement.blur();scrollTo({top:0,behavior:'instant'});});
    await page.screenshot({path:path.join(output,'account-content-access-390.png'),fullPage:true});
  }
  await page.locator('#mobileAccountSettings > summary').click();
  await page.locator('#accountMobileLogin').click();
  await page.locator('#accountUsernameInput').fill('mobile_user');await page.locator('#accountPassword').fill('passphrase123');await page.locator('#accountSubmit').click();
  await page.waitForFunction(()=>!!PoseWearAccount.getSnapshot().user);
  assert.equal(await page.locator('#accountUsername').textContent(),'mobile_user');
  await page.locator('#accountMobileSignOut').click();await page.waitForFunction(()=>!PoseWearAccount.getSnapshot().user);
  assert.ok(await page.locator('#accountMobileSignOut').isHidden());
}
async function layout(browser,width,height) {
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
  try{
    const page=await context.newPage();page.setDefaultTimeout(8000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',serveSite(catalogs));await accountApi(page);
    await page.goto(origin+'/#costume');await page.waitForFunction(()=>window.WB&&window.PoseWearAccount&&APP.st.list.length);
    await library(page,width);await studio(page);await account(page);
    await page.setViewportSize({width:1440,height:941});
    assert.equal(await page.locator('#accountPreferences').evaluate(el=>el.parentElement.className),'account-grid','Shared controls restore to desktop');
    await page.setViewportSize({width,height});
    await page.evaluate(()=>document.documentElement.dataset.theme='dark');
    await bounds(page,'#mobileAccountContent button:visible,#accountSec input:visible');
    assert.deepEqual(errors,[]);console.log(`PASS mobile UI ${width}×${height}: library, phone preview, drafts, account, four languages and resize`);
  }finally{await context.close();}
}
async function preview(browser) {
  const context=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce'});
  try{
    const page=await context.newPage();page.setDefaultTimeout(30000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    for(const [width,height] of [[390,844],[941,1672]]) {
      await page.setViewportSize({width,height});
      await page.goto('http://127.0.0.1:8787/#costume');await page.waitForFunction(()=>window.WB&&APP.st.list.length);
      await page.locator('#grid .ph.done').first().waitFor();
      await page.locator('#grid .ph > img').evaluateAll(images=>Promise.all(images.slice(0,6).map(img=>img.decode())));
      await page.mouse.move(0,0);await page.screenshot({path:path.join(output,`library-${width}.png`)});
      await page.evaluate(async()=>{await APP.load('portrait');APP.clearReferenceSelection();APP.collectReferences(APP.DATA.portrait.filter(APP.ok).slice(0,1));await APP.continueCreation();});
      await page.locator('#studioPreviewTab').click();
      await page.waitForFunction(()=>document.querySelector('#mobilePhoneImage').complete&&document.querySelector('#mobilePhoneImage').naturalWidth>0);
      await page.locator('#mobilePhoneImage').evaluate(img=>img.decode());
      await page.waitForFunction(()=>!document.querySelector('#toast').classList.contains('on'));
      await page.screenshot({path:path.join(output,`studio-${width}.png`)});
      await page.evaluate(()=>APP.setTab('account'));await page.waitForFunction(()=>document.querySelector('#mobileCreationCount').textContent!=='—');
      await page.screenshot({path:path.join(output,`account-${width}.png`),fullPage:true});
    }
    assert.deepEqual(errors,[]);console.log('PASS real mobile screenshots: '+output);
  }finally{await context.close();}
}
async function failuresAndGeneration(browser) {
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    await context.addInitScript(()=>{localStorage.wbCfg=JSON.stringify({prov:'openai',key:'mobile-fixture-key',proxy:false});});
    const page=await context.newPage();page.setDefaultTimeout(8000);
    await page.route('**/*',serveSite(catalogs));
    let fail=false;
    const image=await fs.readFile(path.join(__dirname,'fixtures/mk1.png'));
    await page.route('https://api.openai.com/**',route=>fail
      ? route.fulfill({status:503,json:{error:{message:'Mobile generation fixture failure'}}})
      : route.fulfill({json:{data:[{b64_json:image.toString('base64')}]}}));
    await page.goto(origin+'/#studio');await page.waitForFunction(()=>window.WB);
    await page.locator('#wbPrompt').fill('An adult model in a white top.');
    await openStudioPanel(page,'studioOptions');await chooseStudioOption(page,'wbN','2');await page.keyboard.press('Escape');
    await page.locator('#wbGo').click();await page.waitForFunction(()=>!WB.busy()&&WB._W.results.length===2);
    await page.waitForFunction(()=>document.querySelector('#studio').classList.contains('phone-preview-active'));
    assert.equal(await page.locator('#mobilePhoneThumbnails button').count(),2);
    await page.locator('#mobilePhoneThumbnails [data-phone-index="1"]').click();
    assert.equal(await page.locator('#mobilePhoneCount').textContent(),'2/2');
    assert.equal(await page.locator('#mobilePhoneImage').evaluate(el=>getComputedStyle(el).objectFit),'contain');
    assert.ok(await page.locator('#mobilePhoneFavorite').isDisabled(),'Local generated results do not pretend to be cloud favorites');
    await page.locator('#studioEditTab').click();assert.ok(await page.locator('#studioEditor').isVisible());
    assert.equal(await page.evaluate(()=>WB._W.results.length),2,'Mobile settings retain generated results');
    await page.locator('#studioPreviewTab').click();await page.locator('#mobilePreviewMode').selectOption('result');
    await page.waitForFunction(()=>document.querySelector('#studio').classList.contains('phone-preview-active'));
    const download=page.waitForEvent('download');await page.locator('#mobilePhoneMenu summary').click();await page.locator('[data-phone-action=download]').click();
    assert.match((await download).suggestedFilename(),/posewear-gen-.*\.png$/);
    fail=true;await page.locator('#mobileGenerate').click();await page.locator('#wbErr').filter({hasText:'Mobile generation fixture failure'}).waitFor();
    assert.equal(await page.locator('#studio').evaluate(el=>el.classList.contains('phone-preview-active')),false,'Real failure remains visible');
    fail=false;await page.locator('#wbRetry').click();await page.waitForFunction(()=>!WB.busy()&&document.querySelector('#wbErr').hidden);
    await page.evaluate(async()=>{await APP.setTab('costume');APP.clearReferenceSelection();APP.collectReferences(APP.st.list.slice(0,1));await APP.continueCreation();});
    await page.locator('#studioPreviewTab').click();
    await page.route('**/mobile-reference-failure.png',route=>route.fulfill({status:503,body:'image fixture failure'}));
    await page.evaluate(()=>{const ref=WB._W.garments[0];ref.url='mobile-reference-failure.png';document.dispatchEvent(new Event('posewear:studio-change'));});
    await page.locator('#mobilePhoneError').waitFor();
    await page.unroute('**/mobile-reference-failure.png');
    await page.route('**/mobile-reference-failure.png',route=>route.fulfill({body:image,contentType:'image/png'}));
    await page.locator('#mobilePhoneRetry').click();await page.locator('#mobilePhoneError').waitFor({state:'hidden'});
    await page.evaluate(()=>{window.mobileOriginalHist=WB.db.hist;WB.db.hist=async()=>{throw Error('history fixture failure');};});
    await page.evaluate(()=>APP.setTab('account'));await page.locator('#mobileAccountCountError').waitFor();
    assert.equal(await page.locator('#mobileCreationCount').textContent(),'—');
    await page.evaluate(()=>{WB.db.hist=window.mobileOriginalHist;});await page.locator('#mobileAccountCountRetry').click();await page.locator('#mobileAccountCountError').waitFor({state:'hidden'});
    console.log('PASS mobile mock generation, result selection/download, provider retry, image retry and explicit account read error');
  }finally{await context.close();}
}
(async()=>{await fs.mkdir(output,{recursive:true});const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});try{
  if(process.argv.includes('--preview'))await preview(browser);
  else {
    for(const [width,height] of [[390,844],[320,568],[430,932],[768,1024],[941,1672],[844,390]])await layout(browser,width,height);
    await failuresAndGeneration(browser);
  }
}finally{await browser.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
