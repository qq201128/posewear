const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite} = require('./fixtures/site');
const preview = process.argv.includes('--preview');
const output = path.resolve(__dirname, '../.local/account-member-qa');
const preferences = {theme:'light',uiLocale:'zh',lang:'zh',tl:'zh',copyRefs:true,adult:false,ageConfirmedAt:null};

async function fixture(page) {
  let user = {id:'member-ui',username:'YIXU用户',createdAt:'2025-11-27T00:00:00Z'};
  let state = {favorites:[],references:[],preferences:{...preferences}}, revision = 1, failed = false;
  let configured = true, materialLoads = 0;
  const requests = [];
  await page.route('**/api/app/**', route => {
    const request = route.request(), pathname = new URL(request.url()).pathname;
    if (pathname === '/api/app/auth/providers') return route.fulfill({json:{code:0,data:{linuxdo:{enabled:false}}}});
    if (request.method() !== 'GET') requests.push({pathname,body:request.postDataJSON()});
    if (pathname === '/api/app/me') return route.fulfill({json:{code:0,data:{user}}});
    if (pathname === '/api/app/me/history') return route.fulfill({json:{code:0,data:{list:[],next:''}}});
    if (pathname === '/api/app/me/adult-access') {user.adultAccess={status:'pending'};return route.fulfill({json:{code:0,data:{user,enabled:false}}});}
    if (pathname === '/api/app/me/state') {
      if (request.method() === 'PUT') {
        if (failed) return route.fulfill({status:503,json:{code:503,msg:'测试：同步服务暂不可用'}});
        state = request.postDataJSON().state; revision++;
      }
      return route.fulfill({json:{code:0,data:{revision,state}}});
    }
    if (pathname === '/api/app/me/api-config') return route.fulfill({json:{code:0,data:{revision:1,config:{prov:'openai',base:'',model:'',field:'image[]',proto:'edits',proxy:false,hasKey:configured}}}});
    if (pathname === '/api/app/me/api-key') return route.fulfill({json:{code:0,data:{key:configured?'member-ui-fixture-key':''}}});
    if (pathname === '/api/app/me/free-generation') return route.fulfill({json:{code:0,data:{enabled:false,model:'',dailyLimit:0,used:0,reserved:0,remaining:0,resetsAt:'2026-12-03T00:00:00+08:00'}}});
    if (pathname === '/api/app/me/materials') {materialLoads++;return route.fulfill({json:{code:0,data:{list:[],total:0,page:1,pageSize:20}}});}
    if (pathname === '/api/app/auth/password' || pathname === '/api/app/auth/logout') {
      user = null; return route.fulfill({json:{code:0,data:{}}});
    }
    return route.fulfill({status:404,json:{code:404,msg:'Unexpected fixture request: '+pathname}});
  });
  return {requests,materialLoads:()=>materialLoads,failSync(value) {failed=value;},configure(value) {configured=value;},setUser(value) {user=value;}};
}

async function geometry(page,width,locale) {
  await page.evaluate(()=>{document.activeElement.blur();scrollTo(0,0);});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`page overflow ${width}/${locale}`);
  const issues = await page.locator('#accountSec button:visible,#accountSec select:visible,#accountSec a:visible,#accountSec h2:visible').evaluateAll(elements=>elements.flatMap(el=>{
    const r=el.getBoundingClientRect();
    const inScrollableNav=el.closest('.account-member-nav');
    return (!inScrollableNav && (r.left < -1 || r.right > innerWidth+1)) || el.scrollWidth>el.clientWidth+2 ? [{name:el.id||el.className||el.textContent,x:r.x,right:r.right,scroll:el.scrollWidth,width:el.clientWidth}] : [];
  }));
  assert.deepEqual(issues,[],`content overflow ${width}/${locale}`);
  if (width>=1280) {
    assert.equal(await page.locator('#languageMenu').evaluate(el=>el.parentElement.className),'tools');
    for (const selector of ['.brand','.tabs','.shell-context','#top .search','#languageMenu','#themeMenu']) {
      const r=await page.locator(selector).boundingBox();
      assert.ok(r && r.x>=0 && r.x+r.width<=width+1,`header bounds ${selector} ${width}/${locale}`);
    }
  }
  if (width===1672 && locale==='zh' && await page.locator('#accountSec').getAttribute('data-account-view')==='overview') {
    const cards=await page.locator('.account-grid > section:visible').evaluateAll(elements=>elements.map(el=>{
      const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};
    }));
    const section=await page.locator('#accountSec').boundingBox();
    assert.ok(section.width<=1248 && Math.abs(section.x-(width-section.width)/2)<2,'Settings stay centered at a readable width');
    assert.ok(cards[0].height<=160,'Identity card stays compact');
    const avatar=await page.locator('#accountAvatar').boundingBox();
    assert.ok(avatar.width<=64 && avatar.height<=64,'Avatar does not dominate account details');
    assert.equal(cards.length,2,'Overview only contains identity and API status');
    assert.ok(cards[1].y>=cards[0].y+cards[0].height,'Overview cards stack without unrelated panels');
  }
}

