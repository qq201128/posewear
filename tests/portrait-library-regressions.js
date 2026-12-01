const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite, chooseLibraryOption} = require('./fixtures/site');

const image = {t:'icon-192.png', m:'icon-192.png', i:'icon-192.png', o:'icon-192.png'};
const portraits = [
  {id:'one', ti:'短发人像', sec:'正脸', len:'短发', st:'波波', en:'young woman, shirt, indoor', rk:3},
  {id:'two', ti:'长发人像', sec:'生活照', len:'长发', st:'卷发', en:'middle-aged woman, dress, outdoor', rk:1},
  {id:'three', ti:'男士人像', sec:'正脸', len:'短发', st:'', en:'senior man, suit, studio', rk:2},
  {id:'unknown', ti:'未标注人像', sec:'正脸', len:'长发', st:'', en:'womankind, address'},
  ...Array.from({length:8}, (_,i)=>({id:'extra'+i,ti:'人像 '+i,sec:'正脸',len:'半长发',st:'',en:'young woman, sweater, indoor'})),
].map(item=>({...image,zh:item.ti,no:item.id,...item}));
const catalogs = {'portraits.json':[...portraits,{...portraits[0],id:'adult',a:1}],
  'poses.json':[{...image,id:'pose',no:'P001',zh:'站姿',en:'standing',cat:'站姿',line:'全身',angles:[{...image,zh:'正面',en:'front'}]}]};
const keys = page => page.locator('#grid .card').evaluateAll(cards=>cards.map(card=>card.dataset.k));
const facet = (page,key,value) => chooseLibraryOption(page,key,value);

async function interactions(page) {
  await facet(page,'gender','女性');
  assert.equal((await keys(page)).length,10,'Gender comes from explicit words, excluding unknown and male references');
  await facet(page,'setting','户外');
  assert.deepEqual(await keys(page),['r:two']);
  await facet(page,'age','青年');
  assert.ok(await page.locator('#empty').isVisible(),'Combining incompatible facets exposes an empty result');
  await page.locator('[data-portrait-clear]').click();
  await page.locator('.portrait-style summary').click();
  await page.locator('.portrait-style [data-k=len][data-v=短发]').click();
  assert.deepEqual(await keys(page),['r:one','r:three']);
  assert.ok(await page.locator('.portrait-style').evaluate(el=>el.open),'Style panel stays open after selecting');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.v),'短发','Filter focus survives rebuilding');
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('.portrait-style summary').evaluate(el=>el===document.activeElement));
  await page.locator('.portrait-style summary').click();
  await page.locator('#collectionTitle').click();
  assert.ok(await page.locator('.portrait-style').evaluate(el=>!el.open),'Outside click closes the style panel');
  await page.locator('[data-portrait-clear]').click();
  await facet(page,'clothing','未标注');
  assert.deepEqual(await keys(page),['r:unknown'],'Clothing matches whole words, avoiding address/dress');
  await page.locator('[data-portrait-clear]').click();
  await page.locator('.portrait-pick').nth(1).click();
  await page.locator('.portrait-pick').nth(3).click();
  assert.equal(await page.locator('#portraitSelectedCount').innerText(),'2');
  assert.deepEqual(await page.evaluate(()=>APP.st.sel),[],'Pending selections do not enter the basket until confirmed');
  await page.locator('[data-portrait-cancel]').click();
  assert.equal(await page.locator('.portrait-pick[aria-pressed=true]').count(),0,'Cancel clears both visual and accessible states');
  assert.ok(await page.locator('#portraitSelection').isHidden());
  await page.locator('.portrait-pick').nth(0).click();
  await page.locator('.portrait-pick').nth(1).click();
  await facet(page,'setting','室内');
  assert.equal(await page.locator('#portraitSelectedCount').innerText(),'1','Filtering prunes hidden pending selections');
  await page.locator('[data-portrait-add]').click();
  assert.deepEqual(await page.evaluate(()=>APP.st.sel),['r:one']);
  assert.ok(await page.locator('#portraitSelection').isHidden());
  await facet(page,'status','已入篮');
  assert.deepEqual(await keys(page),['r:one']);
  await page.evaluate(()=>APP.toggleSel('r:one'));
  assert.deepEqual(await keys(page),[],'Removing a basket reference immediately updates the status filter');
  await page.locator('[data-portrait-clear]').click();
  await page.locator('#q').fill('长发人像');
  await page.waitForFunction(()=>APP.st.list.length===1);
  assert.deepEqual(await keys(page),['r:two']);
  await page.locator('[data-portrait-clear]').click();
  await chooseLibraryOption(page,'portrait-order','rank');
  assert.equal((await keys(page))[0],'r:two');
  const card = page.locator('#grid .card').first();
  await card.hover();
  await card.locator('[data-a=fav]').click();
  await facet(page,'status','已收藏');
  assert.deepEqual(await keys(page),['r:two']);
  await card.hover();
  await card.locator('[data-a=copy]').click();
  assert.match(await page.locator('#toast').innerText(),/已复制/);
  await card.locator('.phk').click();
  assert.ok(await page.locator('#lb').isVisible(),'Image click still opens real reference details');
  await page.keyboard.press('Escape');
  await page.evaluate(()=>APP.toggleFav('r:two'));
  assert.deepEqual(await keys(page),[],'Removing a favorite immediately updates the status filter');
  await page.locator('[data-portrait-clear]').click();
  await page.locator('[data-portrait-view=list]').click();
  assert.equal(await page.locator('body').getAttribute('data-portrait-view'),'list');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'List view fits');
  await page.locator('[data-portrait-view=grid]').click();
  await page.locator('.portrait-pick').first().click();
  await page.evaluate(()=>APP.setTab('pose'));
  assert.ok(await page.locator('#portraitSelection').isHidden(),'Pending portrait controls disappear on navigation');
  await page.evaluate(()=>APP.setTab('portrait'));
  assert.equal(await page.locator('.portrait-pick[aria-pressed=true]').count(),0,'Pending selections do not leak across libraries');
}

