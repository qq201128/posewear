const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {origin, serveSite, openQuick} = require('./fixtures/site');

const image = {t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const catalogs = {'costumes.json':[{...image,id:'coat',ti:'外套',zh:'外套',en:'coat',cat:'春季'}]};

async function anchoredToHeader(page) {
  const trigger=await page.locator('#trayFab').boundingBox();
  const panel=await page.locator('#tray').boundingBox();
  const header=await page.locator('#top').boundingBox();
  const {width,height}=page.viewportSize();
  assert.ok(trigger,'Header trigger stays visible while the panel is open');
  assert.ok(panel.y>=header.y+header.height+6&&panel.y<=header.y+header.height+12,'Panel opens directly below the header');
  assert.ok(panel.x>=11&&panel.x+panel.width<=width-11,'Panel stays within horizontal viewport edges');
  assert.ok(panel.y+panel.height<=height-11,'Panel stays above the bottom viewport edge');
  assert.ok(panel.width<=442,'Header popover has a compact width');
  const expectedLeft=Math.max(12,Math.min(trigger.x+trigger.width-panel.width,width-panel.width-12));
  assert.ok(Math.abs(panel.x-expectedLeft)<2,'Panel aligns with its trigger and clamps to the viewport');
}

async function check(browser,width,height) {
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#studio');
    await page.locator('#wbPrompt').fill('Preserve my studio draft.');
    const composer=await page.locator('#studioEditor').boundingBox();
    await page.locator('#trayFab').click();
    await anchoredToHeader(page);
    assert.deepEqual(await page.locator('#studioEditor').boundingBox(),composer,'Opening references must not move the composer');
    await openQuick(page);
    await anchoredToHeader(page);
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('#tray').isHidden());
    assert.ok(await page.locator('#trayFab').evaluate(element=>element===document.activeElement));
    await page.locator('#trayFab').click();
    await page.locator('#trayFab').click();
    assert.ok(await page.locator('#tray').isHidden(),'Clicking the header trigger again closes the panel');
    assert.equal(await page.locator('#wbPrompt').inputValue(),'Preserve my studio draft.');
    await page.locator('#trayFab').click();
    await page.mouse.click(8,10);
    assert.ok(await page.locator('#tray').isHidden(),'An outside click dismisses the header popover');
    assert.deepEqual(errors,[]);
    console.log('PASS '+width+'×'+height+' header anchor, viewport bounds, unchanged composer, close and focus');
  } finally {await context.close();}
}

async function selectionAndResize(browser) {
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage();
    await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#costume');
    await page.locator('#grid .card').first().waitFor();
    await page.locator('#trayFab').click();
    await page.locator('#tray [data-add=costume]').click();
    await page.locator('#pkG [data-k]').click();
    await page.locator('#pkDone').click();
    await anchoredToHeader(page);
    await page.setViewportSize({width:320,height:568});
    await page.waitForFunction(()=>{
      const panel=document.querySelector('#tray').getBoundingClientRect();
      const header=document.querySelector('#top').getBoundingClientRect();
      return panel.y>=header.bottom&&panel.right<=document.documentElement.clientWidth;
    });
    await anchoredToHeader(page);
    await page.locator('#trayMin').click();
    assert.ok(await page.locator('#workspaceDock > #trayFab').isVisible());
    await page.locator('#trayFab').click();
    const panel=await page.locator('#tray').boundingBox();
    assert.ok(Math.abs(panel.y+panel.height-(568-12))<2,'Bottom-strip references still open at the bottom');
    assert.equal(await page.locator('#trayItems [data-k]').count(),1);
    await page.locator('#tgStudio').click();
    await page.waitForFunction(()=>APP.st.tab==='studio'&&WB._W.garments.length===1);
    await page.locator('#trayFab').click();
    await anchoredToHeader(page);
    console.log('PASS selected references retain header position until closed, resize reanchors, bottom strip stays at bottom');
  } finally {await context.close();}
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    for(const [width,height] of [[1920,919],[1440,900],[1024,768],[768,900],[390,844],[372,622],[320,568],[844,390]])await check(browser,width,height);
    await selectionAndResize(browser);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
