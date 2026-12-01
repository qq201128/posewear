const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {origin, serveSite, openStudioPanel} = require('./fixtures/site');

const image = {t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const sample = {...image,id:'sample',ti:'参考',zh:'参考',en:'reference',cat:'春季'};
const catalogs = {
  'poses.json':[{...sample,no:'P001',line:'全身',angles:[{...image,zh:'正面',en:'front view'}]}],
  'portraits.json':[{...sample,id:'face'}],
  'costumes.json':[{...sample,id:'dress'}],
};

async function exampleLayout(page) {
  await page.locator('#wbExampleCards img').first().waitFor();
  const cards = await page.locator('.example-card').evaluateAll(elements => elements.map(element => {
    const image = element.querySelector('img');
    return {rect:element.getBoundingClientRect().toJSON(), transform:getComputedStyle(element).transform, fit:getComputedStyle(image).objectFit};
  }));
  assert.equal(cards.length,3);
  for (let index=0;index<cards.length;index++) {
    assert.equal(cards[index].fit,'contain','Sample pictures must remain uncropped');
    assert.equal(cards[index].transform,'none','Examples must not rotate');
    if(index) assert.ok(cards[index-1].rect.right<=cards[index].rect.left,'Examples must not overlap');
  }
  assert.ok(await page.locator('#wbPh0').evaluate(element=>element.scrollHeight<=element.clientHeight+1), 'Preview must not add an inner scrollbar');
}

async function check(browser,width,height) {
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage();
    const serve=serveSite(catalogs),requests=[],errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>{
      if(route.request().url().endsWith('.json')) requests.push(route.request().url());
      return serve(route);
    });
    await page.goto(origin+'/#studio');
    await page.waitForFunction(()=>window.WB&&window.APP);
    assert.equal(await page.locator('#wbExamples').getAttribute('open'),null);
    assert.equal(requests.some(url=>/\/(?:costumes|portraits)\.json$/.test(url)),false,'Do not fetch sample catalogs until requested');
    assert.equal(await page.locator('#wbBoardCards .board-card').count(),0);
    assert.ok(await page.locator('#studioEditor').isVisible());
    const generate=page.locator('#wbGo');
    if(width>=1024) {
      const editor=await page.locator('#studioEditor').boundingBox();
      const preview=await page.locator('#studioPreview').boundingBox();
      assert.ok(preview.y+preview.height<=editor.y,'Full-width preview sits above the creation composer');
      const workspace=await page.locator('.st-app').boundingBox();
      assert.ok(preview.width>=workspace.width-1,'Preview uses the full workspace width');
      assert.ok(editor.width<=workspace.width&&Math.abs(editor.x-(width-editor.width)/2)<1,'Composer is centered within the workspace');
      assert.ok(await page.locator('#studioRefs').isHidden(),'Detailed references are shown on request');
      assert.ok(await generate.evaluate(element=>{
        const rect=element.getBoundingClientRect();
        return rect.bottom<=innerHeight&&element.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
      }));
    } else {
      const actionVisible = () => generate.evaluate(element => {
        const rect=element.getBoundingClientRect();
        return rect.top>=0&&rect.bottom<=innerHeight&&element.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
      });
      if(height<700) await generate.scrollIntoViewIfNeeded();
      assert.ok(await actionVisible(),'Mobile generate action is reachable without clipping');
      if(height>=700) {
        await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight/2));
        assert.ok(await actionVisible(),'Mobile generate action stays visible while scrolling');
      }
      await page.evaluate(()=>scrollTo(0,0));
      assert.ok(await page.locator('#studioPreview').isVisible());
      assert.ok(await page.locator('#studioEditor').isVisible(),'Mobile keeps the board and composer together');
    }
    await page.locator('#wbExamples > summary').click();
    await exampleLayout(page);
    assert.equal(await page.evaluate(()=>WB._W.persons.length+WB._W.garments.length+WB._W.poses.length),0,'Sample set is not selected until applied');
    await page.locator('#wbExample').click();
    await page.waitForFunction(()=>WB._W.persons.length===1&&WB._W.garments.length===1&&WB._W.poses.length===1);
    assert.equal(await page.locator('#wbBoardCards .board-card').count(),3);
    assert.equal(await page.locator('#studioReferenceCount').textContent(),'3');
    assert.ok(await page.locator('#wbExamples').isHidden());
    const top=(await generate.boundingBox()).y;
    await openStudioPanel(page,'studioReferences');
    assert.ok(await page.locator('#studioRefs').isVisible());
    assert.equal((await generate.boundingBox()).y,top,'Opening reference management keeps generate in place');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#studioReferences').getAttribute('open'),null);
    assert.ok(await page.locator('#studioReferences > summary').evaluate(el=>el===document.activeElement));
    await openStudioPanel(page,'studioOptions');
    await page.locator('details.adv > summary').click();
    assert.ok(await page.locator('.adv-b').isVisible());
    await page.locator('#wbExtra').fill('Preserve this requirement');
    await page.locator('#studioAdvancedClose').click();
    await page.locator('#studioOptionsClose').click();
    await openStudioPanel(page,'studioReferences');
    const panel=await page.locator('.reference-panel').boundingBox();
    assert.ok(panel.x>=0&&panel.y>=0&&panel.x+panel.width<=width+1&&panel.y+panel.height<=height,'Reference panel fits the viewport');
    await page.locator('#studioRefsClose').click();
    assert.equal(await page.locator('#wbExtra').inputValue(),'Preserve this requirement');
    await openStudioPanel(page,'studioReferences');
    await page.locator('#wbClearAll').click();
    assert.equal(await page.locator('#wbExamples').getAttribute('open'),null,'Clear does not reopen examples');
    assert.ok(await page.locator('#studioStart').isVisible());
    assert.deepEqual(errors,[]);
    await page.emulateMedia({colorScheme:'dark'});
    await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log('PASS '+width+'×'+height+' editor, preview, optional samples, no overlap/crop or inner preview scroll');
  } finally {await context.close();}
}

async function loadFailure(browser) {
  const context=await browser.newContext({serviceWorkers:'block'});
  try {
    const page=await context.newPage();
    await page.route('**/*',serveSite(catalogs));
    let fail=true;
    await page.route('**/costumes.json',route=>fail?route.fulfill({status:503,body:''}):route.fallback());
    await page.goto(origin+'/#studio');
    await page.locator('#wbExamples > summary').click();
    await page.locator('#wbExampleStatus').filter({hasText:'加载失败'}).waitFor();
    assert.ok(await page.locator('#wbExample').isDisabled());
    fail=false;
    await page.locator('#wbShuffle').click();
    await page.locator('#wbExample:not(:disabled)').waitFor();
    assert.equal(await page.locator('#wbExampleCards img').count(),3);
    assert.ok(await page.locator('#wbExampleStatus').isHidden());
    console.log('PASS explicit sample load failure and retry');
  } finally {await context.close();}
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    for(const [width,height] of [[1920,920],[1440,900],[1024,768],[768,900],[390,844],[320,568]])await check(browser,width,height);
    await loadFailure(browser);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
