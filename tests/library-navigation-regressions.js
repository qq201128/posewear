const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {origin, serveSite} = require('./fixtures/site');

const image = {t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const sample = {...image,id:'sample',no:'P001',ti:'参考',zh:'参考',en:'reference',cat:'站姿',line:'全身',angles:[{...image,zh:'正面',en:'front view'}]};
const files = ['poses','depths','costumes','anime','portraits','expressions','hair','dynasties','scenes','lights','props','furniture'];
const catalogs = Object.fromEntries(files.map(name=>[name+'.json',[sample]]));
const groups = [['pose','depth'],['portrait','expr','hair'],['costume','anime','dyn'],['scene','light','prop','furn']];

async function verifyGroups(page) {
  const menu = await page.locator('#libraryMenu section').evaluateAll(sections=>sections.map(section=>({
    title:section.querySelector('h2').textContent,
    items:[...section.querySelectorAll('[data-tab]')].map(button=>[button.dataset.tab,button.querySelector('span').textContent]),
  })));
  const categories = await page.locator('#libraryCategories section').evaluateAll(sections=>sections.map(section=>({
    title:section.querySelector('h2').textContent,
    items:[...section.querySelectorAll('button')].map(button=>[button.dataset.libraryTab,button.textContent]),
  })));
  assert.deepEqual(categories,menu,'Home categories and the menu keep the same groups and translated labels');
  assert.deepEqual(categories.map(group=>group.items.map(([tab])=>tab)),groups);
  assert.ok(await page.locator('#libraryCategories').isVisible());
  assert.ok(await page.locator('#libraryCategories section').evaluateAll(sections=>sections.every(section=>{
    const rect=section.getBoundingClientRect();
    return [...section.querySelectorAll('h2,button')].every(element=>{
      const child=element.getBoundingClientRect();
      return child.left>=rect.left-1&&child.right<=rect.right+1&&element.scrollWidth<=element.clientWidth+1;
    });
  })),'Group labels and links must stay within their columns');
  const alignment=await page.evaluate(()=>{
    const contentLeft=selector=>{const element=document.querySelector(selector);return element.getBoundingClientRect().left+parseFloat(getComputedStyle(element).paddingLeft);};
    return ['#libraryCategories','.gallery-heading','#filters','#grid'].map(contentLeft);
  });
  assert.ok(alignment.every(left=>Math.abs(left-alignment[0])<=1),'Categories, heading, filters and cards align');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal page overflow');
}

async function check(browser,width) {
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#pose');
    await page.locator('#grid .card').first().waitFor();
    await verifyGroups(page);
    assert.equal(await page.locator('#libraryMenu').getAttribute('open'),null);
    const before=await page.locator('#grid').boundingBox();
    await page.locator('#libraryMenu summary').click();
    assert.equal(await page.locator('#libraryMenu h2:visible').count(),4,'All group headings appear in the opened menu on the home page');
    assert.deepEqual(await page.locator('#grid').boundingBox(),before,'Opening the menu does not move the gallery');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#libraryMenu').getAttribute('open'),null);
    for(const tab of ['costume','scene','pose']) {
      await page.locator('[data-library-tab='+tab+']').click();
      await page.waitForFunction(tab=>APP.st.tab===tab,tab);
      assert.equal(await page.locator('[data-library-tab][aria-current=page]').getAttribute('data-library-tab'),tab);
      assert.equal(await page.locator('#libraryMenu [aria-current=page]').getAttribute('data-tab'),tab);
    }
    await page.locator('.tabs [data-tab=studio]').click();
    assert.ok(await page.locator('#libraryCategories').isHidden());
    await page.locator('#libraryMenu summary').click();
    assert.equal(await page.locator('#libraryMenu h2:visible').count(),4);
    await page.locator('#libraryMenu [data-tab=costume]').click();
    await page.locator('#grid .card').first().waitFor();
    await verifyGroups(page);
    for(const locale of ['en','ja','vi','zh']) {
      await page.evaluate(()=>APP.setTab('account'));
      await page.locator('#languageMenu summary').click();
      await page.locator('#uiLocale').selectOption(locale);
      await page.locator('#languageMenu summary').click();
      await page.evaluate(()=>APP.setTab('costume'));
      await verifyGroups(page);
    }
    await page.reload();
    await page.locator('#grid .card').first().waitFor();
    await verifyGroups(page);
    assert.deepEqual(errors,[]);
    console.log('PASS '+width+'px grouped home categories, consistent menu, route/refresh, four languages and alignment');
  } finally {await context.close();}
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {for(const width of [320,390,768,1024,1440,1920])await check(browser,width);}
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
