const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {origin, serveSite} = require('./fixtures/site');

const preview = process.argv.includes('--preview');
const base = preview ? 'http://127.0.0.1:8787' : origin;
const output = path.resolve(__dirname, '../.local/history-qa');
const mockup = path.resolve(__dirname, '../design-mockups/ui-beautify-2026-11-27/images/10-history.png');
const labels = ['温柔针织毛衣·居家风','秋冬大衣·街拍风','碎花连衣裙·清新风','运动风·休闲套装','红色礼服·优雅风',
  '黑色针织·气质风','风衣外套·通勤风','白衬衫·知性风','海边度假·长裙','皮草外套·奢华风'];

async function seed(page) {
  const after = [...await fs.readFile(path.join(__dirname,'fixtures/mk1.png'))];
  const before = [...await fs.readFile(path.join(__dirname,'fixtures/person.png'))];
  return page.evaluate(async ({after,before,labels,preview}) => {
    const a = new Blob([new Uint8Array(after)],{type:'image/png'});
    const b = new Blob([new Uint8Array(before)],{type:'image/png'});
    let artwork;
    if (preview) {
      artwork = new Image(); artwork.src = '/__history_mockup.png'; await artwork.decode();
    }
    const now = Date.now();
    await WB.db.clear();
    for (let i=0;i<10;i++) {
      let image=a;
      if (artwork) {
        const canvas = document.createElement('canvas'); canvas.width=568; canvas.height=462;
        canvas.getContext('2d').drawImage(artwork,48+(i%5)*324, i<5?286:623,284,i<5?231:210,0,0,568,462);
        image=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      }
      await WB.db.put({t:now-(i<6?i*3600000:(10+i)*86400000), mode:i%2?'tryon':'gen',
        prov:i%2?'gemini':'openai', model:'history-test-model', label:labels[i], prompt:'Portrait reference '+i,
        after:image, before:i%2?b:null,
        ...(i===0?{inputs:{persons:[{blob:b,name:'Uploaded reference'}],garments:[],poses:[],exprs:[],extraRefs:[],lang:'zh'}}:{})});
    }
    await HIS.refresh();
    return 10*a.size+6*b.size;
  }, {after,before,labels,preview});
}

async function emptyGeometry(page,width,height,language) {
  await page.locator('#histEmpty').waitFor();
  assert.ok(await page.locator('.hist-heading').isVisible(),'Empty history retains the page heading');
  assert.ok(await page.locator('#histBar').isHidden(),'Empty history omits batch actions');
  const layout=await page.evaluate(()=>{
    const rect=selector=>document.querySelector(selector).getBoundingClientRect().toJSON();
    return {overflow:document.documentElement.scrollWidth>innerWidth,
      top:rect('#top'),art:rect('.hist-empty-art'),title:rect('#histEmptyT'),button:rect('#histEmpty > button'),
      panel:rect('#histEmpty'),section:rect('#histSec'),
      studioUnderline:getComputedStyle(document.querySelector('#top .tabs [data-tab=studio]'),'::after').content,
      nav:['.brand','.tabs','.shell-context','.search','.tools'].map(rect).filter(r=>r.width),
      empty:document.querySelector('#histEmpty').scrollWidth};
  });
  assert.equal(layout.overflow,false,`${width}px ${language}: empty page fits`);
  assert.ok(layout.empty<=width,`${width}px ${language}: empty copy fits`);
  assert.ok(Math.abs(layout.art.x+layout.art.width/2-width/2)<1,'Artwork is centered');
  assert.ok(layout.art.width<=48&&layout.title.height<=56,'Empty state uses a compact icon and text');
  assert.ok(layout.button.height<=44,'Empty action uses the standard control size');
  assert.ok(['none','normal'].includes(layout.studioUnderline),'History must not mark Studio as active');
  assert.ok(layout.art.y>=layout.top.bottom&&layout.button.bottom<=height,'Empty content fits viewport');
  if(width>=1280) layout.nav.forEach((r,i,all)=>{
    assert.ok(r.right<=width,`${width}px ${language}: empty header fits`);
    if(i) assert.ok(r.x>=all[i-1].right-1,`${width}px ${language}: empty header does not overlap`);
  });
  if(width===1672&&language==='zh') {
    assert.equal(layout.top.height,78);
    assert.ok(layout.section.width<=1280&&Math.abs(layout.section.x-(width-layout.section.width)/2)<1,'Empty page has a centered readable width');
    assert.ok(layout.panel.height<=360,'Empty card stays compact');
  }
}

