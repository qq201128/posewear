const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite} = require('./fixtures/site');
const preview = process.argv.includes('--preview');
const base = preview ? 'http://127.0.0.1:8787' : origin;
const image = fs.readFileSync(path.join(__dirname, 'fixtures/mk1.png'));

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const page = await browser.newPage({serviceWorkers:'block', locale:'zh-CN', reducedMotion:'reduce'});
    const errors = [], sent = [], ownRequests = [];
    page.on('pageerror', error => errors.push(error.message));
    if (!preview) await page.route('**/*',serveSite());
    const alice = {id:'free-alice',username:'alice',adultAccess:{status:'none'}};
    let user = alice, used = {['free-alice']:0,['free-bob']:0}, enabled = true, failure = false, readFailure = false;
    await page.route('**/api/app/**', async route => {
      const request = route.request(), pathname = new URL(request.url()).pathname;
      const reply = data => route.fulfill({json:{code:0,data}});
      if (pathname === '/api/app/me') return reply({user});
      if (pathname === '/api/app/auth/providers') return reply({linuxdo:{enabled:false}});
      if (pathname === '/api/app/me/state') return reply({revision:0,state:{favorites:[],references:[],preferences:{theme:'light',uiLocale:'zh',lang:'zh',tl:'zh',copyRefs:true,adult:false,ageConfirmedAt:null}}});
      if (pathname === '/api/app/me/api-config') return reply({revision:0,config:{prov:'openai',base:'',model:'gpt-image-1',field:'image[]',proto:'edits',proxy:false,hasKey:true}});
      if (pathname === '/api/app/me/api-key') return reply({key:'own-test-key'});
      if (pathname === '/api/app/me/free-generation') {
        if (request.method() === 'GET') {
          if (readFailure) return route.fulfill({status:503,json:{code:503,msg:'免费生图额度读取失败'}});
          return reply({enabled,model:'free-test-model',dailyLimit:3,used:used[user.id],reserved:0,remaining:3-used[user.id],resetsAt:'2026-12-03T00:00:00+08:00'});
        }
        const body = request.postDataBuffer().toString(); sent.push(body);
        assert.ok(body.includes('name="requestId"'));
        assert.ok(!body.includes('own-test-key') && !body.includes('name="model"') && !body.includes('name="baseUrl"'));
        if (failure) return route.fulfill({status:502,json:{code:502,msg:'免费生图服务连接失败或超时'}});
        if (used[user.id] >= 3) return route.fulfill({status:429,json:{code:429,msg:'今日免费额度已用完，请明日再试或切换自有服务'}});
        used[user.id]++; return route.fulfill({contentType:'image/png',body:image});
      }
      return route.fulfill({status:404,json:{code:404,msg:'Unexpected '+pathname}});
    });
    await page.route('https://api.openai.com/**', route => {
      ownRequests.push(route.request().headers().authorization);
      return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{data:[{b64_json:image.toString('base64')}]}});
    });
    await page.goto(base+'/#studio');
    await page.waitForFunction(() => window.PoseWearFreeGeneration?.snapshot().quota?.enabled && window.PoseWearAccount?.getSnapshot().status==='ready');
    assert.equal(await page.evaluate(() => PoseWearFreeGeneration.active()),true);
    await page.click('#wbCfg');
    assert.equal(await page.locator('#cfOwnSettings').isVisible(),false);
    assert.equal(await page.evaluate(() => document.activeElement.id),'cfGenerationMode');
    await page.click('#cfgX');

    // The full workbench and floating workbench share the same quota and saved records.
    await page.locator('#wbPrompt').fill('Draw a blue linen scarf.');
    await page.click('#wbGo');
    await page.waitForFunction(() => !WB.busy() && PoseWearFreeGeneration.snapshot().quota.used===1).catch(async failure => {
      console.error(await page.evaluate(() => ({quota:PoseWearFreeGeneration.snapshot(),busy:WB.busy(),err:document.querySelector('#wbErr').textContent,prompt:document.querySelector('#wbPrompt').value,button:document.querySelector('#wbGo').outerHTML,toast:document.querySelector('#toast')?.textContent}))); throw failure;
    });
    assert.equal(sent.length,1);
    let outcome = await page.evaluate(async () => {const r=await WB.quick({prompt:'A red scarf',n:2,ar:'1:1'});return {got:r.got.length,errs:r.errs.map(e=>e.message)};});
    assert.deepEqual(outcome,{got:2,errs:[]});
    assert.equal(sent.length,3); assert.equal(ownRequests.length,0);
    outcome = await page.evaluate(async () => {const r=await WB.quick({prompt:'A tree',n:1});return r.errs.map(e=>e.message);});
    assert.ok(outcome[0].includes('免费额度不足')); assert.equal(sent.length,3);
    assert.equal(await page.locator('#cfOwnSettings').isVisible(),false);

    await page.selectOption('#cfGenerationMode','own');
    assert.equal(await page.locator('#cfOwnSettings').isVisible(),true);
    await page.click('#cfgX');
    outcome = await page.evaluate(async () => {const r=await WB.quick({prompt:'Own service',n:1});return r.got.length;});
    assert.equal(outcome,1); assert.deepEqual(ownRequests,['Bearer own-test-key']); assert.equal(used[alice.id],3);
    await page.reload(); await page.waitForFunction(() => PoseWearAccount.getSnapshot().status==='ready' && PoseWearFreeGeneration.snapshot().quota);
    assert.equal(await page.evaluate(() => PoseWearFreeGeneration.active()),false);

    user = {id:'free-bob',username:'bob',adultAccess:{status:'none'}};
    await page.evaluate(() => PoseWearAccount.refresh());
    await page.waitForFunction(() => PoseWearFreeGeneration.snapshot().quota?.remaining===3);
    assert.equal(await page.evaluate(() => PoseWearFreeGeneration.active()),true);
    failure = true;
    outcome = await page.evaluate(async () => {const r=await WB.quick({prompt:'A tree',n:1});return {got:r.got.length,errs:r.errs.map(e=>e.message)};});
    assert.equal(outcome.got,0); assert.match(outcome.errs[0],/超时/); assert.equal(used[user.id],0);
    failure = false; readFailure = true;
    outcome = await page.evaluate(async () => {const r=await WB.quick({prompt:'A tree',n:1});return r.errs.map(e=>e.message);});
    assert.match(outcome[0],/额度读取失败/); assert.equal(ownRequests.length,1);
    readFailure = false; await page.evaluate(() => PoseWearFreeGeneration.refresh());
    await page.click('#cfgX');
    const beforeConcurrent = sent.length;
    outcome = await page.evaluate(async () => {
      const results = await Promise.all([WB.quick({prompt:'One request',n:1}),WB.quick({prompt:'Duplicate click',n:1})]);
      return results.map(r=>({got:r.got.length,errs:r.errs.map(e=>e.message)}));
    });
    assert.equal(outcome.filter(r=>r.got===1).length,1);
    assert.equal(outcome.filter(r=>r.errs[0]==='已有生成任务正在进行').length,1);
    assert.equal(sent.length,beforeConcurrent+1);

    for (const width of [390,768,1440]) {
      await page.setViewportSize({width,height:1000}); await page.click('#wbCfg');
      for (const locale of ['zh','en','ja','vi']) {
        await page.evaluate(locale => PWLocale.select(locale),locale);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth>innerWidth),false,'overflow '+width+'/'+locale);
      }
      await page.click('#cfgX');
    }
    await page.evaluate(() => PWLocale.select('zh'));
    if (preview) {
      fs.mkdirSync(path.join(__dirname,'../.local/free-generation-qa'),{recursive:true});
      await page.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('on'));
      await page.click('#wbCfg'); await page.screenshot({path:path.join(__dirname,'../.local/free-generation-qa/settings.png')}); await page.click('#cfgX');
      await page.screenshot({path:path.join(__dirname,'../.local/free-generation-qa/studio.png')});
    }
    enabled = false; await page.evaluate(() => PoseWearFreeGeneration.refresh());
    assert.equal(await page.evaluate(() => PoseWearFreeGeneration.active()),false);
    user = null; await page.evaluate(() => PoseWearAccount.refresh());
    assert.equal(await page.locator('#wbFreeQuota').isVisible(),false);
    assert.deepEqual(errors,[]);
    console.log('PASS daily free studio/quick generation, quota, failure, own key separation, account isolation, locales and responsive layout');
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});
