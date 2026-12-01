const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite, cardAction, chooseLibraryOption} = require('./fixtures/site');

const image = {t:'icon-192.png', i:'icon-192.png', o:'icon-192.png'};
const scenes = [
  {id:'room', cat:'室内', line:'居家', ti:'现代客厅', angles:['俯视','平视']},
  {id:'city', cat:'城市', line:'街道', ti:'都市街道', angles:['平视']},
  {id:'forest', cat:'自然', line:'森林与花木', ti:'森林晨光', angles:['俯视','仰视','平视']},
  {id:'palace', cat:'历史奇幻', line:'西方古典与近代', ti:'巴洛克舞厅', angles:['仰视','平视']},
  {id:'ship', cat:'历史奇幻', line:'科幻', ti:'飞船走廊', angles:['俯视','平视']},
  {id:'island', cat:'历史奇幻', line:'奇幻与仙侠', ti:'浮空岛悬崖', angles:['平视']},
  {id:'office', cat:'室内', line:'公共空间', ti:'开放式办公室', angles:['平视']},
  {id:'holiday', cat:'城市', line:'街道', ti:'新春街道', angles:['平视']},
  {id:'unknown', cat:'未分类', line:'无标注', ti:'未分类场景', angles:['平视']},
  {id:'studio', cat:'影棚', line:'光线布景', ti:'窗光影棚', angles:['俯视','平视']},
].map(item => ({...item, no:item.id, zh:item.ti, en:item.id+' environment',
  angles:item.angles.map(zh => ({...image, zh, en:zh==='平视'?'eye-level view':'high angle'}))}));
const catalogs = {'scenes.json':[...scenes,{...scenes[0],id:'adult',a:1}],
  'poses.json':[{id:'pose',no:'P001',zh:'站姿',en:'standing',cat:'站姿',line:'全身',angles:[{...image,zh:'正面',en:'front'}]}]};
const keys = page => page.locator('#grid .card').evaluateAll(cards => cards.map(card => card.dataset.k));
const kind = (page, value) => page.locator(`.scene-categories [data-v="${value}"]`).click();

async function interactions(page) {
  for (const [label, expected] of [
    ['室内',['s:room','s:palace','s:ship','s:office','s:studio']],
    ['室外',['s:city','s:forest','s:island','s:holiday']],
    ['自然',['s:forest']], ['都市',['s:city','s:holiday']],
    ['影棚',['s:studio']],
    ['复古',['s:palace']], ['科幻',['s:ship']], ['梦幻',['s:island']],
    ['商务',['s:office']], ['生活',['s:room']], ['节日',['s:holiday']],
  ]) {
    await kind(page,label);
    assert.deepEqual(await keys(page),expected,label+' uses actual scene metadata');
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.v),label,'Category focus survives rebuilding');
  }
  await kind(page,'');
  await page.locator('.scene-more summary').click();
  await page.locator('.scene-more [data-k=cat][data-v=影棚]').click();
  assert.deepEqual(await keys(page),['s:studio']);
  assert.ok(await page.locator('.scene-more').evaluate(el=>el.open),'Filter panel stays open');
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('.scene-more summary').evaluate(el=>el===document.activeElement));
  await page.locator('.scene-more summary').click();
  await page.locator('[data-scene-clear]').click();
  await kind(page,'自然');
  await page.locator('.scene-more summary').click();
  await page.locator('.scene-more [data-k=ang][data-v=仰视]').click();
  assert.deepEqual(await keys(page),['s:forest']);
  assert.equal(await page.evaluate(()=>APP.ITEMS['s:forest'].ai),1,'Camera filter selects a real angle');
  await page.locator('.scene-more [data-k=cat][data-v=室内]').click();
  assert.ok(await page.locator('#empty').isVisible(),'Incompatible filters expose an empty result');
  await page.locator('[data-scene-clear]').click();
  await page.locator('#collectionTitle').click();
  assert.ok(await page.locator('.scene-more').evaluate(el=>!el.open),'Outside click closes panel');
  await page.locator('#q').fill('森林');
  await page.waitForFunction(()=>APP.st.list.length===1);
  assert.deepEqual(await keys(page),['s:forest']);
  await page.locator('#qx').click();
  await page.waitForFunction(()=>APP.st.list.length===10);
  await chooseLibraryOption(page,'scene-sort','id');
  assert.equal((await keys(page))[0],'s:studio');
  const card=page.locator('#grid .card').first();
  await card.hover();
  await card.locator('[data-a=fav]').click();
  await chooseLibraryOption(page,'scene-sort','fav');
  assert.equal((await keys(page))[0],'s:studio');
  await card.hover();
  await card.locator('[data-a=sel]').click();
  assert.deepEqual(await page.evaluate(()=>APP.st.sel),['s:studio']);
  await card.locator('[data-a=copy]').click();
  assert.match(await page.locator('#toast').innerText(),/已复制/);
  await card.locator('.phk').click();
  assert.ok(await page.locator('#lb').isVisible(),'Reference details still work');
  await page.keyboard.press('Escape');
  await chooseLibraryOption(page,'scene-sort','def');
  await page.locator('#libraryHome').press('Enter');
  assert.equal(await page.evaluate(()=>APP.st.tab),'scene','Header link keeps the current library');
  assert.equal(await page.locator('#libraryMenu').count(),0,'No category dropdown');
}

