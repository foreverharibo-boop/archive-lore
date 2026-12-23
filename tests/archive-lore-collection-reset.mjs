// SPDX-License-Identifier: AGPL-3.0-only
// Production reset UI and handlers, with deterministic host persistence adapters.
import http from 'node:http';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const source=await fs.readFile(root+'index.js','utf8');
const handlers=source.slice(source.indexOf('async function loadArchiveCollectionBooks('),source.indexOf('\nfunction getLorebookDataFingerprint('))
 .replace("const manager=await import('./sidePromptsManager.js');",'const manager=sideManager;');
const fixture=`<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/lore-fork.css"><style>
:root{--SmartThemeBodyColor:#eee;--SmartThemeBlurTintColor:#25252a;--SmartThemeBorderColor:#777;--SmartThemeQuoteColor:#b9a4c9;}*{box-sizing:border-box}body{background:#333;color:#eee;font:16px sans-serif;margin:0}dialog{width:min(94vw,650px);max-height:90vh;overflow:auto;color:inherit;background:#29292c;border-radius:12px}label{display:block}button,input{font:inherit}button{margin:5px;padding:8px}input[type=number]{padding:8px}ul{overflow-wrap:anywhere}
</style></head><body><script type="module">
import {collectionResetInventory,planCollectionReset,createCollectionResetForm} from '/lore-collection-reset.js';
import {COLLECTION_UNDO_PENDING,planCollectionUndo,saveCollectionUndo} from '/lore-collection-undo.js';
import {matchesRange as matchesUndoSource,sourceRange as collectionRecoverySource} from '/lore-core.js';
import {applyNativeTheme} from '/lore-native-preferences.js';
let chat;window.palette='rose';window.state={};window.ready=false;
window.reset=()=>{state={disk:{entries:{0:{uid:0,archiveLoreMemory:true,ARCHIVE_LORE_chatId:'chat',ARCHIVE_LORE_start:0,ARCHIVE_LORE_end:0,comment:'Earlier memory',content:'earlier'},1:{uid:1,archiveLoreMemory:true,ARCHIVE_LORE_chatId:'chat',ARCHIVE_LORE_start:1,ARCHIVE_LORE_end:1,comment:'Latest memory',content:'later'},2:{uid:2,comment:'Relationship record',content:'relationship',ARCHIVE_LORE_sidePromptHistory:{version:1,templateKey:'relationship',chatId:'chat',chatKey:'chat',sequence:1}},3:{uid:3,comment:'Manual setting',content:'preserve manual'},4:{uid:4,archiveLoreMemory:true,ARCHIVE_LORE_chatId:'other',comment:'Other chat',content:'preserve other'}}},markers:{highestMemoryProcessed:1},pending:[{chatKey:'chat',end:1}],events:[]};chat=[{mes:'first',is_system:true},{mes:'second',is_system:true}];window.messages=chat;window.lastError='';};reset();
const sideManager={listTemplates:async()=>[]},world_names=['Book'],streamingProcessor=null;
const getSceneMarkers=()=>state.markers,getStmbChatKey=()=> 'chat',getMemoryRollbackChatId=()=> 'chat';
const getContext=()=>({saveMetadata:async()=>state.events.push('metadata'),saveChat:async()=>state.events.push('chat')});
const getCurrentChatLorebookNames=()=>[window.testBookName || 'Book'],initializeSettings=()=>({}),getStmbInFlightCount=()=>0,hasActiveStmbJobs=()=>false,isMemoryProcessing=()=>!!window.archiveLoreUndoing;
const withLorebookWriteLanes=async(_names,fn)=>fn(),invalidatePendingProgress=()=>{},discardPendingCollectionProgress=async()=>{if(state.failPending)throw Error('pending save failed');state.pending=[];};
const executeSlashCommands=async cmd=>{const [start,end]=cmd.split(' ')[1].split('-').map(Number);for(const message of chat.slice(start,end+1))message.is_system=false;};
const refreshPopupContent=async()=>{},clearAutoSummaryState=()=>{},refreshMemoryBoundaryUi=()=>{},dismissCollectionResult=()=>{},reloadEditor=async()=>{};
const toastr={success:()=>state.events.push('success')};
window.archiveLoreSearch={books:()=>[window.testBookName || 'Book'],loadBook:async()=>structuredClone(state.disk),saveBook:async(_name,data)=>{if(state.failSave)throw Error('book save failed');state.disk=structuredClone(data);state.events.push('book');},clearPrompts(){},controller:{state:()=>({busy:false}),restore:async()=>{},clearRecall(){},invalidateEmbeddingCounts(){}}};
const POPUP_TYPE={CONFIRM:1},POPUP_RESULT={AFFIRMATIVE:1};
class Popup{constructor(node,_type,_value,options){this.dlg=document.createElement('dialog');this.dlg.className='archive-lore-popup';this.dlg.append(node);for(const [text,value] of [[options.okButton,1],[options.cancelButton,0]]){const b=document.createElement('button');b.textContent=text;b.onclick=()=>{this.dlg.close();this.dlg.remove();this.resolve(value);};this.dlg.append(b);}}show(){document.body.append(this.dlg);this.dlg.showModal();return new Promise(resolve=>this.resolve=resolve);}}
const markStmbPopup=popup=>applyNativeTheme(popup.dlg,{moduleSettings:{archiveLorePalette:palette}});
${handlers}
window.openReset=()=>{window.operation=recoverArchiveCollectionProgress().catch(error=>window.lastError=error.message);};window.ready=true;
</script></body></html>`;
const server=http.createServer(async(req,res)=>{try{const path=new URL(req.url,'http://test').pathname;if(path==='/'){res.setHeader('Content-Type','text/html');res.end(fixture);return;}if(path.includes('..'))throw Error('path');res.setHeader('Content-Type',path.endsWith('.css')?'text/css':'text/javascript');res.end(await fs.readFile(root+path.slice(1)));}catch{res.statusCode=404;res.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const extra=process.env.CHROMIUM_ARGS_MODULE?(await import(process.env.CHROMIUM_ARGS_MODULE)).default.args:[];
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:extra});
try{
 const page=await browser.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
 for(const width of [320,390,1000]){
  await page.setViewportSize({width,height:900});await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready);
  await page.evaluate(()=>openReset());await page.getByRole('heading',{name:'수집 복구·초기화'}).waitFor();assert.equal(await page.locator('.al-collection-reset button').count(),0);
  assert.equal(await page.locator('input[data-reset-option="memory"]').isChecked(),false);
  assert.equal(await page.locator('input[data-reset-option="unhide"]').isChecked(),true);
  await page.getByRole('button',{name:'선택한 항목 실행',exact:true}).click();await page.evaluate(()=>operation);
  assert.equal(await page.evaluate(()=>Object.keys(state.disk.entries).length),5);assert.equal(await page.evaluate(()=>state.markers.highestMemoryProcessed),undefined);assert(await page.evaluate(()=>messages.every(m=>!m.is_system)));
  await page.evaluate(()=>{reset();openReset();});await page.locator('input[data-reset-option="memory"]').check();await page.locator('input[data-reset-option="side"]').check();
  await page.locator('details').first().locator('summary').click();await page.getByLabel('Earlier memory · Book · #0–#0',{exact:true}).uncheck();
  assert(await page.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth));
  await page.getByRole('button',{name:'선택한 항목 실행',exact:true}).click();await page.getByRole('heading',{name:'선택한 기억 2개 삭제 확인'}).waitFor();
  assert.equal(await page.locator('li').count(),2);assert(!(await page.locator('ul').textContent()).includes('Earlier memory'));
  await page.getByRole('button',{name:'취소',exact:true}).click();await page.evaluate(()=>operation);assert.equal(await page.evaluate(()=>Object.keys(state.disk.entries).length),5);
  await page.evaluate(()=>openReset());await page.locator('input[data-reset-option="memory"]').check();await page.locator('input[data-reset-option="side"]').check();
  await page.getByRole('button',{name:'선택한 항목 실행',exact:true}).click();await page.getByRole('heading',{name:'선택한 기억 3개 삭제 확인'}).waitFor();
  await page.getByRole('button',{name:'선택한 항목 삭제·실행',exact:true}).click();await page.evaluate(()=>operation);
  assert.deepEqual(await page.evaluate(()=>Object.keys(state.disk.entries)),['3','4']);assert.equal(await page.evaluate(()=>state.pending.length),0);assert(await page.evaluate(()=>messages.every(m=>!m.is_system)));assert.equal(await page.evaluate(()=>lastError),'');
  await page.evaluate(()=>{reset();state.disk.entries={5:{uid:5,archiveLoreMemory:true,comment:'Old record',content:'<b>Plain text preview</b>'}};state.disk.config={keep:true};openReset();});
  const legacy=page.getByLabel('Old record · Book',{exact:true});
  await page.getByLabel('소속 미확인 옛 기록 직접 선택 (1개)',{exact:true}).check();
  await legacy.check();await page.getByLabel('소속 미확인 옛 기록 직접 선택 (1개)',{exact:true}).uncheck();
  assert(!(await legacy.isChecked()));assert(await legacy.isDisabled());
  await page.getByLabel('소속 미확인 옛 기록 직접 선택 (1개)',{exact:true}).check();await legacy.check();
  await page.getByText('내용 미리보기 (최대 500자)',{exact:true}).click();
  assert.equal(await page.locator('.al-collection-reset b').count(),0);
  assert(await page.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth));
  for(const flag of ['progress','pending','unhide'])await page.locator('input[data-reset-option="'+flag+'"]').uncheck();
  await page.getByRole('button',{name:'선택한 항목 실행',exact:true}).click();
  assert((await page.locator('ul').textContent()).includes('[소속 미확인]'));
  await page.getByRole('button',{name:'선택한 항목 삭제·실행',exact:true}).click();await page.evaluate(()=>operation);
  assert.deepEqual(await page.evaluate(()=>state.disk),{entries:{},config:{keep:true}});
  assert.equal(await page.evaluate(()=>state.markers.highestMemoryProcessed),1);assert(await page.evaluate(()=>messages.every(m=>m.is_system)));
  assert.equal(await page.evaluate(()=>state.pending.length),1);assert.equal(await page.evaluate(()=>lastError),'');
 }
 await page.evaluate(()=>{reset();state.failPending=true;openReset();});await page.locator('input[data-reset-option="memory"]').check();await page.locator('input[data-reset-option="side"]').check();await page.getByRole('button',{name:'선택한 항목 실행',exact:true}).click();await page.getByRole('button',{name:'선택한 항목 삭제·실행',exact:true}).click();await page.evaluate(()=>operation);
 assert.equal(await page.evaluate(()=>lastError),'pending save failed');assert.equal(await page.evaluate(()=>state.disk.archiveLorePendingCollectionUndo.kind),'reset');
 await page.evaluate(()=>{state.failPending=false;state.disk.entries[5]={uid:5,content:'new after failure'};lastError='';openReset();});await page.evaluate(()=>operation);
 assert.equal(await page.evaluate(()=>state.disk.entries[5].content),'new after failure');assert.equal(await page.evaluate(()=>state.disk.archiveLorePendingCollectionUndo),undefined);
 // Long real-world labels and large lists must stay readable without nested scroll areas.
 for(const width of [320,390,1000])for(const palette of ['default','rose','midnight']) {
  await page.setViewportSize({width,height:900});
  await page.evaluate(palette=>{
   window.palette=palette;window.testBookName='연예인_신_정실_최종_After_아주긴로어북이름';reset();
   const entries=state.disk.entries;
   for(let i=10;i<27;i++)entries[i]={uid:i,archiveLoreMemory:true,ARCHIVE_LORE_chatId:'chat',ARCHIVE_LORE_start:i,ARCHIVE_LORE_end:i+3,comment:'2029-12-31',content:'story'};
   for(let i=30;i<65;i++)entries[i]={uid:i,comment:'Relationship Turning Points (STMB SidePrompt)',ARCHIVE_LORE_sidePromptHistory:{version:1,templateKey:'side-'+i,chatId:'chat',chatKey:'chat',sequence:1}};
   for(let i=100;i<206;i++)entries[i]={uid:i,archiveLoreMemory:true,comment:'소속을 확인할 수 없는 옛 기록 '+i,content:'미리보기'};
   openReset();
  },palette);
  await page.getByRole('heading',{name:'수집 복구·초기화'}).waitFor();assert.equal(await page.locator('.al-collection-reset button').count(),0);
  await page.locator('.al-reset-section > details').first().locator(':scope > summary').click();
  await page.locator('.al-reset-section > details').nth(1).locator(':scope > summary').click();
  await page.getByLabel('Earlier memory · 연예인_신_정실_최종_After_아주긴로어북이름 · #0–#0',{exact:true}).check();
  assert((await page.locator('.al-reset-section > details').first().locator(':scope > summary').textContent()).includes('1 / 19'));
  assert.equal(await page.locator('.al-reset-record-title').filter({hasText:'(STMB SidePrompt)'}).count(),0);
  assert(await page.evaluate(()=>[...document.querySelectorAll('.al-collection-reset input[type=checkbox]')].every(input=>{const css=getComputedStyle(input);return input.closest('.al-check') && css.width==='15px' && css.height==='15px' && css.accentColor!=='auto';})));
  assert(await page.evaluate(()=>[...document.querySelectorAll('.al-collection-reset details')].every(el=>getComputedStyle(el).overflowY==='visible')));
  assert(await page.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth));
  await page.locator('.al-reset-book-name').first().scrollIntoViewIfNeeded();
  if(width===390 && palette==='rose')await page.screenshot({path:'/tmp/archive-reset-readable.png'});
  await page.getByRole('button',{name:'취소',exact:true}).click();await page.evaluate(()=>operation);
 }
 assert.deepEqual(errors,[]);console.log('PASS: reset behavior, legacy selection, grouped long lists and single scrolling at 320/390/1000px across three palettes.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
