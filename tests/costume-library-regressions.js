const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite} = require('./fixtures/site');

const image = {t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const outfits = [
  ['top', 'black shirt', '黑色衬衫'], ['bottom', 'blue trousers', '蓝色长裤'],
  ['dress', 'white dress', '白色连衣裙'], ['coat', 'red jacket', '红色夹克'],
  ['set', 'green tracksuit', '绿色套装'], ['underwear', 'pink bra', '粉色内衣'],
  ['accessory', 'black boots bag', '黑色鞋包'], ['hair', 'brown hair headband', '棕色发型'],
  ['other', 'lavender umbrella', '薰衣草色雨伞'], ['boundary', 'redress', '单词边界'],
].map(([id,kw,ti]) => ({...image,id,kw,ti,en:kw,zh:ti,cat:'春季'}));
const catalogs = {'costumes.json':[...outfits,{...outfits[0],id:'adult',a:1}],
  'poses.json':[{...image,id:'pose',no:'P001',zh:'站姿',en:'standing',cat:'站姿',line:'全身',angles:[{...image,zh:'正面',en:'front'}]}]};

async function keys(page) {return page.locator('#grid .card').evaluateAll(cards=>cards.map(card=>card.dataset.k));}
async function filter(page, key, value) {
  await page.locator(`.costume-facets [data-k="${key}"][data-v="${value}"],.costume-categories [data-k="${key}"][data-v="${value}"]`).click();
}

async function interactions(page) {
  await filter(page,'garment','连衣裙');
  assert.deepEqual(await keys(page),['c:dress'],'Dress filter matches words rather than substrings');
  await filter(page,'col','黑');
  assert.ok(await page.locator('#empty').isVisible(),'Combined filters expose empty results');
  await filter(page,'col','黑');
  assert.deepEqual(await keys(page),['c:dress'],'Clicking a selected swatch clears it');
  await filter(page,'garment','连衣裙');
  assert.equal((await keys(page)).length,10);
  await filter(page,'kind','鞋包配饰');
  assert.deepEqual(await keys(page),['c:accessory']);
  await filter(page,'kind','发型美妆');
  assert.deepEqual(await keys(page),['c:hair']);
  await filter(page,'kind','其他');
  assert.deepEqual(await keys(page),['c:other','c:boundary']);
  await filter(page,'kind','');
  await page.locator('.costume-more-colors summary').click();
  await filter(page,'col','薰衣草');
  assert.deepEqual(await keys(page),['c:other']);
  assert.ok(await page.locator('.costume-more-colors').evaluate(details=>details.open),'Extra colors stay open while choosing');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.v),'薰衣草','Focus follows the chosen color');
  await filter(page,'col','薰衣草');
  assert.equal((await keys(page)).length,10,'Extra colors can also be cleared by clicking again');
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('.costume-more-colors').evaluate(details=>!details.open));
  assert.ok(await page.locator('.costume-more-colors summary').evaluate(summary=>summary===document.activeElement));
  await page.locator('.costume-more-colors summary').click();
  await page.locator('#collectionTitle').click();
  assert.ok(await page.locator('.costume-more-colors').evaluate(details=>!details.open),'Outside click closes extra colors');
  await filter(page,'col','黑');
  await page.locator('#fBtn').click();
  assert.ok(await page.locator('.costume-facets').isHidden(),'Advanced costume controls collapse on demand');
  assert.ok(await page.locator('[data-library-choice=sort]').isVisible());
  assert.ok(await page.locator('#batchBtn').isVisible());
  await page.locator('#fBtn').click();
  await page.locator('#clearAll').click();
  await page.locator('[data-costume-more]').click();
  const first=page.locator('#grid .card').first();
  await first.locator('[data-a=fav]').click();
  assert.equal(await first.locator('[data-a=fav]').getAttribute('aria-pressed'),'true');
  await first.hover();
  await first.locator('[data-a=copy]').click();
  assert.match(await page.locator('#toast').innerText(),/已复制/);
  await first.locator('[data-a=sel]').click();
  assert.equal(await first.locator('[data-a=sel]').getAttribute('aria-pressed'),'true');
  await page.locator('#rand').click();
  assert.ok(await page.locator('#lb').isVisible(),'Random opens a real filtered reference');
  await page.keyboard.press('Escape');
  await require('./fixtures/site').navigateLibrary(page,'pose');
  await page.locator('#bar #rand').waitFor({state:'attached'});
  assert.equal(await page.locator('#bar #rand').count(),1,'Shared random button returns to the pose toolbar');
}

