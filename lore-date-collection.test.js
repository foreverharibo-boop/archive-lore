import {matchesSelection,captureFollowupSource,acknowledge,stageFollowups,pendingFor,sideRecovery} from './lore-followup-recovery.js';
import { noteCollectionError, runCollectionFollowups, runCollectionSide } from './lore-collection-followups.js';
import { assertSoloChat, isGroupChatContext } from './lore-solo-chat.js';
// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {normalizeStoryDate,storyDateMarker,planDateCollection,validateDateRanges,dateCollectionSource,runDateCollection,withCollectionDate,splitDateMemoryResult,validateDateCollectionResponse} from './lore-date-collection.js';
import {saveCollectionUndo,planCollectionUndo} from './lore-collection-undo.js';
import {ARCHIVE_LORE_TITLE_FORMAT} from './lore-native-title.js';
import {clipCollectionDates,fitCollectionChunk,runCollectionChunks,isSplitCollectionChunk} from './lore-collection-chunks.js';
import {nextCollectionRange} from './lore-native-progress.js';
import {simpleMode} from './lore-simple-mode.js';
import {SIMPLE_DATE_MEMORY,appendSimpleDateMemory,finishSimpleDateBatch} from './lore-simple-date-memory.js';
const msg=mes=>({mes,name:'Character'});

test('calendar-valid Korean, ISO and English story dates; never guess missing years',()=>{
 for(const value of ['2028-11-12','2028.11.12','2028/11/12','2028년 11월 12일','November 12, 2028','12 Nov 2028','Sunday, November 12, 2028'])assert.equal(normalizeStoryDate(value),'2028-11-12',value);
 for(const value of ['2027-02-29','2028-02-30','11/12','November 12','tomorrow','2028-13-12'])assert.equal(normalizeStoryDate(value),null,value);
 assert.equal(normalizeStoryDate('2028-02-29'),'2028-02-29');
});
test('headings and HTML/Markdown info fields are recognized, quoted narrative and send timestamps are not',()=>{
 for(const text of ['### 2028-11-12','**Date:** November 12, 2028 | 11:00 PM','📅 날짜: 2028년 11월 12일','<div><b>Date:</b> 2028-11-12</div>'])assert.equal(storyDateMarker(msg(text))?.date,'2028-11-12',text);
 assert.equal(storyDateMarker({...msg('She remembered November 12, 2028.'),send_date:'2028-11-12'}),null);
 assert.equal(storyDateMarker(msg('```info\nDate: 2028-11-12\n```')).date,'2028-11-12');
 assert.equal(storyDateMarker(msg('Date: 2028-11-12\nDate: 2028-11-13')).ambiguous,true);
 assert.equal(storyDateMarker(msg('Date: November 12')).date,null);
});
test('continuous ranges preserve unknowns and all messages; selected start inherits a previous explicit date',()=>{
 const messages=['Undated','### 2028-11-12','Same evening','Date: 2028-11-13','Still morning'].map(msg);
 const plan=planDateCollection(messages,0,4);
 assert.deepEqual(plan.map(({start,end,date})=>({start,end,date})),[{start:0,end:0,date:null},{start:1,end:2,date:'2028-11-12'},{start:3,end:4,date:'2028-11-13'}]);
 assert.equal(planDateCollection(messages,2,4)[0].date,'2028-11-12');
 const recurring=planDateCollection(['Date: 2028-11-12','Date: 2028-11-13','Date: 2028-11-12'].map(msg),0,2);
 assert.equal(recurring.length,3,'do not reorder or merge noncontiguous dates');
});
test('date review rejects gaps, overlaps, invalid days and omitted messages',()=>{
 for(const ranges of [[{start:0,end:1,date:'2028-02-30'}],[{start:1,end:2}],[{start:0,end:0},{start:2,end:2}],[{start:0,end:1},{start:1,end:2}],[{start:0,end:1}]])assert.throws(()=>validateDateRanges(ranges,0,2));
 assert.equal(validateDateRanges([{start:0,end:2,date:null}],0,2).length,1);
});
test('bulk orchestration calls collection exactly once with all ranges; failed generation saves nothing',async()=>{
 const ranges=[0,1,2].map(start=>({start,end:start,date:null})), calls=[];
 await assert.rejects(runDateCollection({ranges,assertCurrent(){},collect:async(r)=>{calls.push(r);return false;}}),/취소되었거나 실패/);
 assert.equal(calls.length,1);assert.equal(calls[0],ranges);
 calls.length=0;assert.equal((await runDateCollection({ranges,assertCurrent(){},collect:async(r)=>{calls.push(r);return true;}})).saved,3);
 assert.equal(calls.length,1);
});
test('bulk response must contain every group once in order with nonempty text and keyword arrays',()=>{
 const ranges=[{start:0,end:1,date:'2028-11-12'},{start:2,end:3,date:null}];
 const valid={memories:[{id:0,content:'Full detail A',keywords:['A']},{id:1,content:'Full detail B',keywords:['B']}]};
 const split=splitDateMemoryResult({metadata:{sceneRange:'0-3',chatId:'chat'},titleFormat:ARCHIVE_LORE_TITLE_FORMAT},valid,ranges);
 assert.equal(split.dateMemories[0].metadata.sceneRange,'0-1');assert.equal(split.dateMemories[1].extractedTitle,'날짜 미상');
 assert.equal(split.metadata.sceneRange,'0-3');assert.deepEqual(split.suggestedKeys,['A','B']);
 for(const mutate of [m=>m.pop(),m=>m.push(m[0]),m=>m.reverse(),m=>m[1].id=0,m=>m[0].content=' ',m=>m[1].keywords=null]){
  const invalid=structuredClone(valid);mutate(invalid.memories);assert.throws(()=>validateDateCollectionResponse(invalid,ranges));
 }
 const prompt=withCollectionDate('CUSTOM FULL DETAIL',{archiveLoreDateRanges:ranges});
 assert.match(prompt,/CUSTOM FULL DETAIL/);assert.match(prompt,/one response/);assert.match(prompt,/unknown/);
});
test('source guard permits our own hiding but detects swipes, edits and removals',()=>{
 const messages=[msg('one'),msg('two')],source=dateCollectionSource(messages,0,1);
 messages[0].is_system=true;assert.equal(dateCollectionSource(messages,0,1),source);
 messages[0].mes='changed';assert.notEqual(dateCollectionSource(messages,0,1),source);
 assert.notEqual(dateCollectionSource(messages.slice(0,1),0,1),source);
 assert.match(withCollectionDate('custom',{archiveLoreCollectionDate:null}),/날짜 미상/);
 assert.equal(withCollectionDate('custom',{}),'custom');
});

