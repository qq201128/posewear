const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {origin,serveSite,chooseLibraryOption} = require('./fixtures/site');
const image = {t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const portraits = [
  {...image,id:'woman',no:'1',ti:'人像一',en:'young woman, shirt, indoor',sec:'正脸',len:'短发'},
  {...image,id:'man',no:'2',ti:'人像二',en:'senior man, suit, outdoor',sec:'生活照',len:'长发'},
];
const poses = ['站姿','坐姿'].map((cat,i)=>({...image,id:'pose'+i,cat,line:i?'上半身':'全身',zh:cat,en:'pose',angles:[{...image,zh:'正面',en:'front'}]}));
const catalogs = {'portraits.json':portraits,'poses.json':poses,'depths.json':poses,
  'costumes.json':['春季','冬季'].map((cat,i)=>({...image,id:'costume'+i,cat,ti:cat,kw:i?'red dress':'black shirt',en:'outfit'}))};
const trigger = (page,key) => page.locator(`[data-library-choice="${key}"]`);

async function sharedLayout(page) {
  let baseline;
  for (const tab of ['depth','pose','costume','portrait']) {
    await page.locator(`#libraryNav [data-tab=${tab}]`).click();
    await page.waitForFunction(tab=>APP.st.tab===tab&&!document.querySelector('#grid').classList.contains('gbusy'),tab);
    const layout = await page.evaluate(() => {
      const style = selector => {
        const element = document.querySelector(selector), css = getComputedStyle(element);
        return Object.fromEntries(['fontSize','lineHeight','padding','borderRadius','borderWidth','backgroundColor'].map(key=>[key,css[key]]));
      };
      return Object.fromEntries(['.gallery-heading','.collection-head h1','#poseLibraryDescription','#bar','#filters','#count','#fBtn','#batchBtn','[data-library-choice=sort]','#sketchBtn','#rand'].map(selector=>[selector,style(selector)]));
    });
    if (!baseline) baseline = layout;
    else assert.deepEqual(layout,baseline,tab+' shares the depth library heading, toolbar and filter styling');
    for (const selector of ['#fBtn','#batchBtn','[data-library-choice=sort]','#sketchBtn','#rand']) {
      assert.ok(await page.locator(selector).isVisible(),tab+' exposes '+selector+' in its common toolbar');
    }
    assert.equal(await page.locator('#filters .frow:visible').count(),1,tab+' exposes one quick filter row');
    await page.locator('#batchBtn').click();
    assert.ok(await page.locator('#bbar').isVisible(),tab+' exposes the shared batch actions');
    await page.locator('#grid .card .phk').first().click();
    assert.match(await page.locator('#bbN').innerText(),/1/,tab+' selects a real reference');
    assert.ok(await page.locator('#portraitSelection').isHidden(),'Only the active batch bar is shown');
    await page.locator('#bbar [data-b=x]').click();
    assert.ok(await page.locator('#bbar').isHidden());
    await fit(page);
  }
}

async function fit(page) {
  const issues = await page.evaluate(() => {
    const issues = [];
    if (document.documentElement.scrollWidth > innerWidth) issues.push('page overflow');
    const panel = document.getElementById('libraryChoicePanel');
    if (!panel.hidden) {
      const box = panel.getBoundingClientRect();
      if (box.left < 0 || box.right > innerWidth || box.top < 0 || box.bottom > innerHeight) issues.push('picker outside viewport');
      for (const button of panel.children) if (button.scrollWidth > button.clientWidth) issues.push('option overflow');
    }
    return issues;
  });
  assert.deepEqual(issues,[]);
}

async function keyboard(page) {
  await trigger(page,'gender').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>APP.st.f.gender),'女性','Keyboard selection applies the actual facet');
  assert.equal(await page.locator('#grid .card').count(),1);
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.libraryChoice),'gender','Selection returns focus to trigger');
  await trigger(page,'gender').click();
  await page.keyboard.press('End');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>APP.st.f.gender),'女性','Escape cancels the tentative keyboard choice');
  assert.ok(await trigger(page,'gender').evaluate(el=>el===document.activeElement));
  await trigger(page,'gender').click();
  await page.keyboard.press('Tab');
  assert.ok(await trigger(page,'age').evaluate(el=>el===document.activeElement),'Tab continues to the next control');
  await trigger(page,'age').click();
  await page.locator('#collectionTitle').click();
  assert.ok(await page.locator('#libraryChoicePanel').isHidden(),'Outside click dismisses the picker');
  await page.locator('[data-portrait-clear]').click();
  assert.equal(await trigger(page,'gender').innerText(),'性别','Reset synchronizes the visible label');
  await chooseLibraryOption(page,'portrait-order','id');
  assert.equal(await page.evaluate(()=>APP.st.sort),'id');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.libraryChoice),'portrait-order');
  await chooseLibraryOption(page,'portrait-sort','fav');
  assert.equal(await page.evaluate(()=>APP.st.sort),'fav');
  assert.match(await trigger(page,'portrait-order').innerText(),/最新上传/,'Both sort controls share one actual sort state');
}