async function verifyLanguages(page, width) {
  for (const locale of ['en','ja','vi','zh']) {
    await page.evaluate(value=>PWLocale.select(value),locale);
    const issues=await page.evaluate(() => {
      const problems=[];
      const rect=selector=>document.querySelector(selector).getBoundingClientRect();
      if (document.documentElement.scrollWidth>innerWidth) problems.push('page overflow');
      if (innerWidth>=1280) {
        const navigation=rect('.tabs'),context=rect('.shell-context'),search=rect('.top .search');
        if (navigation.right>context.left+1 || context.right>search.left+1) problems.push('header overlap');
      }
      for (const element of document.querySelectorAll('.costume-types > *,.costume-colors > *')) {
        const box=element.getBoundingClientRect();
        if (box.x<0 || box.right>innerWidth+1) problems.push('filter outside viewport');
      }
      return problems;
    });
    assert.deepEqual(issues,[],locale+' layout at '+width);
    if(locale==='en' || locale==='vi') assert.doesNotMatch(await page.locator('.costume-category-row,.costume-facets').allTextContents().then(text=>text.join('')),/[\u3400-\u9fff]/u,'Filter labels are translated');
  }
}

async function verifySharedHeader(page) {
  await page.locator('#themeMenu summary').click();
  await page.locator('[data-theme-choice=dark]').click();
  assert.equal(await page.locator('.mark :is(svg,img):visible').count(),1,'Costume has one dark-mode brand mark');
  await require('./fixtures/site').navigateLibrary(page,'pose');
  await page.locator('#bar #rand').waitFor({state:'attached'});
  assert.equal(await page.locator('.mark :is(svg,img):visible').count(),1,'Costume artwork stays hidden in the dark pose library');
  await require('./fixtures/site').navigateLibrary(page,'costume');
  await page.locator('#bar #rand').waitFor({state:'attached'});
  await page.locator('#themeMenu summary').click();
  await page.locator('[data-theme-choice=light]').click();
  await page.setViewportSize({width:1024,height:941});
  assert.equal(await page.locator('.tools #adultSw').count(),0);
  await page.setViewportSize({width:1280,height:941});
  assert.equal(await page.locator('#accountAdult #adultSw').count(),1);
  assert.equal(await page.locator('#adultSw').count(),1,'Resizing reuses shared settings');
}

async function mobileInteractions(page) {
  await page.locator('.mobile-categories [data-v=连衣裙]').click();
  assert.deepEqual(await keys(page),['c:dress'],'Mobile garment matching keeps word boundaries');
  await page.locator('.mobile-facet[data-mobile-facet=col] summary').click();
  await page.locator('.mobile-facet [data-v=黑]').click();
  assert.ok(await page.locator('#empty').isVisible(),'Mobile combined filters expose empty results');
  await page.locator('.mobile-facet [data-v=黑]').click();
  assert.deepEqual(await keys(page),['c:dress']);
  await page.keyboard.press('Escape');
  await page.locator('.mobile-categories [data-v=""]').click();
  await page.locator('[data-mobile-more]').click();
  await filter(page,'kind','鞋包配饰');assert.deepEqual(await keys(page),['c:accessory']);
  await filter(page,'kind','发型美妆');assert.deepEqual(await keys(page),['c:hair']);
  await filter(page,'kind','');
  await page.locator('[data-mobile-more]').click();
  await page.locator('#grid .mobile-card-favorite').first().click();
  assert.equal(await page.locator('#grid .mobile-card-favorite').first().getAttribute('aria-pressed'),'true');
  await page.locator('#grid .mobile-card-menu summary').first().click();
  await page.locator('#grid .mobile-card-menu[open] [data-mobile-action=sel]').click();
  assert.equal(await page.locator('#trayFabN').textContent(),'1');
}

