const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite} = require('./fixtures/site');

const image = {t:'icon-192.png',m:'icon-192.png',i:'icon-192.png',o:'icon-192.png'};
const portraits = Array.from({length:6},(_,i)=>({...image,id:'portrait'+i,ti:'人像参考 '+i,zh:'黑发青年',en:'young person',sec:'正脸',len:'短发',st:'直发'}));
const pose = {id:'pose',no:'P001',zh:'模特站姿参考',en:'standing pose',cat:'站姿',line:'全身',angles:[{...image,zh:'正面',en:'front view'}]};
const catalogs = {
  'portraits.json':[...portraits,{...portraits[0],id:'adult',a:1}],
  'costumes.json':[{...image,id:'suit',ti:'西装外套',zh:'白色西装',en:'white blazer',cat:'现代'}],
  'poses.json':[pose],
  'depths.json':[{...pose,site:'https://example.test/reference',angles:[{...image,t:'missing-depth.webp',zh:'正面',en:'front view'}]}],
  'scenes.json':[{...pose,id:'lake',ti:'雪山风景',cat:'自然'}],
};
const favoriteKeys = ['r:adult','r:missing','r:portrait0','r:portrait1','r:portrait2','r:portrait3','r:portrait4','r:portrait5','c:suit','p:pose','s:lake'];
const group = (page,key) => page.locator(`[data-favorite-group="${key}"]`);
const count = (page,key) => group(page,key).locator('[data-favorite-count]').innerText();
const menu = page => page.locator('#grid .favorite-menu').first();