async function themedMenus(page) {
  for (const theme of ['light','dark']) {
    await page.evaluate(theme=>PoseWearTheme.select(theme),theme);
    for (const locale of ['zh','en','ja','vi']) {
      await page.evaluate(locale=>PWLocale.select(locale),locale);
      for (const key of ['gender','age','setting','clothing','status','portrait-sort','portrait-order']) {
        await trigger(page,key).click();
        assert.equal(await trigger(page,key).getAttribute('aria-expanded'),'true');
        assert.ok(await page.locator('#libraryChoicePanel [aria-selected=true]').count()===1);
        const colors = await page.evaluate(() => ({
          surface:getComputedStyle(document.getElementById('libraryChoicePanel')).backgroundColor,
          site:getComputedStyle(document.getElementById('top')).backgroundColor,
          selected:getComputedStyle(document.querySelector('#libraryChoicePanel [aria-selected=true]')).color,
          accent:getComputedStyle(document.querySelector('#libraryNav [aria-current=page]')).color,
        }));
        assert.equal(colors.surface,colors.site,'Picker uses the active site surface');
        assert.equal(colors.selected,colors.accent,'Selected option uses the brand accent');
        if (locale==='en'||locale==='vi') assert.doesNotMatch(await page.locator('#libraryChoicePanel').innerText(),/[\u3400-\u9fff]/u);
        await fit(page);
        await page.keyboard.press('Escape');
      }
    }
  }
}

async function check(browser,width) {
  const context = await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page = await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#portrait');
    await page.locator('#grid .card').first().waitFor();
    assert.ok(await page.locator('#libraryNav').isVisible());
    const current = page.locator('#libraryNav [aria-current=page]');
    assert.equal(await current.getAttribute('href'),'#portrait');
    if (width>=1024) await sharedLayout(page);
    await current.click();
    assert.equal(await page.evaluate(()=>APP.st.tab),'portrait','Current library is a working route');
    await fit(page);
    if (width>=1024) {
      await page.locator('#fBtn').click();
      if (width===1440) { await keyboard(page); await themedMenus(page); }
      await page.evaluate(()=>PWLocale.select('zh'));
      await trigger(page,'gender').click();
      await page.setViewportSize({width,height:340});
      await page.locator('#libraryChoicePanel').waitFor({state:'hidden'});
      await trigger(page,'gender').click();
      await fit(page);
      await page.locator('#libraryNav [data-tab=pose]').click();
      await page.waitForFunction(()=>APP.st.tab==='pose');
      assert.ok(await page.locator('#libraryChoicePanel').isHidden(),'Navigation closes the picker');
      await chooseLibraryOption(page,'sort','id');
      assert.equal(await page.evaluate(()=>APP.st.sort),'id','Shared library sorting uses the themed picker');
    } else {
      for (const locale of ['en','ja','vi','zh']) {
        await page.evaluate(locale=>PWLocale.select(locale),locale);
        await page.locator('#libraryNav [data-tab=pose]').click();
        await page.waitForFunction(()=>APP.st.tab==='pose');
        await page.locator('#libraryNav [data-tab=portrait]').click();
        await page.waitForFunction(()=>APP.st.tab==='portrait');
        const box = await current.boundingBox();
        assert.ok(box.x>=0&&box.x+box.width<=width,'Current library remains visible when switching');
        await fit(page);
      }
    }
    assert.deepEqual(errors,[]);
    console.log('PASS library controls '+width+'px: real routes, themed choices, keyboard, reset, locales and viewport bounds');
  } finally { await context.close(); }
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try { for (const width of [1440,1920,1280,1024,768,390,320]) await check(browser,width); }
  finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
