import { simpleSettings } from './lore-simple-mode.js';
import {isRetiredStockPrompt} from './lore-retired-prompts.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { compressionIdResolver, mergeCompressionSummaries, isEligibleManualCompressionEntry, getCompressionTitle, selectNonOverlappingCompressionEntries } from './manualCompressionPolicy.js';
import { getEntrySummaryTier, getSummaryTierLabel, getSourceTierForTarget, isEligibleSummarySourceEntry } from './summaryTiers.js';

const entry = (uid, extra = {}) => ({uid, content: `Memory ${uid}`, ...extra});
const summary = (uid, tier, sources) => entry(uid, {archiveLoreMemory:true,archiveLoreSummary:true,archiveLoreSummaryTier:tier,archiveLoreSourceEntryUids:sources});

test('manual compression accepts ordinary lorebook text and mixed summary tiers without changing automatic eligibility', () => {
  const entries=[entry(1),entry(2,{archiveLoreMemory:true}),summary(3,1,['10']),summary(4,5,['20']),entry(5,{disable:true}),entry(6,{content:' '})];
  assert.deepEqual(entries.filter(isEligibleManualCompressionEntry).map(e=>e.uid),[1,2,3,4]);
  assert.deepEqual(entries.filter(e=>isEligibleSummarySourceEntry(e,0)).map(e=>e.uid),[2]);
  const compressed=entry(8,{archiveLoreMemory:true,archiveLoreCompression:true});
  assert.equal(isEligibleManualCompressionEntry(compressed),true);
  assert.equal(getEntrySummaryTier(compressed),null);
  for(let tier=0;tier<=6;tier++) assert.equal(isEligibleSummarySourceEntry(compressed,tier),false);
});

test('selection keeps one representation of each source and honors the clicked entry', () => {
  const entries=[entry(1),entry(2),summary(3,1,['1','2']),summary(4,2,['3']),entry(5)];
  const book={entries:Object.fromEntries(entries.map(e=>[e.uid,e]))};
  const selected=preferred=>selectNonOverlappingCompressionEntries(entries,book,preferred).map(e=>e.uid);
  assert.deepEqual(selected(),[4,5]);
  assert.deepEqual(selected('1'),[1,2,5]);
  assert.deepEqual(selected('3'),[3,5]);
  assert.deepEqual(book.entries[3].archiveLoreSourceEntryUids,['1','2']);
});

test('overlapping summaries, capped tiers and cyclic legacy references cannot duplicate sources or loop', () => {
  const entries=[summary(1,6,['10']),summary(2,6,['1']),summary(3,3,['10','11'])];
  const book={entries:Object.fromEntries(entries.map(e=>[e.uid,e]))};
  assert.deepEqual(selectNonOverlappingCompressionEntries(entries,book).map(e=>e.uid),[2]);
  entries[0].archiveLoreSourceEntryUids=['2'];
  assert.equal(selectNonOverlappingCompressionEntries(entries.slice(0,2),book).length,1);
});

const source=fs.readFileSync(new URL('./arcanalysis.js',import.meta.url),'utf8');
function extract(name, async=false) {
  const marker=`export ${async?'async ':''}function ${name}(`;
  const start=source.indexOf(marker);assert(start>=0);
  return source.slice(start,source.indexOf('\n}\n',start)+2).replace('export ','');
}

test('manual prompts identify mixed input as source entries while automatic prompts retain their tier names',()=>{
  const scope={simpleSettings,getSummaryTierLabel,getSourceTierForTarget};vm.createContext(scope);
  vm.runInContext(extract('resolveSummaryPromptPlaceholders'),scope);
  const template='Combine {{stmbchildtier}} into {{stmbtier}} before {{stmbparenttier}}';
  assert.equal(scope.resolveSummaryPromptPlaceholders(template,{targetTier:3,manualCompression:true}),'Combine Source Entry into Summary before Summary');
  assert.equal(scope.resolveSummaryPromptPlaceholders(template,{targetTier:3}),'Combine Chapter into Book before Legend');
});

