const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {origin,serveSite}=require('./fixtures/site');
const image={t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const angles=[{...image,zh:'正面',en:'front'}];
const poses=Array.from({length:6},(_,i)=>({id:'p'+i,no:String(i),zh:'站姿'+i,en:'standing '+i,cat:'站姿',line:'全身',angles}));

async function timer(browser) {
  const context=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage();page.setDefaultTimeout(8000);
    await page.route('**/*',serveSite({'poses.json':poses,'depths.json':{items:poses}}));
    await page.goto(origin+'/#pose');await page.waitForFunction(()=>window.APP);
    await page.clock.install();
    await page.locator('#q').focus();
    const previousPage=await page.locator('#shellPage').textContent();
    await page.evaluate(()=>APP.sketchOpen({dur:30,total:5}));
    await page.waitForFunction(()=>document.querySelector('#skImg').naturalWidth>0);
    await page.clock.runFor(10000);
    const elapsed=await page.locator('#skTime').textContent();
    assert.match(elapsed,/00:(09|10)/);
    await page.keyboard.press('Space');await page.clock.runFor(10000);
    assert.equal(await page.locator('#skTime').textContent(),elapsed,'Pause stops elapsed time');
    await page.keyboard.press('h');await page.keyboard.press('g');await page.keyboard.press('v');
    await page.waitForFunction(()=>document.querySelector('#skImg').complete);
    assert.equal(await page.locator('#skTime').textContent(),elapsed,'Study tools preserve elapsed time');
    await page.keyboard.press('Space');await page.clock.runFor(21000);
    assert.equal(await page.locator('#skStep').textContent(),'2 / 5');
    await page.locator('[data-sd="120"]').click();
    assert.equal(await page.locator('#skTime').textContent(),'00:00');
    assert.equal(await page.locator('#skDuration').textContent(),'02:00');
    for(let i=0;i<4;i++)await page.keyboard.press('ArrowRight');
    assert.ok(await page.locator('#skDone').isVisible());
    await page.keyboard.press('ArrowRight');assert.ok(await page.locator('#skDone').isVisible(),'Completed practice ignores further navigation');
    await page.locator('#skAgain').click();
    assert.ok(await page.locator('#skDone').isHidden(),'Another round resets the completed state');
    assert.equal(await page.locator('#skStep').textContent(),'1 / 5');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>PoseWearSketch.isOpen()),false);
    assert.equal(await page.locator('#shellPage').textContent(),previousPage,'Another round preserves the return page');
    assert.ok(await page.locator('#q').evaluate(el=>el===document.activeElement),'Another round preserves return focus');
    console.log('PASS sketch clock, pause, tools, explicit duration, auto advance and completion');
  }finally {await context.close();}
}
async function errorsAndConsent(browser) {
  const context=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage();page.setDefaultTimeout(8000);
    await page.route('**/*',serveSite({'poses.json':poses}));
    await page.goto(origin+'/#pose');await page.waitForFunction(()=>window.WB);
    await page.evaluate(()=>{window.ageCallbacks=0;APP.ageAsk(()=>ageCallbacks++);});
    await page.locator('#ageX').click();
    assert.equal(await page.evaluate(()=>APP.st.adult),false);
    await page.evaluate(()=>APP.ageAsk());await page.locator('#ageY').click();
    assert.equal(await page.evaluate(()=>ageCallbacks),0,'Cancel clears the deferred adult action');
    assert.equal(await page.evaluate(()=>APP.st.adult),false,'Guest cannot activate adult references');
    await page.evaluate(()=>APP.setTab('pose'));
    await page.locator('#q').fill('nothing-xyz');
    await page.waitForFunction(()=>!document.querySelector('#empty').hidden);
    await page.locator('#q').fill('another-stale-query');
    await page.locator('#reset').click();await page.waitForTimeout(200);
    assert.equal(await page.evaluate(()=>APP.st.q),'');
    await page.evaluate(()=>WB.cfgOpen());
    await page.locator('#cfModelToggle').click();await page.keyboard.press('Escape');
    assert.ok(await page.locator('#cfg').isVisible(),'Escape closes the model menu first');
    await page.locator('[name=prov][value=custom]').check();await page.locator('#cfSave').click();
    assert.ok(await page.locator('#cfMsg.bad').isVisible(),'Invalid custom endpoint cannot save');
    await page.keyboard.press('Escape');
    await page.route('**/failed-reference.png',route=>route.fulfill({status:503,body:'fixture failure'}));
    await page.evaluate(()=>APP.DATA.pose.forEach(item=>item.angles[0].i='failed-reference.png'));
    await page.evaluate(()=>APP.sketchOpen({dur:30}));
    await page.locator('#skImageError').waitFor();
    assert.ok(await page.locator('#skFrame').isHidden());
    await page.locator('#skSkip').click();await page.locator('#skImageError').waitFor();
    assert.equal(await page.locator('#skStep').textContent(),'2 / 6');
    await page.keyboard.press('Escape');
    console.log('PASS consent cancellation, stale search cancellation, invalid configuration, menu Escape and image failure');
  } finally {await context.close();}
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});try{await timer(browser);await errorsAndConsent(browser);}finally{await browser.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