async function layout(browser,width) {
  const context=await browser.newContext({viewport:{width,height:941},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page=await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#scene');
    await page.locator('#grid .card').first().waitFor();
    assert.equal((await keys(page)).length,10,'Adult references remain hidden');
    const columns=await page.locator('#grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
    assert.equal(columns,width>=1280?5:width>=1024?4:2);
    const photo=await page.locator('#grid .ph').first().boundingBox();
    assert.ok(Math.abs(photo.width/photo.height-(width>=1024?1.84:1))<.01,'Reference crop follows desktop/mobile layouts');
    if(width===1672) assert.equal(photo.y,323,'First row follows the shared header and quick library links');
    assert.equal(await page.locator(width>=1024?'.scene-image-count':'.mobile-card-count > span').first().innerText(),width>=1024?'2张':'2','Card shows actual angle count');
    for(const locale of ['en','ja','vi','zh']) {
      await page.evaluate(value=>PWLocale.select(value),locale);
      const issues=await page.evaluate(()=>{
        const issues=[];
        if(document.documentElement.scrollWidth>innerWidth)issues.push('page overflow');
        const rect=selector=>document.querySelector(selector).getBoundingClientRect();
        for(const selector of ['.scene-categories','.scene-more','.scene-sort']) {
          const box=rect(selector);
          if(box.left<0||box.right>innerWidth+1)issues.push(selector+' outside viewport');
        }
        if(innerWidth>=1280&&(rect('.tabs').right>rect('.shell-context').left+1||rect('.shell-context').right>rect('.search').left+1))issues.push('header overlap');
        return issues;
      });
      assert.deepEqual(issues,[],locale+' at '+width);
      if(locale==='en'||locale==='vi') assert.doesNotMatch(await page.locator(width>=1024?'.scene-toolbar':'.mobile-library-controls').innerText(),/[\u3400-\u9fff]/u,'Toolbar is translated');
    }
    if(width===1672) await interactions(page);
    if(width===390) {
      await page.locator('.mobile-categories [data-v=自然]').click();
      assert.deepEqual(await keys(page),['s:forest']);
      await page.locator('[data-mobile-more]').click();
      assert.ok(await page.locator('.scene-toolbar').isVisible(),'More filters exposes the complete scene controls');
      await page.locator('.mobile-categories [data-v=""]').click();
    }
    await page.evaluate(()=>APP.setTab('pose'));
    await page.evaluate(()=>APP.setTab('scene'));
    assert.equal(await page.locator('[data-scene-sort]').inputValue(),'def');
    assert.equal(await page.locator('#adultSw').count(),1,'Shared settings keep a single instance');
    assert.deepEqual(errors,[]);
    console.log('PASS scene '+width+'px, four locales and catalog controls');
  } finally {await context.close();}
}

async function preview(browser) {
  const context=await browser.newContext({viewport:{width:1672,height:941},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto('http://127.0.0.1:8787/#scene');
    await page.locator('#grid .ph.done').nth(14).waitFor({timeout:30000});
    const output=path.resolve(__dirname,'../.local/scene-library-qa');
    await fs.mkdir(output,{recursive:true});
    await page.screenshot({path:path.join(output,'desktop.png')});
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:path.join(output,'mobile.png')});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS real scene catalog screenshots: '+output);
  } finally {await context.close();}
}

async function touchAndDark(browser) {
  const context=await browser.newContext({viewport:{width:320,height:844},hasTouch:true,isMobile:true,
    colorScheme:'dark',reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page=await context.newPage();
    await page.route('**/*',serveSite(catalogs));
    await page.goto(origin+'/#scene');
    await page.locator('#grid .card').first().waitFor();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    const card=page.locator('#grid .card').first();
    for(const selector of ['.mobile-card-favorite','.mobile-card-menu summary']) {
      const button=card.locator(selector);
      assert.ok(await button.isVisible(),'Touch action is always visible');
      const box=await button.boundingBox();
      assert.ok(box.x>=0&&box.x+box.width<=320,'Touch actions fit the card');
    }
    await cardAction(card,'sel');
    assert.deepEqual(await page.evaluate(()=>APP.st.sel),['s:room']);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log('PASS scene dark theme and touch reference selection');
  } finally {await context.close();}
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    if(process.argv.includes('--preview'))return await preview(browser);
    for(const width of [1672,1920,1440,1280,1024,768,390,320])await layout(browser,width);
    await touchAndDark(browser);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