function runner({manualCompression=true,maxPasses=10,noProgress=false,entries=[entry(1),entry(2),entry(3)],maxItemsPerPass=2,tokenTarget=30000,respond}={}) {
  const calls=[];
  const scope={simpleSettings,isRetiredStockPrompt,console:{debug(){},info(){}},createStmbInFlightTask:()=>({epoch:1,finish(){},throwIfStopped(){}}),
    throwIfStmbStopped(){},extension_settings:{},ArcPrompts:{isValid:async()=>true,getPrompt:async()=> 'Preset'},
    getDefaultArcPrompt:()=> 'Default',resolveConnection:()=>({}),
    compressionIdResolver,mergeCompressionSummaries,translate:text=>text,
    buildSummaryAnalysisPrompt:args=>{assert.equal(args.manualCompression,manualCompression);return JSON.stringify(args.briefs)},
    estimateTokens:async prompt=>({total:100*JSON.parse(prompt).length}),CONSOLIDATION_REGENERATION_PRESET_KEY:'regeneration',
    sendRawCompletionRequest:async({prompt})=>{
      const batch=JSON.parse(prompt);calls.push(batch);
      return {text:JSON.stringify(respond ? respond(batch,calls.length) : {
        summaries:noProgress?[]:[{title:'Combined',summary:'Text '+calls.length,member_ids:batch.map(e=>e.id)}],unassigned_items:[]})};
    },
    parseSummaryJsonResponse:JSON.parse};
  const order=source.slice(source.indexOf('function extractNumberFromTitle('),source.indexOf('\n}\n',source.indexOf('function extractNumberFromTitle('))+2);
  vm.createContext(scope);vm.runInContext([order,extract('buildBriefsFromEntries'),extract('runSummaryAnalysisSequential',true)].join('\n'),scope);
  return {calls,run:()=>scope.runSummaryAnalysisSequential(entries,{presetKey:'chosen',manualCompression,minAssigned:5,maxItemsPerPass,maxPasses,tokenTarget})};
}

test('manual compression processes the final one-item batch despite the saved automatic minimum',async()=>{
  const h=runner(),result=await h.run();
  assert.equal(h.calls.length,2);assert.equal(result.summaryCandidates.length,1);assert.equal(result.leftovers.length,0);
  assert.equal(result.summaryCandidates[0].summary,'Text 1\n\nText 2');
  assert.deepEqual([...result.summaryCandidates[0].memberIds],['1','2','3']);
  const automatic=runner({manualCompression:false}),old=await automatic.run();
  assert.equal(old.summaryCandidates.length,1);assert.equal(old.leftovers.length,1);
});

test('40 sources split by count or budget produce one ordered entry with all source links and no extra model call',async()=>{
  const entries=Array.from({length:40},(_,i)=>entry(80-i,{comment:'['+String(40-i).padStart(3,'0')+'] Event'}));
  for(const [maxItemsPerPass,tokenTarget] of [[15,30000],[100,1500]]) {
    const h=runner({entries,maxItemsPerPass,tokenTarget,respond:(batch,n)=>({
      summaries:[{title:'Part '+n,summary:batch.map(b=>b.order).join(','),keywords:['shared','key '+n],
        member_ids:batch.map((_,i)=>String(i+1).padStart(3,'0'))}],unassigned_items:[],
    })});
    const result=await h.run();
    assert.deepEqual(h.calls.map(b=>b.length),[15,15,10]);
    assert.equal(result.summaryCandidates.length,1);
    const [merged]=result.summaryCandidates;
    assert.equal(merged.title,'Part 1 → Part 3');
    assert.equal(merged.summary,h.calls.map(batch=>batch.map(b=>b.order).join(',')).join('\n\n'));
    assert.deepEqual([...merged.memberIds],entries.map(e=>String(e.uid)).reverse());
    assert.deepEqual(merged.keywords,['shared','key 1','key 2','key 3']);
    assert.equal(result.leftovers.length,0);
  }
});

