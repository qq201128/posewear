import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {createServer} from '../admin/node_modules/vite/dist/node/index.js';
import vue from '../admin/node_modules/@vitejs/plugin-vue/dist/index.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),admin=path.join(root,'admin');
const html=`<html lang="zh"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:16px;box-sizing:border-box"><div id="gva-base-load-dom"><div id="app"></div></div><script type="module">
import {createApp} from 'vue';import {createPinia} from 'pinia';import ElementPlus from 'element-plus';import 'element-plus/dist/index.css';
import Component from '/src/view/posewear/members.vue';import {useUserStore} from '/src/pinia/modules/user.js';
const pinia=createPinia(),app=createApp(Component);app.use(pinia);useUserStore().setToken('admin-members-fixture');app.use(ElementPlus);app.mount('#app');
</script></body></html>`;
const server=await createServer({root:admin,configFile:false,resolve:{alias:{'@':path.join(admin,'src')}},
  optimizeDeps:{noDiscovery:true,include:['vue','pinia','element-plus','axios','mitt','vue-router','@vueuse/core','@vueuse/integrations/useCookies']},
  define:{'import.meta.env.VITE_BASE_API':JSON.stringify('/api/admin')},server:{host:'127.0.0.1',port:0},
  plugins:[vue(),{name:'members-test-harness',configureServer(instance){instance.middlewares.use(async(req,res,next)=>{
    if(req.url!=='/members-test')return next();res.setHeader('content-type','text/html');res.end(await instance.transformIndexHtml('/members-test',html));
  });}}]});
await server.listen();
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
try{
  const members=Array.from({length:237},(_,index)=>({id:'member-'+(index+1),username:'ld_'+String(index+1).padStart(26,'0'),name:'用户 '+(index+1),enabled:true,createdAt:'2026-12-02T04:00:00Z',registrationIP:'192.0.2.'+(index%200+1),lastLoginAt:'2026-12-02T05:30:00Z',lastLoginIP:'2001:db8::'+(index+1),loginCount:23,linuxdoBound:true,linuxdoId:String(index+500),linuxdoUsername:'remote_'+(index+1),hasPassword:false,adultStatus:index===0?'pending':'approved',adultReviewNote:''}));
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],requests=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/api/admin/members**',route=>{
    const request=route.request(),url=new URL(request.url()),params=Object.fromEntries(url.searchParams);requests.push({path:url.pathname,...params});
    assert.equal(request.headers()['x-token'],'admin-members-fixture');
    if(url.pathname.endsWith('/logins')){
      const all=Array.from({length:23},(_,index)=>({id:index+1,ip:'2001:db8::1',method:index%2?'password':'linuxdo',userAgent:'Test Browser / Windows',createdAt:'2026-12-02T05:30:00Z'}));
      const page=Number(params.page||1);return route.fulfill({json:{code:0,data:{list:all.slice((page-1)*20,page*20),total:23}}});
    }
    if(request.method()==='PUT'){const row=members.find(row=>url.pathname.endsWith('/'+row.id));const body=request.postDataJSON();if(body.enabled!==undefined)row.enabled=body.enabled;if(body.adultAccess){row.adultStatus=body.adultAccess;row.adultReviewNote=body.reviewNote;}return route.fulfill({json:{code:0,data:{}}});}
    const filtered=members.filter(row=>(!params.q||[row.id,row.name,row.username,row.linuxdoUsername].some(value=>value.includes(params.q)))&&(!params.ip||row.lastLoginIP===params.ip||row.registrationIP===params.ip));
    const page=Number(params.page||1),size=Number(params.pageSize||20);
    return route.fulfill({json:{code:0,data:{list:filtered.slice((page-1)*size,page*size),total:filtered.length}}});
  });
  await page.goto(server.resolvedUrls.local[0]+'members-test');
  const table=page.locator('.members-page > .el-table');await table.getByText('用户 1',{exact:true}).waitFor();
  assert.equal(await page.locator('.members-page > .el-table').count(),1,'One member table replaces duplicated lists');
  assert.equal(await table.locator('.el-table__body-wrapper tbody tr').count(),20,'Hundreds of members remain paginated');
  assert.ok((await table.innerText()).includes('2026-12-02 12:00:00'),'Creation time uses readable Beijing time');
  await page.locator('.members-page > .el-pagination .btn-next').click();await table.getByText('用户 21',{exact:true}).waitFor();
  await page.getByRole('textbox',{name:'搜索用户',exact:true}).fill('remote_1');await page.getByRole('button',{name:'搜索',exact:true}).click();
  await table.getByText('用户 1',{exact:true}).waitFor();assert.equal(requests.filter(row=>row.q==='remote_1').at(-1).page,'1','Searching resets pagination');
  await page.getByRole('button',{name:'更多筛选',exact:true}).click();await page.getByPlaceholder('IPv4 或 IPv6，包含历史登录').fill('2001:db8::1');await page.getByRole('button',{name:'搜索',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.list-note')?.textContent.includes('共 1 位'));
  await table.getByRole('button',{name:'详情',exact:true}).click();await page.getByRole('tab',{name:'登录记录',exact:true}).click();
  const drawer=page.locator('.el-drawer');await drawer.getByText('Test Browser / Windows').first().waitFor();
  await drawer.locator('.el-pagination .btn-next').click();await page.waitForFunction(()=>document.querySelectorAll('.el-drawer .el-table__body-wrapper tbody tr').length===3);
  assert.equal(requests.filter(row=>row.path.endsWith('/logins')).at(-1).page,'2');await page.locator('.el-drawer__close-btn').click();
  await table.getByRole('button',{name:'批准',exact:true}).click();await page.locator('.el-message-box__input input').fill('成年人确认已核验');await page.locator('.el-message-box__btns .el-button--primary').click();await table.getByText('已批准',{exact:true}).waitFor();assert.equal(members[0].adultReviewNote,'成年人确认已核验');
  await table.getByRole('button',{name:'更多',exact:true}).click();await page.getByRole('menuitem',{name:'冻结账号',exact:true}).click();await page.locator('.el-message-box__btns .el-button--primary').click();await table.getByText('已冻结',{exact:true}).waitFor();
  await page.locator('.el-message-box').waitFor({state:'hidden'});
  await page.getByRole('button',{name:'重置',exact:true}).click();await table.getByText('用户 20',{exact:true}).waitFor();
  const output=path.join(root,'.local/members-admin-qa');await mkdir(output,{recursive:true});
  for(const width of [1440,390]){await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:path.join(output,width+'.png'),fullPage:true});}
  assert.deepEqual(errors,[]);console.log('PASS members admin: single paginated list, identity/IP search, readable times, history pagination, approvals, freeze and responsive layout with 237 fixture members');
}finally{await browser.close();await server.close();}
