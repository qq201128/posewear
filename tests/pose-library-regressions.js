const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite} = require('./fixtures/site');

const image = {t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const poses = Array.from({length:18}, (_,i) => ({...image,id:'pose'+i,no:'P'+i,
  zh:i===0?'双手托腮侧坐并抬起左腿，身体微微前倾的全身姿势参考':'姿势 '+i,en:'Pose '+i,cat:i%2?'站姿':'坐姿',line:i%3?'全身':'上半身',
  angles:[{...image,zh:'正面',en:'front view'},{...image,zh:'侧面',en:'side view'}]}));
const depths = poses.map(pose=>({...pose,ja:'自然なポーズの参考',pack:'gia-depth'}));

async function verifyCardText(page,width) {
  for (const tab of ['depth','pose']) {
    await page.locator(`#libraryNav [data-tab=${tab}]`).click();
    await page.waitForFunction(tab=>APP.st.tab===tab&&!document.querySelector('#grid').classList.contains('gbusy'),tab);
    await page.mouse.move(0,0);
    const first = page.locator('#grid .card').first();
    const footer = first.locator(width<1024?'.mobile-card-info':'.info');
    assert.ok(await footer.locator('h3').isVisible(),tab+' always shows its name without hovering');
    assert.equal(await footer.locator('h3').innerText(),poses[0].zh,'The visible name comes from the real catalog');
    if(width>=1024) {
      assert.ok(await footer.locator('.sub').first().isVisible(),tab+' shows its description');
      assert.ok((await footer.locator('.sub').first().innerText()).trim());
      const photo=await first.locator('.ph').boundingBox(),text=await footer.boundingBox();
      assert.ok(text.y>=photo.y+photo.height-1,'Text stays below the image');
    } else assert.ok(await footer.locator('.mobile-card-tags').isVisible(),tab+' keeps mobile category labels');
    for (const locale of ['en','ja','vi','zh']) {
      await page.evaluate(locale=>PWLocale.select(locale),locale);
      assert.ok(await footer.locator('h3').isVisible());
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Long names fit '+tab+' '+locale+' '+width);
    }
    const boxes=await page.locator('#grid .card').evaluateAll(cards=>cards.map(card=>card.getBoundingClientRect().toJSON()));
    const nextRow=boxes.find(box=>box.y>boxes[0].y+1);
    const firstRow=boxes.filter(box=>Math.abs(box.y-boxes[0].y)<1);
    assert.ok(firstRow.every(box=>box.bottom<=nextRow.y),'Names do not overlap the next image row');
  }
}

async function settingsInAccount(page) {
  await page.locator('#personalMenu').click();
  assert.equal(await page.locator('#accountAdult #adultSw').count(),1);
  assert.equal(await page.locator('.tools #languageMenu').count(),1,'Desktop guest settings follow the account header design');
  assert.equal(await page.locator('#adultSw').count(),1,'Settings must keep one shared control');
  await require('./fixtures/site').navigateLibrary(page,'pose');
}

async function verifyLanguages(page, width) {
  for(const locale of ['en','ja','vi','zh']) {
    await page.locator('#languageMenu summary').click();
    await page.locator('#uiLocale').selectOption(locale);
    await page.locator('#languageMenu summary').click();
    for(const selector of ['.tools','.top .search','.shell-context']) {
      const box=await page.locator(selector).boundingBox();
      assert.ok(box && box.x>=0 && box.x+box.width<=width+1,locale+' '+selector+' must fit');
    }
  }
}

async function verifyDesktop(page, width) {
  assert.equal(await page.locator('#accountAdult #adultSw').count(),1);
  assert.equal(await page.locator('#adultSw').isVisible(),false);
  assert.equal(await page.locator('.tools #languageMenu').count(),1);
  const layout = await page.evaluate(() => {
    const grid = document.querySelector('#grid');
    const card = grid.querySelector('.ph').getBoundingClientRect();
    return {columns:getComputedStyle(grid).gridTemplateColumns.split(' ').length,
      card:{width:card.width,height:card.height},top:document.querySelector('#top').getBoundingClientRect().height};
  });
  assert.equal(layout.columns,6);
  assert.equal(layout.top,78);
  assert.ok(Math.abs(layout.card.width/layout.card.height-1.03)<.02,'Cards keep the reference aspect ratio');
  assert.equal(await page.locator('#filters .frow:visible').count(),1,'The first filter row stays visible like other libraries');
  assert.ok(await page.locator('#batchBtn').isVisible(),'Bulk selection stays in the shared toolbar');
  await page.locator('#fBtn').click();
  assert.ok(await page.locator('#filters').isVisible());
  assert.ok(await page.locator('#batchBtn').isVisible(),'Bulk selection is available through more filters');
  await page.locator('.chip[data-k=cat][data-v=站姿]').click();
  assert.equal(await page.locator('#grid .card').count(),9);
  await page.locator('#clearAll').click();
  await page.locator('#fBtn').click();
  const first = page.locator('#grid .card').first();
  const favorite = first.locator('[data-a=fav]');
  await favorite.click();
  assert.equal(await first.locator('[data-a=fav]').getAttribute('aria-pressed'),'true');
  await first.locator('[data-a=fav]').click();
  await first.hover();
  await first.locator('[data-a=copy]').click();
  assert.match(await page.locator('#toast').innerText(),/已复制/);
  await first.locator('[data-a=ang][data-i="1"]').click();
  assert.equal(await first.locator('[data-a=ang][data-i="1"]').getAttribute('aria-pressed'),'true');
  await first.locator('[data-a=sel]').click();
  assert.equal(await first.locator('[data-a=sel]').getAttribute('aria-pressed'),'true');
  await page.locator('#collectionTitle').hover();
  assert.ok(await first.locator('[data-a=sel]').isVisible(),'Selected references stay available');
  await settingsInAccount(page);
  assert.equal(await page.locator('#accountAdult #adultSw').count(),1);
  await page.setViewportSize({width:1024,height:941});
  assert.equal(await page.locator('#accountAdult #adultSw').count(),1);
  await page.setViewportSize({width,height:941});
  assert.equal(await page.locator('#accountAdult #adultSw').count(),1);
  if(width===1280) await verifyLanguages(page,width);
}

async function verifyWidth(browser, width) {
  const context = await browser.newContext({viewport:{width,height:941},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page = await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',serveSite({'poses.json':poses,'depths.json':depths}));
    await page.goto(origin+'/#pose');
    await page.locator('#grid .card').first().waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No page overflow at '+width);
    await verifyCardText(page,width);
    if(width>=1280) await verifyDesktop(page,width);
    else if (width >= 1024) {
      assert.equal(await page.locator('#accountAdult #adultSw').count(),1);
      for(const selector of ['#rand','[data-library-choice=sort]','#count']) {
        const box=await page.locator(selector).boundingBox();
        assert.ok(box && box.x>=0 && box.x+box.width<=width+1,selector+' must stay in the viewport');
      }
    } else {
      assert.equal(await page.locator('#accountAdult #adultSw').count(),1);
      assert.ok(await page.locator('.mobile-library-controls').isVisible());
      assert.ok(await page.locator('#composeFab').isVisible());
    }
    assert.deepEqual(errors,[]);
    console.log('PASS pose library '+width+'px layout, settings and gallery interactions');
  } finally {await context.close();}
}

async function capturePreview(browser) {
  const context = await browser.newContext({viewport:{width:1672,height:941},deviceScaleFactor:1,
    serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page = await context.newPage(),errors=[],consoleErrors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(message.type()==='error') consoleErrors.push(message.text());});
    await page.goto('http://127.0.0.1:8787/#pose');
    await page.locator('#grid .ph.done').nth(11).waitFor({timeout:30000});
    await page.locator('#collectionTitle').hover();
    const output=path.resolve(__dirname,'../.local/pose-library-qa');
    await fs.mkdir(output,{recursive:true});
    await page.screenshot({path:path.join(output,'desktop.png')});
    for(const selector of ['#top','.gallery-heading','#bar','#grid .ph','.tools']) {
      console.log(selector,await page.locator(selector).first().boundingBox());
    }
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:path.join(output,'mobile.png')});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    assert.deepEqual(consoleErrors,[]);
    console.log('PASS live preview screenshots and no browser page errors: '+output);
  } finally {await context.close();}
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    if(process.argv.includes('--preview')) return await capturePreview(browser);
    for(const width of [1672,1280,1440,1920,1024,768,390,320]) await verifyWidth(browser,width);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