test('date titles, reversed model parts and omitted sources keep their correct order and membership',async()=>{
  const entries=[entry(2,{comment:'2026-11-20'}),entry(19,{comment:'2026-01-05'}),entry(3,{comment:'2026-09-14'})];
  const h=runner({entries,maxItemsPerPass:3,maxPasses:1,respond:()=>({
    summaries:[{title:'Late',summary:'November',member_ids:['003']},{title:'Early',summary:'January',member_ids:['001','002']}],
    unassigned_items:[{id:'002',reason:'unusable'}],
  })});
  const result=await h.run();
  assert.equal(result.summaryCandidates.length,1);
  assert.equal(result.summaryCandidates[0].summary,'January\n\nNovember');
  assert.deepEqual([...result.summaryCandidates[0].memberIds],['19','2']);
  assert.deepEqual([...result.leftovers],['3']);
});

test('manual compression still stops at the requested pass limit and when there is no progress',async()=>{
  const limited=runner({maxPasses:1}),result=await limited.run();
  assert.equal(limited.calls.length,1);assert.equal(result.leftovers.length,1);
  const idle=runner({noProgress:true}),unchanged=await idle.run();
  assert.equal(idle.calls.length,1);assert.equal(unchanged.leftovers.length,3);
});

test('manual preview retries the whole draft but saves only once even with leftover sources', async()=>{
  const text=fs.readFileSync(new URL('./index.js',import.meta.url),'utf8');
  const analysis=await runner({maxPasses:1}).run();
  const commits=[];
  let prompts=0, retries=0;
  const scope={showConsolidationPreviewPopup:async({summaryCandidates,pendingCount})=>{
    assert.equal(summaryCandidates.length,1);
    assert.equal(pendingCount,1);
    if (++prompts===1) return {action:'retryAll'};
    return {action:'apply',acceptedCandidates:[{...summaryCandidates[0],summary:'Edited draft'}]};
  }};
  vm.runInNewContext(text.slice(text.indexOf('function getEntryUid('),text.indexOf('async function executeQueuedConsolidationJob(')),scope);
  const result=await scope.runConsolidationPreviewWorkflow({
    initialAnalysis:analysis,selectedEntries:[entry(1),entry(2),entry(3)],manualCompression:true,
    generateAnalysis:async()=>{assert.equal(++retries,1);return analysis;},
    commitCandidates:async candidates=>{commits.push(...candidates);return {results:[{summaryEntryId:4}]};},
  });
  assert.equal(result.created,1);
  assert.deepEqual([...result.leftovers],['3']);
  assert.equal(commits.length,1);
  assert.equal(commits[0].summary,'Edited draft');
  assert.deepEqual([...commits[0].memberIds],['1','2']);
});

test('correcting a later response retains earlier paragraphs and resolves only this batch’s source labels',async()=>{
  const text=fs.readFileSync(new URL('./index.js',import.meta.url),'utf8');
  const start=text.indexOf('async function applyManualFixedSummaryJson(');
  const saved=[];
  const scope={compressionIdResolver,mergeCompressionSummaries,isProcessingArc:false,
    lastFailedArcContext:{lorebookName:'book',lorebookData:{},options:{},selectedEntries:[entry(21),entry(4),entry(9),entry(17)],
      compressionContext:{sourceIds:['21','4','9','17'],batchIds:['9','17'],
        acceptedSummaries:[{title:'Start',summary:'First',memberIds:['21','4'],keywords:['one']}]},
    },
    parseSummaryJsonResponse:JSON.parse,initializeSettings:()=>({}),clampInt:v=>v,normalizeLorebookEntrySettings:v=>v,
    DEFAULT_LOREBOOK_ENTRY_SETTINGS:{},withStmbWriteLane:(_key,fn)=>fn(),
    commitSummaryEntries:async options=>{saved.push(...options.summaryCandidates);return {results:[{}]};},
    formatCompressionResult:(count,remaining)=>{assert.equal(count,1);assert.equal(remaining,1);},
    toastr:{success(){}},runPostConsolidationCommitFlow:async()=>{},isStmbStopError:()=>false,
    lastFailedArcError:null,lastArcFailureToast:null};
  vm.runInNewContext(text.slice(start,text.indexOf('\n}\n',start)+2),scope);
  await scope.applyManualFixedSummaryJson(JSON.stringify({summaries:[{title:'Later',summary:'Second',member_ids:['001']}],unassigned_items:[]}));
  assert.equal(saved.length,1);
  assert.deepEqual([...saved[0].memberIds],['21','4','9']);
  assert.equal(saved[0].summary,'First\n\nSecond');
});