const source=fs.readFileSync(new URL('./index.js',import.meta.url),'utf8');
const extract=name=>{const start=source.search(new RegExp(`(?:async )?function ${name}\\(`));return source.slice(start,source.indexOf('\n}\n',start)+2);};
function nativeHarness() {
 const messages=['Date: 2028-11-12','One','Date: 2028-11-13','Two'].map(msg), markers={},saved=[],sides=[],errors=[];
 const counts={confirm:0,generate:0,write:0},notices=[],cleared=[],receipts=[];let disk={entries:{}};
 const settings={moduleSettings:{allowSceneOverlap:true},profiles:[]};
 const task={epoch:0,signal:new AbortController().signal,throwIfStopped(){if(task.stopped)throw Error('aborted');},finish(){}};
 const context={chatId:'chat',characterName:'Char',isGroupChat:false};
 const scope={lastFailureToast:null,matchesSelection,captureFollowupSource,planCollectionSides:async()=>({items:[],sides:{},failures:[]}),noteCollectionError,runCollectionFollowups,stageFollowups,pendingFor,sideRecovery,createSimpleFollowupRequest:()=>null,
  assertSoloChat,isGroupChatContext,getContext:()=>({}),archiveLoreFork:true,archiveDateCollection:null,isProcessingMemory:false,currentPopupInstance:null,
   validateDateRanges,dateCollectionSource,runDateCollection,ARCHIVE_LORE_TITLE_FORMAT,clipCollectionDates,fitCollectionChunk,runCollectionChunks,isSplitCollectionChunk,
   simpleMode,SIMPLE_DATE_MEMORY,appendSimpleDateMemory,finishSimpleDateBatch,
   chat:messages,characters:[{}],this_chid:0,chat_metadata:{},structuredClone,
   getCurrentCanonicalLorebookName:()=> 'Book',getStmbChatKey:()=> 'chat',getStmbChatKeySafe:()=> 'chat',guardPendingProgress:()=>false,validateSceneMemoryRange:()=>true,
   isMemoryProcessing:()=>!!scope.archiveDateCollection||scope.isProcessingMemory,
   createStmbInFlightTask:()=>task,initializeSettings:()=>settings,
   createSceneRequest:(sceneStart,sceneEnd)=>({sceneStart,sceneEnd}),
   compileScene:r=>({metadata:{...r,messageCount:r.sceneEnd-r.sceneStart+1},messages:messages.slice(r.sceneStart,r.sceneEnd+1).map((m,i)=>({...m,id:r.sceneStart+i}))}),
   captureIntervalScene(){},applyNarratorSceneMetadata(){},applyGroupMemoryPolicy(){},getCurrentMemoryBooksContext:()=>context,
   refreshCollectionStatus(){},notifyCollectionCompletion(){},setSceneRange:(sceneStart,sceneEnd)=>Object.assign(markers,{sceneStart,sceneEnd}),
   getSceneMarkers:()=>markers,getSceneData:async()=>({...markers}),
   captureMemoryOriginSnapshot:()=>({chatKey:'chat',chatRef:{},sceneContext:context,sceneMarkers:{}}),
   validateLorebook:async()=>({valid:true,name:'Book',data:{entries:{}}}),validateMultiCharacterLorebookBindingsForMemory:async()=>({valid:true}),
   identifyMemoryEntries:()=>[],showAndGetMemorySettings:async()=>{counts.confirm++;return {profileSettings:{connection:{}},summaryCount:0,tokenThreshold:30000,settings};},
   areStmbJobsEnabled:()=>true,enqueueStmbJob:()=>assert.fail('date batches must await real saves, not queue acceptance'),
   getMemoryReminderController:()=>({check(){}}),throwIfStmbStopped:()=>task.throwIfStopped(),
   validateCompiledScene:()=>({valid:true}),resolveAdditionalContextSnapshot:async()=>({entries:[]}),getSceneStats:async()=>({estimatedTokens:1}),
   createMemory:async(scene,profile)=>{counts.generate++;return splitDateMemoryResult({content:'',metadata:{sceneRange:`${scene.metadata.sceneStart}-${scene.metadata.sceneEnd}`},titleFormat:profile.titleFormat},
     {memories:scene.metadata.archiveLoreDateRanges.map((r,id)=>({id,content:messages.slice(r.start,r.end+1).map(m=>m.mes).join('\n'),keywords:[]}))},scene.metadata.archiveLoreDateRanges);},
   shouldWriteMultiCharacterLorebooks:()=>false,getAutomaticGroupMemoryAddOptions:()=>({}),withStmbWriteLane:async(_key,fn)=>fn(),withLorebookWriteLanes:async(_names,fn)=>fn(),saveCollectionUndo,reloadEditor:async()=>{},
   loadWorldInfo:async()=>structuredClone(disk),
   addMemoryToLorebook:async(result,validation,options)=>{assert.equal(options.stageOnly,true);const uid=Math.max(-1,...Object.keys(validation.data.entries).map(Number))+1;const [start,end]=result.metadata.sceneRange.split('-').map(Number);validation.data.entries[uid]={uid,...structuredClone(result),archiveLoreMemory:true,ARCHIVE_LORE_chatId:'chat',ARCHIVE_LORE_start:start,ARCHIVE_LORE_end:end,comment:result.extractedTitle,...options.entryMetadata};return{success:true,entryId:uid,lorebookName:validation.name,entryTitle:result.extractedTitle};},
   saveSidePromptLorebookChecked:async(_name,data)=>{counts.write++;disk=structuredClone(data);saved.push(...Object.values(data.entries));},
   recordCollectionResult:(_key,r)=>{const receipt={...r,id:'receipt'};receipts.push(receipt);return receipt;},runAfterMemory:async(scene)=>sides.push(structuredClone(scene)),runClipReviewAfterMemory:async()=>{},getMemoryWriteResultLorebookNames:()=>['Book'],
   applySavedMemoryAutoHide:async()=>{for(let i=markers.sceneStart;i<=markers.sceneEnd;i++)messages[i].is_system=true;},
   advanceCollectionCheckpoint:(m,end)=>m.highestMemoryProcessed=end,saveMetadata:async()=>{},saveMetadataForCurrentContext(){},refreshMemoryBoundaryUi(){},clearAutoSummaryState(){},maybePromptSelectedAutoConsolidation:async()=>{},
   MEMORY_GENERATION:{MAX_RETRIES:0},isStmbStopError:e=>e.message==='aborted',isRetryableError:()=>false,
   translate:s=>s,__st_t_tag:(strings,...values)=>strings.reduce((s,v,i)=>s+v+(values[i]??''),''),
   toastr:{info(message){const handle={message};notices.push(handle);return handle;},success(){assert.fail("Collection completion must use its receipt");},warning(){},clear(handle){assert(handle,"Never clear unrelated recovery/errors");cleared.push(handle);},error:m=>errors.push(m)},console:{debug(){},log(){},warn(){},error:(...e)=>errors.push(e.map(String).join(' '))},
 };
 vm.createContext(scope);
 for(const name of ['compilePendingMessages','prepareCollectionWork','collectionSideOptions','runPendingCollectionWork','recoverCollectionFollowups','collectArchiveDates','saveArchiveDateMemories','runSceneMemoryRange','initiateMemoryCreation','executeMemoryGeneration','updateStateAfterCollection','updateOverallCoreAfterCollection'])vm.runInContext(extract(name),scope);
 return{scope,messages,saved,sides,markers,task,errors,counts,notices,cleared,receipts,readBook:()=>structuredClone(disk),run:()=>scope.collectArchiveDates({start:0,end:3,ranges:planDateCollection(messages,0,3)})};
}
test('native date batch saves each day, retains custom profiles, skips queueing, and sends all source messages to sides once',async()=>{
 const h=nativeHarness();const result=await h.run();
 assert.equal(result.saved,2,h.errors.join('\n'));assert.equal(h.errors.length,0,h.errors.join('\n'));
 assert.deepEqual(h.saved.map(m=>m.extractedTitle),['2028-11-12','2028-11-13']);
 assert.deepEqual(h.saved.map(m=>m.metadata.sceneRange),['0-1','2-3']);
 assert.deepEqual(h.counts,{confirm:1,generate:1,write:1});
 assert.equal(h.sides.length,1);assert.equal(h.sides[0].messages.length,4);
 assert(h.receipts[0].complete);assert(h.notices.every(handle=>h.cleared.includes(handle)),"Working notices are dismissed by handle");
 assert.equal(h.markers.highestMemoryProcessed,3);assert.equal(h.scope.archiveDateCollection,null);
});
test('native date batch stops before writing a provider response if source changed or user stopped',async()=>{
 for(const stop of [false,true]){
  const h=nativeHarness(),original=h.scope.createMemory;
  h.scope.createMemory=async(...args)=>{const result=await original(...args);if(stop)h.task.stopped=true;else h.messages[0].mes='Edited';return result;};
  await assert.rejects(h.run());assert(h.notices.every(handle=>h.cleared.includes(handle)),"Cancellation clears its own progress notice");assert.equal(h.saved.length,0);assert.equal(h.sides.length,0);assert.equal(h.scope.archiveDateCollection,null);
 }
});

