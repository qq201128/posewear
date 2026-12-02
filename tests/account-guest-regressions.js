const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite} = require('./fixtures/site');

const preview = process.argv.includes('--preview');
const base = preview ? 'http://127.0.0.1:8792' : origin;
const output = path.resolve(__dirname, '../.local/account-guest-qa');

async function apiFixture(page) {
  const requests = [];
  let unavailable = false, acceptAuth = false, member = null, state;
  await page.route('**/api/app/**', route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/api/app/auth/providers') return route.fulfill({json:{code:0,data:{linuxdo:{enabled:false}}}});
    if (pathname === '/api/app/me') return route.fulfill({status:unavailable ? 503 : 200,
      json:unavailable ? {code:503,msg:'账号服务暂不可用'} : {code:0,data:{user:member}}});
    if (pathname === '/api/app/me/state') return route.fulfill({json:{code:0,data:{revision:1,state}}});
    if (pathname === '/api/app/me/api-config') return route.fulfill({json:{code:0,data:{revision:1,config:{prov:'openai',base:'',model:'',field:'image[]',proto:'edits',proxy:false,hasKey:false}}}});
    if (pathname === '/api/app/me/api-key') return route.fulfill({json:{code:0,data:{key:''}}});
    if (pathname === '/api/app/me/free-generation') return route.fulfill({json:{code:0,data:{enabled:false,model:'',dailyLimit:0,used:0,reserved:0,remaining:0,resetsAt:'2026-12-03T00:00:00+08:00'}}});
    requests.push({pathname, body:route.request().postDataJSON()});
    if (pathname === '/api/app/auth/logout') {
      member = null;
      return route.fulfill({json:{code:0,data:{}}});
    }
    if (acceptAuth) {
      member = {id:'guest-ui-member',username:'guest_test'};
      return route.fulfill({json:{code:0,data:{}}});
    }
    return route.fulfill({status:401,json:{code:'INVALID_USERNAME_OR_PASSWORD',msg:'用户名或密码错误'}});
  });
  return {requests, setUnavailable(value) {unavailable = value;}, acceptSignIn(value) {state = value; acceptAuth = true;}};
}

async function geometry(page, width, language) {
  await page.evaluate(() => {document.activeElement.blur(); scrollTo(0,0);});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false, `overflow ${width}/${language}`);
  const issues = await page.locator('#accountSec button:visible,#accountSec input:visible,#accountSec h2,#accountSec .account-heading').evaluateAll(elements => elements.flatMap(el => {
    const r = el.getBoundingClientRect();
    return r.left < -1 || r.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 2 ? [`${el.id || el.className}: ${r.left}/${r.right}, ${el.scrollWidth}/${el.clientWidth}`] : [];
  }));
  assert.deepEqual(issues, [], `content bounds ${width}/${language}`);
  if (width >= 1024) {
    assert.equal(await page.locator('#languageMenu').evaluate(el => el.parentElement.className),'tools');
    for (const selector of ['.brand','.tabs','.shell-context','#top .search','#languageMenu','#themeMenu']) {
      const rect = await page.locator(selector).boundingBox();
      assert.ok(rect && rect.x >= 0 && rect.x + rect.width <= width + 1, `${selector} exceeds header ${width}/${language}`);
    }
    assert.equal(await page.locator('#accountPreferences > details').count(),1);
    assert.equal(await page.locator('#top #adultSw,#accountHeaderAdult').count(),0);
    assert.equal(await page.locator('#adultSw').isVisible(),false,'Content access starts collapsed');
    const cards = await page.locator('.account-grid > section').evaluateAll(elements => elements.map(el=>{
      const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};
    }));
    assert.ok(Math.abs(cards[0].y-cards[1].y)<1,'Login and settings start on the same row');
    assert.ok(cards[0].width<=452&&cards[1].width>cards[0].width,'Form has a readable width beside the settings column');
    assert.ok(cards[0].x>=24&&cards[3].x+cards[3].width<=width-23,'Cards stay inside the page gutter');
    assert.ok(Math.abs(cards[1].x-cards[2].x)<1&&Math.abs(cards[2].x-cards[3].x)<1,'Three settings cards share one aligned column');
    assert.ok(Math.abs(cards[2].y-cards[1].y-cards[1].height-16)<1&&Math.abs(cards[3].y-cards[2].y-cards[2].height-16)<1,'Settings keep compact gaps when the signup form grows');
    assert.equal(await page.locator('#qKbd').evaluate(el=>getComputedStyle(el).display),'flex','Command hint and shortcut align as separate items');
    const region=await page.locator('#accountSec').boundingBox();
    assert.ok(region.width<=1184&&Math.abs(region.x-(width-region.width)/2)<1,'Account content stays centered and bounded on wide screens');
    assert.ok(await page.locator('#accountAuthForm .account-field-label').first().evaluate(el=>getComputedStyle(el).position==='static'),'Field labels remain visible above inputs');
    assert.equal(await page.locator('#accountUsernameInput').evaluate(el=>getComputedStyle(el).fontSize),'14px');
    if(language==='zh')assert.ok(cards[1].height<=160&&cards[2].height<=160&&cards[3].height<=155,'Secondary settings keep compact proportions');
    const artwork=await page.locator('.account-api-art').boundingBox();
    if(artwork)assert.ok(artwork.width<=72,'API illustration does not dominate the task');
  }
}

