const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin,serveSite,cardAction,openStudioPanel,chooseLibraryOption} = require('./fixtures/site');

const image={t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const files=['poses','depths','portraits','costumes','anime','dynasties','expressions','hair','scenes','lights','props','furniture'];
const tabs=['pose','depth','portrait','costume','anime','dyn','expr','hair','scene','light','prop','furn','fav','recent','studio','history','account'];
const catalogs=Object.fromEntries(files.map(name=>[name+'.json',Array.from({length:45},(_,i)=>({
  ...image,id:'sample'+i,no:'P'+String(i).padStart(3,'0'),ti:'参考 '+i,zh:'参考 '+i,en:'reference '+i,
  cat:i%2?'坐姿':'站姿',line:i%2?'上半身':'全身',sec:'正脸',pack:name==='depths'?'gia-depth':undefined,
  angles:['正面','侧面'].map(zh=>({...image,zh,en:zh})),
}))]));

async function header(page,width) {
  for(const tab of tabs) {
    await page.evaluate(t=>APP.setTab(t),tab);
    const issues=await page.evaluate(()=>{
      const visible=el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
      const elements=[...document.querySelectorAll('#top .brand,#top .tabs,#top .shell-context,#top .search,#top .tools')].filter(visible);
      const boxes=elements.map(el=>({id:el.className,...el.getBoundingClientRect().toJSON()}));
      const issues=boxes.filter(r=>r.left<0||r.right>innerWidth+1||r.top<0).map(r=>r.id+' outside viewport');
      for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++) {
        const a=boxes[i],b=boxes[j];
        if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)issues.push(a.id+' overlaps '+b.id);
      }
      if(document.documentElement.scrollWidth>innerWidth)issues.push('page overflow');
      return issues;
    });
    assert.deepEqual(issues,[],`${tab} at ${width}px`);
    for(const selector of ['#adultSw','#languageMenu','#themeMenu'])assert.equal(await page.locator(selector).count(),1,'Shared preferences keep one instance');
    assert.equal(await page.locator('#top .tabs .nav-trigger:visible').count(),3,'Three consistent navigation entries');
    assert.equal(await page.locator('#personalLabel').innerText(),'我的','Personal navigation keeps its label on every page');
    if(tab==='recent') assert.ok(await page.locator('[data-library-choice=sort]').isHidden(),'Recent keeps its chronological order without a redundant sorting control');
    assert.ok(await page.locator('#top #languageMenu summary').isVisible());
    assert.equal(await page.locator('#top #languageMenu summary > svg:visible').count(),1,'One consistent language icon');
    assert.ok(await page.locator('#top #theme .sun').isVisible(),'Light appearance keeps its icon across pages');
    if(width<1024&&tabs.indexOf(tab)<12)assert.equal(await page.locator('#libraryLabel').getAttribute('data-mobile-label'),await page.evaluate(()=>PWLocale.t(PoseWearCatalog.TNAME[APP.st.tab])));
    if(['studio','history','account'].includes(tab)) {
      const query=await page.evaluate(()=>APP.st.q);
      await page.locator('#qKbd').click().then(()=>page.locator('#cmdPal').waitFor()).catch(async error=>{
        console.error({tab,width,state:await page.evaluate(()=>({tab:APP.st.tab,dialogs:[...document.querySelectorAll('[role=dialog]:not([hidden])')].map(el=>el.id),focus:document.activeElement.id}))});
        throw error;
      });
      assert.equal(await page.evaluate(()=>APP.st.q),query,'Workspace search preserves the gallery query');
      await page.keyboard.press('Escape');
      const box=await page.locator('#qKbd').boundingBox();
      assert.ok(box.y>=0&&box.y+box.height<=78,'Command search stays inside the header');
    }
  }
}

async function galleryReturn(page,width) {
  await page.evaluate(()=>APP.setTab('portrait'));
  assert.equal(await page.evaluate(()=>APP.st.sort),'fav');
  await page.evaluate(()=>APP.setTab('scene'));
  assert.equal(await page.evaluate(()=>APP.st.sort),'def','Portrait sorting does not leak to another library');
  await page.evaluate(()=>APP.setTab('pose'));
  if(width<1024)await page.locator('.mobile-categories [data-v=全身]').click();
  else {
    if(!await page.locator('#filters [data-k=cat][data-v=站姿]').isVisible())await page.locator('#fBtn').click();
    await page.locator('#filters [data-k=cat][data-v=站姿]').click();
    if(await page.locator('#fBtn').getAttribute('aria-expanded')==='true')await page.locator('#fBtn').click();
  }
  await page.locator('#q').fill('参考');
  await page.waitForFunction(()=>APP.st.q==='参考');
  if(width<1024){await page.locator('#qDone').click();await page.locator('[data-mobile-sort=id]').click();}
  else await chooseLibraryOption(page,'sort','id');
  const card=page.locator('#grid .card').first();
  await cardAction(card,'sel');
  await page.evaluate(()=>scrollTo(0,400));
  const before=await page.evaluate(()=>({query:APP.st.q,filters:{...APP.st.f},sort:APP.st.sort,scroll:scrollY,keys:APP.st.list.map(it=>it.k)}));
  await page.locator('#composeFab').click();
  await page.waitForFunction(()=>APP.st.tab==='studio');
  await openStudioPanel(page,'studioReferences');
  await page.locator('#studioBrowse').click();
  await page.waitForFunction(()=>APP.st.tab==='pose'&&!document.querySelector('#grid').classList.contains('gbusy'));
  const after=await page.evaluate(()=>({query:APP.st.q,filters:{...APP.st.f},sort:APP.st.sort,scroll:scrollY,keys:APP.st.list.map(it=>it.k)}));
  assert.deepEqual({...after,scroll:0},{...before,scroll:0},'Returning restores search, filters, sort and list');
  assert.ok(Math.abs(after.scroll-before.scroll)<=2,'Returning restores the gallery scroll position');
  await page.evaluate(()=>APP.setTab('pose'));
}