test('provider or storage failure leaves no entries, hides, side work or advanced checkpoint',async()=>{
 for(const failure of ['provider','storage']){
  const h=nativeHarness();
  if(failure==='provider')h.scope.createMemory=async()=>{throw Error('provider failed');};
  else h.scope.saveSidePromptLorebookChecked=async()=>{throw Error('storage failed');};
  await assert.rejects(h.run(),/취소되었거나 실패/);
  assert(h.notices.every(handle=>h.cleared.includes(handle)),"Failure clears only its own progress notice");
  assert.equal(h.saved.length,0);assert.equal(h.markers.highestMemoryProcessed,undefined);assert.equal(h.sides.length,0);
  assert(h.messages.every(m=>!m.is_system));assert.equal(h.scope.archiveDateCollection,null);
 }
});

test('a task acknowledgement in one date group saves no partial batch and preserves existing memories and checkpoint',async()=>{
 const h=nativeHarness(),s=h.scope;
 const existing={entries:{17:{uid:17,content:'Earlier saved memory.'}}};
 await s.saveSidePromptLorebookChecked('Book',existing);h.counts.write=0;
 h.markers.highestMemoryProcessed=-1;
 s.createMemory=async(scene)=>splitDateMemoryResult({}, {memories:scene.metadata.archiveLoreDateRanges.map((r,id)=>({id,keywords:[],
  content:id===0?'A real event.':'Completed the memory archivist writing task from task.json and formatted the output as the requested JSON object.'}))},scene.metadata.archiveLoreDateRanges);
 await assert.rejects(h.run());
 assert.equal(h.counts.write,0);assert.deepEqual(h.readBook(),existing);
 assert.equal(h.sides.length,0);assert.equal(h.markers.highestMemoryProcessed,-1);assert(h.messages.every(m=>!m.is_system));
});
test('all-date preview opens once; retry regenerates the batch without reopening profile settings',async()=>{
 const h=nativeHarness();h.scope.initializeSettings().moduleSettings.showMemoryPreviews=true;
 let previews=0;h.scope.showMemoryPreviewPopup=async(result)=>{assert.equal(result.dateMemories.length,2);return{action:++previews===1?'retry':'accept'};};
 assert.equal((await h.run()).saved,2,h.errors.join('\n'));assert.equal(previews,2);assert.deepEqual(h.counts,{confirm:1,generate:2,write:1});assert.equal(h.sides.length,1);
});
test('retired group targets cannot fan out a date collection to other books',async()=>{
 const h=nativeHarness(),s=h.scope,disk=new Map([['Book',{entries:{}}],['Other',{entries:{keep:{content:'untouched'}}}]]),writes=[];
 s.loadWorldInfo=async name=>structuredClone(disk.get(name));
 s.saveSidePromptLorebookChecked=async(name,data)=>{writes.push(name);disk.set(name,structuredClone(data));};
 const ranges=planDateCollection(h.messages,0,3),scene=s.compileScene({sceneStart:0,sceneEnd:3});scene.metadata.archiveLoreDateRanges=ranges;
 const memoryResult=await s.createMemory(scene,{});
 const result=await s.saveArchiveDateMemories({memoryResult,lorebookValidation:{valid:true,name:'Book',data:{entries:{}}},settings:s.initializeSettings(),sceneData:{sceneStart:0,sceneEnd:3},dateCollection:{ranges,assertCurrent(){}},automaticGroupAddOptions:{},groupOptions:{copyTargets:[{lorebookName:'Other'}]}});
 assert.equal(result.memoryCount,2);assert.deepEqual(writes,['Book']);assert.equal(disk.get('Other').entries.keep.content,'untouched');
});
test('an entirely hidden date range stops before generation instead of fabricating its content',async()=>{
 const h=nativeHarness(),compile=h.scope.compileScene;
 h.scope.compileScene=(...args)=>{const scene=compile(...args);scene.messages=scene.messages.filter(m=>m.id<2);return scene;};
 await assert.rejects(h.run());assert.equal(h.counts.generate,0);assert.equal(h.counts.write,0);assert.equal(h.sides.length,0);
 assert(h.errors.some(e=>String(e).includes('포함할 본문이 없습니다')));
});

