import { assertSoloChat, isGroupChatContext } from './lore-solo-chat.js';
import { SIDE_PROMPT_CONCURRENCY, filterSidePromptsForCollection, sideWriteMode } from './lore-side-write-mode.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { captureIntervalScene, intervalSceneAfterMemory, mergeAfterMemoryItems } from './lore-side-after-memory.js';
import { sideAutoEnabled } from './lore-native-side-toggle.js';
import { filterAutomaticSidePromptSetItems } from './sidePromptSetDefaults.js';
const source = fs.readFileSync(new URL('./sidePrompts.js', import.meta.url), 'utf8');
const extract = name => { const start=source.indexOf(`export async function ${name}(`); return source.slice(start, source.indexOf('\n}\n',start)+2).replace('export ',''); };
const template = (key, count=3, after=false) => ({key,name:key,enabled:true,triggers:{onInterval:{visibleMessages:count},onAfterMemory:{enabled:after}}});
function sceneFixture() {
 const chat=Array.from({length:12},(_,id)=>({mes:`text ${id}`,is_system:id===1}));
 const compileScene=({sceneStart,sceneEnd})=>({metadata:{sceneStart,sceneEnd,chatId:'origin'},messages:chat.flatMap((m,id)=>id>=sceneStart&&id<=sceneEnd&&!m.is_system?[{id,mes:m.mes}]:[])});
 const scene=compileScene({sceneStart:5,sceneEnd:9});
 captureIntervalScene(scene,{chat,compileScene,createSceneRequest:(sceneStart,sceneEnd)=>({sceneStart,sceneEnd})});
 return {scene,chat};
}
test('interval keeps the pre-hide origin snapshot and excludes messages after the saved memory',()=>{
 const {scene,chat}=sceneFixture();chat.forEach(m=>{m.is_system=true;m.mes='different chat';});
 const result=intervalSceneAfterMemory(scene,template('a',3),{STMB_sp_a_lastMsgId:4});
 assert.deepEqual(result.messages.map(m=>m.id),[5,6,7,8,9]);
 assert.equal(result.messages[0].mes,'text 5');assert.equal(result.metadata.chatId,'origin');
 assert.equal(intervalSceneAfterMemory(scene,template('a',6),{STMB_sp_a_lastMsgId:4}),null);
 assert.equal(intervalSceneAfterMemory(scene,template('a'),{STMB_sp_a_lastMsgId:9}),null);
 assert.doesNotThrow(()=>JSON.stringify(scene));
});
test('empty visible history fallback is serializable and interval snapshot input remains capped',()=>{
 const chat=Array.from({length:500},()=>({}));let bounds;
 const scene={metadata:{sceneStart:490,sceneEnd:499},messages:[{id:499}]};
 captureIntervalScene(scene,{chat,createSceneRequest:(a,b)=>({sceneStart:a,sceneEnd:b}),compileScene:r=>(bounds=r,{metadata:r,messages:[{id:499}]})});
 assert.equal(bounds.sceneStart,300);assert.equal(scene.archiveLoreInterval.visibleIds.length,500);
 const hidden={metadata:{sceneStart:0,sceneEnd:0},messages:[{id:0}]};
 captureIntervalScene(hidden,{chat:[{is_system:true}],compileScene:()=>{throw Error('not needed');}});
 assert.doesNotThrow(()=>JSON.stringify(hidden));
});
function harness({queued=true, fork=true, after=[], intervals=[], set=false, enabled=true,existing={}}={}) {
 const jobs=[],requests=[],saves=[],errors=[],warnings=[],notices=[],historyRefs=[],preparations=[];let tasks=0;
 const scope={
  assertSoloChat,isGroupChatContext,getContext:()=>({}),archiveLoreFork:fork,intervalEvaluationInFlight:false,
  hasActiveStmbJobs:()=>jobs.length>0,getStmbChatKey:()=> 'origin',
  getCurrentStmbChatRef:()=>({fileName:'currently-open-chat'}),
  chat:Array.from({length:20},(_,id)=>({mes:`text ${id}`})),
  getSidePromptLastMessageId:(tpl,row)=>row?.[`STMB_sp_${tpl.key}_lastMsgId`] ?? -1,
  countVisibleMessagesSince:(last,end)=>end-last,
  compileRange:async(start,end)=>({metadata:{sceneStart:start,sceneEnd:end},messages:Array.from({length:end-start+1},(_,i)=>({id:start+i}))}),
  getStmbStopEpoch:()=>1, __st_t_tag:s=>s.join(''),
  upsertLorebookEntryByTitle:async(_n,_d,_t,_text,options)=>saves.push(options),
  SIDE_PROMPT_CONCURRENCY, filterSidePromptsForCollection, sideWriteMode,
  sidePromptCollections:new Set(),
  sideAutoEnabled,intervalSceneAfterMemory,mergeAfterMemoryItems,filterAutomaticSidePromptSetItems,
  getSceneMarkers:()=>({archiveLoreSideAfterMemoryEnabled:enabled}),
  createStmbInFlightTask:()=>{tasks++;return {epoch:1,finish(){}};},throwIfStmbStopped(){},
  getCurrentMemoryBooksContext:()=>({}),extension_settings:{STMemoryBooks:{moduleSettings:{showNotifications:false}}},
  resolveAutomaticSidePromptSet:()=>({setKey:set?'set':''}),
  resolveSetItemsForRun:async()=>({set:{key:'set'},skipped:[],runnable:[...new Set([...after,...intervals])].map(tpl=>({tpl,baseTpl:tpl,runtimeMacros:{},item:{id:tpl.key}}))}),
  getAutomaticSetSkippedItems:()=>[],logSkippedSetItems(){},summarizeMissingSetMacros:()=>[],
  listByTrigger:async trigger=>trigger==='onAfterMemory'?after:intervals,
  resolveSidePromptConnection:()=>({}),clampInt:n=>n,areStmbJobsEnabled:()=>queued,
  resolveSidePromptLorebook:async()=>({name:'origin-book',data:{entries:{}}}),
  getSidePromptHistory:(tpl,_macros,_fallbacks,ref)=>{historyRefs.push(ref);return {key:tpl.key};},resolveSidePromptHistory:(_data,h)=>({latest:existing[h.key]}),
  reportSidePromptHistoryConflict:()=>false,isStmbStopError:()=>false,
  ensureSidePromptJobExecutorRegistered(){},makeUpsertParamsFromLorebook:()=>({}),getEffectiveLorebookSettingsForTemplate:()=>({}),
  prepareSidePromptRun:async args=>{preparations.push(args);return {unifiedTitle:args.tpl.key,conn:{},finalPrompt:JSON.stringify(args.compiledScene.messages),prior:''};},
  buildSidePromptJob:args=>args,enqueueStmbJob:job=>{jobs.push(job);return job;},
  runSidePromptAttempt:async args=>{requests.push(args);return 'updated';},ensureSidePromptTextNotBlank:()=>true,
  resolveSidePromptPreview:async()=>({approved:true,text:'updated'}),createSidePromptRegenerationMetadataFactory:()=>()=>({}),
  withFreshSidePromptLorebook:async(_name,fn)=>fn({entries:{}}),upsertLorebookEntriesBatch:async(_name,_data,items)=>saves.push(...items),
  console:{debug(){},log(){},warn(...args){errors.push(args)},error(...args){errors.push(args)}},MODULE_NAME:'test',performance,Date,
  toastr:{warning(...args){warnings.push(args)},info(...args){notices.push(["info",...args])},success(...args){notices.push(["success",...args])},error(...args){errors.push(args)}}};
 vm.createContext(scope);vm.runInContext(extract('evaluateTrackers')+'\n'+extract('runAfterMemory'),scope);
 return {scope,jobs,requests,saves,errors,warnings,notices,historyRefs,preparations,get tasks(){return tasks}};
}
for(const queued of [true,false])test(`interval 20 runs independently before memory 50 (${queued})`,async()=>{
 const row=template('a',20);const h=harness({queued,intervals:[row]});
 await h.scope.evaluateTrackers();
 assert.deepEqual(h.errors,[]);
 assert.equal(queued?h.jobs.length:h.saves.length,1);
 if(queued) {
   await h.scope.evaluateTrackers();assert.equal(h.jobs.length,1); // queued checkpoint not saved yet
   h.jobs.length=0;
 }
 h.scope.resolveSidePromptHistory=()=>({latest:{STMB_sp_a_lastMsgId:19}});
 h.scope.chat.push(...Array.from({length:20},()=>({})));
 await h.scope.evaluateTrackers();
 assert.deepEqual(h.errors,[]);assert.equal(queued?h.jobs.length:h.saves.length,queued?1:2);
});
test('concurrent message callbacks cannot enqueue the same interval twice',async()=>{
 const h=harness({intervals:[template('a',20)]});
 await Promise.all([h.scope.evaluateTrackers(),h.scope.evaluateTrackers()]);
 assert.deepEqual(h.errors,[]);assert.equal(h.jobs.length,1);
});
for(const queued of [true,false])for(const set of [true,false])test(`after-memory executes due intervals once and retains threshold / origin (${queued}, ${set})`,async()=>{
 const both=template('both',3,true),interval=template('interval'),later=template('later',99);
 const h=harness({queued,set,after:[both],intervals:[both,interval,later]});
 await h.scope.runAfterMemory(sceneFixture().scene,null,{parentJobId:'saved-memory',chatKey:'origin',chatRef:{fileName:'origin'},lorebookName:'saved-memory-book'});
 assert.deepEqual(h.errors,[]);
 assert(h.historyRefs.every(ref=>ref?.fileName==='origin'));
 assert(h.preparations.every(args=>args.chatRef?.fileName==='origin'));
 if(queued){assert.deepEqual(h.jobs.map(j=>j.tpl.key),['both','interval']);assert(h.jobs.every(j=>j.parentJobId==='saved-memory'&&j.chatKey==='origin'));assert.equal(h.jobs[1].compiledScene.metadata.sceneEnd,9);}
 else {assert.equal(h.requests.length,2);assert.equal(h.saves.length,2);assert(h.saves.every(s=>Object.values(s.metadataUpdates).includes(9)));}
});
test('switch off and original Memory Books mode preserve their execution boundaries',async()=>{
 const off=harness({enabled:false,after:[template('after',0,true)],intervals:[template('a')]});await off.scope.runAfterMemory(sceneFixture().scene);assert.deepEqual(off.jobs.map(j=>j.tpl.key),['a']);
 const original=harness({fork:false,intervals:[template('a')]});await original.scope.runAfterMemory(sceneFixture().scene);assert.equal(original.jobs.length,0);
});