async function interactions(page) {
  await group(page,'people').click();
  assert.equal(await page.locator('#grid .card').count(),6);
  await group(page,'poses').click();
  assert.equal(await page.locator('#grid .card').count(),1);
  assert.equal(await page.locator('#grid .card').getAttribute('data-k'),'p:pose');
  await group(page,'clothing').click();
  assert.equal(await page.locator('#grid .card').getAttribute('data-k'),'c:suit');
  await group(page,'environment').click();
  assert.equal(await page.locator('#grid .card').getAttribute('data-k'),'s:lake');
  await group(page,'all').click();
  await page.locator('#q').fill('西装');
  await page.waitForFunction(()=>APP.st.list.length===1);
  assert.equal(await page.locator('#grid .card').getAttribute('data-k'),'c:suit');
  assert.equal(await count(page,'all'),'9','Tab counts cover all visible saved assets, independent of search');
  await page.locator('#qx').click();
  await page.waitForFunction(()=>APP.st.list.length===9);
  await group(page,'clothing').click();
  await page.locator('#q').fill('no matching saved reference');
  await page.waitForFunction(()=>APP.st.list.length===0);
  assert.ok(await page.locator('#empty').isVisible());
  assert.equal(await count(page,'all'),'9');
  assert.equal(await page.locator('[data-favorite-import]').count(),0,'Search miss has its own recovery action');
  await page.locator('#reset').click();
  await page.waitForFunction(()=>APP.st.list.length===9);
  await menu(page).locator('summary').click();
  await page.keyboard.press('Escape');
  assert.ok(await menu(page).locator('summary').evaluate(el=>el===document.activeElement));
  await menu(page).locator('summary').click();
  await page.locator('#collectionTitle').click();
  assert.ok(await menu(page).evaluate(el=>!el.open));
  await menu(page).locator('summary').click();
  await menu(page).locator('[data-a=copy]').click();
  assert.match(await page.locator('#toast').innerText(),/已复制/);
  await menu(page).locator('summary').click();
  await menu(page).locator('[data-a=sel]').click();
  assert.deepEqual(await page.evaluate(()=>APP.st.sel),['s:lake']);
  assert.ok(await menu(page).locator('summary').evaluate(el=>el===document.activeElement),'Replaced card restores focus to its action trigger');
  await menu(page).locator('summary').click();
  assert.equal(await menu(page).locator('[data-a=sel]').innerText(),'移出参考篮');
  await menu(page).locator('[data-a=open]').click();
  assert.ok(await page.locator('#lb').isVisible());
  await page.keyboard.press('Escape');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exp').click();
  const download = await downloadPromise;
  const exported = JSON.parse(await fs.readFile(await download.path(),'utf8'));
  assert.equal(exported.收藏.length,9,'Backup must exclude restricted catalog records without authorization');
  assert.ok(exported.收藏.some(item=>item.key==='c:suit'));
  await page.locator('#grid .favorite-heart').first().click();
  assert.equal(await count(page,'all'),'8');
  await page.locator('#toast button').click();
  assert.equal(await count(page,'all'),'9');
  await page.locator('#clrFav').click();
  assert.equal(await count(page,'all'),'0');
  assert.ok(await page.locator('#imp').isVisible(),'Import remains available when favorites are empty');
  assert.ok(await page.locator('#exp').isDisabled());
  assert.ok(await page.locator('#clrFav').isDisabled());
  assert.ok(await page.locator('#favoritesTabs').isHidden(),'Zero-count navigation is omitted from the empty page');
  assert.equal(await page.locator('#emptyGo button').count(),2,'Empty favorites has two clear next steps');
  assert.equal(await page.locator('#grid .card').count(),0);
  await page.locator('#toast button').click();
  assert.equal(await count(page,'all'),'9');
  await page.locator('#impF').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{broken')});
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('导入失败'));
  assert.match(await page.locator('#toast').innerText(),/导入失败/);
  await page.locator('#clrFav').click();
  const chooserPromise=page.waitForEvent('filechooser');
  await page.locator('[data-favorite-import]').click();
  await (await chooserPromise).setFiles({name:'favorites.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});
  await page.waitForFunction(()=>APP.st.list.length===9);
  assert.equal(await count(page,'all'),'9');
  await page.evaluate(()=>{
    localStorage.setItem('fav',JSON.stringify(['c:suit']));
    dispatchEvent(new StorageEvent('storage',{key:'fav'}));
  });
  await page.waitForFunction(()=>APP.st.list.length===1);
  assert.equal(await count(page,'clothing'),'1','Cross-tab changes update category counts');
  assert.ok(await group(page,'people').isHidden(),'Categories without saved references are hidden');
  await page.evaluate(()=>APP.setTab('scene'));
  assert.ok(await page.locator('#favoritesTabs').isHidden());
  await page.evaluate(()=>APP.setTab('fav'));
  assert.equal(await page.locator('#collectionTitle').innerText(),'收藏');
  assert.equal(await page.locator('#personalLabel').innerText(),'我的');
  for (const id of ['adultSw','languageMenu','themeMenu','favTools']) assert.equal(await page.locator('#'+id).count(),1);
}

async function layout(browser,width) {
  const context = await browser.newContext({viewport:{width,height:941},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    await context.addInitScript(keys=>localStorage.setItem('fav',JSON.stringify(keys)),favoriteKeys);
    const page = await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#fav');
    await page.locator('#grid .card').first().waitFor();
    assert.equal(await page.locator('#grid .card').count(),9,'Missing and adult assets are excluded from the gallery');
    assert.equal(await count(page,'all'),'9');
    assert.equal(await count(page,'people'),'6');
    assert.equal(await count(page,'clothing'),'1');
    assert.equal(await count(page,'poses'),'1');
    assert.equal(await count(page,'environment'),'1');
    assert.equal(await page.locator('[data-favorite-group=templates],[data-favorite-group=tools],[data-favorite-group=assets]').count(),0);
    const columns=await page.locator('#grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
    assert.equal(columns,width>=1024?4:width>=768?3:2);
    const photo = await page.locator('#grid .ph').first().boundingBox();
    assert.ok(Math.abs(photo.width/photo.height-1.5)<.01);
    assert.ok(await page.locator('#grid .ph img').evaluateAll(images=>images.every(img=>getComputedStyle(img).objectFit==='contain')),'Saved references remain complete instead of cropping poses and outfits');
    const tabs=await page.locator('#favoritesTabs').boundingBox();
    assert.ok(photo.y>=tabs.y+tabs.height&&photo.y-tabs.y-tabs.height<=25,'Grid follows the compact filter row');
    if(width>=1280)assert.ok(photo.x>=(width-1280)/2+31,'Wide screens keep a readable collection width');
    for(const locale of ['en','ja','vi','zh']) {
      await page.evaluate(value=>PWLocale.select(value),locale);
      const issues = await page.evaluate(()=>{
        const issues=[];
        const rect=selector=>document.querySelector(selector).getBoundingClientRect();
        if(document.documentElement.scrollWidth>innerWidth) issues.push('page overflow');
        for(const selector of ['#favTools','#favoritesTabs']) {
          const box=rect(selector);
          if(box.left<0||box.right>innerWidth+1) issues.push(selector+' outside viewport');
        }
        if(innerWidth>=1280&&(rect('.tabs').right>rect('.shell-context').left+1||rect('.shell-context').right>rect('.search').left+1||rect('.search').right>rect('.tools').left+1)) issues.push('header overlap');
        return issues;
      });
      assert.deepEqual(issues,[],locale+' at '+width);
      if(locale==='en'||locale==='vi') assert.doesNotMatch(await page.locator('.gallery-heading').innerText()+await page.locator('#favoritesTabs').innerText(),/[\u3400-\u9fff]/u);
    }
    await menu(page).locator('summary').click();
    const panel=await menu(page).locator('.favorite-menu-panel').boundingBox();
    assert.ok(panel.x>=0&&panel.x+panel.width<=width+1,'Action menu fits the viewport');
    assert.equal(await menu(page).evaluate(el=>getComputedStyle(el.closest('.card')).overflow),'visible','Short landscape cards do not clip their action menus');
    await page.keyboard.press('Escape');
    if(width===1672) await interactions(page);
    assert.deepEqual(errors,[]);
    console.log('PASS favorites '+width+'px and four locales');
  } finally {await context.close();}
}

async function touchAndEmpty(browser) {
  const context=await browser.newContext({viewport:{width:320,height:844},hasTouch:true,isMobile:true,colorScheme:'dark',reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page=await context.newPage();
    await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#fav');
    await page.locator('#favoritesTabs button').first().waitFor({state:'attached'});
    assert.ok(await page.locator('#imp').isVisible());
    assert.ok(await page.locator('#empty').isVisible());
    assert.ok(await page.locator('#favoritesTabs').isHidden());
    assert.equal(await page.locator('#emptyGo button').count(),2);
    for(const locale of ['en','ja','vi','zh']) {
      await page.evaluate(locale=>PWLocale.select(locale),locale);
      assert.equal(await page.locator('#emptyGo [data-go=pose]').innerText(),await page.evaluate(()=>PWLocale.t('浏览素材库')));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Empty favorites fits '+locale);
    }
    await page.locator('#emptyGo [data-go=pose]').tap();
    await page.waitForFunction(()=>APP.st.tab==='pose');
    await page.evaluate(()=>APP.setTab('fav'));
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    await page.evaluate(async()=>{await APP.load('costume');APP.toggleFav('c:suit');});
    const heart=page.locator('#grid .favorite-heart');
    assert.ok(await heart.isVisible());
    await menu(page).locator('summary').tap();
    await menu(page).locator('[data-a=sel]').tap();
    assert.deepEqual(await page.evaluate(()=>APP.st.sel),['c:suit']);
    await heart.tap();
    assert.equal(await count(page,'all'),'0');
    await page.evaluate(async()=>{await APP.load('depth');APP.toggleFav('d:pose');});
    await page.locator('#grid .ph.err').waitFor();
    assert.equal(await page.locator('#grid .ph img').getAttribute('referrerpolicy'),'no-referrer');
    const source=page.locator('#grid a.miss');
    assert.ok(await source.isVisible(),'Unavailable restricted images retain their original source link');
    assert.equal(await source.getAttribute('href'),'https://example.test/reference');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log('PASS favorites dark theme, empty state and touch actions');
  } finally {await context.close();}
}

async function preview(browser) {
  const context=await browser.newContext({viewport:{width:1672,height:941},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto('http://127.0.0.1:8787/#fav');
    const keys=await page.evaluate(async()=>{
      const kinds=[['portrait',2],['costume',3],['pose',2],['scene',3]];
      const lists=await Promise.all(kinds.map(async([type,n])=>(await APP.load(type)).filter(APP.ok).slice(0,n)));
      return lists.flat().map(item=>item.k);
    });
    await page.evaluate(keys=>{APP.st.fav=new Set(keys.reverse());APP.apply();},keys);
    await page.locator('#grid .ph.done').nth(9).waitFor({timeout:30000});
    const output=path.resolve(__dirname,'../.local/favorites-qa');
    await fs.mkdir(output,{recursive:true});
    await page.screenshot({path:path.join(output,'desktop.png')});
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:path.join(output,'mobile.png')});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS real favorites catalog screenshots: '+output);
  } finally {await context.close();}
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    if(process.argv.includes('--preview')) return await preview(browser);
    for(const width of [1672,1920,1440,1280,1024,768,390,320]) await layout(browser,width);
    await touchAndEmpty(browser);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