test('compression titles never add a tier or sequence, including legacy titles returned by a model', () => {
  for (const name of ['ARC','CHAPTER','BOOK','LEGEND','SERIES','EPIC']) {
    assert.equal(getCompressionTitle(`[${name} 007] - New Year`),'New Year');
  }
  assert.equal(getCompressionTitle('  New Year 2030  '),'New Year 2030');
  assert.equal(getCompressionTitle('[Plan A] New Year'),'[Plan A] New Year');
});

test('manual saves keep plain titles and source links, without tier metadata even when stale metadata is supplied',async()=>{
  const writes=[];
  const forbidden=()=>assert.fail('manual compression must not calculate or format a tier');
  const scope={simpleSettings,structuredClone,extension_settings:{},console:{info(){}},getCompressionTitle,
    createStmbInFlightTask:()=>({epoch:1,finish(){}}),throwIfStmbStopped(){},
    getNextSummaryNumber:forbidden,getSummaryTierLabel:forbidden,getSummaryTypeKey:forbidden,
    getDefaultSummaryTitleFormat:forbidden,formatSummaryTitle:forbidden,
    normalizeLorebookEntrySettings:value=>value,applyLorebookEntrySettings(){},collectNarratorSourceMetadata:()=>({}),
    collectSummarySourceCharacterFilter:()=>null,reloadEditor:async()=>{},
    upsertLorebookEntriesBatch:async(_name,book,items)=>items.map(item=>{
      writes.push(item);
      const saved={uid:Object.keys(book.entries).length+1,comment:item.title,content:item.content,...item.entryOverrides};
      book.entries[saved.uid]=saved;item.metadataFactory?.({entry:saved});return saved;
    })};
  vm.createContext(scope);
  vm.runInContext(extract('prepareSummaryCandidateTitle')+'\n'+extract('commitSummaryEntries',true),scope);
  const book={entries:{1:{uid:1,comment:'New Year',content:'source'}}};
  for(const targetTier of [undefined,1,6]) {
    const candidate={title:'New Year',summary:'compressed',keywords:['holiday'],memberIds:['1']};
    const prepared=scope.prepareSummaryCandidateTitle(candidate,book,targetTier,true);
    assert.equal(prepared.ARCHIVE_LORE_commitTitle,'New Year');
    const result=await scope.commitSummaryEntries({lorebookName:'book',lorebookData:book,
      manualCompression:true,targetTier,summaryCandidates:[prepared],disableOriginals:true,
      entryMetadata:{ARCHIVE_LORE_consolidationCommitId:`receipt-${targetTier}`,archiveLoreSummary:true,archiveLoreSummaryTier:6,type:'epic',archiveLoreArc:true}});
    const saved=book.entries[result.results[0].summaryEntryId];
    assert.equal(saved.comment,'New Year');assert.equal(saved.archiveLoreCompression,true);
    for(const key of ['archiveLoreSummaryTier','archiveLoreSummary','archiveLoreArc','type']) assert.equal(Object.hasOwn(saved,key),false);
    assert.equal(Object.hasOwn(result.results[0],'targetTier'),false);
    assert.deepEqual(Array.from(saved.archiveLoreSourceEntryUids),['1']);
    assert.equal(writes.at(-1).createNew,true);
    assert.equal(book.entries[1].content,'source');assert.equal(book.entries[1].disabledBySummaryId,saved.uid);
  }
  const {summaryCandidates,leftovers}=await runner({
    entries:[entry(1),entry(2),entry(3),entry(4)],maxPasses:2,
    respond:(batch,n)=>({summaries:[{title:'Combined',summary:'Text '+n,member_ids:n===1?['001','002']:['001']}],
      unassigned_items:n===1?[]:[{id:'002',reason:'not used'}]}),
  }).run();
  assert.deepEqual([...leftovers],['4']);
  const splitBook={entries:{1:entry(1),2:entry(2),3:entry(3),4:entry(4)}};
  const result=await scope.commitSummaryEntries({lorebookName:'book',lorebookData:splitBook,manualCompression:true,
    summaryCandidates,disableOriginals:true,skipKeywordGeneration:true,entryMetadata:{ARCHIVE_LORE_consolidationCommitId:'one'}});
  assert.equal(result.results.length,1);
  const combined=splitBook.entries[5];
  assert.equal(combined.content,'Text 1\n\nText 2');
  assert.deepEqual([...combined.archiveLoreSourceEntryUids],['1','2','3']);
  for (const id of [1,2,3]) assert.equal(splitBook.entries[id].disabledBySummaryId,combined.uid);
  assert.equal(splitBook.entries[4].disable,undefined);
});