for(const queued of [true,false])test(`after-memory reports failed name/reason (${queued})`,async()=>{
 const h=harness({queued,after:[template('약속',3,true)]});let receipt;
 const fail=async()=>{throw Error('응답 시간 초과');};
 if(queued)h.scope.prepareSidePromptRun=fail;else h.scope.runSidePromptAttempt=fail;
 await h.scope.runAfterMemory(sceneFixture().scene,null,{onSummary:value=>receipt=value});
 assert.equal(receipt.failed,1);assert.equal(receipt.updated,0);
 if(!queued)assert.equal(h.warnings.length,1,"Failure remains visible with routine notifications disabled");
 assert.equal(receipt.failures[0].name,'약속');assert.equal(receipt.failures[0].message,'응답 시간 초과');
 assert.equal(h.saves.length,0);
});

for (const queued of [true, false]) test(`split collection runs history every chunk and refresh only at the end (${queued})`, async () => {
 const history = template('history', 0, true);
 const refresh = {...template('refresh', 0, true), settings:{sideWriteMode:'refresh'}};
 const h = harness({queued, after:[history, refresh]});
 const scene = sceneFixture().scene;
 await h.scope.runAfterMemory(scene, null, {collectionChunk:{isLast:false}});
 assert.deepEqual(h.errors, []);
 assert.deepEqual(h.preparations.map(p=>p.tpl.key), ['history']);
 h.preparations.length = 0;
 await h.scope.runAfterMemory(scene, null, {collectionChunk:{isLast:true}});
 assert.deepEqual(h.errors, []);
 assert.deepEqual(h.preparations.map(p=>p.tpl.key), ['history','refresh']);
 assert.deepEqual(h.preparations[1].compiledScene.messages.map(m=>m.id), [5,6,7,8,9]);
});

