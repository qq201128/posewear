import assert from 'node:assert/strict';
import {readFile, mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {chromium} from 'playwright';

const root = fileURLToPath(new URL('../', import.meta.url)), origin = process.env.U;
assert.ok(origin, 'Set U to an isolated Go/MySQL/Redis test site');
const suffix=randomBytes(4).toString('hex'), alice='alice_'+suffix, charlie='charlie_'+suffix;
const sample={id:'test',ti:'参考样例',zh:'参考样例',en:'Reference sample',cat:'春季',t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
let offline=false;
async function serve(route) {
  const request=route.request(),url=new URL(request.url());
  if(url.origin!==origin)return route.abort();
  if(url.pathname.startsWith('/api/')) {
    if(offline)return route.abort('internetdisconnected');
    const response=await route.fetch();
    return route.fulfill({response});
  }
  const name=url.pathname.slice(1)||'index.html';
  if(name.endsWith('.json'))return route.fulfill({json:name==='costumes.json'?[sample]:name==='poses.json'?[{...sample,no:'P001',angles:[sample]}]:[]});
  if(!/^[\w.-]+$/.test(name))return route.fulfill({status:404,body:''});
  return route.fulfill({path:root+'/src/'+name});
}
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
const errors=[];
async function device(width=1440){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',serve);
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/#account');
  await page.waitForFunction(()=>PoseWearAccount.getSnapshot().status!=='loading');
  return {context,page};
}
async function signIn(page,username,password){
  await page.evaluate(()=>APP.setTab('account'));
  await page.locator('[data-account-mode=signin]').click();
  await page.locator('#accountUsernameInput').fill(username);await page.locator('#accountPassword').fill(password);
  await page.locator('#accountSubmit').click();
  await page.locator('#accountMember').waitFor();
  await page.waitForFunction(()=>PoseWearAccount.getSnapshot().status==='ready');
}
try {
  const first=await device(),p=first.page;
  await p.locator('[data-account-mode=signup]').click();
  await p.locator('#accountUsernameInput').fill(alice);await p.locator('#accountPassword').fill('account-password');
  await p.locator('#accountConfirm').fill('different-password');await p.locator('#accountSubmit').click();
  assert.equal(await p.locator('#accountMessage').textContent(),'两次输入的密码不一致');
  await p.locator('#accountConfirm').fill('account-password');await p.locator('#accountSubmit').click();
  await p.locator('#accountMember').waitFor();
  await p.waitForFunction(()=>PoseWearAccount.getSnapshot().status==='ready');
  assert.equal(await p.locator('#accountUsername').textContent(),alice);
  await p.locator('#accountApiOpen').click();await p.locator('#cfKey').fill('browser-fixture-key');await p.locator('#cfSave').click();
  await p.locator('#cfg').waitFor({state:'hidden'});
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.wbCfg).key),undefined);
  const sibling=await first.context.newPage();
  sibling.on('pageerror',e=>errors.push(e.message));
  await sibling.goto(origin+'/#account');
  await sibling.waitForFunction(()=>PoseWearAccount.getSnapshot().status==='ready');
  let siblingNavigations=0;
  sibling.on('framenavigated',()=>siblingNavigations++);
  await p.reload();await p.waitForFunction(()=>PoseWearAccount.getSnapshot().status==='ready');
  assert.equal(await sibling.evaluate(()=>PoseWearAccount.getSnapshot().user.username),alice);
  assert.equal(siblingNavigations,0,'Reload must not switch the shared identity or reload another signed-in tab');
  await sibling.close();
  await p.locator('#accountContentAccess > summary').click();
  await p.locator('#adultSw').click();await p.locator('#ageY').click();
  await p.waitForFunction(()=>PoseWearAccount.getSnapshot().user.adultAccess.status==='pending');
  assert.equal(await p.evaluate(()=>APP.st.adult),false,'Application requires administrator approval');
  await p.locator('#ageX').click();
  await p.evaluate(()=>APP.load('costume'));
  await p.evaluate(()=>{APP.toggleFav('c:test');APP.toggleSel('c:test');});
  await p.waitForFunction(()=>PoseWearAccount.getSnapshot().syncStatus==='idle');
  const other=await device(390);await signIn(other.page,alice.toUpperCase(),'account-password');
  assert.equal(await other.page.locator('#adultSw').getAttribute('aria-checked'),'false');
  assert.deepEqual(await other.page.evaluate(()=>[...APP.st.fav]),['c:test']);
  assert.deepEqual(await other.page.evaluate(()=>APP.st.sel),['c:test']);
  assert.equal(await other.page.evaluate(()=>WB._cfg.key),'browser-fixture-key');
  assert.equal(await other.page.evaluate(()=>JSON.parse(localStorage.wbCfg).key),undefined);
  await other.page.reload();await other.page.waitForFunction(()=>PoseWearAccount.getSnapshot().status==='ready');
  assert.equal(await other.page.evaluate(()=>WB._cfg.key),'browser-fixture-key');
  await other.page.locator('#accountSignOut').click();await other.page.locator('#accountGuest').waitFor();
  assert.equal(await other.page.evaluate(()=>WB._cfg.key),'');
  assert.deepEqual(await other.page.evaluate(()=>[...APP.st.fav]),[]);
  assert.equal(await other.page.locator('#adultSw').getAttribute('aria-checked'),'false');
  await signIn(other.page,alice,'account-password');
  offline=true;
  await other.page.evaluate(()=>APP.toggleFav('p:test'));
  await other.page.waitForFunction(()=>PoseWearAccount.getSnapshot().syncStatus==='error');
  assert.equal(await other.page.evaluate(()=>localStorage.getItem('pwAccountPending:'+PoseWearAccount.getSnapshot().user.id)),'1');
  offline=false;await other.page.locator('#accountRetry').click();
  await other.page.waitForFunction(()=>PoseWearAccount.getSnapshot().syncStatus==='idle');
  await p.evaluate(()=>APP.toggleFav('c:test'));
  await p.waitForFunction(()=>PoseWearAccount.getSnapshot().syncStatus==='conflict');
  await p.locator('#accountUseCloud').click();
  await p.waitForFunction(()=>PoseWearAccount.getSnapshot().syncStatus==='idle');
  assert.deepEqual(await p.evaluate(()=>[...APP.st.fav].sort()),['c:test','p:test']);
  for(const width of [320,390,768,1024,1440,1920]){
    await p.setViewportSize({width,height:900});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'overflow at '+width);
    assert.ok(await p.locator('#accountApiOpen').isVisible());
  }
  await p.locator('#languageMenu summary').click();
  for(const locale of ['en','ja','vi','zh']){
    await p.locator('#uiLocale').selectOption(locale);
    await p.waitForFunction(value=>document.documentElement.lang===value,{zh:'zh-CN',en:'en',ja:'ja',vi:'vi'}[locale]);
    assert.equal(await p.locator('#accountUsername').textContent(),alice);
  }
  await p.waitForFunction(()=>PoseWearAccount.getSnapshot().syncStatus==='idle');
  const imported=await device(768),g=imported.page;
  const pixel=Buffer.from(await readFile(new URL('./fixtures/mk1.png',import.meta.url))).toString('base64');
  await g.evaluate(async data=>{
    APP.toggleFav('p:test');
    await PoseWearAccount.saveConfig({prov:'openai',base:'',model:'',field:'image[]',proto:'edits',proxy:false,key:'guest-import-fixture-key'});
    await WB.db.put({t:1,prov:'openai',model:'fixture',prompt:'guest history',mode:'gen',
      after:new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'image/png'})});
  },pixel);
  await g.evaluate(username=>PoseWearAccount.signUp({username,password:'charlie-password'}),charlie);
  assert.deepEqual(await g.evaluate(()=>[...APP.st.fav]),[],'Guest favorites must not upload automatically');
  assert.equal(await g.evaluate(()=>WB._cfg.key),'','Guest key must not upload automatically');
  assert.equal(await g.evaluate(async()=>(await WB.db.hist()).length),0,'Guest history must not leak into an account');
  await g.evaluate(()=>PoseWearAccount.importLocal({includeKey:false}));
  assert.deepEqual(await g.evaluate(()=>[...APP.st.fav]),['p:test']);
  assert.equal(await g.evaluate(()=>WB._cfg.key),'','Import without key opt-in must not upload the key');
  await g.evaluate(()=>PoseWearAccount.importLocal({includeKey:true}));
  assert.equal(await g.evaluate(()=>WB._cfg.key),'guest-import-fixture-key');
  await g.evaluate(()=>PoseWearAccount.signOut());
  assert.equal(await g.evaluate(async()=>(await WB.db.hist()).length),1,'Signout must restore guest history');
  await imported.context.close();
  await mkdir(new URL('./screenshots/',import.meta.url),{recursive:true});
  await p.screenshot({path:root+'/tests/screenshots/account-desktop.png',fullPage:true});
  await p.setViewportSize({width:390,height:844});await p.screenshot({path:root+'/tests/screenshots/account-mobile.png',fullPage:true});
  assert.deepEqual(errors,[]);
  console.log('PASS account browser: real Go/MySQL/Redis signup, cross-device settings/key sync, signout isolation, offline retry, conflicts, six widths and four languages');
} finally {await browser.close();}
