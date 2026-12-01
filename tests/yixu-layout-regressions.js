const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {origin, serveSite, openStudioPanel, cardAction} = require('./fixtures/site');

const sample = {id:'sample', ti:'参考样例', zh:'参考样例', en:'Reference sample', cat:'春季',
  t:'icon-192.png', m:'icon-192.png', i:'icon-192.png', o:'icon-192.png'};
const catalogs = {
  'costumes.json': Array.from({length:12}, (_,index) => ({...sample,id:'dress'+index})),
  'poses.json': [{...sample, no:'P001', line:'全身', angles:[{...sample,zh:'正面',en:'front view'}]}],
};

async function go(page, tab) {
  if (['account','fav','recent','history'].includes(tab)) return require('./fixtures/site').navigatePersonal(page,tab);
  const button = page.locator('.tabs [data-tab="'+tab+'"]');
  if (!await button.isVisible()) {
    await page.locator('#libraryMenu summary').click();
  }
  await button.click();
  await page.waitForFunction(value => APP.st.tab === value, tab);
}

async function inViewport(page, locator) {
  const rect = await locator.boundingBox();
  const {width,height} = page.viewportSize();
  assert.ok(rect && rect.x >= -1 && rect.y >= -1 && rect.x+rect.width <= width+1 && rect.y+rect.height <= height+1,
    'Control outside viewport: '+JSON.stringify(rect));
}

async function verifyStudio(page, width) {
  await go(page, 'studio');
  await page.locator('#studio').waitFor({state:'visible'});
  if (width >= 1024) {
    await page.evaluate(() => WB.pick(APP.ITEMS['c:dress0']));
    assert.ok(await page.locator('#studioRefs').isHidden());
    await page.locator('#studioReferences > summary').click();
    assert.ok(await page.locator('#studioRefs').isVisible());
    await page.locator('#studioRefsClose').click();
    assert.ok(await page.locator('#wbPrompt').isVisible());
    const generate = page.locator('#wbGo');
    await inViewport(page, generate);
    assert.ok(await generate.evaluate(element => {
      const r = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }), 'Generate button is covered');
    await openStudioPanel(page,'studioReferences');
    assert.ok(await page.locator('#wbClearAll').evaluate(element => {
      const r = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }), 'Clear materials button is covered');
    await page.locator('#studioRefsClose').click();
    return;
  }
  assert.ok(await page.locator('#studioEditor').isVisible());
  assert.ok(await page.locator('#studioPreview').isVisible());
  await openStudioPanel(page,'studioOptions');
  await page.locator('details.adv > summary').click();
  await page.locator('#wbExtra').fill('keep this prompt');
  await page.locator('#studioOptionsClose').click();
  assert.ok(await page.locator('#studioEditor').isVisible());
  assert.equal(await page.locator('#wbExtra').inputValue(), 'keep this prompt');
  if(!await page.locator('#wbCfg').isVisible())await openStudioPanel(page,'studioOptions');
  await page.locator('#wbCfg').click();
  await page.locator('#cfg').waitFor({state:'visible'});
  await page.locator('#cfSave').click();
  assert.ok(await page.locator('#wbPrompt').isVisible());
  assert.ok(await page.locator('#studioEditor').isVisible());
}

async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    for (const width of [320,390,768,1024,1440,1920]) {
      const context = await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror',error => errors.push(error.message));
      await page.route('**/*',serveSite(catalogs));
      await page.goto(origin+'/#costume');
      await page.locator('#grid .card').first().waitFor();
      assert.match(await page.title(), /衣序 YIXU/);
      assert.equal(await page.locator('#libraryMenu').getAttribute('open'), null);
      assert.equal(await page.locator('#libraryCategories,.portrait-tabs').count(),0,'Gallery has no duplicate navigation');
      assert.equal(await page.locator('#libraryMenu [data-tab]').count(),12,'Every library is available from the header');
      await inViewport(page, page.locator(width>=1024 ? '#collectionTitle' : '#libraryLabel'));
      const card = page.locator('#grid .card').first();
      await card.hover();
      await cardAction(card,'sel');
      const selected = await page.evaluate(() => [...APP.st.sel]);
      const before = await page.locator('#grid').boundingBox();
      await page.locator('#trayFab').click();
      await inViewport(page, page.locator('#tgStudio'));
      const grid = await page.locator('#grid').boundingBox();
      const tray = await page.locator('#tray').boundingBox();
      assert.equal(grid.width, before.width, 'Reviewing references must not narrow or reflow the gallery');
      assert.ok(grid.width >= Math.min(width,1680)-1 && Math.abs(grid.x-(width-grid.width)/2)<1, 'Gallery uses the full centered content width');
      assert.ok(tray.height <= 0.76 * 900 && tray.y > 100, 'Reference review stays compact at the bottom');
      await go(page, 'pose');
      if(width<1280) {
        assert.ok(await page.locator('#tray').isHidden(), 'Narrow screens return to unobstructed browsing');
        await page.locator('#trayFab').click();
      }
      assert.ok(await page.locator('#tray').isVisible());
      assert.deepEqual(await page.evaluate(() => [...APP.st.sel]), selected);
      await page.locator('#tray').focus();
      await page.keyboard.press('Escape');
      assert.ok(await page.locator('#tray').isHidden());
      assert.ok(await page.locator('#trayFab').evaluate(element => element === document.activeElement));
      await verifyStudio(page,width);
      await go(page,'history');
      assert.equal(await page.locator('#personalNav [data-tab=history]').getAttribute('aria-current'),'page');
      await inViewport(page,page.locator('#histEmptyT'));
      assert.deepEqual(errors, []);
      await context.close();
      console.log('PASS YIXU '+width+'px navigation, workspace, studio and history');
    }
  } finally {
    await browser.close();
  }
}
run().catch(error => {console.error(error);process.exitCode=1;});
