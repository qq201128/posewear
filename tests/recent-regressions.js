const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite} = require('./fixtures/site');

const image = {t: 'icon-192.png', i: 'icon-192.png', o: 'icon-192.png'};
const portraits = Array.from({length: 9}, (_, i) => ({id: `r${i}`, no: `${i}`, ti: `测试人像${i}`,
  zh: `测试人像${i}`, en: `portrait ${i}`, sec: '人像', len: '长发', st: '自然', ...image}));
const catalogs = {'portraits.json': [...portraits, {...portraits[0], id: 'adult', a: 1}],
  'costumes.json': [{id: 'coat', no: 'C001', ti: '白色外套', zh: '白色外套', en: 'white coat',
    cat: '上装', kw: 'white coat', ...image}]};
const records = ['r:r0', 'c:coat', ...portraits.slice(1, 8).map(item => `r:${item.id}`), 'r:adult'];
const cardKeys = page => page.locator('#grid .card').evaluateAll(cards => cards.map(card => card.dataset.k));
const menu = page => page.locator('#grid .recent-menu').first();

async function seed(context, theme = 'light') {
  await context.addInitScript(({keys, theme}) => {
    if (localStorage.getItem('recentTestSeeded')) return;
    const day = new Date(); day.setHours(14, 32, 0, 0);
    const yesterday = new Date(day); yesterday.setDate(yesterday.getDate() - 1);
    const older = new Date(day); older.setDate(older.getDate() - 10);
    localStorage.setItem('rec', JSON.stringify(keys));
    localStorage.setItem('recT', JSON.stringify({[keys[0]]: +day, [keys[1]]: +yesterday, [keys[2]]: +older}));
    localStorage.setItem('fav', JSON.stringify(['r:r7']));
    localStorage.setItem('theme', theme);
    localStorage.setItem('recentTestSeeded', '1');
  }, {keys: records, theme});
}

async function assertLayout(page, width, language) {
  const geometry = await page.evaluate(() => {
    const box = selector => {const r = document.querySelector(selector).getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right};};
    const nav = ['.brand','.tabs','.shell-context','.search','.tools'].map(selector => document.querySelector(selector))
      .filter(el => el.getBoundingClientRect().width).map(el => {const r = el.getBoundingClientRect(); return {x:r.x,right:r.right};});
    return {overflow:document.documentElement.scrollWidth>innerWidth, cols:getComputedStyle(document.querySelector('#grid')).gridTemplateColumns.split(' ').length,
      first:box('#grid .card'), image:box('#grid .ph'), footer:box('.recent-info'), header:box('#top'), nav};
  });
  assert.equal(geometry.overflow, false, `${width}px ${language}: no horizontal overflow`);
  assert.equal(geometry.cols, width >= 1280 ? 4 : width >= 768 ? 3 : 2);
  if (width >= 1280) {
    geometry.nav.forEach((box, i, all) => {
      if (i) assert.ok(box.x >= all[i-1].right-1, `${width}px ${language}: header controls do not overlap`);
      assert.ok(box.right<=width, `${width}px ${language}: header stays inside viewport`);
    });
  }
  if (width === 1672 && language === 'zh') {
    assert.ok(Math.abs(geometry.header.h-78)<1);
    assert.ok(Math.abs(geometry.first.x-48)<1);
    assert.ok(Math.abs(geometry.first.y-209-(await page.locator('#personalNav').boundingBox()).height)<1);
    assert.ok(Math.abs(geometry.first.w-376)<1);
    assert.ok(Math.abs(geometry.image.w/geometry.image.h-375/268)<.01);
    assert.ok(Math.abs(geometry.footer.h-62)<1);
  }
  for (const index of [0, 1, 3]) {
    const details = page.locator('.recent-menu').nth(index);
    await details.locator('summary').click();
    const box = await details.locator('.recent-menu-panel').boundingBox();
    assert.ok(box.x>=0 && box.x+box.width<=width, `${width}px ${language}: menu stays in viewport`);
    await page.keyboard.press('Escape');
    assert.ok(await details.locator('summary').evaluate(el=>el===document.activeElement));
  }
}

async function interactions(page) {
  await page.evaluate(() => {APP.st.sort='fav'; APP.apply();});
  assert.deepEqual(await cardKeys(page), records.slice(0,-1), 'Browsing order ignores the previous library sort');
  const labels = await page.locator('.recent-info time').allTextContents();
  assert.match(labels[0], /^今天 14:32$/);
  assert.match(labels[1], /^昨天 14:32$/);
  assert.match(labels[2], /14:32$/);
  assert.equal(labels[3], '更早', 'Legacy records without timestamps remain available');
  await menu(page).locator('summary').click();
  await menu(page).locator('[data-a=fav]').click();
  assert.ok(await page.evaluate(()=>APP.st.fav.has('r:r0')));
  assert.ok(await menu(page).locator('summary').evaluate(el=>el===document.activeElement),'Card refresh returns focus to the menu trigger');
  await menu(page).locator('summary').click();
  await menu(page).locator('[data-a=sel]').click();
  assert.deepEqual(await page.evaluate(()=>APP.st.sel), ['r:r0']);
  await menu(page).locator('summary').click();
  await menu(page).locator('[data-a=copy]').click();
  assert.match(await page.locator('#toast').innerText(), /已复制/);
  await menu(page).locator('summary').click();
  await page.locator('#collectionTitle').click();
  assert.equal(await menu(page).evaluate(el=>el.open), false, 'Outside click closes menu');
  await menu(page).locator('summary').click();
  await menu(page).locator('[data-a=unrec]').click();
  assert.equal((await cardKeys(page))[0], 'c:coat');
  await page.locator('#toast button').click();
  assert.equal((await cardKeys(page))[0], 'r:r0', 'Removal can be undone');
  await page.locator('#grid .phk').first().click();
  assert.ok(await page.locator('#lb').isVisible());
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#grid time').first().getAttribute('datetime'));
  await page.locator('#q').fill('白色外套');
  await page.waitForFunction(()=>APP.st.list.length===1);
  assert.deepEqual(await cardKeys(page), ['c:coat']);
  await page.locator('#q').fill('does-not-exist');
  await page.waitForFunction(()=>APP.st.list.length===0);
  assert.ok(await page.locator('#empty').isVisible());
  await page.locator('#qx').click();
  await page.waitForFunction(()=>APP.st.list.length===9);
  await page.locator('#clrRec').click();
  await page.waitForFunction(()=>APP.st.rec.length===0);
  assert.ok(await page.locator('#empty').isVisible());
  assert.ok(await page.locator('#clrRec').isVisible(), 'Clear control remains in the page heading');
  await page.locator('#toast button').click();
  await page.waitForFunction(()=>APP.st.rec.length===10);
  await page.reload();
  await page.locator('.recent-info').first().waitFor();
  assert.deepEqual(await cardKeys(page), records.slice(0,-1), 'History survives reloading');
}

