const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite, openStudioPanel} = require('./fixtures/site');

const sample = {id:'sample',ti:'参考',zh:'参考',en:'reference',cat:'春季',
  t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const catalogs = {'poses.json':[{...sample,no:'P001',line:'全身',angles:[{...sample,zh:'正面',en:'front'}]}],
  'portraits.json':[{...sample,id:'face'}],'costumes.json':[{...sample,id:'dress'}]};

async function visibleControlsFit(page) {
  const controls = await page.locator('#studioEditor > .composer-add button, #wbPrompt, #studioEditor > .quick > .studio-style > summary, #wbARTrigger, #wbNTrigger, #studioEditor > #wbCfg, #wbGo').evaluateAll(elements =>
    elements.map(element => ({name:element.id || element.textContent.trim(), ...element.getBoundingClientRect().toJSON()})));
  const width = page.viewportSize().width;
  for(const box of controls) assert.ok(box.x>=0 && box.right<=width+1,box.name+' fits the viewport: '+JSON.stringify(box));
  for(let i=0;i<controls.length;i++) for(let j=i+1;j<controls.length;j++) {
    const a=controls[i],b=controls[j];
    assert.ok(a.right<=b.left+1 || b.right<=a.left+1 || a.bottom<=b.top+1 || b.bottom<=a.top+1,
      a.name+' must not overlap '+b.name+': '+JSON.stringify([a,b]));
  }
}

async function check(browser,width,height) {
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage(),errors=[];
    page.setDefaultTimeout(5000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#studio');
    await page.locator('body.studio-empty').waitFor();
    assert.ok(await page.locator(width>=1024 ? '.studio-head' : '.studio-mobile-tabs').isVisible());
    assert.ok(await page.locator('#studioPreview').isVisible());
    assert.ok(await page.locator('#studioEditor').isVisible());
    assert.ok(await page.locator('.canvas-head').isHidden());
    assert.ok(await page.locator('#wbGo').isDisabled(),'Empty submission remains disabled');
    assert.ok(await page.locator('.studio-empty-art').evaluate(image=>image.complete&&image.naturalWidth===286));
    await visibleControlsFit(page);
    if(width===1672) {
      const preview=await page.locator('#studioPreview').boundingBox(),composer=await page.locator('#studioEditor').boundingBox();
      assert.ok(Math.abs(preview.y-176)<2 && preview.height>=300,'Canvas keeps usable space above the editor: '+JSON.stringify(preview));
      assert.ok(composer.y>=preview.y+preview.height+12 && composer.y+composer.height<=height,'Stacked composer remains below the canvas and inside the viewport: '+JSON.stringify(composer));
      assert.ok(Math.abs(composer.x-(width-composer.width)/2)<1&&composer.width<=1460);
    }
    await page.locator('#wbPrompt').fill('A quiet coastal landscape');
    assert.ok(await page.locator('#wbGo').isEnabled());
    await page.locator('.studio-style > summary').click();
    await page.locator('#studioOptions > summary').click();
    await page.locator('details.adv > summary').click();
    await page.locator('#wbExtra').fill('Soft natural light');
    await page.locator('#studioAdvancedClose').click();
    await page.locator('#wbPrompt').click();
    await openStudioPanel(page,'studioReferences');
    assert.ok(await page.locator('#studioRefs').isVisible());
    const referencePanel=await page.locator('.reference-panel').boundingBox();
    assert.ok(referencePanel.x>=0&&referencePanel.y>=0&&referencePanel.x+referencePanel.width<=width+1&&referencePanel.y+referencePanel.height<=height+1,'Reference manager fits the viewport: '+JSON.stringify(referencePanel));
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('#studioRefs').isHidden());
    await page.locator('#wbExamples > summary').click();
    await page.locator('#wbExampleCards img').first().waitFor();
    assert.equal(await page.locator('#wbBoardCards .board-card').count(),0,'Examples never select themselves');
    await page.locator('#wbExample').click();
    await page.locator('body:not(.studio-empty)').waitFor();
    assert.equal(await page.locator('#wbBoardCards .board-card').count(),3);
    assert.ok(await page.locator('#studioOptionsBody > .quick').count(),'Board restores the shared settings');
    await page.locator('#studioReferences > summary').click();
    await page.locator('#wbClearAll').click();
    await page.locator('body.studio-empty').waitFor();
    assert.equal(await page.locator('#wbExtra').inputValue(),'Soft natural light');
    await page.locator('#wbPrompt').fill('A quiet coastal landscape');
    await page.locator('#studioStartBrowse').click();
    await page.locator('.tabs [data-tab=studio]').click();
    await page.locator('body.studio-empty').waitFor();
    assert.equal(await page.locator('#wbPrompt').inputValue(),'A quiet coastal landscape');
    await visibleControlsFit(page);
    for(const lang of ['en','ja','vi','zh']) {
      // The public language selector is shared with personal settings on narrow screens.
      await page.selectOption('#uiLocale',lang,{force:true});
      await visibleControlsFit(page);
    }
    await page.emulateMedia({colorScheme:'dark'});
    assert.deepEqual(errors,[]);
    console.log('PASS studio empty '+width+'×'+height+': layout, controls, examples, state transitions and four languages');
  } finally {await context.close();}
}

async function preview(browser) {
  const context=await browser.newContext({viewport:{width:1672,height:941},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage();
    await page.goto('http://127.0.0.1:8787/#studio');
    await page.locator('body.studio-empty').waitFor();
    const output=path.resolve(__dirname,'../.local/studio-empty-qa');
    await fs.mkdir(output,{recursive:true});
    await page.screenshot({path:path.join(output,'desktop.png')});
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:path.join(output,'mobile.png'),fullPage:true});
    console.log('PASS live screenshots: '+output);
  } finally {await context.close();}
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    if(process.argv.includes('--preview')) return await preview(browser);
    for(const [width,height] of [[1672,941],[1920,920],[1440,900],[1280,900],[1024,768],[768,900],[390,844],[320,568]]) await check(browser,width,height);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
