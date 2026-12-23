// Production manager/table/target controls with local mock storage; no AI calls.
import http from 'node:http';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const source=await fs.readFile(root+'sidePromptsPopup.js','utf8');
const fn=name=>{const m=source.match(new RegExp(`((?:async )?function ${name}\\([^\\n]*\\) \\{[\\s\\S]*?^})`,'m'));assert(m,name);return m[1];};
const built=await build({stdin:{contents:`export * from './sidePromptsManager.js'; export * from './templatesSidePrompts.js';`,resolveDir:root},bundle:true,write:false,format:'esm',plugins:[{name:'host',setup(b){
 b.onResolve({filter:/^\.\.\//},a=>({path:a.path,namespace:'host'}));
 b.onLoad({filter:/.*/,namespace:'host'},()=>({contents:`export const Handlebars=window.Handlebars,getRequestHeaders=()=>({}),translate=(s,k)=>window.locale[k]||s,t=(s,...v)=>s.reduce((a,p,i)=>a+p+(v[i]??''),''),substituteParamsExtended=s=>s;
 export const sha256=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');`}));
}}]});
const harness=`
import * as manager from '/manager.js';
import {sideRecordChatTarget} from '/lore-side-presets.js';
import {sideWriteModeControl} from '/lore-side-write-mode.js';
window.locale=await (await fetch('/locales/ko-kr.json')).json();
const fixtures=await (await fetch('/tests/fixtures/archive-side-legacy.json')).json();
const legacy=fixtures.filter(t=>t.key.startsWith('archive-lore-imported-')&&t.settings.archiveLorePlainRecord);
window.disk={version:2,prompts:Object.fromEntries(legacy.map(t=>[t.key,t])),sets:{selected:{key:'selected',name:'Existing set',items:legacy.map((t,i)=>({id:String(i),promptKey:t.key,label:'',runtimeMacros:{}}))}}};
window.posts=0;const originalFetch=window.fetch;
window.fetch=async(url,o)=>{
 if(url==='/api/files/upload'){posts++;disk=JSON.parse(decodeURIComponent(escape(atob(JSON.parse(o.body).data))));return {ok:true};}
 if(url.startsWith('/user/files/'))return {ok:true,status:200,text:async()=>JSON.stringify(disk)};
 return originalFetch(url,o);
};
const translate=(s,k)=>locale[k]||s,escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tr=(_k,s,values)=>s.replace('{{name}}',values.name),world_names=['Book A','Book B'];
window.markers={sidePromptLorebookOverrides:{'archive-lore-imported-agreements':'Book A','archive-lore-imported-plans':'Book B'}};
const getSceneMarkers=()=>markers,saveMetadataForCurrentContext=()=>{},getMemoryLorebookName=()=> 'Main book';
${['getChatSidePromptLorebookOverrides','setChatSidePromptLorebookOverride','getLorebookTargetSelectValue','buildLorebookTargetBlock'].map(fn).join('\n')}
const getTemplate=manager.getTemplate,sideSearchControl=()=>'',withGoBackButton=x=>x,DOMPurify={sanitize:x=>x},POPUP_TYPE={TEXT:1},POPUP_RESULT={AFFIRMATIVE:1};
const toastr={error:message=>{throw Error(message);}};
class Popup{
 constructor(html){this.dlg=document.createElement('dialog');this.dlg.className='al-fork-surface archive-lore-popup';this.dlg.innerHTML=html;window.activePopup=this;}
 show(){document.body.append(this.dlg);this.dlg.showModal();return new Promise(resolve=>this.resolve=resolve);}
 cancel(){this.dlg.close();this.dlg.remove();this.resolve(0);}
}
${['openEditTemplate','openNewTemplate'].map(fn).join('\n')}
window.openSideEditor=mode=>mode==='edit'?openEditTemplate({},disk.archiveLoreDefaults.keys.preferences):openNewTemplate({});
window.manager=manager;const templates=await manager.listTemplates();
document.querySelector('#archive-lore-sp-list').innerHTML=manager.sidePromptsTableTemplate({items:templates});
const tpl=templates.find(t=>t.archiveLoreBuiltin.id==='commitments');
window.renderTarget=()=>document.querySelector('#target').innerHTML=buildLorebookTargetBlock({idPrefix:'target',tpl});renderTarget();
document.querySelector('#save').onclick=()=>{setChatSidePromptLorebookOverride(tpl.key,document.querySelector('#target-target-select').value,tpl.archiveLoreReplaces);renderTarget();};
window.ready=true;
`;
const server=http.createServer(async(req,res)=>{
 try{
  const p=new URL(req.url,'http://local').pathname;
  if(p==='/'){res.setHeader('content-type','text/html; charset=utf-8');res.end(`<script src="/handlebars.js"></script><link rel="stylesheet" href="/lore-fork.css"><style>*{box-sizing:border-box}body{margin:0}.al-fork-surface{width:calc(100vw - 24px);max-width:800px;padding:12px;margin:auto}select{max-width:100%;width:100%}button{min-height:32px}</style><div class="al-fork-surface archive-lore-popup"><div id="archive-lore-sp-list"></div><div id="target"></div><button id="save">저장</button></div><script type="module" src="/harness.js"></script>`);return;}
  if(p==='/manager.js'||p==='/harness.js'){res.setHeader('content-type','text/javascript');res.end(p==='/manager.js'?built.outputFiles[0].text:harness);return;}
  const path=p==='/handlebars.js'?'node_modules/handlebars/dist/handlebars.js':p.slice(1);
  res.setHeader('content-type',p.endsWith('.json')?'application/json':p.endsWith('.css')?'text/css':'text/javascript');res.end(await fs.readFile(root+path));
 }catch(e){res.statusCode=500;res.end(String(e));}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
try{
 for(const width of [320,390,1000]){
  const page=await browser.newPage({viewport:{width,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.stack||String(e)));
  await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready,{},{timeout:5000}).catch(e=>{throw new Error(errors.join('\n')||String(e));});
  assert.equal(await page.locator('[data-tpl-key]').count(),3);
  for(const name of ['취향·습관','약속·계획·미해결 사항','감정·관계 변화'])assert(await page.getByText(name,{exact:true}).isVisible());
  assert.equal(await page.evaluate(()=>disk.sets.selected.items.length),3);assert.equal(await page.evaluate(()=>posts),1);
  const target=page.locator('#target-target-select');assert.equal(await target.inputValue(),'__conflict__');
  assert.equal(await target.locator('option:checked').textContent(),'저장 위치 선택 (기존 저장 위치가 서로 달라요)');
  await target.selectOption('Book B');await page.getByRole('button',{name:'저장',exact:true}).click();assert.equal(await target.inputValue(),'Book B');
  assert.deepEqual(await page.evaluate(()=>Object.values(markers.sidePromptLorebookOverrides)),['Book B']);
  await page.evaluate(async()=>{const key=disk.archiveLoreDefaults.keys.preferences;await manager.upsertTemplate({key,prompt:'My edited instruction'});manager.clearCache();await manager.loadSidePrompts();});
  assert.equal(await page.evaluate(()=>disk.prompts[disk.archiveLoreDefaults.keys.preferences].prompt),'My edited instruction');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'no horizontal overflow');
  for(const mode of ['edit','new']){
   await page.evaluate(mode=>{void openSideEditor(mode);},mode);await page.locator('dialog').waitFor();
   assert.equal(await page.locator('dialog [id*="interval"]').count(),0);
   assert(await page.locator('#archive-lore-sp-'+mode+'-trg-aftermem').isVisible());
   await page.evaluate(()=>activePopup.cancel());
  }
  assert.deepEqual(errors,[]);await page.close();console.log('Side defaults/target controls verified at '+width+' px');
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