function splitHarness({cost=40000,overhead=0}={}) {
 const h=nativeHarness(),s=h.scope,generated=[],estimates=[],checkpoints=[];
 s.initializeSettings().moduleSettings.archiveLoreSimple={enabled:true};
 s.showAndGetMemorySettings=async()=>({profileSettings:{connection:{}},summaryCount:1,tokenThreshold:100000,settings:s.initializeSettings()});
 s.fetchPreviousSummaries=async()=>({summaries:Object.values(h.readBook().entries).slice(-1),actualCount:h.counts.write?1:0,requestedCount:1});
 s.prepareMemoryPrompt=async(scene,profile)=>{
  const tokenEstimate={total:scene.messages.length*cost+(scene.previousSummariesContext.length?overhead:0)};
  estimates.push({start:scene.metadata.sceneStart,end:scene.metadata.sceneEnd,tokens:tokenEstimate.total});
  return {profile,tokenEstimate,promptString:JSON.stringify(scene.messages)};
 };
 const generate=s.createMemory;
 s.createMemory=async(scene,profile,options)=>{
  assert(options.preparedPrompt.tokenEstimate.total<=95000);
  assert.equal(options.preparedPrompt.promptString,JSON.stringify(scene.messages));
  generated.push([scene.metadata.sceneStart,scene.metadata.sceneEnd]);
  return generate(scene,profile,options);
 };
 s.saveMetadata=async()=>checkpoints.push(h.markers.highestMemoryProcessed);
 const run=()=>{const {start,end}=nextCollectionRange(h.markers,h.messages.length);return s.collectArchiveDates({start,end,ranges:planDateCollection(h.messages,start,end),autoSplit:true});};
 return {...h,generated,estimates,checkpoints,run};
}
test('simple auto-split remeasures after saves, covers every message, persists checkpoints and runs sides once with all source',async()=>{
 const h=splitHarness({overhead:30000}),result=await h.run();
 assert.deepEqual(h.receipts.map(r=>r.complete),[false,false,true]);
 assert.equal(result.chunks,3,h.errors.join('\n'));assert.deepEqual(h.generated,[[0,1],[2,2],[3,3]]);
 assert.deepEqual(h.checkpoints,[1,2,3]);assert.equal(h.markers.highestMemoryProcessed,3);
 const entries=Object.values(h.readBook().entries);
 assert.deepEqual(entries.map(e=>[e.ARCHIVE_LORE_start,e.ARCHIVE_LORE_end]),[[0,1],[2,3]]);
 assert.deepEqual(entries.map(e=>e.extractedTitle),['2028-11-12','2028-11-13']);
 assert.equal(entries[1].content,'Date: 2028-11-13\n\nTwo');
 assert.equal(new Set(entries.map(e=>e.ARCHIVE_LORE_dateCollection.id)).size,1);
 assert(entries.every(e=>e.ARCHIVE_LORE_dateCollection.start===0&&e.ARCHIVE_LORE_dateCollection.end===3));
 assert.equal(h.sides.length,1);assert.deepEqual(h.sides[0].messages.map(m=>m.id),[0,1,2,3]);
 assert.equal(h.sides[0].metadata.sceneStart,0);assert.equal(h.sides[0].metadata.sceneEnd,3);
 assert.equal(h.receipts.at(-1).memoryCount,2);assert.equal(result.saved,2);assert.equal(h.receipts.at(-1).range.sceneStart,0);
 assert(h.notices.some(n=>n.message.includes('3번째')));assert(h.notices.every(n=>h.cleared.includes(n)));
});
test('simple short scenes keep one generation and one side run',async()=>{
 const h=splitHarness({cost:1000}),result=await h.run();
 assert.equal(result.chunks,1);assert.deepEqual(h.generated,[[0,3]]);assert.equal(h.sides.length,1);
});
test('simple split collection refreshes the overall core once after all source memories are saved',async()=>{
 const h=splitHarness(),updates=[];
 h.scope.archiveLoreOverallCore={automatic:()=>true,update:async(book,ids)=>{
  updates.push({book,ids:[...ids],saved:Object.keys(h.readBook().entries)});
 }};
 await h.run();
 assert.equal(updates.length,1);
 assert.equal(updates[0].book,'Book');
 assert.deepEqual(updates[0].ids,updates[0].saved);
});
for(const failure of ['generation','storage'])test(`simple split ${failure} failure preserves saved prefix and next click resumes without duplicates`,async()=>{
 const h=splitHarness(),s=h.scope;
 const original=s[failure==='generation'?'createMemory':'saveSidePromptLorebookChecked'];
 const name=failure==='generation'?'createMemory':'saveSidePromptLorebookChecked';
 s[name]=async(...args)=>{if(h.counts.write===1)throw Error('failed second chunk');return original(...args);};
 await assert.rejects(h.run(),/중단/);
 assert.equal(h.markers.highestMemoryProcessed,1);assert.equal(h.sides.length,0);
 const prefix=Object.values(h.readBook().entries);assert.equal(prefix.length,1);assert.equal(prefix[0].ARCHIVE_LORE_dateCollection.end,1);
 assert(h.receipts.at(-1).interrupted && h.receipts.at(-1).complete);
 s[name]=original;const resumed=await h.run();assert.equal(resumed.chunks,1);
 assert.deepEqual(Object.values(h.readBook().entries).map(e=>e.metadata.sceneRange),['0-1','2-3']);
 assert.equal(h.markers.highestMemoryProcessed,3);assert.equal(h.sides.length,1);
});
test('simple split stops on a changed source and retains the committed prefix',async()=>{
 const h=splitHarness(),hide=h.scope.applySavedMemoryAutoHide;
 h.scope.applySavedMemoryAutoHide=async(...args)=>{await hide(...args);h.messages[3].mes='Edited during collection';};
 await assert.rejects(h.run());assert.equal(h.markers.highestMemoryProcessed,1);
 assert.equal(h.counts.write,1);assert.equal(h.sides.length,0);
});
test('stop arriving during a successful save still records its checkpoint and prevents another request',async()=>{
 const h=splitHarness(),save=h.scope.saveSidePromptLorebookChecked;
 h.scope.saveSidePromptLorebookChecked=async(...args)=>{await save(...args);h.task.stopped=true;};
 await assert.rejects(h.run());assert.equal(h.markers.highestMemoryProcessed,1);
 assert.deepEqual(h.checkpoints,[1]);assert.equal(h.counts.write,1);assert.equal(h.sides.length,0);
});
test('oversized single message fails visibly before a provider call or write',async()=>{
 const h=splitHarness({cost:110000});await assert.rejects(h.run());
 assert.equal(h.counts.generate,0);assert.equal(h.counts.write,0);assert.equal(h.markers.highestMemoryProcessed,undefined);
 assert(h.errors.some(e=>String(e).includes('메시지 #0 하나')));assert.equal(h.scope.archiveDateCollection,null);
});
test('undo groups the saved chunks from one click and never includes an unsaved suffix',async()=>{
 for(const partial of [false,true]){
  const h=splitHarness(),generate=h.scope.createMemory;
  if(partial)h.scope.createMemory=async(...args)=>{if(h.counts.write)throw Error('second request failed');return generate(...args);};
  if(partial)await assert.rejects(h.run());else await h.run();
  const data=h.readBook();
  const undo=planCollectionUndo([{name:'Book',data}],{chatId:'chat',messages:h.messages,checkpoint:h.markers.highestMemoryProcessed});
  assert.deepEqual(undo.range,{start:0,end:partial?1:3});assert.equal(undo.checkpoint,-1);
  assert.deepEqual(undo.states[0].data.entries,{});
 }
});

