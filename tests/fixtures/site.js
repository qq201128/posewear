// Serve the real source UI with fixture catalogs. No preview process or network is needed.
const fs = require('node:fs');
const path = require('node:path');

const origin = 'http://posewear.test';
const source = path.resolve(__dirname, '../../src');

function serveSite(catalogs = {}) {
  return route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/app/auth/providers') return route.fulfill({json:{code:0,data:{linuxdo:{enabled:false}}}});
    const name = url.pathname.slice(1) || 'index.html';
    if (name.endsWith('.json')) return route.fulfill({json:catalogs[name] || []});
    const file = path.join(source,name);
    return fs.existsSync(file) ? route.fulfill({path:file}) : route.fulfill({status:404,body:''});
  };
}

async function openQuick(page) {
  if (await page.locator('#quickGeneration').getAttribute('open') === null) {
    await page.locator('#quickGeneration > summary').click();
  }
}

async function openStudioPanel(page, id) {
  if (id === 'studioReferences' && await page.locator('#studioOptions').getAttribute('open') !== null) {
    if (await page.locator('#studioManageReferences').isVisible()) {
      await page.locator('#studioManageReferences').click();
      return;
    }
    await page.locator('#studioOptions > summary').click();
  }
  if (await page.locator('#studio').getAttribute('data-result') === 'true') await page.locator('#wbResultAdd').click();
  await page.waitForFunction(()=>document.body.classList.contains('studio-empty')===(document.querySelector('#wbBoardCards').childElementCount===0));
  if (await page.locator('body.studio-empty').count()) {
    if (id === 'studioReferences') {
      if (await page.locator('#studioReferences').getAttribute('open') !== null) return;
      if (await page.locator('#studioEmptyReferences').isVisible()) await page.locator('#studioEmptyReferences').click();
      else {
        await openStudioPanel(page,'studioOptions');
        await page.locator('#studioManageReferences').click();
      }
      return;
    }
    if (id === 'studioOptions' && await page.locator('.studio-style').getAttribute('open') === null) await page.locator('.studio-style > summary').click();
  }
  const panel = page.locator('#'+id);
  if (await panel.getAttribute('open') === null) await panel.locator(':scope > summary').click();
}

async function withPersonalSettings(page, run) {
  const tab = await page.evaluate(() => APP.st.tab || 'pose');
  await page.evaluate(() => APP.setTab('account'));
  try {return await run();}
  finally {await page.evaluate(value => APP.setTab(value), tab);}
}

async function navigatePersonal(page, tab) {
  if (!await page.locator('#personalNav').isVisible()) {
    await page.locator('#personalMenu').click();
    await page.waitForFunction(() => APP.st.tab === 'account');
  }
  await page.locator('#personalNav [data-tab="'+tab+'"]').click();
  await page.waitForFunction(value => APP.st.tab === value, tab);
}

async function navigateLibrary(page, tab) {
  if (!await page.locator('#libraryNav').isVisible()) {
    await page.locator('#libraryHome').click();
    await page.waitForFunction(() => !document.querySelector('#libraryNav').hidden);
  }
  await page.locator('#libraryNav [data-tab="'+tab+'"]').click();
  await page.waitForFunction(value => APP.st.tab === value && !document.querySelector('#grid').classList.contains('gbusy'), tab);
}

async function cardAction(card, action) {
  const button = card.locator(`[data-a=${action}]`);
  if (await button.isVisible()) {await card.hover(); return button.click();}
  if (action === 'fav') return card.locator('[data-mobile-action=fav]').click();
  await card.locator('.mobile-card-menu summary').click();
  await card.locator(`[data-mobile-action=${action}]`).click();
}

async function cardAngle(page, card, index) {
  const button = Number.isInteger(index) ? card.locator(`[data-a=ang][data-i="${index}"]`) : card.locator('.angs').getByRole('button',{name:index,exact:true,includeHidden:true});
  if (await button.isVisible()) return button.click();
  index = await button.getAttribute('data-i');
  await card.locator('.phk').click();
  await page.locator(`#lbSide [data-ai="${index}"]`).click();
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.querySelector('#lb').hidden&&!location.hash.includes('/'));
}

async function chooseStudioOption(page,id,value) {
  await page.locator('#'+id+'Trigger').click();
  await page.locator('#studioChoicePanel [data-value="'+value+'"]').click();
}

async function chooseLibraryOption(page, key, value) {
  await page.locator(`[data-library-choice="${key}"]`).click();
  await page.locator(`#libraryChoicePanel [data-value="${value}"]`).click();
}

module.exports = {origin, serveSite, openQuick, withPersonalSettings, navigatePersonal, navigateLibrary, openStudioPanel, cardAction, cardAngle, chooseStudioOption, chooseLibraryOption};