async function sections(page,width,locale) {
  const expected={overview:['overview','overview'],security:['security'],preferences:['preferences'],links:['links'],materials:['materials']};
  for(const [section,pages] of Object.entries(expected)) {
    await page.locator(`[data-account-section=${section}]`).click();
    assert.deepEqual(await page.locator('#accountSec .account-grid > section:visible').evaluateAll(elements=>elements.map(el=>el.dataset.accountPage)),pages,`Exclusive content ${section}/${width}/${locale}`);
    assert.equal(await page.locator('.account-member-nav [aria-current=page]').count(),1);
    assert.equal(await page.locator(`[data-account-section=${section}]`).getAttribute('aria-current'),'page');
    const selected=await page.locator(`[data-account-section=${section}]`).boundingBox();
    assert.ok(selected.x>=0 && selected.x+selected.width<=width+1,'Selected section stays visible in the horizontal navigation');
    assert.equal(await page.evaluate(()=>scrollY),0,'Switching sections starts at the page top');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    if(width>=1024)assert.equal(await page.evaluate(()=>document.documentElement.scrollHeight>innerHeight),false,'Inactive panels must not lengthen the document');
  }
  await page.evaluate(()=>PoseWearAccount.refresh());
  assert.equal(await page.locator('#myMaterials').isVisible(),true,'Same-account refresh retains the selected section');
  await page.locator('[data-account-section=overview]').click();
  assert.equal(await page.locator('#myMaterials').isVisible(),false);
}

async function interactions(page,api) {
  assert.equal(await page.locator('#accountUsername').textContent(),'YIXU用户');
  assert.equal(await page.locator('#accountCreatedDate').textContent(),'2025-11-27');
  assert.equal(await page.locator('#accountMemberSync').textContent(),'同步正常');
  assert.equal(await page.locator('#accountApiOpen').textContent(),'API 配置已就绪');
  for (const selector of ['#accountMemberApiBadge','#accountApiOpen']) {
    await page.locator(selector).click();
    assert.equal(await page.locator('#cfg').isVisible(),true);
    await page.keyboard.press('Escape');
  }
  await page.locator('[data-account-section=preferences]').click();
  await page.locator('[data-account-theme=dark]').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  await page.locator('[data-account-theme=light]').click();
  await page.locator('#accountMemberLocale').selectOption('en');
  assert.equal(await page.locator('html').getAttribute('lang'),'en');
  assert.equal(await page.locator('#uiLocale').inputValue(),'en');
  await page.locator('#languageMenu > summary').click();
  await page.locator('#uiLocale').selectOption('zh');
  assert.equal(await page.locator('#accountMemberLocale').inputValue(),'zh');
  await page.locator('#languageMenu > summary').click();
  await page.locator('[data-account-section=security]').click();
  assert.equal(await page.locator('#accountPasswordForm').isVisible(),true);
  assert.equal(await page.locator('#accountOldPassword').evaluate(el=>el===document.activeElement),true);
  await page.locator('#accountOldPassword').fill('old-password');
  await page.locator('#accountNewPassword').fill('new-password');
  await page.locator('#accountNewConfirm').fill('mismatch-password');
  await page.locator('#accountPasswordForm button').click();
  assert.equal(await page.locator('#accountMessage').textContent(),'两次输入的密码不一致');
  assert.equal(api.requests.some(r=>r.pathname.endsWith('/password')),false);
  await page.locator('[data-account-section=overview]').click();
  assert.equal(await page.locator('#accountPasswordForm').isVisible(),false);
  await page.locator('[data-account-section=preferences]').click();
  assert.equal(await page.locator('#adultSw').isVisible(),false,'Member content access starts collapsed');
  await page.locator('#accountContentAccess > summary').click();
  await page.locator('#adultSw').click();
  await page.locator('#ageY').click();
  await page.waitForFunction(()=>PoseWearAccount.getSnapshot().user.adultAccess?.status==='pending');
  assert.equal(await page.evaluate(()=>APP.st.adult),false,'Submitting an application does not grant permission');
  await page.locator('#ageX').click();
  await page.waitForFunction(()=>PoseWearAccount.getSnapshot().syncStatus==='idle');
  api.failSync(true);
  await page.locator('[data-account-theme=dark]').click();
  await page.waitForFunction(()=>PoseWearAccount.getSnapshot().syncStatus==='error');
  assert.equal(await page.locator('#accountMemberSync').textContent(),'同步失败');
  assert.match(await page.locator('#accountServiceError').textContent(),/同步服务暂不可用/);
  assert.equal(await page.locator('#accountRetry').isVisible(),true);
  api.failSync(false);
  await page.locator('#accountRetry').click();
  await page.waitForFunction(()=>PoseWearAccount.getSnapshot().syncStatus==='idle');
  await page.waitForFunction(()=>document.querySelector('#accountRetry').disabled===false);
  assert.equal(await page.locator('#accountServiceError').textContent(),'');
  assert.equal(await page.locator('#accountMessage').textContent(),'');
  await page.locator('[data-account-theme=light]').click();
  await page.waitForFunction(()=>PoseWearAccount.getSnapshot().syncStatus==='idle');
  api.configure(false);
  await page.evaluate(()=>PoseWearAccount.refresh());
  assert.equal(await page.locator('#accountMemberApiBadge').textContent(),'未配置');
  assert.equal(await page.locator('#accountApiOpen').textContent(),'配置生图服务');
  api.configure(true);
  await page.evaluate(()=>PoseWearAccount.refresh());
  await page.locator('[data-account-section=overview]').click();
}