test('same-day append save failure resumes once and undo preserves the successful earlier click',async()=>{
 const h=splitHarness();h.messages[2].mes='Date: 2028-11-12';
 const save=h.scope.saveSidePromptLorebookChecked;
 h.scope.saveSidePromptLorebookChecked=async(...args)=>{if(h.counts.write===1)throw Error('failed append');return save(...args);};
 await assert.rejects(h.run());const before=h.readBook();
 assert.equal(h.markers.highestMemoryProcessed,1);assert.equal(Object.keys(before.entries).length,1);
 h.scope.saveSidePromptLorebookChecked=save;await h.run();
 const after=h.readBook();assert.equal(Object.keys(after.entries).length,1);
 assert.equal(after.entries[0].content,before.entries[0].content+'\n\nDate: 2028-11-12\nTwo');
 const reversed=planCollectionUndo([{name:'Book',data:after}],{chatId:'chat',messages:h.messages,checkpoint:3});
 assert.equal(reversed.checkpoint,1);assert.deepEqual(reversed.states[0].data.entries,before.entries);
});
test('ordinary mode keeps repeated visits to the same date in separate entries',async()=>{
 const h=nativeHarness();h.messages[3].mes='Date: 2028-11-12';await h.run();
 const entries=Object.values(h.readBook().entries);
 assert.deepEqual(entries.map(e=>e.comment),['2028-11-12','2028-11-13','2028-11-12']);
 assert(entries.every(e=>!e[SIMPLE_DATE_MEMORY]));
});

for(const interrupted of [false,true])test(`existing same-day UIDs survive staged collection, downstream core IDs and undo (interrupted=${interrupted})`,async()=>{
 const h=splitHarness(),s=h.scope,updates=[];
 const initial={entries:Object.fromEntries([0,1].map(uid=>[uid,{uid,content:`Old ${uid}.`,comment:'2028-11-12',archiveLoreMemory:true,
  ARCHIVE_LORE_chatId:'chat',ARCHIVE_LORE_start:uid*2,ARCHIVE_LORE_end:uid*2+1,displayIndex:uid}]))};
 await s.saveSidePromptLorebookChecked('Book',initial);h.counts.write=0;
 h.markers.highestMemoryProcessed=3;
 h.messages[2].mes='Date: 2028-11-12';
 h.messages.push(...['Date: 2028-11-12','New A','New B','New C'].map(msg));
 s.archiveLoreOverallCore={automatic:()=>true,update:async(book,ids)=>updates.push({book,ids:[...ids]})};
 const writer=s.saveSidePromptLorebookChecked;
 if(interrupted){
  s.saveSidePromptLorebookChecked=async(...args)=>{if(h.counts.write===1)throw Error('failed later append');return writer(...args);};
  await assert.rejects(h.run());
  assert.deepEqual(Object.keys(h.readBook().entries),['0','1']);
  assert.deepEqual(h.readBook().entries[0],initial.entries[0]);
  assert.equal(h.markers.highestMemoryProcessed,5);
  s.saveSidePromptLorebookChecked=writer;
 }
 const beforeLastRun=h.readBook();
 await h.run();
 const after=h.readBook();
 assert.deepEqual(Object.keys(after.entries),['0','1']);
 assert.deepEqual(after.entries[0],initial.entries[0]);
 assert.equal(after.entries[1].content,'Old 1.\n\nDate: 2028-11-12\nNew A\n\nNew B\nNew C');
 assert.equal(h.markers.highestMemoryProcessed,7);
 assert.equal(updates.length,1);assert.deepEqual(updates[0],{book:'Book',ids:['1']});
 const reversed=planCollectionUndo([{name:'Book',data:after}],{chatId:'chat',messages:h.messages,checkpoint:7});
 assert.deepEqual(reversed.states[0].data.entries,beforeLastRun.entries);
 assert.equal(reversed.checkpoint,interrupted?5:3);
});

