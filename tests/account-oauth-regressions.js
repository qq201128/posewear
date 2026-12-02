const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite} = require('./fixtures/site');

async function fixture(page) {
  let enabled = true, unavailable = false, member = null;
  const starts = [];
  await page.route('**/*', serveSite());
  await page.route('**/api/app/**', route => {
    const pathname = new URL(route.request().url()).pathname;
    let data;
    if (pathname === '/api/app/auth/providers') {
      if (unavailable) return route.fulfill({status:503,json:{code:503,msg:'授权登录配置读取失败'}});
      data = {linuxdo:{enabled}};
    } else if (pathname === '/api/app/me') data = {user:member};
    else if (pathname === '/api/app/me/state') data = {revision:0,state:{favorites:[],references:[],preferences:{theme:'system',uiLocale:'zh',lang:'zh',tl:'zh',copyRefs:true,adult:false}}};
    else if (pathname === '/api/app/me/api-config') data = {revision:0,config:{prov:'openai',base:'',model:'',field:'image[]',proto:'edits',proxy:false,hasKey:false}};
    else if (pathname === '/api/app/me/api-key') data = {key:''};
    else if (pathname === '/api/app/me/free-generation') data = {enabled:false,model:'',dailyLimit:0,used:0,reserved:0,remaining:0,resetsAt:'2026-12-03T00:00:00+08:00'};
    else if (pathname.endsWith('/linuxdo/start')) {
      starts.push(pathname);
      data = {authorizeUrl:'https://connect.linux.do/oauth2/authorize?client_id=fixture-client&state=fixture-state'};
    } else return route.fulfill({status:404,json:{code:404,msg:'Unknown fixture endpoint'}});
    return route.fulfill({json:{code:0,data}});
  });
  await page.route('https://connect.linux.do/**', route => route.fulfill({contentType:'text/html',body:'<title>OAuth provider fixture</title>'}));
  return {starts, setEnabled(value) {enabled=value;}, setUnavailable(value) {unavailable=value;}, setMember(value) {member=value;}};
}

