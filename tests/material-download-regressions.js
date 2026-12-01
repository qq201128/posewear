const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite} = require('./fixtures/site');

const cdn = 'https://images.posewear.test';
const external = 'https://external.example/depth.png';
const image = fs.readFileSync(path.join(__dirname, 'fixtures/mk1.png'));
const pose = (type, source) => ({
  id:'download-test', no:'P001', zh:'站姿', en:'standing', cat:'站姿', line:'全身', lineEn:'full body',
  ...(type === 'depth' ? {pack:'gia-depth'} : {}),
  angles:['front', 'side'].map((view, i) => ({
    zh:i ? '侧面' : '正面', en:view + ' view', t:'icon-192.png', i:source(view),
  })),
});
const catalogs = {
  'poses.json':[pose('pose', view => 'p/i/' + view + '.webp')],
  'depths.json':{items:[pose('depth', view => cdn + '/d/img/' + view + '.png')]},
};

async function setup(browser) {
  const page = await browser.newPage({serviceWorkers:'block', reducedMotion:'reduce'});
  page.setDefaultTimeout(10000);
  await page.route('**/*', serveSite(catalogs));
  await page.route(origin + '/app.js', route => route.fulfill({
    contentType:'text/javascript',
    body:fs.readFileSync(path.join(__dirname, '../src/app.js'), 'utf8')
      .replace("const AH='';", 'const AH=' + JSON.stringify(cdn + '/') + ';'),
  }));
  await page.addInitScript(() => {
    localStorage.wbCfg = JSON.stringify({prov:'openai', key:'fixture-only', proxy:false});
    localStorage.wbMode = JSON.stringify('gen');
    localStorage.wbNeutral = 'false';
  });
  return page;
}

async function generate(page, poses) {
  return page.evaluate(async poses => {
    const result = await WB.quick({selection:{pose:poses}, lang:'en', n:1});
    return {
      got:result.got.length, cancelled:result.cancelled,
      errors:result.errs.map(error => ({message:WB.nice(error), cause:error.cause?.name})),
    };
  }, poses);
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const page = await setup(browser);
    const downloads = [], uploads = [], errors = [];
    let mode = 'ok';
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/\/([pd])\/(img|i)\//, route => {
      const request = route.request();
      if (request.resourceType() !== 'fetch') return route.fulfill({body:image, contentType:'image/png'});
      downloads.push(request.url());
      if (mode === 'hold') return;
      if (new URL(request.url()).origin !== origin || mode === 'network') return route.abort();
      if (mode === 'http') return route.fulfill({status:502, body:''});
      return route.fulfill({body:image, contentType:'image/png'});
    });
    await page.route(external, route => route.abort());
    await page.route('https://api.openai.com/**', async route => {
      const request = route.request();
      assert.equal(request.method(), 'POST');
      const form = await new Response(request.postDataBuffer(), {
        headers:{'content-type':request.headers()['content-type']},
      }).formData();
      const images = form.getAll('image[]');
      assert.ok(images.length && images.every(image => image.type === 'image/jpeg' && image.size > 0));
      uploads.push(images.length);
      return route.fulfill({json:{data:[{b64_json:image.toString('base64')}]}});
    });
    await page.goto(origin + '/#studio');
    await page.evaluate(async () => {
      await WB.show();
      await Promise.all(['pose', 'depth'].map(APP.load));
    });

    const sketch = {k:'p:download-test', ai:0}, depth = {k:'d:download-test', ai:0};
    assert.equal((await generate(page, [sketch])).got, 1);
    assert.equal((await generate(page, [{...depth, ai:1}])).got, 1);
    assert.equal((await generate(page, [sketch, depth])).got, 1);
    assert.deepEqual(uploads, [1, 1, 2]);
    assert.ok(downloads.includes(origin + '/d/img/side.png'), 'Use the selected depth angle');
    assert.ok(downloads.every(url => new URL(url).origin === origin), 'Read CDN references through the site');
    console.log('PASS sketch, selected depth angle and paired multipart generation without CDN CORS');

    const sources = await page.evaluate(([cdn, external]) => [
      APP.materialURL(cdn + '/d/img/front.png'), APP.materialURL(external),
      APP.materialURL(cdn + '.external.example/d/img/front.png'), APP.materialURL(cdn + '/unrelated.png'),
    ], [cdn, external]);
    assert.deepEqual(sources, ['/d/img/front.png', external, cdn + '.external.example/d/img/front.png', cdn + '/unrelated.png']);

    mode = 'network';
    const failure = await generate(page, [depth]);
    assert.equal(failure.got, 0);
    assert.match(failure.errors[0].message, /参考素材下载失败/);
    assert.doesNotMatch(failure.errors[0].message, /无法连接到服务商|API 设置/);
    assert.equal(failure.errors[0].cause, 'TypeError');
    mode = 'http';
    assert.match((await generate(page, [depth])).errors[0].message, /素材下载失败（502）/);

    mode = 'hold';
    const downloading = page.waitForRequest(request => request.resourceType() === 'fetch' && request.url() === origin + '/d/img/front.png');
    const cancelled = generate(page, [depth]);
    await downloading;
    await page.evaluate(() => WB.stop());
    assert.deepEqual(await cancelled, {got:0, cancelled:true, errors:[]});

    await page.evaluate(external => { APP.ITEMS['d:download-test'].angles[0].i = external; }, external);
    assert.match((await generate(page, [depth])).errors[0].message, /参考素材下载失败/);
    assert.deepEqual(uploads, [1, 1, 2], 'Never send a provider request after a reference download fails');
    assert.deepEqual(errors, []);
    console.log('PASS external hotlinks, network/HTTP errors and download cancellation never discard references or send a provider request');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