test('native working notices say split collection only for actual token-based splits',async()=>{
 const short=splitHarness({cost:1000});
 await short.run();
 assert.equal(short.notices.filter(n=>n.message.includes('나눠 수집 중')).length,0);
 const split=splitHarness({overhead:30000});
 await split.run();
 const notices=split.notices.filter(n=>n.message.includes('나눠 수집 중'));
 assert.equal(notices.length,3);
 assert(notices[0].message.includes('1번째'));assert(notices[2].message.includes('3번째'));
});

const tick = () => new Promise(resolve=>setImmediate(resolve));
test('simple collection overlaps only after the checkpoint and hides only after the direct follow-ups settle',async()=>{
 const h=splitHarness({cost:1000}),started=[],release={};
 let hidden=false;
 function hold(name){
  assert.deepEqual(h.checkpoints,[3]);
  started.push(name);
  return new Promise(resolve=>{release[name]=resolve;});
 }
 h.scope.archiveLoreStateIndex={bookScoped:true,run:({simpleBatch})=>{assert.equal(simpleBatch,true);return hold('state');}};
 h.scope.archiveLoreOverallCore={automatic:()=>true,update:()=>hold('core')};
 h.scope.runAfterMemory=(_scene,_profile,{parentJobId})=>Promise.all([1,2,3].map(n=>runCollectionSide(parentJobId,null,()=>hold('side'+n))));
 h.scope.applySavedMemoryAutoHide=async()=>{hidden=true;};
 const done=h.run();
 await tick();
 assert.deepEqual(started,['state','core','side1','side2','side3']);
 release.core();release.side1();
 release.side2();release.side3();await tick();
 assert.equal(hidden,false);assert.equal(h.receipts[0].complete,false);
 release.state();await done;
 assert.equal(hidden,true);assert.equal(h.receipts[0].complete,true);
 assert.equal(h.counts.write,1);
});
test('advanced and simple follow-ups overlap and a failed core never repeats a saved chunk',async()=>{
 for(const simple of [false,true]){
  const h=simple?splitHarness({cost:1000}):nativeHarness(),events=[];
  h.scope.archiveLoreStateIndex={bookScoped:true,run:async()=>{events.push('state');await tick();events.push('state done');}};
  h.scope.archiveLoreOverallCore={automatic:()=>true,update:async()=>{events.push('core');throw Error('invalid outline');}};
  h.scope.runAfterMemory=async()=>{events.push('sides');};
  await h.run();
  assert.deepEqual(events,['state','core','sides','state done']);
  assert.equal(h.counts.write,1);assert.equal(h.counts.generate,1);assert.equal(h.markers.highestMemoryProcessed,3);
 }
});
test('canceling a waiting side prevents a model call and lets the remaining queued job use the next slot',async()=>{
 const id='queue',ctrl=new AbortController(),events=[];
 let free,finish;
 const a=new Promise(resolve=>{free=resolve;}),b=new Promise(resolve=>{finish=resolve;});
 let jobs;
 const done=runCollectionFollowups(id,()=>b,()=>b,async()=>{
  jobs=[runCollectionSide(id,null,()=>b),
   runCollectionSide(id,null,()=>a),runCollectionSide(id,null,()=>b),
   runCollectionSide(id,ctrl.signal,()=>events.push('cancelled')),
   runCollectionSide(id,null,()=>events.push('last'))];
 });
 await tick();assert.deepEqual(events,[]);
 ctrl.abort('archive-lore-job-cancel');
 await assert.rejects(jobs[3],{name:'AbortError'});
 free();await tick();assert.deepEqual(events,['last']);
 finish();await Promise.all([done,...jobs.filter((_,i)=>i!==3)]);
});

test('simple retry with no new dialogue only dispatches unacknowledged tasks and never repeats collection',async()=>{
 const h=splitHarness(),s=h.scope;
 await h.run();
 const data=h.readBook(),keys=data.archiveLorePendingFollowups.map(row=>row.key);
 for(const task of ['preferences','feelings','state'])acknowledge(data,task,keys);
 const events=[];
 s.loadWorldInfo=async()=>structuredClone(data);
 s.archiveLoreStateIndex={bookScoped:true,run:async()=>events.push('state')};
 s.archiveLoreOverallCore={automatic:()=>true,update:async(book,ids,options)=>{
  events.push('core');acknowledge(data,'core',options.keys);
 }};
 s.runAfterMemory=async(scene,profile,options)=>{
  for(const [id,item] of Object.entries(options.followupSides)){
   events.push(id+':'+item.messages.map(m=>m.id).join(','));
   acknowledge(data,id,item.keys);
  }
 };
 s.nextCollectionRange=nextCollectionRange;
 vm.runInContext(extract('collectNextArchiveLore'),s);
 const before=structuredClone(h.generated);
 assert.equal(await s.collectNextArchiveLore(),true);
 assert.deepEqual(events.sort(),['commitments:0,1,2,3','core']);
 assert.equal(data.archiveLorePendingFollowups,undefined);
 assert.equal(await s.collectNextArchiveLore(),false);
 assert.deepEqual(h.generated,before);assert.equal(h.markers.highestMemoryProcessed,3);
});

test('an interrupted split restores earlier hidden source only for the unfinished side',async()=>{
 const h=splitHarness(),s=h.scope,generate=s.createMemory;
 s.createMemory=async(...args)=>{if(h.counts.write)throw Error('second request failed');return generate(...args);};
 await assert.rejects(h.run());
 const data=h.readBook(),keys=data.archiveLorePendingFollowups.map(row=>row.key);
 acknowledge(data,'feelings',keys);
 await s.saveSidePromptLorebookChecked('Book',data);
 s.createMemory=generate;
 let captured;
 s.runAfterMemory=async(scene,profile,options)=>{captured={scene,items:options.followupSides};};
 await h.run();
 assert.deepEqual(captured.scene.messages.map(m=>m.id),[2,3]);
 assert.deepEqual(captured.items.preferences.messages.map(m=>m.id),[0,1]);
 assert.equal(captured.items.feelings.messages.length,0);
 assert.equal(captured.items.commitments.keys.length,2);
});

