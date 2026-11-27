import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';

const origin=process.env.ADMIN_U || process.env.U;
const username=process.env.POSEWEAR_ADMIN_USERNAME,password=process.env.POSEWEAR_ADMIN_PASSWORD;
const redisCLI=process.env.POSEWEAR_TEST_REDIS_CLI,redisAddress=process.env.POSEWEAR_TEST_REDIS_ADDR;
assert.ok(origin&&username&&password&&redisCLI&&redisAddress,'Set isolated admin URL, credentials and test Redis CLI/address');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
const context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
const page=await context.newPage(),errors=[];
page.on('pageerror',error=>errors.push(error.message));
let captcha;
page.on('response',async response=>{if(response.url().endsWith('/base/captcha'))captcha=(await response.json()).data});
async function open(name){await page.getByRole('menuitem').filter({hasText:name}).first().click()}
async function editTitle(title){
  await page.getByRole('button',{name:'编辑',exact:true}).first().click();
  const dialog=page.getByRole('dialog');
  await dialog.getByRole('textbox').nth(1).fill(title);
  await dialog.getByRole('button',{name:'保存草稿'}).click();
  await dialog.waitFor({state:'hidden'});
}
try{
  await page.goto(origin+'/admin/');
  await page.getByPlaceholder('请输入用户名').fill(username);
  await page.getByPlaceholder('请输入密码').fill(password);
  await page.waitForFunction(()=>!!document.querySelector('input[placeholder="请输入验证码"]'));
  assert.ok(captcha?.captchaId,'Captcha must come from the real API');
  const split=redisAddress.lastIndexOf(':'),host=redisAddress.slice(0,split),port=redisAddress.slice(split+1);
  const redisEnv={...process.env};
  if(process.env.POSEWEAR_REDIS_PASSWORD)redisEnv.REDISCLI_AUTH=process.env.POSEWEAR_REDIS_PASSWORD;
  else delete redisEnv.REDISCLI_AUTH;
  const answer=execFileSync(redisCLI,['-h',host,'-p',port,'--raw','GET','pw:admin-captcha:'+captcha.captchaId],{encoding:'utf8',env:redisEnv}).trim();
  assert.match(answer,/^\d{6}$/);
  await page.getByPlaceholder('请输入验证码').fill(answer);
  await page.getByRole('button',{name:'登 录',exact:true}).click();
  await page.getByRole('button',{name:'添加素材'}).waitFor();
  const title=(await page.locator('.el-table__body-wrapper tbody tr').first().locator('td').nth(2).innerText()).trim();
  const marker='迁移验收 '+Date.now();
  await editTitle(marker);
  await page.getByText(marker,{exact:true}).waitFor();
  await page.reload();
  await page.getByText(marker,{exact:true}).waitFor();
  await editTitle(title);
  await open('网站用户');
  await page.getByRole('columnheader',{name:'用户名',exact:true}).waitFor();
  await open('发布与回滚');
  await page.getByRole('button',{name:'发布当前草稿'}).waitFor();
  await page.getByRole('button',{name:'发布当前草稿'}).click();
  await page.getByRole('button',{name:'确定',exact:true}).click();
  await page.waitForFunction(()=>[...document.querySelectorAll('.el-table__body-wrapper tbody tr')].some(row=>row.textContent.includes('pending')||row.textContent.includes('running')||row.textContent.includes('succeeded')));
  await page.waitForFunction(()=>document.querySelector('.el-table__body-wrapper tbody tr')?.textContent.includes('succeeded'),{},{timeout:90000});
  await page.reload();
  await page.getByRole('button',{name:'发布当前草稿'}).waitFor();
  for(const width of [390,768,1440]){
    await page.setViewportSize({width,height:1000});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Admin overflow at '+width);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS admin browser: real captcha/login, draft editing/persistence, members, publish worker, reload and responsive layout');
}finally{await browser.close()}
