const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

// One vector mark supplies the browser icon, installed app and social preview.
const mark = color => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="${color}"/><path d="m8 7 8 10 8-10M16 17v9" fill="none" stroke="white" stroke-width="4" stroke-linecap="square"/></svg>`;
const root = path.resolve(__dirname, '..');
const font = '"Segoe UI","Microsoft YaHei",sans-serif';

async function run() {
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH});
  try {
    const page = await browser.newPage({deviceScaleFactor: 1});
    for (const [file, color] of [['src/favicon.svg','#ff2442'],['src/logo-mono.svg','#20242d'],['docs/logo.svg','#ff2442']]) {
      fs.writeFileSync(path.join(root, file), mark(color));
    }
    for (const [size, padding, file] of [[512,.14,'icon-512.png'],[192,.14,'icon-192.png'],[512,.24,'icon-maskable-512.png'],[180,.16,'apple-touch-icon.png']]) {
      await page.setViewportSize({width: size, height: size});
      await page.setContent(`<body style="margin:0;background:#fff;display:grid;place-items:center;width:${size}px;height:${size}px"><div style="width:${size*(1-padding*2)}px">${mark('#ff2442')}</div></body>`);
      await page.screenshot({path: path.join(root, 'src', file)});
    }
    await page.setViewportSize({width: 1200, height: 630});
    await page.setContent(`<body style="margin:0;font-family:${font};color:#20242d"><main style="box-sizing:border-box;width:1200px;height:630px;padding:72px 84px;background:#f5f6f8;display:flex;flex-direction:column;justify-content:space-between"><div style="display:flex;align-items:center;gap:20px"><div style="width:56px">${mark('#ff2442')}</div><strong style="font-size:32px">衣序 <span style="font-size:20px;letter-spacing:4px;color:#757e8d">YIXU</span></strong></div><div><h1 style="font-size:72px;letter-spacing:-3px;line-height:1.2;margin:0 0 22px">找到参考，开始创作。</h1><p style="font-size:28px;color:#596170;margin:0">视觉参考图库 / 参考画板 / AI 创作工作台</p></div><div style="border-top:1px solid #dce1e8;padding-top:24px;font-size:20px;color:#757e8d">姿势 · 人物 · 服饰 · 环境与物件</div></main></body>`);
    await page.screenshot({path: path.join(root, 'src/og.png')});
    fs.copyFileSync(path.join(root, 'src/og.png'), path.join(root, 'docs/social-preview.png'));
    console.log('Generated YIXU SVG marks, app icons and social preview.');
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
