const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {origin,serveSite,navigateLibrary} = require('./fixtures/site');

const image={t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const sample={...image,id:'sample',no:'P001',ti:'参考',zh:'参考',en:'reference',cat:'站姿',line:'全身',angles:[{...image,zh:'正面',en:'front'}]};
const files=['poses','depths','costumes','anime','portraits','expressions','hair','dynasties','scenes','lights','props','furniture'];
const catalogs=Object.fromEntries(files.map(name=>[name+'.json',[sample]]));
const groups=[['pose','depth'],['portrait','expr','hair'],['costume','anime','dyn'],['scene','light','prop','furn']];

async function openLibrary(page,tab) {
  await navigateLibrary(page,tab);
}

async function verifyPage(page,tab,width) {
  assert.equal(await page.locator('#libraryCategories,.portrait-tabs,[data-library-tab],[data-library-group]').count(),0,'Body navigation is removed');
  assert.equal(await page.locator('#libraryMenu,[data-category-group]').count(),0,'Category dropdown is removed');
  assert.equal(await page.locator('#libraryHome').getAttribute('href'),'#'+tab);
  assert.equal(await page.locator('#libraryHome').getAttribute('aria-current'),'true');
  assert.equal(await page.locator('#libraryHome').getAttribute('aria-haspopup'),null);
  assert.equal(await page.locator('#shellPage').evaluate(el=>el.tagName),'SPAN');
  assert.equal(await page.locator('#libraryNav [aria-current=page]').getAttribute('data-tab'),tab);
  assert.equal(await page.locator('#libraryNav a').count(),12,'Every library has a direct link');
  assert.equal(await page.locator('#libraryNav [aria-current=page] [data-stat]').innerText(),'1','Counts follow the actual catalog');
  assert.ok(await page.locator('#sort').isHidden(),'Switching pages never exposes the native sort menu beside its themed replacement');
  assert.equal(await page.evaluate(()=>location.hash),'#'+tab,'Library keeps a direct route');
  assert.equal(await page.locator('#grid .card').count(),1,'Library renders its own catalog');
  assert.ok(await page.locator('#q').isVisible(),'Search stays available');
  assert.ok(await page.locator('#filters').isVisible()||await page.locator('#fBtn').isVisible(),'Filters stay available');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No page overflow');
  if(width<1024) assert.equal(await page.locator('#libraryLabel').getAttribute('data-mobile-label'),await page.evaluate(()=>PWLocale.t(PoseWearCatalog.TNAME[APP.st.tab])));
  else assert.ok(await page.locator('#collectionTitle').isVisible());
}

async function sharedHeadings(page) {
  let baseline;
  for(const tab of ['pose','depth','expr','hair','anime','dyn','light','prop','furn']) {
    await openLibrary(page,tab);
    const geometry=await page.evaluate(()=>['.gallery-heading','#collectionTitle','#poseLibraryDescription'].map(selector=>{
      const el=document.querySelector(selector),s=getComputedStyle(el),r=el.getBoundingClientRect();
      return {x:r.x,y:r.y,height:r.height,fontSize:s.fontSize,lineHeight:s.lineHeight,padding:s.padding};
    }));
    baseline ||= geometry;
    assert.deepEqual(geometry,baseline,tab+' shares heading geometry');
    for(const locale of ['en','ja','vi','zh']) {
      await page.evaluate(locale=>PWLocale.select(locale),locale);
      assert.equal(await page.locator('#poseLibraryDescription').innerText(),await page.evaluate(()=>PWLocale.t(PoseWearCatalog.COLLECTIONS.find(item=>item.id===APP.st.tab).description)));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tab+' '+locale+' fits');
    }
  }
}

async function check(browser,width) {
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage(),errors=[];page.setDefaultTimeout(8000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#pose');await page.locator('#grid .card').first().waitFor();
    const links=await page.locator('#libraryNav a').evaluateAll(links=>links.map(link=>link.dataset.tab));
    assert.deepEqual(links,groups.flat(),'All twelve libraries remain directly accessible');
    for(const tab of groups.flat()) {await openLibrary(page,tab);await verifyPage(page,tab,width);}
    await openLibrary(page,'depth');await openLibrary(page,'expr');
    await page.goBack();await page.waitForFunction(()=>APP.st.tab==='depth');
    await page.goForward();await page.waitForFunction(()=>APP.st.tab==='expr');
    await page.reload();await page.locator('#grid .card').first().waitFor();await verifyPage(page,'expr',width);
    if(width>=1024)await sharedHeadings(page);
    await page.locator('#libraryNav [data-tab=pose]').focus();await page.keyboard.press('Enter');
    await page.waitForFunction(()=>APP.st.tab==='pose');
    await page.locator('#libraryNav [data-tab=depth]').focus();await page.keyboard.press('Enter');
    await page.waitForFunction(()=>APP.st.tab==='depth');
    await page.locator('.tabs [data-tab=studio]').click();
    assert.ok(await page.locator('#libraryNav').isHidden());
    await page.locator('#libraryHome').focus();await page.keyboard.press('Enter');
    await page.waitForFunction(()=>APP.st.tab==='depth');
    await openLibrary(page,'portrait');
    await verifyPage(page,'portrait',width);
    await page.locator('#personalMenu').click();
    await page.locator('#libraryHome').click();
    await page.waitForFunction(()=>APP.st.tab==='portrait');
    const popupPromise=context.waitForEvent('page');
    await page.locator('#libraryNav [data-tab=costume]').click({modifiers:['Control']});
    const popup=await popupPromise;await popup.waitForLoadState();
    assert.equal(new URL(popup.url()).hash,'#costume','Native modified links open the chosen library');
    assert.equal(await page.evaluate(()=>APP.st.tab),'portrait','Opening another tab preserves the current library');
    await popup.close();
    assert.deepEqual(errors,[]);
    console.log('PASS '+width+'px: direct library links and counts, no dropdown, return navigation, history, four languages and keyboard');
  }finally{await context.close();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{for(const width of [320,390,768,1024,1440,1920])await check(browser,width);}
 finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