async function emptyState(page,width,height) {
  for(const language of ['zh','en','ja','vi']) {
    await page.evaluate(value=>PWLocale.select(value),language);
    await emptyGeometry(page,width,height,language);
    assert.equal(await page.locator('#histEmpty p').textContent(),await page.evaluate(()=>PWLocale.t('快去工作台生成你的第一个作品吧')));
  }
  await page.evaluate(()=>PWLocale.select('zh'));
  if([1672,390].includes(width)) {
    await page.screenshot({path:path.join(output,`${preview?'preview-':''}empty-${width}.png`)});
    await page.evaluate(()=>document.querySelector('[data-theme-choice=dark]').click());
    await emptyGeometry(page,width,height,'zh');
    await page.screenshot({path:path.join(output,`${preview?'preview-':''}empty-dark-${width}.png`)});
    await page.evaluate(()=>document.querySelector('[data-theme-choice=light]').click());
    await page.locator('#histEmpty > button').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>APP.st.tab==='studio');
    assert.ok(await page.locator('#studio').isVisible(),'Empty action opens studio');
    await page.evaluate(()=>APP.setTab('history'));
    await page.locator('#histEmpty').waitFor();
  }
  if(width===1672&&!preview) {
    const failed=await page.evaluate(async()=>{
      const original=WB.db.tx;
      try {
        WB.db.tx=async()=>{throw new Error('History storage unavailable');};
        await HIS.refresh();
        return {empty:!document.querySelector('#histEmpty').hidden,
          state:document.body.classList.contains('history-empty'),message:document.querySelector('#histGrid').textContent};
      } finally {WB.db.tx=original;}
    });
    assert.equal(failed.empty,false,'Storage failure does not masquerade as empty history');
    assert.equal(failed.state,false,'Storage failure exits empty layout');
    assert.match(failed.message,/生成记录读取失败/);
    await page.locator('#histGrid button').click();
    await page.locator('#histEmpty').waitFor();
  }
}

async function geometry(page,width,language) {
  const layout=await page.evaluate(()=>{
    const rect=selector=>document.querySelector(selector).getBoundingClientRect().toJSON();
    const nav=['.brand','.tabs','.shell-context','.search','.tools'].map(selector=>rect(selector)).filter(r=>r.width);
    return {overflow:document.documentElement.scrollWidth>innerWidth,nav,top:rect('#top'),
      card:rect('.hist-card'),image:rect('.hph'),
      columns:getComputedStyle(document.querySelector('#histGrid')).gridTemplateColumns.split(' ').length,
      toolbar:[...document.querySelectorAll('#histFilter,.hist-search,.hist-actions')].map(el=>el.getBoundingClientRect().toJSON()),
      buttons:[...document.querySelectorAll('.hist-actions>button')].map(el=>({w:el.clientWidth,scroll:el.scrollWidth})),
      footers:[...document.querySelectorAll('.hist-card-bottom')].map(el=>({w:el.clientWidth,scroll:el.scrollWidth}))};
  });
  assert.equal(layout.overflow,false,`${width}px ${language}: page fits`);
  assert.equal(layout.columns,width>1279?5:width>900?4:width>600?3:2);
  layout.toolbar.forEach(r=>assert.ok(r.x>=0&&r.right<=width,`${width}px ${language}: toolbar fits`));
  layout.buttons.forEach(r=>assert.ok(r.scroll<=r.w,`${width}px ${language}: action text fits`));
  layout.footers.forEach(r=>assert.ok(r.scroll<=r.w+1,`${width}px ${language}: card footer fits`));
  if(width>=1280) layout.nav.forEach((r,i,all)=>{
    assert.ok(r.right<=width,`${width}px ${language}: header fits`);
    if(i) assert.ok(r.x>=all[i-1].right-1,`${width}px ${language}: header does not overlap`);
  });
  if(width===1672&&language==='zh') {
    assert.equal(layout.top.height,78);
    assert.equal(layout.card.x,36);
    assert.ok(Math.abs(layout.card.y-276-(await page.locator('#personalNav').boundingBox()).height)<=2,'First row follows the shared header and personal navigation');
    assert.ok(Math.abs(layout.card.width-307)<2);
    assert.ok(Math.abs(layout.image.width/layout.image.height-284/231)<.01);
  }
  for(const index of [0,1,4]) {
    for(const placement of ['image','footer']) {
      const menu=page.locator(`.hist-menu-${placement}`).nth(index);
      await menu.locator('summary').click();
      const box=await menu.locator('.hist-menu-panel').boundingBox();
      assert.ok(box.x>=0&&box.x+box.width<=width,`${width}px ${language}: menu fits`);
      await page.keyboard.press('Escape');
      assert.ok(await menu.locator('summary').evaluate(el=>el===document.activeElement),'Escape restores focus');
    }
  }
}