async function interactions(page, fixture) {
  await page.locator('#accountUsernameInput').fill('guest_test');
  await page.locator('#accountPassword').fill('guest-password');
  await page.locator('#accountPasswordToggle').click();
  assert.equal(await page.locator('#accountPassword').getAttribute('type'),'text');
  assert.equal(await page.locator('#accountPasswordToggle').getAttribute('aria-pressed'),'true');
  await page.locator('[data-account-mode=signup]').click();
  assert.equal(await page.locator('#accountPassword').getAttribute('type'),'password');
  await page.locator('#accountConfirm').fill('different-password');
  await page.locator('#accountSubmit').click();
  assert.equal(await page.locator('#accountMessage').textContent(),'两次输入的密码不一致');
  assert.equal(fixture.requests.length,0);
  await page.locator('[data-account-mode=signin]').click();
  await page.locator('#accountSubmit').click();
  await page.waitForFunction(()=>document.querySelector('#accountMessage').textContent==='用户名或密码错误');
  assert.deepEqual(fixture.requests[0],{pathname:'/api/app/auth/login',body:{username:'guest_test',password:'guest-password'}});
  assert.equal(await page.locator('.account-social').count(),0);
  assert.equal(await page.locator('#accountGuest').getByText('或使用其他方式登录').count(),0);
  assert.equal(await page.locator('#accountMember').isVisible(),false);
  await page.locator('#accountApiOpen').click();
  await page.locator('#cfKey').fill('guest-ui-fixture-key');
  await page.locator('#cfSave').click();
  await page.waitForFunction(()=>document.querySelector('#accountApiStatus').textContent!=='未配置');
  assert.equal(await page.locator('#accountApiOpen').textContent(),'编辑设置');
  await page.locator('#accountContentAccess > summary').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#adultSw').isVisible(),true,'Content access can be opened with a keyboard');
  await page.locator('#adultSw').click();
  await page.locator('#ageY').click();
  assert.equal(await page.locator('#adultSw').getAttribute('aria-checked'),'false','Guest must sign in and receive approval');
  assert.equal(await page.evaluate(()=>APP.st.tab),'account');
  for (const tab of ['fav','recent','history']) {
    await page.locator(`.account-links [data-go=${tab}]`).click();
    assert.equal(await page.evaluate(()=>APP.st.tab),tab);
    await page.evaluate(()=>APP.setTab('account'));
  }
  await page.locator('#qKbd').click();
  assert.equal(await page.locator('#cmdPal').isVisible(),true);
  await page.keyboard.press('Escape');
  await page.evaluate(()=>PoseWearAccount.saveConfig({prov:'openai',key:'',base:'',model:'',field:'image[]',proto:'edits',proxy:false}));
  await page.locator('[data-account-mode=signup]').click();
  await page.locator('[data-account-mode=signin]').click();
  await page.locator('#accountAuthForm').evaluate(el=>el.reset());
}

async function serviceErrors(page, fixture) {
  fixture.setUnavailable(true);
  await page.reload();
  await page.waitForFunction(()=>PoseWearAccount.getSnapshot().status==='error');
  assert.equal(await page.locator('#accountServiceError').textContent(),'账号服务暂不可用');
  assert.equal(await page.locator('#accountRetry').isVisible(),true);
  fixture.setUnavailable(false);
  await page.locator('#accountRetry').click();
  await page.waitForFunction(()=>PoseWearAccount.getSnapshot().status==='guest');
  assert.equal(await page.locator('#accountServiceError').textContent(),'');
  assert.equal(await page.locator('#accountRetry').isVisible(),false);
}