async function layout(browser, width) {
  const context = await browser.newContext({viewport:{width,height:941}, reducedMotion:'reduce', serviceWorkers:'block'});
  try {
    await seed(context);
    const page=await context.newPage(), errors=[];
    page.on('pageerror', error=>errors.push(error.message));
    await page.route('**/*', serveSite(catalogs));
    await page.goto(origin+'/#recent');
    await page.locator('.recent-info').first().waitFor();
    assert.equal(await page.locator('#collectionTitle').innerText(), '最近');
    assert.equal(await page.locator('#libraryCategories').isVisible(), false);
    assert.equal(await page.locator('#grid .rgrp').count(), 0);
    if (width===1672) await interactions(page);
    for (const language of ['zh','en','ja','vi']) {
      await page.evaluate(value=>PWLocale.select(value), language);
      await assertLayout(page,width,language);
      const time = await page.locator('.recent-info time').nth(1).innerText();
      assert.match(time, {zh:/昨天/,en:/Yesterday/,ja:/昨日/,vi:/Hôm qua/}[language]);
    }
    await page.evaluate(()=>APP.setTab('scene'));
    await page.evaluate(()=>APP.setTab('recent'));
    for (const id of ['adultSw','languageMenu','themeMenu','clrRec']) assert.equal(await page.locator('#'+id).count(),1);
    assert.equal(await page.locator('#clrRec').evaluate(el=>el.parentElement.id),'recentActions');
    assert.deepEqual(errors,[]);
    console.log(`PASS recent ${width}px, four locales, menu bounds and shared settings`);
  } finally {await context.close();}
}

async function touchAndSync(browser) {
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,
    colorScheme:'dark',reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    await context.route('**/*', serveSite(catalogs));
    await seed(context, 'dark');
    const page=await context.newPage();
    await page.goto(origin+'/#recent');
    await page.locator('.recent-info').first().waitFor();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    assert.equal(await page.evaluate(()=>PoseWearRecent.timeLabel(1e20)),'更早','Out-of-range historical timestamps do not crash rendering');
    await menu(page).locator('summary').tap();
    await menu(page).locator('[data-a=sel]').tap();
    assert.deepEqual(await page.evaluate(()=>APP.st.sel),['r:r0']);
    const other=await context.newPage();
    await other.goto(origin+'/#recent');
    await other.locator('.recent-info').first().waitFor();
    await other.evaluate(()=>localStorage.setItem('rec',JSON.stringify(['c:coat'])));
    await page.waitForFunction(()=>APP.st.rec.length===1);
    await page.locator('#grid .card[data-k="c:coat"]').waitFor();
    assert.deepEqual(await cardKeys(page),['c:coat'],'Storage changes update other tabs');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log('PASS recent touch actions and storage synchronization');
  } finally {await context.close();}
}

async function preview(browser) {
  const context=await browser.newContext({viewport:{width:1672,height:941},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto('http://127.0.0.1:8787/#portrait');
    await page.locator('#grid .card').first().waitFor();
    // Create real local browsing history through the existing detail-view flow.
    for (let index=3;index>=0;index--) {
      for (const tab of ['costume','portrait']) {
        await page.evaluate(async ({tab,index})=>{await APP.setTab(tab); APP.lbOpen(index);},{tab,index});
        await page.locator('#lb').waitFor();
        await page.keyboard.press('Escape');
      }
    }
    await page.evaluate(()=>APP.setTab('recent'));
    await page.waitForFunction(()=>[...document.querySelectorAll('#grid .ph img')].every(img=>img.complete&&img.naturalWidth));
    await page.mouse.move(10,100);
    const output=path.resolve(__dirname,'../.local/recent-qa');
    await fs.mkdir(output,{recursive:true});
    await page.screenshot({path:path.join(output,'desktop.png')});
    await fs.writeFile(path.join(output,'geometry.json'),JSON.stringify(await page.locator('#grid .card,#top,.gallery-heading').evaluateAll(els=>els.map(el=>({class:el.className,...el.getBoundingClientRect().toJSON()}))),null,2));
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:path.join(output,'mobile.png')});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS actual local history screenshots: '+output);
  } finally {await context.close();}
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    if(process.argv.includes('--preview')) return await preview(browser);
    for (const width of [1672,1920,1440,1280,1024,768,390,320]) await layout(browser,width);
    await touchAndSync(browser);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