async function interactions(page,expectedBytes) {
  assert.equal(await page.locator('#histTotal').textContent(),'10');
  assert.equal(await page.locator('#histWeek').textContent(),'6');
  assert.equal(await page.locator('#histStorage').textContent(),`${Number((expectedBytes/1024).toFixed(1))} KB`);
  assert.equal(await page.locator('#personalLabel').textContent(),'我的');
  await page.locator('#histSelAll').check();
  assert.equal(await page.locator('.hsel:checked').count(),10);
  for(const [id,prefix,metadata] of [['histZip','yixu-history-',false],['histExp','posewear-export-',true]]) {
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#'+id).click()]);
    assert.ok(download.suggestedFilename().startsWith(prefix));
    const zip=await fs.readFile(await download.path());
    assert.equal(zip.readUInt32LE(0),0x04034b50);
    assert.equal(zip.includes(Buffer.from('metadata.json')),metadata);
    assert.equal(zip.includes(Buffer.from('Portrait reference 0')),metadata,'Metadata retains actual prompts');
    assert.equal(await page.locator('#'+id+' svg').count(),1,'Export keeps its icon');
  }
  await page.locator('#histSelAll').uncheck();
  await page.locator('.hsel').first().check();
  assert.equal(await page.locator('#histSelAll').evaluate(el=>el.indeterminate),true);
  await page.locator('#histFilter [data-hf=tryon]').click();
  assert.equal(await page.locator('.hist-card').count(),5);
  assert.equal(await page.locator('#histTotal').textContent(),'10','Global statistics ignore filters');
  await page.locator('#histSelAll').check();
  assert.equal(await page.locator('#histSelN b').textContent(),'6','Selection survives filtering');
  await page.locator('#histFilter [data-hf=gen]').click();
  assert.equal(await page.locator('.hist-card').count(),5);
  await page.locator('#histFilter [data-hf=all]').click();
  await page.locator('#histQ').fill('红色');
  await page.waitForFunction(()=>document.querySelectorAll('.hist-card').length===1);
  assert.equal(await page.locator('.hist-card h3').textContent(),labels[4]);
  await page.locator('#histQ').fill('no-matching-record');
  await page.locator('#histResetFilter').waitFor();
  await page.locator('#histResetFilter').click();
  assert.equal(await page.locator('.hist-card').count(),10);
  await page.locator('.hist-card [data-act=copy]').first().click();
  assert.match(await page.locator('#toast').textContent(),/已复制/);
  const [single]=await Promise.all([page.waitForEvent('download'),page.locator('.hist-card [data-act=dl]').first().click()]);
  assert.match(single.suggestedFilename(),/^posewear-gen-.*\.png$/);
  await page.locator('.hopen').first().click();
  await page.locator('#lb').waitFor();
  assert.equal(await page.locator('.hlb-cmp').count(),0);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('.hlb-cmp').count(),1);
  await page.keyboard.press('Escape');
  const menu=page.locator('.hist-menu-footer').first();
  await menu.locator('summary').click();
  await page.locator('#histSecT').click();
  assert.equal(await menu.evaluate(el=>el.open),false);
  await menu.locator('summary').click();
  await menu.locator('[data-act=del]').click();
  await page.waitForFunction(()=>document.querySelectorAll('.hist-card').length===9);
  await page.locator('#toast button').click();
  await page.waitForFunction(()=>document.querySelectorAll('.hist-card').length===10);
  await page.reload();
  await page.locator('.hist-card').first().waitFor();
  assert.equal(await page.locator('.hist-card').count(),10,'Records survive reload');
  await page.locator('#histClr').click();
  await page.locator('#histEmpty').waitFor();
  await emptyGeometry(page,1672,941,'zh');
  await page.locator('#toast button').click();
  await page.waitForFunction(()=>document.querySelectorAll('.hist-card').length===10);
  assert.ok(await page.locator('.hist-heading').isVisible(),'Undo restores list heading');
  await page.locator('.hist-menu-footer summary').first().click();
  await page.locator('.hist-menu-footer [data-act=regen]').first().click();
  await page.waitForFunction(()=>APP.st.tab==='studio');
  assert.equal(await page.locator('#wbPrompt').inputValue(),'Portrait reference 0');
  await page.evaluate(()=>APP.setTab('history'));
  assert.equal(await page.locator('.hist-card').count(),10);
  await page.evaluate(async()=>{PoseWearAccountStorage.switchOwner('history-qa');await HIS.refresh();});
  assert.ok(await page.locator('#histEmpty').isVisible(),'Account scopes remain isolated');
  await page.evaluate(async()=>{PoseWearAccountStorage.switchOwner('guest');await HIS.refresh();});
  assert.equal(await page.locator('.hist-card').count(),10);
}