async function memberTransition(page, fixture) {
  fixture.acceptSignIn(await page.evaluate(()=>PoseWearAccountSync.capture()));
  await page.locator('[data-account-mode=signup]').click();
  await page.locator('#accountUsernameInput').fill('guest_test');
  await page.locator('#accountPassword').fill('guest-password');
  await page.locator('#accountConfirm').fill('guest-password');
  await page.locator('#accountSubmit').click();
  await page.waitForFunction(()=>PoseWearAccount.getSnapshot().status==='ready');
  assert.equal(await page.locator('#accountMember').isVisible(),true);
  assert.equal(await page.locator('body').evaluate(el=>el.classList.contains('account-guest')),false);
  assert.equal(await page.locator('#accountApiOpen').textContent(),'配置生图服务');
  assert.equal(await page.locator('#languageMenu').evaluate(el=>el.parentElement.className),'tools');
  assert.equal(await page.locator('#top #adultSw').count(),0);
  await page.locator('#accountSignOut').click();
  await page.waitForFunction(()=>PoseWearAccount.getSnapshot().status==='guest');
  await page.locator('[data-account-mode=signin]').click();
  assert.equal(await page.locator('#adultSw').isVisible(),false);
  assert.equal(await page.locator('#languageMenu').evaluate(el=>el.parentElement.className),'tools');
}

async function layout(browser,width,height) {
  const context = await browser.newContext({viewport:{width,height}, reducedMotion:'reduce',serviceWorkers:'block',colorScheme:'light'});
  try {
    const page=await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    if (!preview) await page.route('**/*',serveSite());
    const fixture=await apiFixture(page);
    await page.goto(base+'/#account');
    await page.waitForFunction(()=>window.PoseWearAccount?.getSnapshot().status==='guest');
    assert.equal(await page.locator('#accountApiStatus').textContent(),'未配置');
    assert.equal(await page.locator('.account-api-art').evaluate(el=>el.complete && el.naturalWidth===200),true);
    if (width === 1672) await interactions(page,fixture);
    if (width === 1672) await memberTransition(page,fixture);
    if (width <= 760) {
      assert.equal(await page.locator('#accountAuthForm').isVisible(),false);
      await page.locator('#accountMobileLogin').click();
      assert.equal(await page.locator('#accountAuthForm').isVisible(),true);
    }
    for (const language of ['zh','en','ja','vi']) {
      await page.evaluate(value=>PWLocale.select(value),language);
      await geometry(page,width,language);
      assert.equal(await page.locator('#accountApiOpen').textContent(),await page.evaluate(()=>PWLocale.t('去设置')));
    }
    if(width===1024||width===1920) {
      await page.evaluate(()=>PWLocale.select('en'));
      await page.locator('[data-account-mode=signup]').click();
      await page.locator('#accountUsernameInput').fill('readable_account_1234567890');
      await page.locator('#accountPassword').fill('example-password');
      await page.locator('#accountConfirm').fill('different-password');
      await page.locator('#accountSubmit').click();
      assert.equal(await page.locator('#accountMessage').innerText(),await page.evaluate(()=>PWLocale.t('两次输入的密码不一致')));
      await geometry(page,width,'en');
      await page.locator('[data-account-mode=signin]').click();
      await page.locator('#accountAuthForm').evaluate(el=>el.reset());
    }
    await page.evaluate(()=>PWLocale.select('zh'));
    if ([1672,390].includes(width)) {
      await page.waitForFunction(()=>!document.querySelector('#toast').classList.contains('on'));
      await page.evaluate(()=>{document.activeElement.blur();scrollTo(0,0);});
      await page.screenshot({path:path.join(output,`${preview?'preview-':''}${width}.png`),fullPage:true});
      await page.evaluate(()=>document.querySelector('[data-theme-choice=dark]').click());
      await geometry(page,width,'zh');
      await page.screenshot({path:path.join(output,`${preview?'preview-':''}dark-${width}.png`),fullPage:true});
    }
    if (width === 1672) await serviceErrors(page,fixture);
    assert.deepEqual(errors,[]);
    console.log(`PASS account guest ${width}px: four locales, layout, ${width===1672?'auth, API, shared switches, navigation and service retry':'responsive controls'}`);
  } finally {await context.close();}
}

(async()=>{
  await fs.mkdir(output,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    for (const [width,height] of [[1672,941],[1920,1080],[1440,900],[1280,800],[1024,768],[768,900],[390,844],[320,568]]) await layout(browser,width,height);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