async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  const output = path.resolve(__dirname, '../.local/linuxdo-qa');
  await fs.mkdir(output,{recursive:true});
  try {
    for (const width of [390,1440]) {
      const context = await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block'});
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error=>errors.push(error.message));
      const api = await fixture(page);
      await page.goto(origin+'/?linuxdo=cancelled#account');
      await page.evaluate(()=>PoseWearAccount.ready);
      assert.ok(!page.url().includes('linuxdo='),'callback result remains in address bar');
      assert.equal(await page.locator('#accountOAuthMessage').textContent(),'已取消 Linux DO 授权');
      assert.equal(await page.locator('#accountOAuthMessage').getAttribute('data-status'),'info');
      if (width < 1024) await page.locator('#accountMobileLogin').click();
      await page.locator('#accountLinuxDOLogin').waitFor();
      const labels={zh:'使用 Linux DO 登录',en:'Sign in with Linux DO',ja:'Linux DOでログイン',vi:'Đăng nhập bằng Linux DO'};
      for (const [locale,label] of Object.entries(labels)) {
        await page.evaluate(value=>PWLocale.select(value),locale);
        await page.waitForFunction(value=>document.getElementById('accountLinuxDOLogin').textContent===value,label);
        assert.ok(await page.locator('#accountLinuxDOLogin').isVisible());
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow');
      }
      await page.evaluate(()=>PWLocale.select('zh'));
      await page.screenshot({path:path.join(output,`login-${width}.png`),fullPage:true});
      await page.locator('#accountLinuxDOLogin').click();
      await page.waitForURL('https://connect.linux.do/**');
      assert.deepEqual(api.starts,['/api/app/auth/linuxdo/start']);
      api.setMember({id:'existing-member',username:'local',name:'Existing',hasPassword:true,linuxdo:{bound:false,username:''},adultAccess:{status:'approved'}});
      await page.goto(origin+'/#account');
      await page.evaluate(()=>PoseWearAccount.ready);
      await page.locator('[data-account-section=security]').click();
      await page.locator('#accountLinuxDOBind').waitFor();
      assert.equal(await page.locator('#accountPasswordPanel').isVisible(),true);
      await page.locator('#accountLinuxDOBind').click();
      await page.waitForURL('https://connect.linux.do/**');
      assert.equal(api.starts.at(-1),'/api/app/me/auth/linuxdo/start');
      api.setMember({id:'existing-member',username:'local',name:'Existing',hasPassword:true,linuxdo:{bound:true,username:'linuxdo_user'},adultAccess:{status:'approved'}});
      await page.goto(origin+'/?linuxdo=bound#account');
      await page.evaluate(()=>PoseWearAccount.ready);
      await page.locator('[data-account-section=security]').click();
      assert.equal(await page.locator('#accountPasswordPanel').isVisible(),true);
      assert.equal(await page.evaluate(()=>PoseWearAccount.getSnapshot().user.adultAccess.status),'approved','Binding preserves the existing account approval');
      assert.equal(await page.locator('#accountLinuxDOBind').isVisible(),false);
      assert.equal(await page.locator('#accountLinuxDOUsername').textContent(),'linuxdo_user');
      assert.equal(await page.locator('#accountOAuthMessage').textContent(),'Linux DO 绑定成功');
      assert.equal(await page.locator('#accountOAuthMessage').getAttribute('data-status'),'success');
      const previousStarts=api.starts.length;
      const duplicate=await page.evaluate(()=>PoseWearAccount.startLinuxDO(true).then(()=>null,error=>error.message));
      assert.equal(duplicate,'当前账号已绑定 Linux DO，无需再次授权绑定');
      assert.equal(api.starts.length,previousStarts,'Already bound account must not start another OAuth flow');
      await page.goto(origin+'/?linuxdo=invalid#account');await page.evaluate(()=>PoseWearAccount.ready);
      assert.equal(await page.locator('#accountOAuthMessage').textContent(),'授权已过期或账号状态已变化，请重新授权');
      assert.equal(await page.locator('#accountOAuthMessage').getAttribute('data-status'),'error');
      api.setMember({id:'oauth-member',username:'ld_fixture',name:'Remote',createdAt:'2026-12-02T00:00:00Z',hasPassword:false,linuxdo:{bound:true,username:'linuxdo_user'},adultAccess:{status:'none'}});
      await page.goto(origin+'/?linuxdo=signed_in#account');await page.evaluate(()=>PoseWearAccount.ready);
      assert.equal(await page.locator('#accountPasswordPanel').isVisible(),false);
      assert.equal(await page.evaluate(()=>PoseWearAccount.getSnapshot().user.adultAccess.status),'none','First Linux DO account still needs an adult application');
      if (width>=1024) {
        const identity=await page.locator('.account-grid > section:first-child').boundingBox();
        assert.ok(identity.height<=240,'Passwordless OAuth identity and callback stay compact');
      }
      await page.screenshot({path:path.join(output,`member-${width}.png`),fullPage:true});
      api.setMember(null); api.setEnabled(false);
      await page.goto(origin+'/#account'); await page.evaluate(()=>PoseWearAccount.ready);
      assert.equal(await page.locator('#accountLinuxDOLogin').isVisible(),false);
      api.setUnavailable(true);
      await page.reload(); await page.locator('#accountOAuthRetry').waitFor();
      assert.equal(await page.locator('#accountOAuthError').textContent(),'授权登录配置读取失败');
      api.setUnavailable(false); api.setEnabled(true);
      await page.locator('#accountOAuthRetry').click();
      if (width < 1024) await page.locator('#accountMobileLogin').click();
      await page.locator('#accountLinuxDOLogin').waitFor();
      assert.deepEqual(errors,[]);
      await context.close();
      console.log(`PASS Linux DO UI: ${width}px, four locales, login, binding, callback, passwordless state and retry`);
    }
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
