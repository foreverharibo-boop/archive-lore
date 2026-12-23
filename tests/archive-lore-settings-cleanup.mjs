// Exercise relocated controls and instant preference persistence using production handlers.
import http from 'node:http';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=fileURLToPath(new URL('../',import.meta.url)),source=await fs.readFile(root+'index.js','utf8');
const fn=name=>{const match=source.match(new RegExp(`((?:async )?function ${name}\\([^\\n]*\\) \\{[\\s\\S]*?^})`,'m'));assert(match,name);return match[1];};
const recovery=source.slice(source.indexOf('function refreshRecoveryActions()'),source.indexOf('function refreshCollectionStatus()'));
const harness=`
import {generalSettingsTemplate} from '/templates.js';
import {createNativePreferences,applyNativeTheme} from '/lore-native-preferences.js';
import {mountInjectionPreference} from '/lore-injection-view.js';
import {mountCollectionPreferences} from '/lore-collection-options.js';
import {installSettingsHelp} from '/lore-help.js';
import {createHomeContext} from '/lore-native-home.js';
globalThis.archiveLoreFork=true;
installSettingsHelp({read:()=>false,write:()=>{}});
window.renderHome=()=>{document.querySelector('#home')?.remove();const home=createHomeContext({settings,markers:{},length:0,book:'Main',changeBook:async()=>{},changeProfile:async()=>{},editProfile:async()=>{},newProfile:async()=>{}});home.id='home';document.body.append(home);};
Handlebars.registerHelper('eq',(a,b)=>a===b);
window.errors=[];window.saves=0;window.pickerCalls=0;
window.settings={moduleSettings:{manualModeEnabled:true,autoCreateLorebook:false,showNotifications:true,showMemoryPreviews:true,showConsolidationPreviews:true,archiveLoreBookMode:'fixed',archiveLoreBook:'Main'},profiles:[{name:"내 수집",isBuiltinCurrentST:true}],defaultProfile:0};
const extension_settings={ArchiveLore:settings},markers={manualLorebook:'Main'},narrator={enabled:false,members:[]};
const initializeSettings=()=>settings,getSceneMarkers=()=>markers,getCurrentNarratorConfig=()=>narrator;
const getCurrentMemoryBooksContext=()=>({}),getCurrentCanonicalLorebookName=()=>markers.manualLorebook,getArchiveLoreBookRoute=()=>null;
const getCharacterMemoryBookLock=()=>null,characters=[],this_chid=0,chat_metadata={},METADATA_KEY='world_info';
const captureSettingsForm=()=>{},acknowledgeSettingsControl=()=>{},persistMainPopupSettings=()=>{},handleSettingsFormPopupClose=()=>{},refreshPopupContent=async()=>{};
const translate=x=>x,DOMPurify={sanitize:x=>x},__st_t_tag=(parts,...values)=>parts.reduce((s,p,i)=>s+p+(values[i]??''),'');
const toastr={error:x=>errors.push(x),warning:x=>errors.push(x),success(){}};
const saveSettingsDebounced=()=>saves++,saveMetadataForCurrentContext=()=>saves++,refreshMemoryTierMacroCache=async()=>{},refreshNarratorCastDrawer=()=>{};
const showLorebookSelectionPopup=async()=>{pickerCalls++;markers.manualLorebook='Other';return 'Other';};
const POPUP_TYPE={TEXT:1},POPUP_RESULT={AFFIRMATIVE:1};
const buildSettingsTemplateData=async()=>({...settings.moduleSettings,narratorModeEnabled:narrator.enabled});
class Popup{
 constructor(content,_type,_value,options){this.options=options;this.dlg=document.createElement('dialog');this.dlg.className='archive-lore-popup al-fork-surface';this.dlg.innerHTML=content;const close=document.createElement('button');close.textContent='닫기';close.onclick=()=>this.complete();this.dlg.append(close);}
 show(){document.body.append(this.dlg);this.dlg.showModal();return new Promise(r=>this.resolve=r);}
 complete(){this.options.onClose?.(this);this.dlg.close();this.dlg.remove();this.resolve();}
}
const markStmbPopup=p=>p;
${['showGeneralSettingsPopup','setupSettingsEventListeners','updateLorebookStatusDisplay'].map(fn).join('\n')}
let currentPopupInstance=null,checkpoints=[],pending=false;
const getUnfinishedConsolidationCheckpoints=()=>checkpoints,hasAnyPendingProgress=()=>pending;
${recovery}
window.openGeneral=()=>showGeneralSettingsPopup();
window.showRecovery=(hasCheckpoints,hasPending)=>{
 checkpoints=hasCheckpoints?[{}]:[];pending=hasPending;
 if(!document.querySelector('#recovery')){const root=document.createElement('div');root.id='recovery';root.innerHTML='<div class="al-feature-card"><button id="archive-lore-consolidation-recovery">복구</button><small>설명</small></div><div class="al-feature-card"><button id="archive-lore-pending-progress">대기</button><small>설명</small></div>';document.body.append(root);currentPopupInstance={dlg:root};}
 refreshRecoveryActions();
};
window.openPreferences=()=>{
 window.writes=[];window.failBook=false;window.live={moduleSettings:{archiveLoreBookMode:'fixed',archiveLoreBook:'Main',archiveLorePalette:'rose'}};
 const panel=createNativePreferences({settings:live,books:['Main','Other','Search'],activeBook:'Main',searchSources:{selected:[],baseBooks:patch=>[patch.archiveLoreBook]},save:async(patch,additional)=>{
  writes.push({...patch,additional});await new Promise(r=>setTimeout(r,15));if(failBook&&patch.archiveLoreBook==='Other')throw Error('작업 중 연결 변경 불가');
  Object.assign(live.moduleSettings,patch);window.savedSources=additional;applyNativeTheme(panel,live);return patch.archiveLoreBook;
 }});document.body.append(panel);
};window.ready=true;
`;
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://local');res.setHeader('content-type','text/javascript; charset=utf-8');
 if(url.pathname==='/'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<script src="/handlebars.js"></script><link rel="stylesheet" href="/lore-fork.css"><style>*{box-sizing:border-box}dialog{width:calc(100vw - 24px);max-width:800px;height:90vh;overflow:auto;padding:16px}.displayNone{display:none!important}.text_pole{max-width:100%}.world_entry_form_control{margin:10px 0}</style><script type="module" src="/harness.js"></script>');return;}
 if(url.pathname==='/harness.js'){res.end(harness);return;}
 if(url.pathname==='/lib.js'){res.end('export const Handlebars=window.Handlebars;');return;}
 if(url.pathname.endsWith('.css'))res.setHeader('content-type','text/css');
 res.end(await fs.readFile(root+(url.pathname==='/handlebars.js'?'node_modules/handlebars/dist/handlebars.js':url.pathname.slice(1))));
}catch(e){res.statusCode=404;res.end(String(e));}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
try{for(const width of [320,390,1000]){
 const page=await browser.newPage({viewport:{width,height:900}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')console.error(m.text());});
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready);
 await page.evaluate(()=>{void openGeneral();});await page.locator('#archive-lore-show-memory-previews').waitFor();
 await page.locator('#archive-lore-show-memory-previews').uncheck();assert.equal(await page.evaluate(()=>settings.moduleSettings.showMemoryPreviews),false);
 await page.locator('#archive-lore-show-consolidation-previews').uncheck();assert.equal(await page.evaluate(()=>settings.moduleSettings.showConsolidationPreviews),false);
 assert.equal(await page.locator('#archive-lore-manual-mode-enabled,#archive-lore-narrator-mode-enabled,#archive-lore-show-notifications,#archive-lore-refresh-editor,#archive-lore-allow-scene-overlap,#archive-lore-unhide-before-memory,#archive-lore-auto-rollback-enabled,#archive-lore-show-floating-clip-button,#archive-lore-memory-boundary-mode').count(),0);
 assert.equal(await page.locator('#al-show-scene-buttons').count(),0);
 await page.locator('#al-show-injection').check();assert.equal(await page.evaluate(()=>settings.moduleSettings.archiveLoreShowInjection),true);
 await page.locator('#al-collection-no-keywords').check();assert.equal(await page.evaluate(()=>settings.moduleSettings.archiveLoreCollectionNoKeywords),true);
 assert.equal(await page.locator('#al-collection-no-keywords-help').isVisible(),false);
 await page.evaluate(()=>document.documentElement.classList.remove('al-detailed-help-off'));assert(await page.locator('#al-collection-no-keywords-help').isVisible());
 await page.evaluate(()=>document.documentElement.classList.add('al-detailed-help-off'));assert.equal(await page.locator('#al-collection-no-keywords-help').isVisible(),false);
 await page.locator('#archive-lore-auto-create-lorebook').check();await page.locator('#archive-lore-lorebook-name-template').fill('My {{char}}');await page.locator('#archive-lore-lorebook-name-template').dispatchEvent('change');assert.equal(await page.evaluate(()=>settings.moduleSettings.lorebookNameTemplate),'My {{char}}');
 assert.equal(await page.locator('#archive-lore-always-use-default,[data-memory-reminder],#archive-lore-auto-summary-enabled').count(),0);
 await page.getByRole('button',{name:'닫기',exact:true}).click();await page.evaluate(()=>{void openGeneral();});assert.equal(await page.inputValue('#archive-lore-lorebook-name-template'),'My {{char}}');await page.getByRole('button',{name:'닫기',exact:true}).click();
 await page.evaluate(()=>renderHome());assert.equal(await page.locator('#al-quick-profile option:checked').innerText(),'내 수집');
 await page.evaluate(()=>{settings.profiles[0].name='변경한 프로필';renderHome();});assert.equal(await page.locator('#al-quick-profile option:checked').innerText(),'변경한 프로필');
 await page.evaluate(()=>showRecovery(false,false));assert(!await page.locator('#archive-lore-consolidation-recovery').isVisible());assert(!await page.locator('#archive-lore-pending-progress').isVisible());
 await page.evaluate(()=>showRecovery(true,true));assert(await page.locator('#archive-lore-consolidation-recovery').isVisible());assert(await page.locator('#archive-lore-pending-progress').isVisible());
 await page.evaluate(()=>showRecovery(false,false));assert(!await page.locator('#recovery small').first().isVisible());
 await page.evaluate(()=>openPreferences());assert.equal(await page.getByRole('button',{name:'적용',exact:true}).count(),0);
 await page.evaluate(()=>{for(const value of ['sage','lavender','midnight']){const s=document.querySelector('#al-palette');s.value=value;s.dispatchEvent(new Event('change'));}});
 await page.waitForFunction(()=>live.moduleSettings.archiveLorePalette==='midnight');assert.deepEqual(await page.evaluate(()=>writes.map(w=>w.archiveLorePalette)),['sage','lavender','midnight']);
 await page.locator('[data-search-book="Search"]').check();await page.waitForFunction(()=>savedSources.includes('Search'));
 await page.evaluate(()=>failBook=true);await page.selectOption('#al-fixed-book','Other');await page.waitForFunction(()=>document.querySelector('.al-native-preferences [role=status]').textContent==='작업 중 연결 변경 불가');assert.equal(await page.inputValue('#al-fixed-book'),'Main');
 await page.evaluate(()=>failBook=false);await page.selectOption('#al-fixed-book','Other');await page.waitForFunction(()=>live.moduleSettings.archiveLoreBook==='Other');
 assert.deepEqual(await page.evaluate(()=>errors),[]);assert.deepEqual(errors,[]);await page.close();console.log('Settings cleanup passed at '+width+'px');
}}finally{await browser.close();server.close();}