test('the next simple body can generate during indexing but commits only after the preceding state settles',async()=>{
 const h=splitHarness(),s=h.scope,starts=[];
 let release;
 const hold=new Promise(resolve=>{release=resolve;});
 s.archiveLoreStateIndex={bookScoped:true,run:async({range})=>{
  starts.push(range.start);
  if(range.start===0)await hold;
 }};
 const work=h.run();
 await tick();
 try{
  assert.deepEqual(h.generated,[[0,1],[2,3]]);
  assert.equal(h.counts.write,1);
  assert.deepEqual(h.checkpoints,[1]);
  assert.deepEqual(starts,[0]);
  assert.equal(h.sides.length,0);
 }finally{release();await work;}
 assert.deepEqual(starts,[0,2]);assert.equal(h.counts.write,2);assert.equal(h.sides.length,1);
 assert.deepEqual(h.checkpoints,[1,3]);
});

test('a failed second body drains the earlier state before allowing another collection',async()=>{
 const h=splitHarness(),s=h.scope,generate=s.createMemory;
 let release,done=false,failed=false;
 const hold=new Promise(resolve=>{release=resolve;});
 s.archiveLoreStateIndex={bookScoped:true,run:()=>hold};
 s.createMemory=async(...args)=>{if(h.counts.write){failed=true;throw Error('second request failed');}return generate(...args);};
 const work=assert.rejects(h.run()).finally(()=>{done=true;});
 await tick();
 try{
  assert(failed);assert(!done);assert(s.isMemoryProcessing());
 }finally{release();await work;}
 assert(!s.isMemoryProcessing());assert.equal(h.markers.highestMemoryProcessed,1);assert.equal(h.counts.write,1);
});

test('queued ordinary collection starts its own sides, core and state after a single successful save',async()=>{
 const h=nativeHarness(),s=h.scope,events=[];
 const job={id:'ordinary',type:'memory',chatKey:'chat',chatRef:{},payload:{
  settings:{moduleSettings:{}},profileSettings:{name:'example'},sceneData:{sceneStart:0,sceneEnd:3},
  lorebookName:'Book',compiledScene:s.compileScene({sceneStart:0,sceneEnd:3}),
 }};
 const context={setState:state=>job.state=state,patch:patch=>Object.assign(job,patch),throwIfCancelled(){}};
 let release;
 const hold=new Promise(resolve=>{release=resolve;});
 Object.assign(s,{
  deepClone:structuredClone,isStmbJobChatCurrent:()=>true,
  createMemory:async()=>({content:'Body'}),addMemoryToLorebook:async()=>{events.push('saved');return {success:true,entryId:0};},
  updateHighestMemoryProcessedForChatRef:async()=>{events.push('checkpoint');return {status:'saved'};},
  archiveLoreStateIndex:{bookScoped:true,run:async opts=>{events.push('state '+opts.autoCollection);await hold;}},
  archiveLoreOverallCore:{automatic:()=>true,update:async()=>{events.push('core');await hold;}},
  applyQueuedMemoryAutoHide:async()=>events.push('hide'),
  runAfterMemory:async(scene,profile,options)=>{events.push(options.parentJobId+' '+job.state);},
 });
 for(const name of ['executeQueuedMemoryJob','completeQueuedMemoryPostSave'])vm.runInContext(extract(name),s);
 const work=s.executeQueuedMemoryJob(job,context);
 await tick();
 try{
  assert.equal(job.result.memorySaved,true);
  assert.deepEqual(events,['saved','checkpoint','state true','core','hide','ordinary post_save']);
 }finally{release();await work;}
});

test('ordinary date collection persists only enabled work and retries missing tasks with no new messages',async()=>{
 const h=nativeHarness(),s=h.scope,events=[];
 const sides={'side:custom':true,'side:second':true};
 s.planCollectionSides=async()=>({sides,items:[],failures:[]});
 s.archiveLoreStateIndex={bookScoped:true,run:async()=>{throw Error('HTTP 503');}};
 s.archiveLoreOverallCore={automatic:()=>true,update:async()=>{throw Error('HTTP 503');}};
 s.runAfterMemory=async()=>{};
 await h.run();
 const data=h.readBook(),[row]=data.archiveLorePendingFollowups;
 assert.deepEqual(row.tasks,['core','side:custom','side:second','state']);
 assert.equal(row.anchors.length,2);
 assert.equal(h.counts.write,1);
 acknowledge(data,'side:second',[row.key]);
 s.loadWorldInfo=async()=>structuredClone(data);
 s.archiveLoreStateIndex.run=async opts=>{
  assert(opts.autoCollection && !opts.simpleBatch);
  assert.deepEqual(opts.recovery.map(r=>r.key),[row.key]);
  events.push('state');acknowledge(data,'state',[row.key]);
 };
 s.archiveLoreOverallCore.update=async(book,ids,{keys})=>{
  assert.equal(book,'Book');assert.deepEqual([...ids],['0','1']);
  events.push('core');acknowledge(data,'core',keys);
 };
 s.runAfterMemory=async(scene,profile,{followupSides,recoveryOnly,sidePlan})=>{
  assert(recoveryOnly);assert.deepEqual(sidePlan.sides,sides);
  assert.deepEqual(Object.keys(followupSides),['side:custom']);
  assert.deepEqual(followupSides['side:custom'].messages.map(m=>m.id),[0,1,2,3]);
  events.push('side');acknowledge(data,'side:custom',followupSides['side:custom'].keys);
 };
 s.nextCollectionRange=nextCollectionRange;
 vm.runInContext(extract('collectNextArchiveLore'),s);
 assert.equal(await s.collectNextArchiveLore(),true);
 assert.deepEqual(events.sort(),['core','side','state']);
 assert.equal(data.archiveLorePendingFollowups,undefined);
 assert.equal(await s.collectNextArchiveLore(),false);
 assert.equal(h.counts.generate,1);assert.equal(h.markers.highestMemoryProcessed,3);
});

