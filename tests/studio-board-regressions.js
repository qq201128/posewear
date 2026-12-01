const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite, openStudioPanel, chooseStudioOption} = require('./fixtures/site');

const image = {t:'favicon.svg',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const item = {...image,id:'sample',no:'R001',ti:'参考素材',zh:'参考素材',en:'reference',cat:'参考'};
const angled = {...item,line:'全身',angles:[{...image,zh:'正面',en:'front view'}]};
const catalogs = Object.fromEntries(['portraits','costumes','anime','expressions','hair','lights','props']
  .map(name => [name+'.json',[item]]));
catalogs['poses.json'] = Array.from({length:6},(_,index)=>({...angled,id:'pose'+index,no:'P00'+index}));
const picture = fs.readFileSync(path.join(__dirname,'fixtures/mk1.png'));
const widths = [1920,1672,1440,1280,1024,768,390,320];

async function selectReferences(page) {
  await page.evaluate(async () => {
    await Promise.all(['portrait','costume','anime','pose','expr','hair','light','prop'].map(APP.load));
    await WB.setSel({portrait:APP.DATA.portrait.slice(0,1),
      garment:[APP.DATA.costume[0],APP.DATA.anime[0]],pose:APP.DATA.pose.slice(0,1),
      expr:APP.DATA.expr.slice(0,1),extra:[APP.DATA.hair[0],APP.DATA.light[0],APP.DATA.prop[0]]});
  });
  await page.waitForFunction(() => !document.body.classList.contains('studio-empty'));
}

async function fits(page, selector) {
  if(page.viewportSize().width<1024&&['#wbGo','#studioEditor'].includes(selector))await page.locator(selector).scrollIntoViewIfNeeded();
  assert.ok(await page.locator(selector).evaluate(element => {
    const r = element.getBoundingClientRect();
    return r.top >= 0 && r.left >= 0 && r.right <= innerWidth+1 && r.bottom <= innerHeight+1;
  }),selector+' fits the viewport');
}

async function addAfterSelecting(page,width) {
  await page.evaluate(async()=>{await APP.load('portrait');await WB.setSel({portrait:[APP.DATA.portrait[0]]})});
  await page.waitForFunction(()=>!document.body.classList.contains('studio-empty'));
  assert.equal(await page.locator('#wbBoardCards .board-card').count(),1);
  const card=await page.locator('#wbBoardCards .board-card').boundingBox();
  assert.ok(card.height<=264,'A single reference never stretches to the full canvas height');
  assert.ok(await page.locator('.board-add-card').isVisible(),'The next-step entry remains beside the selected image');
  assert.equal(await page.locator('.board-label').first().textContent(),item.ti,'Selected material names are visible');
  const prompt='Keep this prompt while adding more references.';
  await page.locator('#wbPrompt').fill(prompt);
  if(width>=1024) {
    await fits(page,'#studioBoardAdd');
    await page.locator('#studioBoardAdd').click();
    assert.ok(await page.locator('.reference-panel').isVisible());
    assert.equal(await page.locator('#studioBoardAdd').getAttribute('aria-expanded'),'true');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'studioBoardAdd','Management closes back to its visible opener');
  }
  for(const [type,key] of [['costume','c:sample'],['pose','p:pose0'],['expr','e:sample']]) {
    await page.locator(`.board-add-card [data-pick=${type}]`).click();
    await page.locator(`#pkG [data-k="${key}"]`).first().click();
    await page.locator('#pkDone').click();
    assert.equal(await page.evaluate(()=>document.activeElement.closest('.board-add-card')&&document.activeElement.dataset.pick),type,'Picker completion returns to the same visible add action');
    assert.ok(await page.locator(`#wbBoardCards [data-pk-key="${key}"]`).isVisible(),'The visible add action updates the actual selection');
    assert.ok(await page.locator('.board-add-card').isVisible(),'Adding remains available after completing the picker');
    assert.equal(await page.locator('#wbPrompt').inputValue(),prompt,'Adding preserves the edited prompt');
  }
  await page.locator('#studioReferences > summary').click();
  assert.ok(await page.locator('.reference-panel').isVisible());
  assert.ok(await page.locator('#studioReferences .studio-reference-label').evaluate(el=>!el.classList.contains('sr-only')),'Composer addition has a visible label');
  await page.keyboard.press('Escape');
  await page.locator('#wbPrompt').fill('Long prompt text. '.repeat(180));
  await page.waitForFunction(()=>document.getElementById('wbPrompt').clientHeight>=82);
  await page.evaluate(()=>new Promise(requestAnimationFrame));
  const promptBox=await page.locator('#wbPrompt').boundingBox();
  const goBox=await page.locator('#wbGo').boundingBox();
  assert.ok(promptBox.height>=82&&promptBox.y+promptBox.height<=goBox.y,'Populated board keeps multiline editing above its action row: '+JSON.stringify({promptBox,goBox}));
}

