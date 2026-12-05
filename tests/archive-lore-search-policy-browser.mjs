// Archive Lore — AGPL-3.0-only
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/lore-fork.css"><style>body{background:#eee;font:15px Arial;--SmartThemeBlurTintColor:#f8f9fb;--SmartThemeBodyColor:#303740;--SmartThemeBorderColor:#d5dbe3}</style><main></main><script type="module">
import {createLoreUI} from '/lore-ui.js';
import {createSearchPolicyStore} from '/lore-search-policy-store.js';
import {normalizeSettings} from '/lore-core.js';
window.context={key:'A/one',avatar:'A.png',characterName:'김홍진',chatName:'새로운 이야기'};window.settings=normalizeSettings({});window.metadata={};window.errors=[];window.archiveLoreFork=true;window.archiveLoreMemoryBooks={settings:()=>settings};settings.moduleSettings={archiveLorePalette:new URLSearchParams(location.search).get('palette')||'default'};
const store=createSearchPolicyStore({context:()=>context,settings:()=>settings,metadata:()=>metadata,busy:()=>false,
 saveMetadata:async policy=>metadata.searchPolicy=policy,saveCharacter:async(key,policy)=>settings.characterSearchPolicies={...settings.characterSearchPolicies,[key]:policy},invalidate(){}});
const api={settings:()=>settings,saveSettings:patch=>Object.assign(settings,patch),profiles:()=>[],context:()=>context,diagnostics:{preview:async()=>''},error:e=>errors.push(e.message),
 searchPolicy:{...store,preview:async()=>[{label:'추억 · 카페',content:'Min-su met them at a cafe. Hongjin kept the key.'}]}};
createLoreUI(api).mountSettings(document.querySelector('main'));
</script>`;
const server=http.createServer(async(req,res)=>{try{if(req.url.split('?')[0]==='/'){res.setHeader('content-type','text/html');res.end(html);return;}const target=path.resolve(root,'.'+req.url.split('?')[0]);if(!target.startsWith(root))throw Error('path');res.setHeader('content-type',target.endsWith('.css')?'text/css':'text/javascript');res.end(await fs.readFile(target));}catch{res.statusCode=404;res.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const extra=process.env.CHROMIUM_ARGS_MODULE?(await import(process.env.CHROMIUM_ARGS_MODULE)).default.args:[];
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox',...extra]});
try{
 for(const palette of ['default','rose','midnight']) for(const width of [320,390,1200]){
  const page=await browser.newPage({viewport:{width,height:844}});const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/?palette='+palette);
  await page.locator('[data-settings-tab="collection"]').click();await page.locator('[data-action="search-policy"]').click();
  const dialog=page.getByRole('dialog',{name:'이름·서사 메모'});
  assert.equal(await dialog.getAttribute('data-al-palette'),palette);
  assert(await dialog.locator('.al-brand .al-icon').count());
  assert(await dialog.evaluate(node=>node.getBoundingClientRect().height<700));
  if(process.env.POLICY_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.POLICY_SCREENSHOT_DIR,`archive-policy-empty-${palette}-${width}.png`)});
  await dialog.getByRole('button',{name:'대상 추가',exact:true}).click();
  await dialog.getByLabel('서사 메모',{exact:true}).fill('민수와는 크게 싸운 뒤 관계를 끊었으며 현재는 만나지 않는다. 현재 대화에 관련된 이야기가 나올 때만 과거를 참고한다.');
  await dialog.getByLabel('이름·별칭',{exact:true}).fill('민수, Min-su, Minsu');
  assert(await dialog.locator('[data-policy-aliases]').evaluate(node=>node.getBoundingClientRect().width>node.parentElement.getBoundingClientRect().width*.95));
  assert.equal(await dialog.locator('[data-policy-mention]').isChecked(),false);
  await dialog.getByRole('button',{name:'걸러질 문장 미리보기'}).click();
  assert(!(await dialog.locator('pre').innerText()).includes('Min-su met'));
  await dialog.locator('[data-policy-mention]').check();
  await dialog.getByRole('button',{name:'걸러질 문장 미리보기'}).click();await dialog.locator('pre:not([hidden])').waitFor();
  assert((await dialog.locator('pre').innerText()).includes('Min-su met'));assert(!(await dialog.locator('pre').innerText()).includes('Hongjin'));
  await page.evaluate(()=>context.messages=[{mes:'민수씨 얘기해 줘.',is_user:true}]);
  await dialog.getByRole('button',{name:'걸러질 문장 미리보기'}).click();
  assert(!(await dialog.locator('pre').innerText()).includes('Min-su met'));
  await page.evaluate(()=>context.messages=[{mes:'Min-su 얘기를 해 줘.',is_user:false},{mes:'병원에 가자.',is_user:true}]);
  await dialog.getByRole('button',{name:'걸러질 문장 미리보기'}).click();
  assert((await dialog.locator('pre').innerText()).includes('Min-su met'));
  assert.equal(await page.evaluate(()=>metadata.searchPolicy),undefined);
  await page.evaluate(()=>context.messages=[]);
  await dialog.getByRole('button',{name:'현재 범위 저장'}).click();await dialog.getByRole('status').filter({hasText:'저장했습니다'}).waitFor();
  assert.equal(await page.evaluate(()=>metadata.searchPolicy.subjects.length),1);
  assert(await dialog.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
  if(process.env.POLICY_SCREENSHOT_DIR){await dialog.locator('.al-scroll').evaluate(node=>node.scrollTop=0);await page.screenshot({path:path.join(process.env.POLICY_SCREENSHOT_DIR,'archive-policy-'+palette+'-'+width+'.png')});}
  await dialog.locator('[data-policy-scope]').selectOption('character');assert.equal(await dialog.getByLabel('서사 메모',{exact:true}).count(),0);
  await dialog.getByRole('button',{name:'대상 추가',exact:true}).click();await dialog.getByLabel('서사 메모',{exact:true}).fill('이 캐릭터의 공통 메모.');await dialog.getByLabel('이름·별칭',{exact:true}).fill('홍진, Hongjin');
  await dialog.getByRole('button',{name:'현재 범위 저장'}).click();await dialog.getByRole('status').filter({hasText:'저장했습니다'}).waitFor();
  await dialog.getByRole('button',{name:'닫기',exact:true}).click();await page.locator('[data-action="search-policy"]').click();
  assert((await page.getByRole('dialog').getByLabel('서사 메모',{exact:true}).inputValue()).startsWith('민수와는'));
  assert(await page.getByRole('dialog').locator('[data-policy-mention]').isChecked());
  // Many notes scroll inside the dialog while the shared action footer stays reachable.
  for(let i=0;i<8;i++)await page.getByRole('dialog').getByRole('button',{name:'대상 추가',exact:true}).click();
  assert(await page.getByRole('dialog').evaluate(node=>{
   const body=node.querySelector('.al-scroll'),footer=node.querySelector('footer').getBoundingClientRect();
   return body.scrollHeight>body.clientHeight && footer.bottom<=window.innerHeight && footer.top>=0 && node.scrollWidth<=node.clientWidth+1;
  }));
  assert.deepEqual(errors,[]);assert.deepEqual(await page.evaluate(()=>window.errors),[]);await page.close();
 }
 console.log('PASS real browser settings entry, mobile/desktop layout, grouped name/memo editing, preview and persistence');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
