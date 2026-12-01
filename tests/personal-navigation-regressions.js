const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const {origin,serveSite}=require('./fixtures/site');
const output=path.resolve(__dirname,'../.local/personal-navigation-qa');
const catalogs={'poses.json':[{id:'standing',zh:'站姿',en:'standing',no:'1',cat:'站姿',line:'全身',angles:[{zh:'正面',en:'front',t:'icon-192.png',i:'icon-192.png',o:'icon-192.png'}]}]};

async function check(browser,width,height,member=false) {
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
  try {
    const page=await context.newPage(),errors=[];page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));
    await context.route('**/*',serveSite(catalogs));
    if(member) await require('./fixtures/adult-account').approvedAdultAccount(context,catalogs);
    await page.goto(origin+'/#pose');await page.waitForFunction(()=>window.APP&&window.PoseWearAccount?.getSnapshot().status!=='loading');
    assert.equal(await page.locator('#personalMenu').getAttribute('href'),'#account');
    assert.equal(await page.locator('#personalMenu summary,.personal-menu').count(),0,'No menu conceals personal pages');
    assert.equal(await page.locator('#personalNav').isVisible(),false);
    await page.locator('#personalMenu').focus();await page.keyboard.press('Enter');
    await page.waitForFunction(()=>APP.st.tab==='account');
    assert.equal(await page.locator('#personalNav').isVisible(),true,'Enter opens the personal page directly');
    const pageLabels={account:'个人中心',fav:'收藏',recent:'最近浏览',history:'生成记录'};
    for(const locale of ['zh','en','ja','vi']) {
      await page.evaluate(value=>PWLocale.select(value),locale);
      for(const tab of ['fav','recent','history','account']) {
        const link=page.locator(`#personalNav [data-tab=${tab}]`);
        await link.click();await page.waitForFunction(value=>APP.st.tab===value,tab);
        assert.equal(await page.locator('#personalMenu').getAttribute('aria-current'),tab==='account'?'page':'true');
        assert.equal(await page.locator('#personalNav [aria-current=page]').count(),1);
        assert.equal(await link.getAttribute('aria-current'),'page');
        const visibleLabel=await link.locator('span').count()?await link.locator('span').textContent():await link.textContent();
        assert.equal(visibleLabel,await page.evaluate(text=>PWLocale.t(text),pageLabels[tab]));
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Page must not overflow');
        const box=await link.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+1,'Selected local tab scrolls into view');
      }
    }
    await page.evaluate(()=>PWLocale.select('zh'));
    await page.evaluate(()=>APP.toggleFav('p:standing',true));
    assert.equal(await page.locator('#nFav').textContent(),'1');
    await page.locator('#personalNav [data-tab=fav]').click();await page.waitForFunction(()=>APP.st.tab==='fav');
    await page.locator('#personalNav [data-tab=recent]').click();await page.waitForFunction(()=>APP.st.tab==='recent');
    await page.goBack();await page.waitForFunction(()=>APP.st.tab==='fav');
    await page.reload();await page.waitForFunction(()=>APP.st.tab==='fav');
    assert.equal(await page.locator('#personalNav [data-tab=fav]').getAttribute('aria-current'),'page');
    await page.locator('#personalMenu').click();await page.waitForFunction(()=>APP.st.tab==='account');
    for(const theme of ['light','dark']) {
      await page.evaluate(value=>PoseWearTheme.select(value),theme);
      if([390,1366].includes(width))await page.screenshot({path:path.join(output,`${member?'member':'guest'}-${width}-${theme}.png`),fullPage:true});
    }
    // Real links retain new-tab behavior for modifier-clicks.
    const popup=context.waitForEvent('page');await page.locator('#personalNav [data-tab=fav]').click({modifiers:['Control']});
    const child=await popup;await child.waitForLoadState();assert.match(child.url(),/#fav$/);await child.close();
    assert.equal(await page.evaluate(()=>APP.st.tab),'account');
    await page.locator('.tabs [data-tab=studio]').click();await page.waitForFunction(()=>APP.st.tab==='studio');
    assert.equal(await page.locator('#personalNav').isVisible(),false,'Local navigation stays in the personal area');
    assert.deepEqual(errors,[]);
    console.log(`PASS personal navigation ${width}×${height} ${member?'member':'guest'}: one-click entry, four locales, routes, history, counts, themes and native links`);
  } finally {await context.close();}
}
(async()=>{await fs.mkdir(output,{recursive:true});const browser=await chromium.launch();try{
  for(const [width,height] of [[1366,900],[1024,768],[768,900],[390,844],[320,568],[844,390]])await check(browser,width,height);
  await check(browser,1366,900,true);await check(browser,390,844,true);
}finally{await browser.close();}})().catch(error=>{console.error(error);process.exitCode=1});
