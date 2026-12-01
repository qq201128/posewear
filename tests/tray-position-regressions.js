const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {origin, serveSite, openStudioPanel} = require('./fixtures/site');

const image = {t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const catalogs = {'costumes.json':[{...image,id:'coat',ti:'外套',zh:'外套',en:'coat',cat:'春季'}]};

async function anchoredToBottom(page) {
  const panel=await page.locator('#tray').boundingBox();
  const header=await page.locator('#top').boundingBox();
  const {width,height}=page.viewportSize();
  assert.ok(panel.y>=header.y+header.height,'Panel leaves the header visible');
  assert.ok(panel.x>=7&&panel.x+panel.width<=width-7,'Panel stays within horizontal viewport edges');
  assert.ok(Math.abs(panel.y+panel.height-(height-(width<768?8:15)))<2,'Every launcher opens the full-width bottom basket');
  assert.ok(panel.width>=width-32,'Basket follows mockup 14 width');
}

async function check(browser,width,height) {
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#studio');
    await page.evaluate(async()=>{await APP.load('costume');await WB.setSel({garment:APP.DATA.costume});});
    await page.waitForFunction(()=>!document.body.classList.contains('studio-empty'));
    await page.locator('#wbPrompt').fill('Preserve my studio draft.');
    const composer=await page.locator('#studioEditor').boundingBox();
    await openStudioPanel(page,'studioReferences');
    const panel=await page.locator('.reference-panel').boundingBox();
    assert.ok(panel.x>=0&&panel.y>=0&&panel.x+panel.width<=width&&panel.y+panel.height<=height,'Reference management fits the viewport: '+JSON.stringify(panel));
    assert.deepEqual(await page.locator('#studioEditor').boundingBox(),composer,'Opening references must not move the composer');
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('#studioRefs').isHidden());
    assert.ok(await page.locator('#studioReferences > summary').evaluate(element=>element===document.activeElement));
    await page.locator('#studioReferences > summary').click();
    await page.locator('#studioReferences > summary').click();
    assert.ok(await page.locator('#studioRefs').isHidden(),'Clicking the reference trigger again closes the panel');
    assert.equal(await page.locator('#wbPrompt').inputValue(),'Preserve my studio draft.');
    await page.locator('#studioReferences > summary').click();
    await page.mouse.click(8,10);
    assert.ok(await page.locator('#studioRefs').isHidden(),'An outside click dismisses reference management');
    assert.deepEqual(errors,[]);
    console.log('PASS '+width+'×'+height+' reference panel bounds, unchanged composer, close and focus');
  } finally {await context.close();}
}

async function selectionAndResize(browser) {
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage();
    await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#expr');
    await page.waitForFunction(()=>window.APP);
    await page.locator('#trayFab').click();
    await page.locator('#tray [data-add=costume]').click();
    await page.locator('#pkG [data-k]').click();
    await page.locator('#pkDone').click();
    await anchoredToBottom(page);
    await page.setViewportSize({width:320,height:568});
    await page.waitForFunction(()=>{
      const panel=document.querySelector('#tray').getBoundingClientRect();
      const header=document.querySelector('#top').getBoundingClientRect();
      return panel.y>=header.bottom&&panel.right<=document.documentElement.clientWidth;
    });
    await anchoredToBottom(page);
    await page.locator('#trayMin').click();
    assert.ok(await page.locator('#workspaceDock > #trayFab').isVisible());
    await page.locator('#trayFab').click();
    const panel=await page.locator('#tray').boundingBox();
    assert.ok(Math.abs(panel.y+panel.height-(568-8))<2,'Bottom-strip references still open at the bottom');
    assert.equal(await page.locator('#trayItems [data-k]').count(),1);
    await page.locator('#tgStudio').click();
    await page.waitForFunction(()=>APP.st.tab==='studio'&&WB._W.garments.length===1);
    await openStudioPanel(page,'studioReferences');
    assert.ok(await page.locator('#wbG .pick').isVisible());
    console.log('PASS bottom basket from either launcher, resize and studio reference management');
  } finally {await context.close();}
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    for(const [width,height] of [[1920,919],[1440,900],[1024,768],[768,900],[390,844],[372,622],[320,568],[844,390]])await check(browser,width,height);
    await selectionAndResize(browser);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