async function layout(browser, width) {
  const context = await browser.newContext({viewport:{width,height:width===320?568:941},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(10000);
    page.on('pageerror',error => errors.push(error.message));
    await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#studio');
    await page.waitForFunction(() => window.WB);
    await addAfterSelecting(page,width);
    await selectReferences(page);
    await fits(page,'#wbGo');
    await fits(page,'#studioEditor');
    assert.equal(await page.locator('#wbBoardCards .board-card').count(),8);
    const cards = await page.locator('#wbBoardCards .board-card').evaluateAll(elements => elements.map(el => el.getBoundingClientRect().toJSON()));
    const columns = width >= 700 ? 4 : 2;
    assert.equal(cards[columns].x,cards[0].x,'Reference board wraps to the expected column count');
    assert.ok(cards[columns].y>cards[0].y);
    assert.ok(cards.every(card=>card.height<=264),'References keep a compact height instead of filling the canvas');
    if(width>=1024) assert.ok(cards.every(card=>card.width<=224),'Cards stay readable when the board is wide');
    assert.equal(cards[0].height,cards[columns].height,'Reference rows use consistent card proportions');
    assert.equal(await page.locator('.board-add-card').count(),1,'Adding another reference stays visible beside the selection');
    assert.ok(await page.locator('#wbBoardCards img').evaluateAll(images => images.every(img => getComputedStyle(img).objectFit==='contain')));
    assert.ok(await page.locator('#wbCanvasSwitch [data-cv=result]').isDisabled());
    assert.ok(await page.locator('#wbExportBoard').isEnabled());
    await page.locator('.board-menu > summary').last().click();
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('.board-menu > summary').last().evaluate(el => el===document.activeElement));
    await page.locator('.board-menu > summary').last().click();
    await page.locator('[data-board-remove]').last().click();
    assert.equal(await page.locator('#studioReferenceCount').textContent(),'7');
    await selectReferences(page);
    await page.locator('.board-image[data-pick=costume]').click();
    await page.locator('#pkX').click();
    assert.equal(await page.locator('#wbBoardCards .board-card').count(),8);
    const prompt = 'Preserve the exact composition.';
    await page.locator('#wbPrompt').fill(prompt);
    await openStudioPanel(page,'studioOptions');
    await fits(page,'#studioOptionsBody');
    await chooseStudioOption(page,'wbAR','3:4');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#wbPrompt').inputValue(),prompt);
    await openStudioPanel(page,'studioReferences');
    await fits(page,'.reference-panel');
    await page.locator('#studioRefsClose').click();
    await page.locator('#studioRecent > summary').click();
    assert.ok(await page.locator('.studio-recent-empty').isVisible());
    await page.keyboard.press('Escape');
    if ([1672,390].includes(width)) {
      await page.evaluate(async () => {
        await WB.setSel({portrait:APP.DATA.portrait.slice(0,1),garment:[APP.DATA.costume[0],APP.DATA.anime[0]],
          pose:APP.DATA.pose.slice(0,6),expr:APP.DATA.expr.slice(0,1),extra:[APP.DATA.hair[0],APP.DATA.light[0],APP.DATA.prop[0]]});
      });
      assert.equal(await page.locator('#wbBoardCards .board-card').count(),13);
      assert.ok(await page.locator('#wbPh0').evaluate(el=>el.scrollHeight>el.clientHeight),'Large selections scroll within the board');
      await page.locator('#wbPh0').evaluate(el=>{el.scrollTop=el.scrollHeight;});
      await fits(page,'#wbGo');
      await selectReferences(page);
    }
    for (const locale of ['en','ja','vi','zh']) {
      await page.evaluate(locale => PWLocale.select(locale),locale);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth),'No overflow in '+locale);
      assert.equal(await page.locator('.board-add-card > b').innerText(),await page.evaluate(()=>PWLocale.t('继续添加参考')));
      await fits(page,'#wbGo');
    }
    await page.emulateMedia({colorScheme:'dark'});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS '+width+'px board, menus, settings, draft, four languages and dark theme');
  } finally {await context.close();}
}