test('manual post-save completes recovery records without promoting the result or prompting for a next tier',async()=>{
  const text=fs.readFileSync(new URL('./index.js',import.meta.url),'utf8');
  const start=text.indexOf('async function runPostConsolidationCommitFlow(');
  const fn=text.slice(start,text.indexOf('\n}\n',start)+2);
  const calls=[];const forbidden=()=>assert.fail('manual post-save must not access a tier');
  const scope={simpleSettings,markConsolidationPostEffectsDone:async(...args)=>calls.push(args),getStmbChatKey:()=> 'chat',
    clearAutoConsolidationPromptState:forbidden,maybePromptSelectedAutoConsolidation:forbidden,clampInt:forbidden};
  vm.createContext(scope);vm.runInContext(fn,scope);
  await scope.runPostConsolidationCommitFlow({created:1,manualCompression:true,lorebookName:'book'});
  assert.deepEqual(calls,[['book',undefined,'chat',true]]);
});

for(const manualCompression of [false,true])for(const preview of [false,true])test(`queued compression (legacy=${!manualCompression}) drops obsolete tiers through generation and ${preview?'preview retry':'direct save'}`,async()=>{
  const text=fs.readFileSync(new URL('./index.js',import.meta.url),'utf8');
  const start=text.indexOf('async function executeQueuedConsolidationJob(');
  const fn=text.slice(start,text.indexOf('\n}\n',start)+2);
  const captured=[];
  const check=options=>{assert.equal(options.manualCompression,true);assert.equal(Object.hasOwn(options,'targetTier'),false);captured.push(options)};
  const candidate={title:'New Year',summary:'summary',memberIds:['1']};
  const scope={simpleSettings,translate:f=>f,
    runSummaryAnalysisSequential:async(_entries,options)=>{check(options);return {summaryCandidates:[candidate]}},
    initializeSettings:()=>({moduleSettings:{showConsolidationPreviews:preview}}),
    awaitStmbJobApproval:async(_ctx,approval)=>approval.open(),
    runConsolidationPreviewWorkflow:async options=>{
      await options.generateAnalysis([{uid:1}],[candidate]);
      await options.commitCandidates([candidate],'run');
      return {created:1,leftovers:[]};
    },
    withStmbWriteLane:async(_lane,fn)=>fn(),loadWorldInfo:async()=>({entries:{1:{uid:1}}}),
    verifyConsolidationSourceFingerprints(){},collectSummaryMemberIds:()=>['1'],
    commitSummaryEntries:async options=>{check(options);return {results:[{summaryEntryId:2}]}},
    runPostConsolidationCommitFlow:async options=>check(options),
  };
  vm.createContext(scope);vm.runInContext(fn,scope);
  const job={id:'job',payload:{manualCompression,targetTier:6,lorebookName:'book',selectedEntries:[{uid:1}]}};
  const ctx={job,setState(){},throwIfCancelled(){},setResult:check};
  await scope.executeQueuedConsolidationJob(job,ctx);
  assert.equal(captured.length,preview?5:4);
});