test('final interval refresh uses only final source chunk, not its wider interval snapshot', async () => {
 const refresh = {...template('refresh',3),settings:{sideWriteMode:'refresh'}};
 const h = harness({queued:true, intervals:[refresh]});
 const scene = sceneFixture().scene;
 await h.scope.runAfterMemory(scene, null, {collectionChunk:{isLast:false}});
 assert.equal(h.preparations.length,0);
 await h.scope.runAfterMemory(scene, null, {collectionChunk:{isLast:true}});
 assert.deepEqual(h.errors, []);
 assert.equal(h.preparations.length,1);
 assert.deepEqual(h.preparations[0].compiledScene.messages.map(m=>m.id), [5,6,7,8,9]);
});

test('independent interval callbacks cannot run during a split collection', async()=>{
 const h=harness({queued:true,intervals:[template('refresh',3)]});
 h.scope.sidePromptCollections.add(h.scope.getStmbChatKey());
 await h.scope.evaluateTrackers();
 assert.equal(h.jobs.length,0);assert.equal(h.preparations.length,0);
});

for(const queued of [false,true])for(const enabled of [false,true])test(`Archive collection uses its receipt without side completion/queue toasts (queue=${queued}, notifications=${enabled})`,async()=>{
 const h=harness({queued,after:[template('one',0,true),template('two',0,true)]});let summary;
 h.scope.extension_settings.STMemoryBooks.moduleSettings.showNotifications=enabled;
 await h.scope.runAfterMemory(sceneFixture().scene,null,{parentJobId:'memory',onSummary:value=>summary=value});
 assert.deepEqual(h.notices,[]);assert.deepEqual(h.errors,[]);
 assert.equal(queued?h.jobs.length:h.saves.length,2);
 assert.equal(summary.failed,0);assert.equal(summary.pending,queued);
 assert.equal(summary.updated,queued?0:2);
});

test('Archive retry queue reports pending work without a second notification',async()=>{
 const h=harness();let summary;
 h.scope.structuredClone=structuredClone;
 h.scope.extension_settings.STMemoryBooks.moduleSettings.showNotifications=true;
 await h.scope.runAfterMemory(sceneFixture().scene,null,{parentJobId:'memory',retryJobSnapshots:[{type:'sidePrompt',id:'old'}],onSummary:value=>summary=value});
 assert.equal(h.jobs.length,1);assert.equal(h.jobs[0].parentJobId,'memory');
 assert.equal(summary.pending,true);assert.deepEqual(h.notices,[]);assert.deepEqual(h.errors,[]);
});

test('standalone Memory Books keeps its side completion notifications',async()=>{
 const h=harness({fork:false,queued:false,after:[template('one',0,true)]});
 h.scope.extension_settings.STMemoryBooks.moduleSettings.showNotifications=true;
 await h.scope.runAfterMemory(sceneFixture().scene);
 assert.deepEqual(h.notices.map(n=>n[0]),['success','info']);assert.deepEqual(h.errors,[]);
});
