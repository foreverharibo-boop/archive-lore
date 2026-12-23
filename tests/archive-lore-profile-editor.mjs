// Production profile form, save lifecycle, and prompt manager with mocked host services.
import http from 'node:http';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const profile=await fs.readFile(root+'profileManager.js','utf8');
const utils=await fs.readFile(root+'utils.js','utf8');
const fn=(source,name)=>{
 const match=source.match(new RegExp(`(?:export )?((?:async )?function ${name}\\([^\\n]*\\) \\{[\\s\\S]*?^})`,'m'));
 assert(match,name);return match[1];
};
const template=profile.slice(profile.indexOf('const profileEditTemplate ='),profile.indexOf('`);',profile.indexOf('const profileEditTemplate ='))+3);
const manager=(await fs.readFile(root+'summaryPromptManager.js','utf8')).replace(/^import .*;\r?\n/gm,'');
const managerModule=`
import {retireStockPromptOverrides} from '/lore-retired-prompts.js';
const getRequestHeaders=()=>({}),translate=x=>x;
const getBuiltInPresetPrompts=()=>({summary:'summary text',group:'group text'}),getDefaultPrompt=()=> 'summary text';
const FILE_NAMES={PROMPTS_FILE:'prompts.json'},SCHEMA={CURRENT_VERSION:1},DISPLAY_NAME_DEFAULTS={summary:'Summary'},DISPLAY_NAME_I18N_KEYS={summary:'summary'};
${manager}`;
const harness=`
import * as SummaryPromptManager from '/manager.js';
import {bindSavedConnection,savedConnectionOptions} from '/lore-native-connection.js';
globalThis.archiveLoreFork=true;
const originalFetch=window.fetch;
window.fetch=async(url,options)=>{
 if(url==='/api/files/upload')return {ok:true};
 if(url==='/user/files/prompts.json')return {ok:true,text:async()=>JSON.stringify({version:1,overrides:{summary:{prompt:'Summary',displayName:'Summary'},group:{prompt:'Old group',displayName:'Old group'}}})};
 return originalFetch(url,options);
};
const MODULE_NAME='ProfileTest',BUILTIN_CURRENT_ST_NAME='Current SillyTavern Settings',DEFAULT_REVERSE_START=9999;
const translate=x=>x,__st_t_tag=parts=>parts.join(''),getCurrentApiInfo=()=>({api:'openai'});
const titleFormatLabel=x=>x,getDefaultTitleFormats=()=>['[000] - {{title}}'];
const DOMPurify={sanitize:x=>x},setupAdditionalContextControls=()=>{},getSortableDelay=()=>0;
const service={getProfile:id=>({id,model:'test-model'}),validateProfile:()=>({selected:'openai',source:'openai'}),sendRequest(){}};
const getContext=()=>({ConnectionManagerRequestService:service});
const extension_settings={connectionManager:{profiles:[{id:'saved',name:'아주 긴 연결 프로필 이름 '.repeat(12)}]}};
const validateProfile=p=>!!p.name&&!!p.connection?.api;
const generateSafeProfileName=(name,names)=>names.includes(name)?name+' 2':name;
window.errors=[];const toastr={success(){},error:x=>errors.push(x)};
window.saves=0;const saveSettingsDebounced=()=>saves++;
const POPUP_TYPE={TEXT:1,CONFIRM:2},POPUP_RESULT={AFFIRMATIVE:1};
class Popup {
 constructor(html,type,value,options={}){this.dlg=document.createElement('dialog');this.dlg.className='archive-lore-popup al-fork-surface';this.dlg.innerHTML=html;const controls=document.createElement('div');controls.className='popup-controls';this.dlg.append(controls);this.options=options;window.active=this;}
 show(){document.body.append(this.dlg);this.dlg.showModal();return new Promise(resolve=>this.resolve=resolve);}
 complete(value){this.dlg.close();this.resolve(value);}
 completeCancelled(){this.complete(null);}
}
Handlebars.registerHelper('eq',(a,b)=>a===b);
${['parseTemperature','parseBooleanFlag','clampInt','readIntInput','generateProfileKey','createProfileObject'].map(n=>fn(utils,n)).join('\n')}
${template}
${['buildProfileFromForm','setupProfileEditEventHandlers','mountProfileDeleteButton','deleteProfile','newProfile','editProfile'].map(n=>fn(profile,n)).join('\n')}
window.settings={profiles:[],moduleSettings:{},defaultProfile:0};
window.refreshes=0;
const refresh=async()=>{await new Promise(r=>setTimeout(r,10));refreshes++;document.querySelector('#profiles').replaceChildren(...settings.profiles.map(p=>new Option(p.name,p.profileKey)));};
window.openNew=()=>{window.done=false;newProfile(settings,refresh).then(()=>done=true);};
window.openEdit=()=>{window.done=false;editProfile(settings,0,refresh).then(()=>done=true);};
window.updatePrompt=(key,name=key)=>SummaryPromptManager.upsertPreset(key,'Test prompt',name);
window.promptManager=SummaryPromptManager;
window.ready=true;
`;
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://local');
  if(url.pathname==='/'){res.setHeader('content-type','text/html; charset=utf-8');res.end(`<script src="/handlebars.js"></script><link rel="stylesheet" href="/lore-fork.css"><style>*{box-sizing:border-box}body{margin:0}dialog{width:calc(100vw - 24px);max-width:800px;height:90vh;overflow:auto;padding:16px}.world_entry_form_control{display:flex;flex-direction:column}.text_pole{font:inherit;padding:8px}h4{margin:10px 0 6px}.displayNone{display:none}label{min-width:0}#profiles{max-width:100%}</style><select id="profiles"></select><script type="module" src="/harness.js"></script>`);return;}
  if(url.pathname==='/harness.js'||url.pathname==='/manager.js'){res.setHeader('content-type','text/javascript');res.end(url.pathname==='/harness.js'?harness:managerModule);return;}
  const path=url.pathname==='/handlebars.js'?'node_modules/handlebars/dist/handlebars.js':url.pathname.slice(1);
  res.setHeader('content-type',path.endsWith('.css')?'text/css':'text/javascript');res.end(await fs.readFile(root+path));
 }catch(e){res.statusCode=500;res.end(String(e));}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
