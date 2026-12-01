const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite} = require('./fixtures/site');

const fixture = name => fs.readFileSync(path.join(__dirname, 'fixtures', name));
const output = path.resolve(__dirname, '../.local/studio-result-qa');
const preview = process.argv.includes('--preview');
const base = preview ? 'http://127.0.0.1:8787' : origin;
const image = {t:'icon-192.png', m:'icon-192.png', i:'icon-192.png', o:'icon-192.png'};
const catalogs = {'poses.json':[], 'costumes.json':[{...image, id:'outfit', ti:'白色背心', zh:'白色背心', en:'White top', cat:'春季'}]};

async function seedResult(page, {before = true, count = 1} = {}) {
  await page.evaluate(async ({original, result, before}) => {
    const blob = bytes => new Blob([new Uint8Array(bytes)], {type:'image/png'});
    const record = {
      t:Date.now(), mode:'tryon', prov:'openai', model:'gpt-image-1', prompt:'Keep the reference pose and outfit.',
      before:before ? blob(original) : null, after:blob(result),
      inputs:{persons:[], garments:[{name:'白色背心', blob:blob(result)}], poses:[], exprs:[], extraRefs:[]},
    };
    await WB.db.put(record);
    await WB.db.refreshHist();
    document.querySelector('#wbHist [data-t]').click();
  }, {original:[...fixture('person.png')], result:[...fixture('mk1.png')], before});
  await page.locator('#studio[data-result=true]').waitFor();
  await page.evaluate(({count, original}) => {
    const record = WB._W.results[0];
    if (count > 1) WB._W.results.push({...record, t:record.t + 1, after:new Blob([new Uint8Array(original)], {type:'image/png'})});
    document.querySelector('#wbCmpT').click();
    document.querySelector('#wbCmpT').click();
  }, {count, original:[...fixture('person.png')]});
  await page.locator('#wbAfter').evaluate(image => image.decode());
}