test('durable manual save intents discard stale target tiers and retain the tierless policy',async()=>{
  const text=fs.readFileSync(new URL('./consolidationRecovery.js',import.meta.url),'utf8');
  const start=text.indexOf('export async function commitSummaryEntriesRecoverable(');
  const fn=text.slice(start,text.indexOf('\n}\n',start)+2).replace('export ','');
  const records=[];
  const scope={simpleSettings,structuredClone,makeId:()=>`receipt-${records.length}`,records:()=>records,persist:async()=>{},
    prepareSummaryCandidateKeywords:async(candidate,tier,manual)=>{assert.equal(tier,undefined);assert.equal(manual,true);return candidate},
    prepareSummaryCandidateTitle:(candidate,book,tier,manual)=>{assert.equal(tier,undefined);assert.equal(manual,true);return candidate},
    getStmbChatKey:()=> 'chat',getCurrentStmbChatRef:()=>({}),
    resumeConsolidationCheckpoint:async checkpoint=>{assert.equal(checkpoint.options.manualCompression,true);assert.equal(Object.hasOwn(checkpoint.options,'targetTier'),false);return {manualCompression:true}},
    loadWorldInfo:async()=>({entries:{1:{uid:1}}}),sourceSnapshot:()=>[{uid:'1',hash:'source'}]};
  vm.createContext(scope);vm.runInContext(fn,scope);
  await scope.commitSummaryEntriesRecoverable({lorebookName:'book',lorebookData:{entries:{1:{uid:1}}},
    manualCompression:true,targetTier:6,summaryCandidates:[{title:'New Year',summary:'Text',memberIds:['1']}]});
  assert.equal(records.length,1);
});

for(const saved of [false,true])test(`legacy recovery ${saved?'keeps an existing receipt':'converts an uncommitted intent'} without creating a tiered result`,async()=>{
  const text=fs.readFileSync(new URL('./consolidationRecovery.js',import.meta.url),'utf8');
  const start=text.indexOf('export async function resumeConsolidationCheckpoint(');
  const fn=text.slice(start,text.indexOf('\n}\n',start)+2).replace('export ','');
  let persisted=0,committed=0;
  const checkpoint={id:'receipt',status:'pending',options:{targetTier:2},candidate:{title:'New Year',ARCHIVE_LORE_commitTitle:'[CHAPTER 001] - New Year'}};
  const book={entries:saved?{1:{ARCHIVE_LORE_consolidationCommitId:'receipt'}}:{}};
  const scope={simpleSettings,getCompressionTitle,loadWorldInfo:async()=>book,persist:async()=>{persisted++},
    reconcileConsolidationCheckpoint:async(cp,adapters)=>{
      if(!saved){assert.equal(cp.options.manualCompression,true);assert.equal(Object.hasOwn(cp.options,'targetTier'),false);await adapters.commit(book)}
      return {saved};
    },commitSummaryEntries:async options=>{assert.equal(options.manualCompression,true);assert.equal(Object.hasOwn(options,'targetTier'),false);committed++}};
  vm.createContext(scope);vm.runInContext(fn,scope);
  await scope.resumeConsolidationCheckpoint(checkpoint);
  assert.equal(persisted,saved?0:1);assert.equal(committed,saved?0:1);
  assert.equal(checkpoint.candidate.ARCHIVE_LORE_commitTitle,saved?'[CHAPTER 001] - New Year':'New Year');
  if(!saved){
    checkpoint.options={targetTier:2};checkpoint.candidate.ARCHIVE_LORE_commitTitle='[CHAPTER 001] - New Year';
    scope.persist=async()=>{throw new Error('settings offline')};
    await assert.rejects(scope.resumeConsolidationCheckpoint(checkpoint),/settings offline/);
    assert.deepEqual(checkpoint.options,{targetTier:2});assert.equal(committed,1);
  }
});