try{
 for(const width of [320,390,1000]){
  const page=await browser.newPage({viewport:{width,height:900}});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready);
  await page.evaluate(()=>openNew());await page.locator('#archive-lore-profile-name').waitFor();
  const geometry=await page.evaluate(()=>{
   const a=document.querySelector('#al-native-connection').getBoundingClientRect(),b=document.querySelector('#archive-lore-profile-name').getBoundingClientRect();
   return {a:a.width,b:b.width,left:a.left,right:a.right,overflow:active.dlg.scrollWidth-active.dlg.clientWidth};
  });
  assert(Math.abs(geometry.a-geometry.b)<1,JSON.stringify({width,geometry}));assert(geometry.right<=width);assert(geometry.overflow<2);
  assert.equal(await page.locator('.al-legacy-connection,#archive-lore-profile-api,#archive-lore-profile-use-group-specific-prompts,#archive-lore-refresh-presets,#archive-lore-open-prompt-manager').count(),0);
  assert.equal(await page.locator('#archive-lore-profile-preset option[value="group"]').count(),0);
  await page.evaluate(()=>updatePrompt('new-prompt','새 요약 프롬프트'));
  await page.waitForFunction(()=>document.querySelector('#archive-lore-profile-preset option[value="new-prompt"]'));
  await page.selectOption('#archive-lore-profile-preset','new-prompt');
  await page.evaluate(()=>updatePrompt('another','또 다른 프롬프트'));
  await page.waitForFunction(()=>document.querySelector('#archive-lore-profile-preset option[value="another"]'));
  assert.equal(await page.inputValue('#archive-lore-profile-preset'),'new-prompt');
  await page.fill('#archive-lore-profile-name','새 수집 프로필');await page.selectOption('#al-native-connection','saved');
  await page.evaluate(()=>active.complete(1));await page.waitForFunction(()=>done);
  assert.deepEqual(await page.evaluate(()=>({name:settings.profiles[0].name,id:settings.profiles[0].archiveLoreConnectionProfileId,preset:settings.profiles[0].preset,api:settings.profiles[0].connection.api,refreshes,options:document.querySelector('#profiles').options.length,errors})),{name:'새 수집 프로필',id:'saved',preset:'new-prompt',api:'current_st',refreshes:1,options:1,errors:[]});
  await page.evaluate(()=>{document.querySelectorAll('dialog').forEach(d=>d.remove());settings.profiles[0].connection={api:'full-manual',endpoint:'https://example.invalid',apiKey:'test-only',model:'legacy-model',temperature:.25};openEdit();});
  await page.locator('#archive-lore-profile-name').waitFor();await page.fill('#archive-lore-profile-name','이름 수정');
  await page.evaluate(()=>active.complete(1));await page.waitForFunction(()=>done);
  assert.deepEqual(await page.evaluate(()=>settings.profiles[0].connection),{api:'full-manual',endpoint:'https://example.invalid',apiKey:'test-only',model:'legacy-model',temperature:.25});
  assert.equal(await page.locator('#profiles option').textContent(),'이름 수정');assert.deepEqual(errors,[]);
  await page.evaluate(()=>{document.querySelectorAll('dialog').forEach(d=>d.remove());settings.profiles[0].isBuiltinCurrentST=true;settings.profiles[0].connection.api='current_st';openEdit();});
  await page.locator('#archive-lore-profile-name').waitFor();assert.equal(await page.locator('#archive-lore-profile-name').isEditable(),true);
  await page.fill('#archive-lore-profile-name','기본 프로필 새 이름');await page.evaluate(()=>active.complete(1));await page.waitForFunction(()=>done);
  assert.equal(await page.evaluate(()=>settings.profiles[0].name),'기본 프로필 새 이름');
  await page.evaluate(()=>{document.querySelectorAll('dialog').forEach(d=>d.remove());openEdit();});await page.locator('#archive-lore-profile-name').waitFor();assert.equal(await page.inputValue('#archive-lore-profile-name'),'기본 프로필 새 이름');
  await page.evaluate(()=>{active.complete(null);delete settings.profiles[0].isBuiltinCurrentST;});await page.waitForFunction(()=>done);
  // The footer action deletes the edited profile, not its saved AI connection.
  await page.evaluate(()=>{document.querySelectorAll('dialog').forEach(d=>d.remove());settings.profiles.push({name:'Keep',profileKey:'keep',connection:{api:'current_st'}});openEdit();});
  await page.locator('dialog[open] .al-profile-delete').waitFor();
  assert.equal(await page.locator('h4[data-i18n="ArchiveLore_TitleFormat"] + small').count(),0);
  await page.fill('#archive-lore-profile-name','Unsaved edit');
  await page.locator('dialog[open] .al-profile-delete').click();
  await page.waitForFunction(()=>document.querySelectorAll('dialog[open]').length===2);
  await page.evaluate(()=>active.complete(0));
  await page.waitForFunction(()=>!document.querySelector('dialog[open] .al-profile-delete').disabled);
  assert.equal(await page.inputValue('#archive-lore-profile-name'),'Unsaved edit');
  assert.equal(await page.evaluate(()=>settings.profiles.length),2);
  await page.locator('dialog[open] .al-profile-delete').click();
  await page.waitForFunction(()=>document.querySelectorAll('dialog[open]').length===2);
  await page.evaluate(()=>active.complete(1));await page.waitForFunction(()=>done);
  assert.deepEqual(await page.evaluate(()=>settings.profiles.map(p=>p.profileKey)),['keep']);
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.equal(await page.locator('#profiles option').textContent(),'Keep');
  await page.evaluate(()=>{document.querySelectorAll('dialog').forEach(d=>d.remove());openEdit();});
  await page.locator('dialog[open] .al-profile-delete').waitFor();
  assert.equal(await page.locator('dialog[open] .al-profile-delete').isDisabled(),true);
  assert.deepEqual(errors,[]);
  await page.close();console.log('Profile editor and immediate updates passed at '+width+'px');
 }
}finally{await browser.close();server.close();}
