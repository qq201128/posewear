const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin,serveSite} = require('./fixtures/site');
const output=path.resolve(__dirname,'../.local/ui-16-21-qa');
const img={t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const angles=['正面','侧面','背面','斜侧面'].map((zh,i)=>({...img,zh,en:['front','side','back','three-quarter'][i],i:'icon-192.png?angle='+i}));
const poses=Array.from({length:12},(_,i)=>({id:'pose'+i,no:String(i+1),zh:i%2?'坐姿':'站姿',en:i%2?'sitting':'standing',cat:i%2?'坐姿':'站姿',line:'全身',angles,a:i===11}));
const catalogs={'poses.json':poses,'depths.json':{items:poses},'costumes.json':[{...img,id:'coat',ti:'外套',zh:'外套',en:'coat',cat:'春季'}]};
async function fits(page,selector) {
  const errors=await page.locator(selector).evaluateAll(nodes=>nodes.filter(el=>el.getClientRects().length).flatMap(el=>{
    const r=el.getBoundingClientRect();
    return r.x < -1 || r.right>innerWidth+1 || r.y < -1 || r.bottom>innerHeight+1 || el.scrollWidth>el.clientWidth+2 ? [{id:el.id||el.className,x:r.x,y:r.y,width:r.width,height:r.height,scroll:el.scrollWidth,client:el.clientWidth}] : [];
  }));
  assert.deepEqual(errors,[],selector+' fits viewport');
}
async function shot(page,name,width) {if(width===1672||width===390)await page.screenshot({path:path.join(output,name+'-'+width+'.png')});}
async function dialogs(page,width) {
  await page.locator('#q').focus();
  for(const action of ['#ageN','#ageX']) {
    await page.evaluate(()=>APP.ageAsk()); await fits(page,'#ageBox .hb,#ageN,#ageY');
    await page.locator(action).click(); assert.equal(await page.evaluate(()=>APP.st.adult),false);
    assert.ok(await page.locator('#q').evaluate(el=>el===document.activeElement));
  }
  await page.evaluate(()=>APP.ageAsk());
  await shot(page,'age',width);
  await page.locator('#ageY').click();
  assert.equal(await page.evaluate(()=>APP.st.adult),false,'Guest requires login and administrator approval');
  assert.equal(await page.evaluate(()=>APP.st.tab),'account');
  await page.evaluate(()=>APP.setTab('pose'));
  await page.evaluate(()=>document.querySelector('#privO').click());
  await fits(page,'#privBox .hb,#privacyFull,#privBox .privacy-footer');
  await shot(page,'privacy',width);
  await page.locator('#privacyFull').click();
  assert.equal(await page.locator('#privacyDetails').getAttribute('open'),'');
  await page.locator('#privacyFull').click();
  await page.keyboard.press('Escape');
  await page.evaluate(()=>WB.cfgOpen());
  await fits(page,'#cfg .cfg-box,#cfg .cfg-f,#cfSave,#cfTest');
  if(width>=1024)assert.ok(await page.locator('#cfProxy').evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('#cfg .cfg-b').getBoundingClientRect().bottom),'Proxy toggle visible without scrolling');
  await page.locator('#cfKey').fill('fixture-key');
  await page.locator('#cfEye').click(); assert.equal(await page.locator('#cfKey').getAttribute('type'),'text');
  await page.locator('#cfEye').click();
  await page.locator('#cfModelToggle').click();
  await page.locator('#cfModelMenu [data-model]').first().click();
  assert.equal(await page.locator('#cfModel').inputValue(),'gpt-image-1');
  await shot(page,'api-settings',width);
  await page.locator('#cfSave').click();
  assert.ok(await page.locator('#cfg').isHidden());
}
async function palette(page,width) {
  await page.keyboard.press('Control+k');
  await fits(page,'#cmdPal .cmd-box,#cmdPal .cmd-in,#cmdPal .cmd-foot');
  assert.deepEqual((await page.locator('#cmdList [data-command]').evaluateAll(nodes=>nodes.slice(0,6).map(el=>el.dataset.command))),['nav:library','nav:studio','nav:account','act:new','act:upload','act:cfg']);
  if(width>=1024)assert.ok(await page.locator('[data-command="act:cfg"]').evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('#cmdList').getBoundingClientRect().bottom),'All six primary commands visible without scrolling');
  await shot(page,'command',width);
  await page.locator('#cmdQ').fill('settings'); await page.locator('[data-command="act:cfg"]').click();
  assert.ok(await page.locator('#cfg').isVisible()); await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await page.locator('#cmdQ').fill('upload'); await page.locator('[data-command="act:upload"]').click();
  await page.waitForFunction(()=>APP.st.tab==='studio'&&document.querySelector('#studioReferences').open);
  assert.ok(await page.locator('#wbDrop').isVisible());
  await page.keyboard.press('Escape');
  await page.locator('#wbPrompt').fill('Keep the current draft');
  await page.keyboard.press('Control+k');
  await page.locator('#cmdQ').fill('new create');
  // Match the action directly as well as translated titles.
  await page.locator('#cmdQ').fill('新建创作'); await page.keyboard.press('Enter');
  assert.equal(await page.locator('#wbPrompt').inputValue(),'Keep the current draft');
  await page.keyboard.press('Control+k'); await page.locator('#cmdHelp').click();
  assert.ok(await page.locator('#helpBox').isVisible()); await page.keyboard.press('Escape');
  await page.evaluate(()=>APP.setTab('pose'));
}
async function viewer(page,width) {
  await page.locator('#grid .card .phk').first().click();
  await fits(page,'#lb .lb-box,#lb .lb-side,#lb .lb-primary-actions,#lb .lb-tools');
  assert.equal(await page.locator('.lb-angles [data-ai]').count(),4);
  await page.locator('#lbTaben').click();
  assert.ok(await page.locator('#lbPrompten').isVisible());
  await page.locator('#lbSide [data-ai="1"]').click();
  assert.ok(await page.locator('#lbPrompten').isVisible(),'Language persists through view refresh');
  await page.locator('#lbZoom').selectOption('2');
  assert.equal(await page.locator('#lbStage').evaluate(el=>el.style.getPropertyValue('--lb-z')),'2');
  await page.keyboard.press('h'); await page.keyboard.press('g');
  assert.ok(await page.locator('#lbStage').evaluate(el=>el.classList.contains('flipped')));
  await page.locator('.lb-primary-actions [data-x=fav]').click();
  await page.locator('.lb-primary-actions [data-x=sel]').click();
  assert.equal(await page.locator('.lb-primary-actions [data-x=sel]').getAttribute('aria-pressed'),'true');
  await shot(page,'lightbox',width);
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#grid .card .phk').first().evaluate(el=>el===document.activeElement));
}
async function sketch(page,width) {
  await page.evaluate(()=>APP.sketchOpen());
  await page.waitForFunction(()=>document.querySelector('#skImg').complete&&document.querySelector('#skImg').naturalWidth>0);
  assert.equal(await page.locator('#skDur [aria-pressed=true]').getAttribute('data-sd'),'120');
  await fits(page,'#sketch,#sketch .sk-top,#skPause,#sketch .sk-foot');
  await page.keyboard.press('Space');
  assert.equal(await page.locator('#skPauseLabel').textContent(),'继续');
  await shot(page,'sketch',width);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#skStep').textContent(),'2 / 10');
  await page.keyboard.press('Escape');
}
async function empty(page,width) {
  await page.locator('#q').fill('no-such-reference-xyz');
  await page.waitForFunction(()=>document.querySelector('#empty').dataset.state==='search'&&!document.querySelector('#empty').hidden);
  assert.ok(await page.locator('.empty-search-art').isVisible());
  assert.ok(await page.locator('#sugg button').count()>0);
  await shot(page,'empty-search',width);
  await page.locator('#sugg button').first().click();
  assert.ok(await page.locator('#empty').isHidden());
  await page.locator('#q').fill('no-match'); await page.waitForFunction(()=>!document.querySelector('#empty').hidden);
  await page.locator('#reset').click();
  assert.equal(await page.locator('#q').inputValue(),'');
}
async function layout(browser,width,height=941) {
  const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page=await context.newPage(),errors=[]; page.setDefaultTimeout(8000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',serveSite(catalogs)); await page.goto(origin+'/#pose');
    await page.waitForFunction(()=>window.APP&&window.WB);
    await dialogs(page,width); await palette(page,width); await viewer(page,width); await sketch(page,width); await empty(page,width);
    for(const locale of ['en','ja','vi','zh']) {
      await page.evaluate(value=>PWLocale.select(value),locale);
      await page.evaluate(()=>APP.ageAsk()); await fits(page,'#ageBox .hb,#ageY,#ageN'); await page.keyboard.press('Escape');
      await page.evaluate(()=>WB.cfgOpen()); await fits(page,'#cfg .cfg-box,#cfg .cfg-f'); await page.keyboard.press('Escape');
      await page.keyboard.press('Control+k'); await fits(page,'#cmdPal .cmd-box,#cmdPal .cmd-foot'); await page.keyboard.press('Escape');
      await page.evaluate(()=>APP.lbOpen(0));await fits(page,'#lb .lb-box,#lb .lb-side,#lb .lb-primary-actions,.lb-prompt-tabs');await page.keyboard.press('Escape');
      await page.evaluate(()=>APP.sketchOpen());await fits(page,'#sketch,#sketch .sk-top,#sketch .sk-foot');await page.keyboard.press('Escape');
      await page.evaluate(()=>document.documentElement.dataset.theme='dark');
      await page.evaluate(()=>document.querySelector('#privO').click());await fits(page,'#privBox .hb,#privBox .privacy-footer');await page.keyboard.press('Escape');
      await page.evaluate(()=>document.documentElement.dataset.theme='light');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS UI 16–21 '+width+'×'+height+' geometry, live actions, drafts, languages and focus');
  } finally {await context.close();}
}
async function preview(browser) {
  const context=await browser.newContext({viewport:{width:1672,height:941},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page=await context.newPage();page.setDefaultTimeout(30000);
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.goto('http://127.0.0.1:8787/#pose');
    await page.waitForFunction(()=>window.APP&&window.WB&&APP.st.list.length>0);
    await page.locator('#grid .ph.done').first().waitFor();
    const capture=async name=>{
      await page.evaluate(()=>document.activeElement.blur());
      await page.mouse.move(5,5);
      await page.waitForFunction(()=>!document.querySelector('#toast').classList.contains('on'));
      await page.screenshot({path:path.join(output,name+'-desktop.png')});
      await page.setViewportSize({width:390,height:844});
      await page.screenshot({path:path.join(output,name+'-mobile.png')});
      await page.setViewportSize({width:1672,height:941});
    };
    await page.evaluate(()=>APP.ageAsk());await capture('age');await page.locator('#ageN').click();
    await page.evaluate(()=>document.querySelector('#privO').click());await capture('privacy');await page.keyboard.press('Escape');
    await page.evaluate(()=>WB.cfgOpen());await capture('api-settings');await page.keyboard.press('Escape');
    await page.keyboard.press('Control+k');await capture('command');await page.keyboard.press('Escape');
    await page.locator('#grid .phk').first().click();
    await page.waitForFunction(()=>!document.querySelector('#lbImg').classList.contains('lo'));
    await page.locator('.lb-angles img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
    await capture('lightbox');await page.keyboard.press('Escape');
    await page.evaluate(()=>APP.sketchOpen());
    await page.waitForFunction(()=>document.querySelector('#skImg').complete&&document.querySelector('#skImg').naturalWidth>0);
    await page.keyboard.press('Space');await capture('sketch');await page.keyboard.press('Escape');
    await page.locator('#q').fill('没有匹配的参考素材');
    await page.waitForFunction(()=>!document.querySelector('#empty').hidden);
    await capture('empty-search');
    assert.deepEqual(errors,[]);console.log('PASS real catalog UI 16–21 desktop/mobile screenshots: '+output);
  }finally {await context.close();}
}
(async()=>{
  await fs.mkdir(output,{recursive:true}); const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    if(process.argv.includes('--preview'))return await preview(browser);
    for(const [w,h] of [[1672,941],[1920,941],[1440,941],[1280,941],[1024,941],[768,941],[390,844],[320,568],[844,390]])await layout(browser,w,h);
  }
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