async function layout(browser,width,height) {
  const context=await browser.newContext({viewport:{width,height},isMobile:width<=600,hasTouch:width<=600,reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    await context.addInitScript(()=>localStorage.setItem('theme','light'));
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    if(!preview) await page.route('**/*',serveSite());
    else await page.route('**/__history_mockup.png',route=>route.fulfill({path:mockup}));
    await page.goto(base+'/#history');
    await page.waitForFunction(()=>window.WB&&window.HIS);
    await emptyState(page,width,height);
    const bytes=await seed(page);
    if(width===1672&&!preview) await interactions(page,bytes);
    for(const language of ['zh','en','ja','vi']) {
      await page.evaluate(value=>PWLocale.select(value),language);
      await geometry(page,width,language);
      assert.equal(await page.locator('.hist-card h3').first().textContent(),labels[0],'Record labels are user data');
      assert.equal(await page.locator('.hist-menu-panel [data-act=open]').first().textContent(),await page.evaluate(()=>PWLocale.t('查看详情')));
    }
    await page.evaluate(()=>PWLocale.select('zh'));
    if([1672,390].includes(width)) {
      await page.evaluate(()=>{document.activeElement.blur();scrollTo(0,0);});
      await page.mouse.move(0,100);
      await page.screenshot({path:path.join(output,`${preview?'preview-':''}${width}.png`)});
      if(width===1672) {
        await page.evaluate(()=>document.querySelector('[data-theme-choice=dark]').click());
        await geometry(page,width,'zh');
        await page.evaluate(()=>{document.activeElement.blur();scrollTo(0,0);});
        await page.mouse.move(0,100);
        await page.screenshot({path:path.join(output,`${preview?'preview-':''}dark.png`)});
      }
    }
    assert.deepEqual(errors,[]);
    console.log(`PASS history ${width}px: four languages, layout, menus${width===1672?' and interactions':''}`);
  } finally {await context.close();}
}

(async()=>{
  await fs.mkdir(output,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    for(const [width,height] of [[1672,941],[1920,1080],[1440,900],[1280,800],[1024,768],[768,900],[390,844],[320,568]]) await layout(browser,width,height);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