async function dialogs(page) {
  await page.evaluate(()=>WB.cfgOpen());
  await page.keyboard.press('Control+k');
  assert.ok(await page.locator('#cfg').isVisible());
  assert.ok(await page.locator('#cmdPal').isHidden(),'API settings and command palette are mutually exclusive');
  await page.keyboard.press('Escape');
  await page.evaluate(()=>APP.setTab('pose'));
  await page.locator('#grid .phk').first().click();
  await page.keyboard.press('Control+k');
  assert.ok(await page.locator('#cmdPal').isHidden(),'Lightbox keeps keyboard ownership');
  await page.evaluate(()=>{location.hash='#pose/sample2';});
  await page.waitForFunction(()=>document.querySelector('#lbImg').dataset.src&&document.querySelector('#lbSide h2').textContent.includes('2'));
  await page.evaluate(()=>APP.setTab('scene'));
  assert.ok(await page.locator('#lb').isHidden(),'Direct navigation closes the previous lightbox');
  assert.equal(await page.locator('body').evaluate(el=>el.style.overflow),'');
  await page.evaluate(()=>APP.sketchOpen({dur:60}));
  await page.locator('#sketch').waitFor();
  await page.keyboard.press('Control+k');
  assert.ok(await page.locator('#sketch').isHidden());
  assert.ok(await page.locator('#cmdPal').isVisible(),'Commands can leave sketch practice');
  await page.keyboard.press('Escape');
}

async function phoneResults(page) {
  await page.evaluate(async()=>{
    await APP.setTab('studio');await WB.show();
    const results=await Promise.all(['icon-192.png','icon-512.png'].map(async(name,index)=>({
      t:1000+index,after:await (await fetch(name)).blob(),prov:'openai',model:'fixture',label:'Result '+index,
    })));
    WB._W.results=results;WB.selectPreviewResult(0);
  });
  await page.locator('#studioPreviewTab').click();
  await page.waitForFunction(()=>document.querySelector('#mobilePhoneCount').textContent==='1/2');
  await page.locator('[data-phone-index="1"]').click();
  await page.evaluate(()=>WB.selectPreviewResult(0));
  await page.waitForFunction(()=>document.querySelector('#mobilePhoneCount').textContent==='1/2');
  assert.equal(await page.locator('#mobilePhoneImage').getAttribute('src'),await page.evaluate(()=>WB.previewItems()[0].source),'External result selection updates the phone');
  await page.locator('[data-phone-index="1"]').click();
  await page.locator('#mobilePhoneMenu summary').click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#mobilePhoneMenu').getAttribute('open'),null);
  assert.ok(await page.locator('#mobilePhoneMenu summary').evaluate(el=>el===document.activeElement));
  await page.locator('#mobilePhoneMenu summary').click();
  const downloadPromise=page.waitForEvent('download');
  await page.locator('[data-phone-action=download]').click();
  const download=await downloadPromise;
  assert.deepEqual(await fs.readFile(await download.path()),await fs.readFile(path.join(__dirname,'../src/icon-512.png')),'Downloaded bytes match the displayed result');
  await page.locator('#mobilePhoneExpand').click();
  await page.keyboard.press('Control+k');
  assert.ok(await page.locator('#cmdPal').isHidden());
  await page.evaluate(()=>APP.setTab('account'));
  await page.locator('#mobilePhoneLightbox').waitFor({state:'hidden'});
  assert.equal(await page.locator('body').evaluate(el=>el.style.overflow),'','Leaving preview releases page scrolling');
  await page.evaluate(()=>APP.setTab('studio'));
  await page.locator('#studioPreviewTab').click();
  await page.locator('#mobilePhoneExpand').click();
  await page.setViewportSize({width:1440,height:900});
  await page.locator('#mobilePhoneLightbox').waitFor({state:'hidden'});
  assert.equal(await page.locator('body').evaluate(el=>el.style.overflow),'','Desktop resize closes phone fullscreen');
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    for(const width of process.env.UI_FLOW_WIDTH ? [Number(process.env.UI_FLOW_WIDTH)] : [1440,1024,768,390,320]) {
      const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
      try {
        const page=await context.newPage(),errors=[];page.setDefaultTimeout(8000);
        page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',serveSite(catalogs));
        await page.goto(origin+'/#pose');await page.waitForFunction(()=>window.WB&&APP.st.list.length);
        await header(page,width);await galleryReturn(page,width);await dialogs(page);
        if(width===390)await phoneResults(page);
        assert.deepEqual(errors,[]);
        console.log(`PASS ${width}px: 17 routes, shared navigation, return state, modal ownership and preview cleanup`);
      } finally {await context.close();}
    }
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
