const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {origin,serveSite}=require('./fixtures/site');
const image={t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const catalogs={'costumes.json':[{...image,id:'coat',ti:'外套',zh:'外套',en:'coat',cat:'春季'}]};
const text=('场景、光线与构图。Keep the exact composition.\n').repeat(70)+'1'.repeat(2400)+' 👩‍🎨';
const count=value=>Array.from(value).length;

async function settled(page,value) {
  await page.waitForFunction(expected=>[...document.querySelectorAll('[data-prompt-count]')].every(el=>Number(el.textContent.replace(/\D/g,''))===expected),count(value));
  await page.evaluate(()=>new Promise(requestAnimationFrame));
}
async function fit(page,selector) {
  const issues=await page.locator(selector).evaluateAll(elements=>elements.flatMap(el=>{
    const r=el.getBoundingClientRect();return r.width && (r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1)?[{id:el.id,...r.toJSON()}]:[];
  }));assert.deepEqual(issues,[],selector+' fits');
}
async function check(browser,width,height) {
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage(),errors=[];page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',serveSite(catalogs));await page.goto(origin+'/#studio');await page.locator('#studioPromptExpand').waitFor();
    await page.locator('#wbPrompt').fill('Short prompt');await settled(page,'Short prompt');
    const short=(await page.locator('#wbPrompt').boundingBox()).height;
    await page.locator('#wbPrompt').fill(text);await settled(page,text);
    const long=(await page.locator('#wbPrompt').boundingBox()).height;assert.ok(long>short,'Long prompts get more editing space');
    assert.ok(await page.locator('#wbPrompt').evaluate(el=>el.scrollHeight>el.clientHeight&&el.scrollWidth<=el.clientWidth+1),'Long unbroken text wraps and scrolls vertically');
    const boxes=await page.locator('#wbPrompt,#wbGo').evaluateAll(elements=>elements.map(el=>el.getBoundingClientRect().toJSON()));
    assert.ok(boxes[0].bottom<=boxes[1].top,'Prompt and generation action occupy separate rows');
    assert.ok(boxes[0].width>(await page.locator('#studioEditor').boundingBox()).width*.85,'Prompt uses the composer width');
    await page.locator('#wbGo').focus();assert.equal((await page.locator('#wbPrompt').boundingBox()).height,long,'Blur keeps long content readable');
    await page.locator('#studioPromptExpand').click();
    assert.equal(await page.locator('#wbPrompt').count(),1,'Expanded editing reuses the actual prompt field');
    assert.ok(await page.locator('#studioPromptDialog #wbPrompt').isVisible());
    await fit(page,'#studioPromptDialog .studio-prompt-dialog-card,#studioPromptDone,#studioPromptClose,#studioPromptDialog #wbPrompt');
    const edited=text+'\nRevised ending';await page.locator('#wbPrompt').fill(edited);await settled(page,edited);
    assert.equal(await page.evaluate(()=>PoseWearCatalog.readLS('wbDraft').prompt),edited,'Expanded changes save through the normal draft handler');
    await page.keyboard.press('Control+k');assert.ok(await page.locator('#cmdPal').isHidden(),'Prompt editor owns the modal');
    await page.locator('#studioPromptDone').focus();await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'studioPromptClose','Tab stays inside the editor');
    await page.keyboard.press('Escape');assert.ok(await page.locator('#studioPromptDialog').isHidden());
    assert.equal(await page.evaluate(()=>document.activeElement.id),'studioPromptExpand');
    assert.equal(await page.locator('#wbPrompt').inputValue(),edited);
    for(const locale of ['en','ja','vi','zh']){
      await page.evaluate(value=>PWLocale.select(value),locale);
      await page.locator('#studioPromptExpand').click();await fit(page,'.studio-prompt-dialog-card,#studioPromptDone,#studioPromptClose');
      assert.equal(await page.locator('#wbPrompt').inputValue(),edited);await page.locator('#studioPromptDone').click();
    }
    await page.evaluate(async()=>{await APP.load('costume');await WB.pick(APP.DATA.costume[0])});await settled(page,edited);
    assert.equal(await page.locator('#wbPrompt').inputValue(),edited,'Adding a reference preserves the edited prompt');
    await page.locator('#studioPromptExpand').click();await page.evaluate(()=>APP.setTab('account'));
    await page.waitForFunction(()=>document.querySelector('#studioPromptDialog').hidden);
    assert.equal(await page.evaluate(()=>document.body.style.overflow),'','Leaving the page releases the modal lock');
    await page.reload();await page.evaluate(()=>APP.setTab('studio'));await settled(page,edited);
    assert.equal(await page.locator('#wbPrompt').inputValue(),edited,'Long drafts survive reload');
    await page.locator('#wbPrompt').fill('Short');await settled(page,'Short');
    assert.ok((await page.locator('#wbPrompt').boundingBox()).height<long,'Deleting text returns space to the canvas');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    assert.deepEqual(errors,[]);
    console.log(`PASS composer ${width}×${height}: wrapping, auto height, modal ownership, focus, four locales, draft and reference persistence`);
  }finally{await context.close();}
}
async function generation(browser) {
  const context=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce'});
  try{
    const page=await context.newPage();await page.route('**/*',serveSite(catalogs));let sent;
    await page.route('https://api.openai.com/**',route=>{
      sent=route.request().postDataJSON().prompt;
      return route.fulfill({json:{data:[{b64_json:fs.readFileSync(path.join(__dirname,'fixtures/mk1.png')).toString('base64')}]}});
    });
    await page.goto(origin+'/#studio');await page.waitForFunction(()=>window.WB);
    await page.evaluate(()=>WB.applyConfig({prov:'openai',key:'composer-fixture-key',base:'',model:'gpt-image-1',field:'image[]',proto:'json',proxy:false}));
    await page.locator('#studioPromptExpand').click();await page.locator('#wbPrompt').fill(text);await page.locator('#studioPromptDone').click();
    await page.locator('#wbGo').click();await page.locator('#wbAfter[src^="blob:"]').waitFor();
    assert.equal(sent,text,'Expanded long prompt reaches the provider without truncation');
    const record=(await page.evaluate(()=>WB.db.hist()))[0];assert.equal(record.prompt,text);
    console.log('PASS long prompt reaches generation and history without truncation');
  }finally{await context.close();}
}
(async()=>{const browser=await chromium.launch();try{
  for(const [w,h]of[[1744,900],[1366,768],[1024,768],[768,900],[390,844],[320,568],[844,390]])await check(browser,w,h);
  await generation(browser);
}finally{await browser.close()}})().catch(error=>{console.error(error);process.exitCode=1});