async function layout(browser, width, height) {
  const context = await browser.newContext({viewport:{width,height}, serviceWorkers:'block', reducedMotion:'reduce'});
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    if (!preview) await page.route('**/*', serveSite(catalogs));
    await page.goto(base + '/#studio');
    await page.waitForFunction(() => window.WB && window.APP);
    await seedResult(page);
    if (width <= 1023) {
      await page.locator('#mobilePhoneCount').filter({hasText:'1/1'}).waitFor();
      assert.equal(await page.locator('#mobilePhoneThumbnails button').count(),1,'Single mobile results have a filmstrip');
      await page.locator('#mobilePreviewMode').selectOption('board');
      await page.locator('#wbResultStrip').waitFor();
    }
    assert.ok(await page.locator('#studioEditor').isHidden(), 'Completed results use the full panel');
    assert.ok(await page.locator('.studio-head').isHidden());
    assert.ok(await page.locator('#wbResultStrip').isVisible(), 'A single result still has a filmstrip');
    assert.equal(await page.locator('#wbRes [data-ri]').count(), 1);
    assert.equal(await page.locator('#wbResultCount').textContent(), '1');
    assert.equal(await page.locator('#wbResultStrip .result-group:visible').count(), 3, 'Results, original and references have explicit groups');
    assert.ok(await page.locator('#wbResultAdd').filter({hasText:'继续编辑'}).isVisible());
    assert.ok(await page.locator('#wbCmp').evaluate(node => node.classList.contains('solo')), 'Results open as a complete image');
    assert.ok(await page.locator('#wbZip').isVisible(), 'Single results can also be packed');
    const [panel, header, stage, strip, action] = await Promise.all(
      ['#studioPreview','.canvas-head','#wbStage','#wbResultStrip','#wbDl'].map(selector => page.locator(selector).boundingBox())
    );
    assert.ok(action.y >= header.y && action.y + action.height <= header.y + header.height + 1);
    assert.ok(stage.y >= header.y + header.height - 1 && stage.y + stage.height <= strip.y + 1);
    assert.ok(strip.y + strip.height <= panel.y + panel.height + 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No page overflow');
    if (width >= 1024) assert.ok(panel.y + panel.height <= height + 1, 'Desktop panel fits the viewport');
    if (width === 1672) {
      assert.equal(Math.round(panel.width), 1424, 'Result workspace is bounded');
      assert.ok(Math.abs(panel.x - (width - panel.width) / 2) <= 1, 'Result workspace is centered');
      assert.equal(Math.round(header.height), 76, 'Actions use a compact header');
      assert.equal(Math.round(strip.height), 116);
      assert.equal(await page.locator('#adultSw').isVisible(),false);
      for (const selector of ['#languageMenu','#themeMenu']) assert.ok(await page.locator(selector).isVisible());
    }
    const fit = await page.locator('#wbAfter').evaluate(image => getComputedStyle(image).objectFit);
    assert.equal(fit, 'contain', 'Generated pictures must not be cropped');
    await page.locator('#wbSentD summary').click();
    assert.ok(await page.locator('#wbSentD pre').filter({hasText:'Keep the reference pose'}).isVisible(), 'Prompt is available without hovering');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#wbSentD').getAttribute('open'), null);
    assert.ok(await page.locator('#wbSentD summary').evaluate(node => node === document.activeElement));
    await page.locator('#wbCmpT').click();
    await page.locator('#wbRange').focus();
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.locator('#wbRange').inputValue(), '49');
    const comparison = await page.locator('#wbCmp').evaluate(node => {
      const image = node.querySelector('#wbAfter');
      return {width:node.clientWidth, height:node.clientHeight, ratio:image.naturalWidth/image.naturalHeight};
    });
    assert.ok(Math.abs(comparison.width/comparison.height - comparison.ratio) < .02, 'Comparison divider stays inside the image');
    const download = page.waitForEvent('download');
    await page.locator('#wbDl').click();
    assert.match((await download).suggestedFilename(), /posewear-tryon-.*\.png$/);
    const zip = page.waitForEvent('download');
    await page.locator('#wbZip').click();
    assert.match((await zip).suggestedFilename(), /yixu-tryon-.*\.zip$/);
    await page.locator('#wbResultOriginal button').click();
    assert.equal(await page.locator('#wbAfter').getAttribute('alt'), '原始照片');
    assert.ok(await page.locator('#wbDl').isDisabled(), 'Reference inspection cannot download the wrong image');
    await page.locator('#wbRes button').click();
    assert.ok(await page.locator('#wbDl').isEnabled());
    await page.locator('#wbResultMaterials button').click();
    assert.ok(await page.locator('#wbUse').isDisabled());
    await page.locator('#wbCmpT').click();
    assert.equal(await page.locator('#wbCmpT').getAttribute('aria-pressed'), 'true');
    await page.locator('#wbCmpT').click();
    await page.locator('#toast').evaluate(node => { node.hidden = true; });
    await page.screenshot({path:path.join(output, `${width}-light.png`), fullPage:true});
    for (const lang of ['en','ja','vi','zh']) {
      await page.evaluate(lang => PWLocale.select(lang), lang);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), lang + ' fits the viewport');
      const buttons = await page.locator('#wbOutAct button:visible, #wbResultTools button:visible, #wbSentD summary:visible').evaluateAll(nodes => nodes.map(node => ({
        id:node.id, width:node.clientWidth, scroll:node.scrollWidth,
      })));
      assert.ok(buttons.every(button => button.scroll <= button.width + 1), lang + ' actions do not overflow: ' + JSON.stringify(buttons));
    }
    await page.emulateMedia({colorScheme:'dark'});
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    await page.screenshot({path:path.join(output, `${width}-dark.png`), fullPage:true});
    await page.locator('#wbResultAdd').click();
    assert.ok(await page.locator('#studioEditor').isVisible());
    assert.equal(await page.locator('#wbPrompt').evaluate(node => node === document.activeElement), true);
    assert.equal(await page.evaluate(() => WB._W.results.length), 1, 'Returning to edit retains the result');
    await seedResult(page, {before:false, count:2});
    assert.ok(await page.locator('#wbCmpT').isHidden(), 'Text-only results have no original comparison');
    assert.equal(await page.locator('#wbResultOriginal button').count(), 0);
    assert.equal(await page.locator('#wbResultStrip .result-group:visible').count(), 2, 'The empty original group is hidden');
    await page.locator('#wbRes [data-ri="1"]').click();
    assert.equal(await page.locator('#wbRes [data-ri="1"]').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}×${height} result layout, four languages, dark theme, downloads, references and edit return`);
  } finally { await context.close(); }
}

async function generation(browser) {
  const context = await browser.newContext({viewport:{width:1672,height:941}, serviceWorkers:'block', reducedMotion:'reduce'});
  try {
    await context.route('**/*', serveSite(catalogs));
    let requests = 0;
    let fail = false;
    await context.route('https://api.openai.com/**', route => {
      requests++;
      return fail ? route.fulfill({status:503,json:{error:{message:'Result test failure'}}})
        : route.fulfill({json:{data:[{b64_json:fixture('mk2.png').toString('base64')}]}});
    });
    await context.addInitScript(() => {
      localStorage.wbCfg = JSON.stringify({prov:'openai', key:'test-only', proxy:false});
    });
    const page = await context.newPage();
    await page.goto(origin + '/#studio');
    await page.waitForFunction(() => window.WB && window.APP);
    await page.locator('#wbPrompt').fill('A white top on a studio mannequin.');
    await page.locator('#wbGo').click();
    await page.waitForFunction(() => !WB.busy() && WB._W.results.length === 1);
    assert.ok(await page.locator('#studio[data-result=true]').isVisible());
    assert.ok(await page.locator('#wbResultStatus').filter({hasText:'生成已完成'}).isVisible());
    fail = true;
    await page.locator('#wbAgain').click();
    await page.locator('#wbErr').filter({hasText:'Result test failure'}).waitFor();
    await page.waitForFunction(() => !WB.busy());
    assert.equal(await page.locator('#wbResultStatus').textContent(), '生成失败');
    assert.equal(requests, 2);
    fail = false;
    await page.locator('#wbRetry').click();
    await page.waitForFunction(() => !WB.busy() && document.querySelector('#wbErr').hidden);
    assert.equal(requests, 3);
    await page.locator('#wbUse').click();
    await page.locator('#studio[data-result=false]').waitFor();
    assert.equal(await page.evaluate(() => WB._W.persons.length), 1);
    assert.equal(await page.locator('#wbPrompt').inputValue(), 'A white top on a studio mannequin.');
    console.log('PASS mock generation → results → explicit failure → retry → use as original');
  } finally { await context.close(); }
}

(async () => {
  fs.mkdirSync(output, {recursive:true});
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    for (const [width,height] of [[1920,1080],[1672,941],[1440,900],[1280,800],[1024,768],[768,900],[390,844],[320,568]]) {
      await layout(browser, width, height);
    }
    if (!preview) await generation(browser);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