async function layout(browser, width) {
  const context = await browser.newContext({viewport:{width,height:941},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page=await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#portrait');
    await page.locator('#grid .card').first().waitFor();
    assert.equal((await keys(page)).length,12,'Adult references remain hidden');
    const columns=await page.locator('#grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
    assert.equal(columns,width>=1280?6:width>=1024?4:2);
    const card=await page.locator('#grid .card').first().boundingBox();
    if(width>=1024) assert.ok(Math.abs(card.height/card.width-326/242)<.01);
    else {const photo=await page.locator('#grid .ph').first().boundingBox();assert.ok(Math.abs(photo.width/photo.height-1)<.01,'Mobile uses square reference previews');}
    if(width>=1024) {
      assert.equal(await page.locator('#filters .frow:visible').count(),1,'The first filter row stays visible');
      assert.ok(await page.locator('#bar').isVisible(),'Portraits reuse the common toolbar');
      assert.ok(await page.locator('.portrait-toolbar').isHidden(),'Advanced portrait controls open on demand');
      const filters = await page.locator('#filters').boundingBox();
      assert.ok(card.y>=filters.y+filters.height,'Cards follow the shared heading, toolbar and filters');
      await page.locator('#fBtn').click();
    }
    for(const locale of ['en','ja','vi','zh']) {
      await page.evaluate(value=>PWLocale.select(value),locale);
      const issues=await page.evaluate(()=>{
        const issues=[];
        if(document.documentElement.scrollWidth>innerWidth)issues.push('page overflow');
        for(const selector of ['.portrait-facets','.portrait-order','.portrait-view','.portrait-clear']) {
          const element=document.querySelector(selector);
          if(!element.getClientRects().length)continue;
          const box=element.getBoundingClientRect();
          if(box.left<0||box.right>innerWidth+1)issues.push(selector+' outside viewport');
        }
        if(innerWidth>=1280) {
          const rect=s=>document.querySelector(s).getBoundingClientRect();
          if(rect('.tabs').right>rect('.shell-context').left+1||rect('.shell-context').right>rect('.search').left+1)issues.push('header overlap');
        }
        return issues;
      });
      assert.deepEqual(issues,[],locale+' at '+width);
      if(locale==='en'||locale==='vi') assert.doesNotMatch(await page.locator(width>=1024?'.portrait-toolbar':'.mobile-library-controls').innerText(),/[\u3400-\u9fff]/u,'Facet labels translated');
      if(width<1024)continue;
      await page.locator('.portrait-pick').first().click();
      const bar=await page.locator('#portraitSelection').boundingBox();
      assert.ok(bar.x>=0&&bar.x+bar.width<=width+1,'Selection bar fits '+locale+' '+width);
      assert.ok(await page.locator('#portraitSelection').evaluate(el=>el.scrollWidth<=el.clientWidth),'Selection content fits');
      await page.locator('[data-portrait-cancel]').click();
    }
    if(width>=1280) {
      assert.equal(await page.locator('.mark :is(svg,img):visible').count(),1);
      assert.equal(await page.locator('#shellPage').evaluate(el=>el.tagName),'SPAN','Current library name is a plain heading');
      assert.equal(await page.locator('#libraryMenu').count(),0,'Category dropdown is removed');
      await page.locator('#libraryHome').press('Enter');
      assert.equal(await page.evaluate(()=>APP.st.tab),'portrait','Header link keeps the current library');
    }
    if(width===1280) {
      await page.locator('#themeMenu summary').click();
      await page.locator('[data-theme-choice=dark]').click();
      assert.equal(await page.locator('.mark :is(svg,img):visible').count(),1,'Dark mode has one brand mark');
      await page.setViewportSize({width:1024,height:941});
      assert.equal(await page.locator('.tools #adultSw').count(),0);
      await page.setViewportSize({width,height:941});
      assert.equal(await page.locator('#accountAdult #adultSw').count(),1);
      assert.equal(await page.locator('#adultSw').count(),1,'Resizing reuses the shared setting');
    }
    if(width===1672)await interactions(page);
    assert.deepEqual(errors,[]);
    console.log('PASS portrait '+width+'px, four locales, selection and catalog controls');
  } finally {await context.close();}
}

async function preview(browser) {
  const context=await browser.newContext({viewport:{width:1672,height:941},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
    await page.goto('http://127.0.0.1:8787/#portrait');
    await page.locator('#grid .ph.done').nth(11).waitFor({timeout:30000});
    await page.locator('#fBtn').click();
    await facet(page,'gender','女性');
    await page.locator('.portrait-pick').nth(1).click();
    await page.locator('.portrait-pick').nth(3).click();
    await page.locator('#collectionTitle').click();
    const output=path.resolve(__dirname,'../.local/portrait-library-qa');
    await fs.mkdir(output,{recursive:true});
    await page.screenshot({path:path.join(output,'desktop.png')});
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:path.join(output,'mobile.png')});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS real portrait catalog screenshots: '+output);
  } finally {await context.close();}
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    if(process.argv.includes('--preview'))return await preview(browser);
    for(const width of [1672,1920,1440,1280,1024,768,390,320])await layout(browser,width);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
