const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite} = require('./fixtures/site');

const image = fs.readFileSync(path.join(__dirname, 'fixtures/mk1.png'));
const media = {t:'icon-192.png', m:'icon-192.png', i:'icon-192.png', o:'icon-192.png'};
const pose = {
  id:'full_single_P032', no:'P032', zh:'跪立·双手抱头', en:'kneeling upright, hands behind head',
  cat:'跪姿', line:'全身·标准', lineEn:'full body, solo',
  angles:[{...media, zh:'正面', en:'front view'}],
};
const catalogs = {
  'poses.json':[pose], 'depths.json':{items:[{...pose, pack:'gia-depth'}]},
  'costumes.json':[{...media, id:'dress', ti:'蓝色连衣裙', zh:'蓝色连衣裙', en:'blue dress outfit', cat:'春季'}],
};

function checkPose(prompt, language) {
  if (language === 'en') {
    assert.match(prompt, /image 1 shows the person/);
    assert.match(prompt, /image 2 shows the outfit/);
    assert.match(prompt, /image 3 \(depth map\): kneeling upright, hands behind head/);
    assert.match(prompt, /pose references are the authority for body posture and camera angle/);
    assert.match(prompt, /Do not copy poses from the person or outfit images/);
  } else {
    assert.match(prompt, /第 1 张是人物照片/);
    assert.match(prompt, /第 2 张是放在隐形人台上的服装/);
    assert.match(prompt, /第 3 张（深度图）：跪立·双手抱头/);
    assert.match(prompt, /以姿势参考图作为身体动作与机位的依据/);
    assert.match(prompt, /不要沿用人物照片或服装图中的动作/);
  }
  assert.doesNotMatch(prompt, /natural, relaxed|姿势自然放松|Pose: keep the original pose|姿势：保持原照片的姿势/);
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const page = await browser.newPage({serviceWorkers:'block', reducedMotion:'reduce'});
    const sent = [], errors = [];
    await page.route('**/*', serveSite(catalogs));
    await require('./fixtures/member-uploads').memberUploads(page);
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.wbCfg = JSON.stringify({prov:'openai', key:'fixture-only', proxy:false});
      localStorage.wbMode = JSON.stringify('tryon');
    });
    await page.route('https://api.openai.com/**', async route => {
      const request = route.request();
      const form = await new Response(request.postDataBuffer(), {
        headers:{'content-type':request.headers()['content-type']},
      }).formData();
      const images = form.getAll('image[]');
      assert.ok(images.every(image => image.type === 'image/jpeg' && image.size > 0));
      sent.push({prompt:form.get('prompt'), images:images.length});
      return route.fulfill({json:{data:[{b64_json:image.toString('base64')}]}});
    });
    await page.goto(origin + '/#studio');
    await page.evaluate(async () => {
      await WB.show();
      await Promise.all(['pose', 'depth', 'costume'].map(APP.load));
      WB.setSel({garment:[APP.DATA.costume[0]], pose:[{k:'d:full_single_P032', ai:0}]});
    });
    await page.setInputFiles('#wbFile', {name:'person.png',mimeType:'image/png',buffer:fs.readFileSync(path.join(__dirname,'fixtures/person.png'))});
    await page.waitForFunction(() => WB._W.persons.length === 1);

    for (const language of ['en', 'zh']) {
      for (const neutral of [false, true]) {
        const result = await page.evaluate(async ({language, neutral}) => {
          WB._W.pl = language; WB._W.dirty = false;
          document.querySelector('#wbNeutral').checked = neutral;
          const outcome = await WB.quick({n:1});
          return {got:outcome.got.length, errors:outcome.errs.map(error => WB.nice(error))};
        }, {language, neutral});
        assert.deepEqual(result, {got:1, errors:[]});
        const {prompt, images} = sent.at(-1);
        assert.equal(images, 3, 'Send person, outfit and selected pose together');
        checkPose(prompt, language);
        assert.equal(/Professional e-commerce|服装电商/.test(prompt), neutral);
        console.log('PASS ' + language + ' kneeling depth reference, three uploads and pose priority; neutral=' + neutral);
      }
    }

    const original = 'Use my exact custom wording and kneeling composition.';
    await page.evaluate(async prompt => {
      document.querySelector('#wbNeutral').checked = false;
      const result = await WB.quick({prompt, n:1});
      if (result.errs.length) throw result.errs[0];
    }, original);
    assert.equal(sent.at(-1).prompt, original, 'Do not override manually supplied prompts');
    const noPose = await page.evaluate(() => WB.selectionPrompt({garment:[APP.DATA.costume[0]]}, 'en'));
    assert.doesNotMatch(noPose, /pose references are the authority|kneeling/);
    assert.deepEqual(errors, []);
    console.log('PASS custom prompt preservation and selections without pose references');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
