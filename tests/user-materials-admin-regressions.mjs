import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {createServer} from '../admin/node_modules/vite/dist/node/index.js';
import vue from '../admin/node_modules/@vitejs/plugin-vue/dist/index.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),admin=path.join(root,'admin');
const html=`<html lang="zh"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="gva-base-load-dom"><div id="app"></div></div><script type="module">
import {createApp} from 'vue';import {createPinia} from 'pinia';import ElementPlus from 'element-plus';import 'element-plus/dist/index.css';
import Component from '/src/view/posewear/user-materials.vue';import {useUserStore} from '/src/pinia/modules/user.js';
const pinia=createPinia(),app=createApp(Component);app.use(pinia);useUserStore().setToken('admin-fixture-token');app.use(ElementPlus);app.mount('#app');
</script></body></html>`;
const server=await createServer({root:admin,configFile:false,resolve:{alias:{'@':path.join(admin,'src')}},
  optimizeDeps:{noDiscovery:true,include:['vue','pinia','element-plus','axios','mitt','vue-router','@vueuse/core','@vueuse/integrations/useCookies']},
  define:{'import.meta.env.VITE_BASE_API':JSON.stringify('/api/admin')},server:{host:'127.0.0.1',port:0},
  plugins:[vue(),{name:'private-materials-harness',configureServer(instance){instance.middlewares.use(async(req,res,next)=>{
    if(req.url!=='/private-materials-test')return next();res.setHeader('content-type','text/html');res.end(await instance.transformIndexHtml('/private-materials-test',html));
  });}}]});
await server.listen();
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
try{
  const image=await readFile(path.join(root,'tests/fixtures/mk1.png'));
  const row={id:'11111111-1111-4111-8111-111111111111',type:'costume',ownerId:'owner-fixture',username:'alice',revision:1,disabled:false,removedAt:null,
    payload:{id:'user_11111111-1111-4111-8111-111111111111',ti:'用户服装',cat:'外套',zh:'蓝色外套',en:'blue coat',t:'/private'}};
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],requests=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/api/admin/user-materials**',route=>{
    const request=route.request(),url=new URL(request.url());requests.push({path:url.pathname,query:url.search,token:request.headers()['x-token']});
    assert.equal(request.headers()['x-token'],'admin-fixture-token','Every admin image request carries JWT in a header');
    if(url.pathname.includes('/media/'))return route.fulfill({body:image,contentType:'image/png',headers:{'cache-control':'no-store'}});
    if(request.method()==='PUT'){const input=request.postDataJSON();assert.equal(input.revision,row.revision);row.revision++;row.disabled=input.disabled;return route.fulfill({json:{code:0,data:{revision:row.revision,disabled:row.disabled}}});}
    return route.fulfill({json:{code:0,data:{list:[{...row}],total:1,page:1,pageSize:20}}});
  });
  await page.goto(server.resolvedUrls.local[0]+'private-materials-test');
  await page.getByText('用户服装',{exact:true}).waitFor();await page.waitForFunction(()=>document.querySelector('.el-image img')?.src.startsWith('blob:'));
  await page.getByRole('button',{name:'资料',exact:true}).click();await page.getByRole('dialog').getByText('blue coat',{exact:true}).waitFor();await page.locator('.el-dialog__headerbtn').click();
  await page.getByRole('button',{name:'禁用',exact:true}).click();await page.locator('.el-message-box__btns .el-button--primary').click();await page.getByRole('button',{name:'解除禁用',exact:true}).waitFor();assert.equal(row.disabled,true);
  await page.getByRole('button',{name:'解除禁用',exact:true}).click();await page.locator('.el-message-box__btns .el-button--primary').click();await page.getByRole('button',{name:'禁用',exact:true}).waitFor();assert.equal(row.disabled,false);
  row.removedAt=new Date().toISOString();await page.getByRole('button',{name:'搜索',exact:true}).click();await page.locator('.el-table').getByText('已移除',{exact:true}).waitFor();
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'下载原图',exact:true}).click();assert.ok((await download).suggestedFilename().endsWith('.png'));
  for(const width of [1440,390]){await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
  assert.ok(requests.some(request=>request.path.endsWith('/media/o')));assert.ok(requests.every(request=>!request.query.includes('token')));assert.deepEqual(errors,[]);
  const output=path.join(root,'.local/user-materials-qa');await mkdir(output,{recursive:true});await page.screenshot({path:path.join(output,'admin-mobile.png'),fullPage:true});
  console.log('PASS admin material component: JWT image preview/download, details, disable/enable, retained removed rows and responsive table (mock API)');
}finally{await browser.close();await server.close();}