async function generateAndExport(browser) {
  const context = await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
  try {
    await context.addInitScript(() => {localStorage.wbCfg=JSON.stringify({prov:'openai',key:'fixture-only',proxy:false});});
    const page = await context.newPage();
    await page.route('**/*',serveSite(catalogs));
    let requests = 0;
    await page.route('https://api.openai.com/**',route => {
      requests++;
      return route.fulfill({json:{data:[{b64_json:picture.toString('base64')}]}});
    });
    await page.goto(origin+'/#studio');
    await page.waitForFunction(() => window.WB);
    await selectReferences(page);
    const exported = await page.evaluate(async () => {
      const blob = await WB.exportBoardPng({download:false});
      return {type:blob.type,signature:[...new Uint8Array(await blob.slice(0,4).arrayBuffer())]};
    });
    assert.deepEqual(exported,{type:'image/png',signature:[137,80,78,71]});
    await page.locator('#wbGo').click();
    await page.waitForFunction(() => WB._W.results.length===1&&!WB.busy());
    assert.equal(requests,1);
    assert.ok(await page.locator('#wbCmp').isVisible());
    await page.evaluate(() => document.querySelector('#wbCanvasSwitch [data-cv=board]').click());
    assert.ok(await page.locator('#studioEditor').isVisible());
    assert.equal(await page.locator('#wbBoardCards .board-card').count(),8);
    assert.ok(await page.locator('#wbCanvasSwitch [data-cv=result]').isEnabled());
    await page.reload();
    await page.waitForFunction(() => document.querySelectorAll('#wbBoardCards .board-card').length===8);
    assert.equal(await page.locator('#studioReferenceCount').textContent(),'8');
    console.log('PASS board PNG export, mocked generation, view switching and selection persistence');
  } finally {await context.close();}
}

async function preview(browser) {
  const page = await browser.newPage({viewport:{width:1672,height:941},serviceWorkers:'block'});
  await page.goto((process.env.U || 'http://127.0.0.1:8787')+'/#studio');
  await page.waitForFunction(() => window.WB);
  await selectReferences(page);
  await page.waitForFunction(() => [...document.querySelectorAll('#wbBoardCards img')].every(img => img.complete&&img.naturalWidth));
  await page.screenshot({path:'.local/studio-board-desktop.png'});
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'.local/studio-board-mobile.png'});
  await page.close();
  console.log('PASS real catalog desktop/mobile preview screenshots');
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    if (process.argv.includes('--preview')) await preview(browser);
    else {for (const width of widths) await layout(browser,width); await generateAndExport(browser);}
  } finally {await browser.close();}
})().catch(error => {console.error(error);process.exitCode=1;});
