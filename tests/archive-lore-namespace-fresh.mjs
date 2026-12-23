// Synthetic fixtures only. Requires a disposable ST clone with both extensions installed.
import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=process.env.ARCHIVE_NAMESPACE_AUDIT_ROOT;
assert(root,'Set ARCHIVE_NAMESPACE_AUDIT_ROOT to a disposable ST clone');
assert.equal((await fs.readFile(path.join(root,'.namespace-audit-allow-seed'),'utf8')).trim(),'disposable Archive Lore namespace audit');
const user=path.join(root,'audit-data/default-user'),p=path.join(user,'settings.json');
const s=JSON.parse(await fs.readFile(p,'utf8'));delete s.extension_settings.ArchiveLore;delete s.extension_settings.archiveLore;s.firstRun=false;s.active_character=null;s.extension_settings.STMemoryBooks={migrationVersion:4,defaultProfile:0,profiles:[{name:'Original only profile',connection:{api:'current_st'},position:1}],moduleSettings:{autoSummaryEnabled:false}};
await fs.writeFile(p,JSON.stringify(s));await fs.mkdir(path.join(user,'files'),{recursive:true});
await fs.writeFile(path.join(user,'files/stmb-summary-prompts.json'),JSON.stringify({version:1,overrides:{only_original:{displayName:'Original extension only',prompt:'Do not copy into Archive defaults.',createdAt:'2026-01-01'}}}));
await fs.rm(path.join(user,'files/archive-lore-summary-prompts.json'),{force:true});
await fs.writeFile(path.join(user,'worlds/Original Audit.json'),JSON.stringify({entries:{0:{uid:0,comment:'Original only',content:'Keep original bytes',stmemorybooks:true,STMB_chatId:'OriginalOnly',STMB_start:0,STMB_end:4}}}));
const originalBook=await fs.readFile(path.join(user,'worlds/Original Audit.json'),'utf8');
const metadata={integrity:'original-chat-fixture',world_info:'Original Audit',STMemoryBooks:{highestMemoryProcessed:4,sceneStart:null,sceneEnd:null}};
const messages=Array.from({length:6},(_,i)=>({mes:'Original chat '+i,name:'Audit',is_user:false,is_system:false,send_date:'2026-01-01'}));
await fs.writeFile(path.join(user,'chats/NamespaceAudit/OriginalOnly.jsonl'),[{chat_metadata:metadata},...messages].map(JSON.stringify).join('\n')+'\n');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const base='http://127.0.0.1:18137',csrf=await (await page.request.get(base+'/csrf-token')).json();
 assert((await page.request.post(base+'/api/users/login',{headers:{'X-CSRF-Token':csrf.token},data:{handle:'default-user',password:''}})).ok());
 for(let i=0;i<3;i++){
  await page.goto(base);await page.waitForFunction(()=>globalThis.archiveLoreMemoryBooks&&globalThis.archiveLoreSearch,{},{timeout:45000});
  await page.evaluate(async()=>{const st=await import('/script.js'),ex=await import('/scripts/extensions.js');await st.selectCharacterById(ex.getContext().characters.findIndex(x=>x.avatar==='NamespaceAudit.png'));await st.openCharacterChat('OriginalOnly');document.getElementById('archive-lore-menu-item').click();});
  await page.locator('dialog[open] #archive-lore-profile-select').waitFor({state:'attached'});
  const state=await page.evaluate(async()=>{const ex=await import('/scripts/extensions.js');return {source:ex.extension_settings.ArchiveLore.namespaceMigrationSource,metadata:ex.getContext().chatMetadata};});
  assert.equal(state.source,undefined);assert.equal(state.metadata.STMemoryBooks.highestMemoryProcessed,4);assert.equal(state.metadata.ArchiveLore.highestMemoryProcessed,undefined);
  await page.evaluate(async()=>{const {Popup}=await import('/scripts/popup.js');for(const popup of [...Popup.util.popups].reverse())await popup.completeCancelled();});await page.waitForFunction(()=>!document.querySelector('dialog[open]'));
  await page.evaluate(async()=>{const st=await import('/script.js');await st.saveSettings();await st.saveMetadata();});
  const archiveFile=await fs.readFile(path.join(user,'files/archive-lore-summary-prompts.json'),'utf8').catch(e=>{if(e.code!=='ENOENT')throw e;return '';});
  assert(!archiveFile.includes('only_original'));
  assert.equal(await fs.readFile(path.join(user,'worlds/Original Audit.json'),'utf8'),originalBook);
 }
 assert.deepEqual(errors,[]);console.log('PASS fresh co-installation over three launches: original prompt/profile/cursor not imported');
}finally{await browser.close();}
