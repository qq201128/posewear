const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
  const root = path.resolve(__dirname,'..'), admin = path.join(root,'admin');
  const {createServer} = await import(pathToFileURL(path.join(admin,'node_modules/vite/dist/node/index.js')));
  const {default:vue} = await import(pathToFileURL(path.join(admin,'node_modules/@vitejs/plugin-vue/dist/index.mjs')));
  const virtual = {
    name:'free-generation-component-test',
    resolveId(id) {if (['virtual:free-entry','/virtual-free-api'].includes(id)) return '\0'+id;},
    load(id) {
      if (id==='\0virtual:free-entry') return `import {createApp} from 'vue'; import ElementPlus from 'element-plus'; import 'element-plus/dist/index.css'; import Page from '/src/view/posewear/free-generation.vue'; createApp(Page).use(ElementPlus).mount('#app');`;
      if (id==='\0/virtual-free-api') return `export async function api(url,method='get',data){const response=await fetch('/api/admin'+url,{method:method.toUpperCase(),headers:{'content-type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});const reply=await response.json();if(!response.ok||reply.code!==0)throw Error(reply.msg);return reply.data;}`;
    },
    configureServer(server) {server.middlewares.use(async (req,res,next) => {
      if (req.url!=='/') return next();
      res.setHeader('content-type','text/html');res.end(await server.transformIndexHtml('/',`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:14px sans-serif;margin:24px;color:#303133}.gva-table-box{padding:20px;background:white}*{box-sizing:border-box}</style></head><body><div id="app"></div><script type="module" src="/@id/virtual:free-entry"></script></body></html>`));
    });},
  };
  const server = await createServer({root:admin,configFile:false,plugins:[virtual,vue()],cacheDir:path.join(root,'.local/free-generation-admin-vite'),
    resolve:{alias:[{find:'@/api/posewear',replacement:'/virtual-free-api'},{find:'@',replacement:path.join(admin,'src')}]},
    optimizeDeps:{entries:[],noDiscovery:true,include:['vue','element-plus']},server:{host:'127.0.0.1',port:0},logLevel:'error'});
  await server.listen();
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:1000}}), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    let settings={enabled:false,baseUrl:'',model:'',protocol:'edits',imageField:'image[]',dailyLimit:0,hasKey:false,revision:0};
    const writes=[];
    await page.route('**/api/admin/free-generation/settings',route=>{
      if(route.request().method()==='GET')return route.fulfill({json:{code:0,data:settings}});
      const input=route.request().postDataJSON();writes.push(input);
      if(input.revision!==settings.revision)return route.fulfill({status:409,json:{code:409,msg:'免费生图配置已更新，请重新加载'}});
      settings={...input,hasKey:!!input.key||settings.hasKey,revision:settings.revision+1};delete settings.key;
      return route.fulfill({json:{code:0,data:settings}});
    });
    await page.goto('http://127.0.0.1:'+server.httpServer.address().port);
    await page.getByRole('heading',{name:'每日免费生图'}).waitFor();
    await page.locator('.el-switch').click();
    await page.getByRole('button',{name:'保存配置'}).click();
    await page.getByRole('alert').filter({hasText:'启用前请填写'}).waitFor(); assert.equal(writes.length,0);
    await page.getByPlaceholder('https://api.example.com/v1').fill('https://relay.example/v1');
    await page.getByPlaceholder('请输入 API Key').fill('fixture-only-admin-key');
    await page.getByPlaceholder('gpt-image-1').fill('gpt-image-1');
    await page.getByRole('spinbutton').fill('3');
    await page.getByRole('button',{name:'保存配置'}).click();
    await page.getByPlaceholder('已配置，留空保留原密钥').waitFor();
    assert.equal(writes[0].key,'fixture-only-admin-key');
    assert.equal(await page.getByPlaceholder('已配置，留空保留原密钥').inputValue(),'');
    await page.getByRole('button',{name:'保存配置'}).click();
    await page.waitForFunction(() => document.querySelector('.el-input-number input').value==='3');
    await page.getByRole('button',{name:'重新加载'}).click();
    await page.getByPlaceholder('已配置，留空保留原密钥').waitFor();
    assert.equal(writes[1].key,'');assert.equal(settings.hasKey,true);
    settings.revision++;
    await page.getByRole('button',{name:'保存配置'}).click();
    await page.getByRole('alert').filter({hasText:'免费生图配置已更新'}).waitFor();
    await page.getByRole('button',{name:'重新加载'}).click();
    await page.getByPlaceholder('已配置，留空保留原密钥').waitFor();
    for(const width of [390,768,1440]) {
      await page.setViewportSize({width,height:1000});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'admin overflow '+width);
    }
    fs.mkdirSync(path.join(root,'.local/free-generation-qa'),{recursive:true});
    await page.screenshot({path:path.join(root,'.local/free-generation-qa/admin.png'),fullPage:true});
    assert.deepEqual(errors,[]);
    console.log('PASS real admin component: required fields, encrypted-key status, blank-key preservation, reload, revision conflict and responsive layout (fixture API)');
  } finally {await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