async function layout(browser,width,height) {
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce',colorScheme:'light'});
  try {
    const page=await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>localStorage.setItem('pwAccountImported:member-ui','1'));
    if (!preview) await page.route('**/*',serveSite());
    const api=await fixture(page);
    await page.goto((preview?'http://127.0.0.1:8792':origin)+'/#account');
    await page.waitForFunction(()=>window.PoseWearAccount?.getSnapshot().status==='ready');
    await page.waitForFunction(()=>PoseWearHistorySync.getSnapshot().status==='synced');
    assert.equal(api.materialLoads(),0,'Overview must not load the materials page');
    if (width===1672) await interactions(page,api);
    for (const locale of ['zh','en','ja','vi']) {
      await page.evaluate(value=>PWLocale.select(value),locale);
      await sections(page,width,locale);
      await geometry(page,width,locale);
      assert.equal(await page.locator('#accountApiOpen').textContent(),await page.evaluate(()=>PWLocale.t('API 配置已就绪')));
    }
    await page.evaluate(()=>PWLocale.select('zh'));
    if ([1672,390].includes(width)) {
      await page.evaluate(()=>document.querySelector('#accountContentAccess').open=false);
      await page.evaluate(()=>{document.activeElement.blur();scrollTo(0,0);});
      await page.screenshot({path:path.join(output,`${preview?'preview-':''}${width}.png`),fullPage:true});
      await page.locator('[data-account-section=preferences]').click();
      await page.locator('[data-account-theme=dark]').click();
      await page.waitForFunction(()=>PoseWearAccount.getSnapshot().syncStatus==='idle');
      await page.screenshot({path:path.join(output,`${preview?'preview-':''}dark-${width}.png`),fullPage:true});
      await geometry(page,width,'zh');
      await page.locator('[data-account-theme=light]').click();
      await page.waitForFunction(()=>PoseWearAccount.getSnapshot().syncStatus==='idle');
      await page.locator('[data-account-section=overview]').click();
    }
    if (width===1672) {
      await page.locator('[data-account-section=security]').click();
      await page.locator('#accountOldPassword').fill('old-password');
      await page.locator('#accountNewPassword').fill('new-password');
      await page.locator('#accountNewConfirm').fill('new-password');
      await page.locator('#accountPasswordForm button').click();
      await page.waitForFunction(()=>PoseWearAccount.getSnapshot().status==='guest');
      assert.deepEqual(api.requests.find(r=>r.pathname.endsWith('/password')).body,{currentPassword:'old-password',newPassword:'new-password'});
    } else {
      if (width===320) {
        api.setUser({id:'member-ui',username:'member_with_a_long_username_123',createdAt:'invalid'});
        await page.evaluate(()=>PoseWearAccount.refresh());
        assert.equal(await page.locator('#accountCreated').isVisible(),false);
        await geometry(page,width,'long username');
      }
      await page.locator(width <= 1023 ? '#accountMobileSignOut' : '#accountSignOut').click();
      await page.waitForFunction(()=>PoseWearAccount.getSnapshot().status==='guest');
      assert.equal(await page.locator('.account-member-nav').isVisible(),false);
      assert.equal(await page.locator('#accountSec').getAttribute('data-account-view'),'overview','Sign-out resets the selected section');
      assert.equal(await page.locator('#accountOldPassword').inputValue(),'');
    }
    assert.deepEqual(errors,[]);
    console.log(`PASS member account ${width}px: four locales, layout, real UI state and account actions (fixture API)`);
  } finally {await context.close();}
}
(async()=>{
  await fs.mkdir(output,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {for (const [width,height] of [[1672,941],[1920,1080],[1440,900],[1280,800],[1024,768],[768,900],[390,844],[320,568]]) await layout(browser,width,height);}
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