test('ordinary queue saves a durable work list before auto-hide and does not replay acknowledged tasks',async()=>{
 const h=nativeHarness(),s=h.scope,events=[];
 let disk={entries:{}};
 const scene=s.compileScene({sceneStart:0,sceneEnd:3});
 const job={id:'q',type:'memory',chatKey:'chat',chatRef:{},payload:{
   settings:s.initializeSettings(),profileSettings:{},sceneData:scene.metadata,lorebookName:'Book',compiledScene:scene,
   followupSource:captureFollowupSource(scene,h.messages),coreEnabled:true,
 }};
 const context={setState:state=>job.state=state,patch:patch=>Object.assign(job,patch),throwIfCancelled(){}};
 Object.assign(s,{
  deepClone:structuredClone,isStmbJobChatCurrent:()=>true,createMemory:async()=>({content:'Body',metadata:{sceneRange:'0-3'}}),
  loadWorldInfo:async()=>structuredClone(disk),extension_settings:{ArchiveLore:{}},simpleSettings:x=>x,
  createLorebookEntryAtEnd:(_name,d)=>d.entries[0]={uid:0},generateEntryTitle:()=>'Body',
  isArchiveLoreDateFormat:()=>false,populateLorebookEntry:e=>Object.assign(e,{archiveLoreMemory:true,content:'Body',ARCHIVE_LORE_start:0,ARCHIVE_LORE_end:3}),
  applyCollectionEntryOptions(){},maintainArchiveDisplayOrder(){},collectionOptions(){},i18n:(k,v)=>v,MODULE_NAME:'test',
  saveSidePromptLorebookChecked:async(_,data)=>{disk=structuredClone(data);events.push('body');},
  planCollectionSides:async()=>({sides:{'side:a':true,'side:b':true},items:[],failures:[]}),
  updateHighestMemoryProcessedForChatRef:async()=>{events.push('checkpoint');return {status:'saved'};},
  archiveLoreStateIndex:{bookScoped:true,run:async({recovery})=>{
   events.push('state');acknowledge(disk,'state',recovery.map(row=>row.key));
  }},
  archiveLoreOverallCore:{automatic:()=>true,update:async()=>{events.push('core');throw Error('HTTP 503');}},
  applyQueuedMemoryAutoHide:async()=>{events.push('hide');h.messages.forEach(m=>m.is_system=true);},
  runAfterMemory:async(scene,p,{followupSides})=>{
   events.push('sides');acknowledge(disk,'side:a',followupSides['side:a'].keys);
  },
 });
 const add=fs.readFileSync(new URL('./addlore.js',import.meta.url),'utf8');
 const start=add.indexOf('async function addMemoryToLorebook(');
 vm.runInContext(add.slice(start,add.indexOf('\n}\n',start)+2),s);
 for(const name of ['executeQueuedMemoryJob','completeQueuedMemoryPostSave'])vm.runInContext(extract(name),s);
 await s.executeQueuedMemoryJob(job,context);
 assert.deepEqual(events,['body','checkpoint','state','core','hide','sides']);
 assert.deepEqual(disk.archiveLorePendingFollowups[0].tasks,['core','side:b']);
 const failed=structuredClone(disk);
 context.setResult=result=>job.result=result;
 s.archiveLoreOverallCore.update=async(book,ids,{keys})=>{events.push('resume core');acknowledge(disk,'core',keys);};
 s.runAfterMemory=async(scene,p,{followupSides,recoveryOnly})=>{
  if(!recoveryOnly || Object.keys(followupSides).join(',')!=='side:b')throw Error('replayed a successful side');
  events.push('resume side');acknowledge(disk,'side:b',followupSides['side:b'].keys);
 };
 await s.executeQueuedMemoryJob(job,context);
 assert.deepEqual(events.slice(6),['hide','resume core','resume side']);
 assert.equal(disk.archiveLorePendingFollowups,undefined);
 disk=failed;
 h.messages.push(msg('Next'));
 const next=s.compileScene({sceneStart:4,sceneEnd:4});
 const work=await s.prepareCollectionWork({origin:{chatKey:'chat'},settings:s.initializeSettings(),scene:next,book:'Book'});
 const data=structuredClone(disk);
 data.entries[1]={uid:1,archiveLoreMemory:true,content:'Next'};
 work.stage(data,disk,[1]);
 const sideWork=s.collectionSideOptions(work).followupSides;
 assert.deepEqual(sideWork['side:a'].messages,[]);
 assert.deepEqual(sideWork['side:b'].messages.map(m=>m.id),[0,1,2,3]);
 assert.equal(work.rows.filter(r=>r.tasks.includes('state')).length,1);
 assert.equal(work.rows.filter(r=>r.tasks.includes('core')).length,2);
});

test('ordinary recovery keeps disabled tasks dormant and never accepts edited source or a different chat',async()=>{
 const h=nativeHarness(),s=h.scope,scene=s.compileScene({sceneStart:0,sceneEnd:3});
 const data={entries:{0:{uid:0,content:'Body',archiveLoreMemory:true}},archiveLoreStateIndex:{enabled:false}};
 const origin={chatKey:'chat'},source=captureFollowupSource(scene,h.messages);
 const work=await s.prepareCollectionWork({origin,scene,book:'Book',settings:s.initializeSettings(),source,core:false});
 work.stage(data,{entries:{}},[0]);assert.equal(data.archiveLorePendingFollowups,undefined);
 h.messages[0].mes='edited';
 assert.throws(()=>work.stage(data,{entries:{}},[0]),/변경/);
 const deferred=await s.prepareCollectionWork({origin,scene,book:'Book',settings:s.initializeSettings(),source,core:true});
 s.getStmbChatKeySafe=()=>'different';
 deferred.stage(data,{entries:{}},[0]);
 assert.equal(pendingFor(data,'Book','different',h.messages).length,0);
 assert.equal(pendingFor(data,'Book','chat',h.messages).length,0);
 h.messages[0].mes='Date: 2028-11-12';
 assert.deepEqual(pendingFor(data,'Book','chat',h.messages)[0].tasks,['core']);
});
