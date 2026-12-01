const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const {origin,serveSite,openStudioPanel,chooseStudioOption}=require('./fixtures/site');
const image={t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const catalogs={'costumes.json':[{...image,id:'coat',ti:'外套',zh:'外套',en:'coat',cat:'冬季'}]};
const output=path.resolve(__dirname,'../.local/studio-choices-qa');

async function fits(page) {
  const issues=await page.locator('#studioChoicePanel').evaluate(el=>{
    const r=el.getBoundingClientRect(),s=getComputedStyle(el),issues=[];
    if(r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight)issues.push(r.toJSON());
    if(el.scrollWidth>el.clientWidth)issues.push('panel horizontal overflow');
    if(s.borderRadius!=='16px')issues.push('popover radius');
    return issues;
  });
  assert.deepEqual(issues,[],'Choice popover fits and uses the shared surface');
}

async function interactions(page) {
  assert.ok(await page.locator('#wbAR').isHidden(),'Native ratio picker does not appear');
  assert.ok(await page.locator('#wbN').isHidden(),'Native count picker does not appear');
  await page.locator('.studio-style > summary').click();
  await page.locator('#wbARTrigger').click();
  assert.equal(await page.locator('.studio-style').getAttribute('open'),null,'Opening a choice closes the style popover');
  assert.equal(await page.locator('#studioChoicePanel [role=option]').count(),7);
  await fits(page);
  await page.keyboard.press('End');await page.keyboard.press('Enter');
  assert.equal(await page.locator('#wbAR').inputValue(),'16:9');
  assert.equal(await page.locator('#wbARTrigger span').innerText(),'16:9');
  assert.ok(await page.locator('#wbARTrigger').evaluate(el=>el===document.activeElement));
  await page.locator('#wbARTrigger').press('ArrowUp');
  await page.keyboard.press('Home');await page.keyboard.press('Escape');
  assert.equal(await page.locator('#wbAR').inputValue(),'16:9','Escape cancels an uncommitted option');
  await page.locator('#wbARTrigger').click();
  await page.locator('#wbNTrigger').click();
  assert.equal(await page.locator('#studioChoicePanel').getAttribute('data-control'),'wbN');
  assert.equal(await page.locator('#wbARTrigger').getAttribute('aria-expanded'),'false');
  await fits(page);
  await page.keyboard.press('End');await page.keyboard.press('Space');
  assert.equal(await page.locator('#wbN').inputValue(),'4');
  assert.equal(await page.evaluate(()=>PoseWearCatalog.readLS('wbDraft').count),'4','Count still saves through the existing draft handler');
  await chooseStudioOption(page,'wbAR','3:4');
  assert.equal(await page.evaluate(()=>PoseWearCatalog.readLS('wbDraft').ratio),'3:4');
  await page.locator('#wbNTrigger').click();await page.keyboard.press('Tab');
  assert.ok(await page.locator('#studioChoicePanel').isHidden(),'Tab leaves the choice menu');
  await page.locator('#wbARTrigger').click();await page.mouse.click(4,4);
  assert.ok(await page.locator('#studioChoicePanel').isHidden(),'Outside click closes the menu');
  await page.locator('#wbPrompt').click();
}

async function board(page) {
  await page.evaluate(async()=>{await APP.load('costume');await WB.setSel({garment:APP.DATA.costume});});
  await page.locator('body:not(.studio-empty)').waitFor();
  await openStudioPanel(page,'studioOptions');
  await page.locator('#wbARTrigger').click();await fits(page);
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#studioOptionsBody').isVisible(),'Escape first closes the child choice menu');
  await chooseStudioOption(page,'wbN','2');
  assert.ok(await page.locator('#studioOptionsBody').isVisible(),'Selecting a value keeps generation settings open');
  assert.equal(await page.locator('#wbNTrigger span').textContent(),'2');
  await page.locator('#wbARTrigger').click();
  await page.keyboard.press('Control+k');
  assert.ok(await page.locator('#studioChoicePanel').isHidden(),'Commands close the choice menu');
  await page.locator('#cmdPal').waitFor();await page.keyboard.press('Escape');
  await page.locator('#wbARTrigger').click();
  await page.evaluate(()=>APP.setTab('account'));
  await page.locator('#studioChoicePanel').waitFor({state:'hidden'});
}

async function check(browser,width,height) {
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage(),errors=[];page.setDefaultTimeout(7000);
    page.on('pageerror',error=>errors.push(error.message));await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#studio');await page.locator('#wbARTrigger').waitFor();
    await interactions(page);
    for(const locale of ['en','ja','vi','zh']) {
      await page.evaluate(locale=>PWLocale.select(locale),locale);
      await page.locator('#wbARTrigger').click();await fits(page);
      assert.equal(await page.locator('#wbGo').innerText(),await page.evaluate(()=>PWLocale.t('生成')),'UI language remains independent of reference description language');
      assert.equal(await page.locator('#studioChoicePanel').getAttribute('aria-label'),await page.evaluate(()=>PWLocale.t('比例')));
      assert.equal(await page.locator('#studioChoicePanel').getByRole('option',{name:await page.evaluate(()=>PWLocale.t('自动')),exact:true}).count(),1);
      await page.keyboard.press('Escape');
    }
    await page.emulateMedia({colorScheme:'dark'});
    await page.locator('#wbARTrigger').click();await fits(page);
    assert.equal(await page.locator('#studioChoicePanel [aria-selected=true]').count(),1);
    await page.keyboard.press('Escape');
    await page.reload();await page.locator('#wbARTrigger').waitFor();
    assert.equal(await page.locator('#wbARTrigger span').textContent(),'3:4','Restored draft updates the custom trigger');
    assert.equal(await page.locator('#wbNTrigger span').textContent(),'4');
    await board(page);
    assert.deepEqual(errors,[]);
    console.log('PASS '+width+'×'+height+': shared menus, keyboard, cancellation, real draft state, four languages, theme and board settings');
  }finally{await context.close();}
}

async function preview(browser) {
  await fs.mkdir(output,{recursive:true});
  const context=await browser.newContext({viewport:{width:1672,height:941},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage();
    await page.goto('http://127.0.0.1:8787/#studio');await page.locator('#wbARTrigger').waitFor();
    for(const [name,selector] of [['style','.studio-style > summary'],['ratio','#wbARTrigger'],['count','#wbNTrigger']]) {
      await page.locator(selector).click();
      await page.screenshot({path:path.join(output,name+'.png'),animations:'disabled'});
      await page.keyboard.press('Escape');
    }
    await page.setViewportSize({width:390,height:844});await page.locator('#wbARTrigger').click();
    await page.screenshot({path:path.join(output,'mobile-ratio.png'),animations:'disabled'});
    await fits(page);console.log('PASS real menus captured: '+output);
  }finally{await context.close();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try {
   if(process.argv.includes('--preview'))return await preview(browser);
   for(const [width,height] of process.env.UI_CHOICES_WIDTH ? [[Number(process.env.UI_CHOICES_WIDTH),900]] : [[1672,941],[1024,768],[768,900],[390,844],[320,568],[844,390]])await check(browser,width,height);
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