async function verify(browser, width) {
  const context=await browser.newContext({viewport:{width,height:941},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#costume');
    await page.locator('#grid .card').first().waitFor();
    assert.equal((await keys(page)).length,10,'Adult references stay hidden');
    assert.equal(await page.locator('.mark :is(svg,img):visible').count(),1,'Header shows only one brand mark');
    assert.equal(await page.locator('#q').getAttribute('placeholder'),'搜索');
    assert.ok(await page.locator('#libraryCategories').isHidden());
    assert.equal(await page.locator('.costume-categories .chip').count(),5);
    const columns=await page.locator('#grid').evaluate(grid=>getComputedStyle(grid).gridTemplateColumns.split(' ').length);
    assert.equal(columns,width>=1280?5:width>=1024?4:2);
    const picture=await page.locator('#grid .ph').first().boundingBox();
    assert.ok(Math.abs(picture.width-picture.height)<1,'Picture stays square');
    if(width>=1024) {
      assert.equal(await page.locator('#filters .frow:visible').count(),1,'The first filter row stays visible');
      assert.ok(await page.locator('#bar #rand').isVisible(),'Random stays in the shared toolbar');
      assert.ok(await page.locator('.costume-facets').isHidden(),'Advanced costume facets open on demand');
      const filters = await page.locator('#filters').boundingBox();
      assert.ok(picture.y>=filters.y+filters.height,'Cards follow the shared heading, toolbar and filters');
      await page.locator('#fBtn').click();
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal page overflow');
    for(const selector of (width<=1023 ? ['.mobile-library-controls','.tools'] : ['#rand','.costume-facets','.costume-types','.tools'])) {
      const box=await page.locator(selector).boundingBox();
      assert.ok(box && box.x>=0 && box.x+box.width<=width+1,selector+' fits at '+width);
    }
    await verifyLanguages(page,width);
    if(width<768) {
      await page.locator('.mobile-categories').evaluate(row=>row.scrollLeft=row.scrollWidth);
      await page.locator('.mobile-categories [data-v]').last().click();
      assert.ok(await page.locator('.mobile-categories').evaluate(row=>row.scrollLeft>0),'Selecting a category preserves horizontal position');
      await page.locator('.mobile-categories [data-v=""]').click();
    }
    if(width===1280) await verifySharedHeader(page);
    if(width===1672) await interactions(page);
    if(width===390) await mobileInteractions(page);
    assert.deepEqual(errors,[]);
    console.log('PASS costume library '+width+'px layout, catalog filters and controls');
  } finally {await context.close();}
}

async function preview(browser) {
  const context=await browser.newContext({viewport:{width:1672,height:941},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
    await page.goto('http://127.0.0.1:8787/#costume');
    await page.locator('#grid .ph.done').nth(9).waitFor({timeout:30000});
    await page.locator('#collectionTitle').hover();
    const output=path.resolve(__dirname,'../.local/costume-library-qa');
    await fs.mkdir(output,{recursive:true});
    await page.screenshot({path:path.join(output,'desktop.png')});
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:path.join(output,'mobile.png')});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Real mobile catalog stays within viewport');
    assert.deepEqual(errors,[]);
    console.log('PASS real costume catalog screenshots: '+output);
  } finally {await context.close();}
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    if(process.argv.includes('--preview')) return await preview(browser);
    for(const width of [1672,1920,1440,1280,1024,768,390,320])await verify(browser,width);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
