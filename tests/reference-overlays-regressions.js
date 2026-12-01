const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite} = require('./fixtures/site');
const image = {t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const names = ['shirt','skirt','dress','coat','suit','bra','bag'];
const outfits = Array.from({length:35},(_,i)=>({...image,id:'outfit'+i,ti:'服装'+i,zh:'服装'+i,en:names[i%7],kw:names[i%7],cat:i%2?'春季':'日常'}));
const catalogs = {'costumes.json':outfits,'portraits.json':[{...image,id:'person',ti:'人物',zh:'人物',en:'person'}]};
const output = path.resolve(__dirname,'../.local/reference-overlays-qa');

async function bounds(page,selector) {
  const issues = await page.locator(selector).evaluateAll(elements=>elements.flatMap(el=>{
    const r=el.getBoundingClientRect();
    return r.x < -1 || r.right > innerWidth+1 || r.y < -1 || r.bottom > innerHeight+1
      ? [el.id || el.className] : [];
  }));
  assert.deepEqual(issues,[],'Visible controls fit the viewport');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
}

async function layout(browser,width,height=941) {
  const context = await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage(),errors=[];
    page.setDefaultTimeout(8000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#expr');
    await page.locator('#trayFab').click();
    await page.locator('#tray [data-add=costume]').click();
    await page.locator('#pkG [data-k]').first().waitFor();
    assert.equal(await page.locator('#pkG').evaluate(grid=>{
      const columns=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
      return grid.children[columns].getBoundingClientRect().top>=grid.children[0].getBoundingClientRect().bottom;
    }),true,'Grid rows never overlap when the catalog scrolls');
    await bounds(page,'#pk .pk-box,#pk .pk-h,#pk .pk-footer,#pkDone,#pkDoneBottom,#pkX');
    if(width===1672) {
      const box=await page.locator('.pk-box').boundingBox();
      assert.ok(Math.abs(box.x-310)<2 && Math.abs(box.y-118)<2 && Math.abs(box.width-1052)<2,JSON.stringify(box));
      assert.equal(await page.locator('#pkG').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),6);
    }
    for(const index of [0,1,2])await page.locator('#pkG [data-k]').nth(index).click();
    assert.equal(await page.locator('#pkSelected > button').count(),3);
    await page.locator('#pkDoneBottom').focus();
    await page.keyboard.press('Control+k');
    assert.equal(await page.locator('#pkQ').evaluate(el=>el===document.activeElement),true);
    assert.equal(await page.locator('#pkDone').textContent(),'完成（3）');
    for(const locale of ['en','ja','vi','zh']) {
      await page.evaluate(value=>PWLocale.select(value),locale);
      await bounds(page,'#pk .pk-h,#pk .pk-footer,#pkDone,#pkDoneBottom,#pkMore > summary');
      assert.ok(await page.locator('#pkSelectedCount b').evaluate(el=>el.textContent==='3'));
      if(locale==='en'||locale==='vi')assert.doesNotMatch(await page.locator('#pk .pk-h').innerText(),/[\u3400-\u9fff]/u);
    }
    if(width===1672)await page.screenshot({path:path.join(output,'picker-fixture.png')});
    await page.evaluate(()=>document.documentElement.dataset.theme='dark');
    await bounds(page,'#pk .pk-box,#pk .pk-footer,#pkDoneBottom');
    assert.notEqual(await page.locator('.pk-box').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
    await page.evaluate(()=>document.documentElement.dataset.theme='light');
    await page.locator('#pkSelected > button').nth(1).click();
    assert.equal(await page.locator('#pkG [data-k="c:outfit1"]').getAttribute('aria-pressed'),'false');
    await page.locator('[data-pk-garment="外套"]').click();
    assert.equal(await page.locator('#pkG [data-k]').count(),5);
    await page.locator('[data-pk-garment=""]').click();
    await page.locator('#pkQ').fill('outfit3');
    await page.waitForFunction(()=>document.querySelectorAll('#pkG [data-k]').length===6);
    await page.locator('#pkSelected > button').first().click();
    assert.equal(await page.evaluate(()=>APP.st.sel.includes('c:outfit0')),false,'Filtered-out selections can be removed');
    await page.locator('#pkDoneBottom').click();
    assert.ok(await page.locator('#pk').isHidden());
    assert.equal(await page.locator('#trayItems [data-k]').count(),1);
    const panel=await page.locator('#tray').boundingBox();
    assert.ok(panel.width>width-32 && Math.abs(panel.y+panel.height-(height-(width<768?8:15)))<2);
    assert.equal(await page.locator('#quickGeneration').getAttribute('open'),null);
    assert.equal(await page.locator('#trayComboBox').getAttribute('open'),null);
    await bounds(page,'#tray,#trayMin,#tgStudio,#trayAdd,#tgAddRow > button,#tgMore > summary');
    for(const locale of ['en','ja','vi','zh']) {
      await page.evaluate(value=>PWLocale.select(value),locale);
      await bounds(page,'#tray,#trayMin,#tgStudio,#tgAddRow > button,#tgMore > summary');
      assert.equal(await page.locator('#tgStudio').evaluate(el=>el.scrollWidth<=el.clientWidth),true);
    }
    await page.locator('#trayComboBox > summary').click();
    assert.ok(await page.locator('#trayCopyEn').isVisible());
    await page.locator('#quickGeneration > summary').click();
    await page.locator('#tgPrompt').fill('Keep this picker draft.');
    await page.locator('#trayAdd').click();
    assert.ok(await page.locator('#pk').isVisible());
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#tgPrompt').inputValue(),'Keep this picker draft.');
    await page.locator('#tgMore > summary').click();
    await page.locator('#tgMore [data-add=scene]').click();
    assert.equal(await page.locator('#pk').getAttribute('data-type'),'scene');
    await page.keyboard.press('Escape');
    await page.locator('#trayMin').click();
    assert.ok(await page.locator('#trayFab').evaluate(el=>el===document.activeElement));
    assert.deepEqual(errors,[]);
    console.log('PASS reference overlays '+width+'×'+height+', four languages, selection, filters, removal, completion and draft');
  } finally {await context.close();}
}

async function preview(browser) {
  const context=await browser.newContext({viewport:{width:1672,height:941},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto('http://127.0.0.1:8787/#portrait');
    await page.waitForFunction(()=>window.APP && window.WB);
    await page.evaluate(async()=>{
      await APP.load('costume');
      APP.toggleSel(APP.DATA.portrait.find(it=>APP.ok(it)).k);
      for(const item of APP.DATA.costume.filter(it=>APP.ok(it)).slice(0,2))APP.toggleSel(item.k);
    });
    await page.locator('#trayFab').click();
    await page.locator('#trayItems img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
    await page.waitForFunction(()=>!document.querySelector('#toast').classList.contains('on'));
    await page.screenshot({path:path.join(output,'tray-desktop.png')});
    await page.locator('#tray [data-add=costume]').click();
    await page.locator('#pkG [data-k]').nth(17).waitFor();
    await page.locator('#pkG img').evaluateAll(images=>Promise.all(images.slice(0,18).map(img=>img.decode())));
    await page.locator('#pkT').click();
    await page.screenshot({path:path.join(output,'picker-desktop.png')});
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:path.join(output,'picker-mobile.png')});
    await page.locator('#pkDoneBottom').click();
    await page.screenshot({path:path.join(output,'tray-mobile.png')});
    assert.deepEqual(errors,[]);
    console.log('PASS real catalog preview screenshots: '+output);
  } finally {await context.close();}
}

(async()=>{
  await fs.mkdir(output,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    if(process.argv.includes('--preview'))return await preview(browser);
    for(const width of [1672,1920,1440,1280,1024,768,390,320])await layout(browser,width);
    await layout(browser,844,390);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
