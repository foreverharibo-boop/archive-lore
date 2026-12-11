import { simpleSettings } from './lore-simple-mode.js';
import {isRetiredStockPrompt} from './lore-retired-prompts.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { isEligibleManualCompressionEntry, getCompressionTitle, selectNonOverlappingCompressionEntries } from './manualCompressionPolicy.js';
import { getEntrySummaryTier, getSummaryTierLabel, getSourceTierForTarget, isEligibleSummarySourceEntry } from './summaryTiers.js';

const entry = (uid, extra = {}) => ({uid, content: `Memory ${uid}`, ...extra});
const summary = (uid, tier, sources) => entry(uid, {stmemorybooks:true,stmbSummary:true,stmbSummaryTier:tier,stmbSourceEntryUids:sources});

test('manual compression accepts ordinary lorebook text and mixed summary tiers without changing automatic eligibility', () => {
  const entries=[entry(1),entry(2,{stmemorybooks:true}),summary(3,1,['10']),summary(4,5,['20']),entry(5,{disable:true}),entry(6,{content:' '})];
  assert.deepEqual(entries.filter(isEligibleManualCompressionEntry).map(e=>e.uid),[1,2,3,4]);
  assert.deepEqual(entries.filter(e=>isEligibleSummarySourceEntry(e,0)).map(e=>e.uid),[2]);
  const compressed=entry(8,{stmemorybooks:true,stmbCompression:true});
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
  assert.deepEqual(book.entries[3].stmbSourceEntryUids,['1','2']);
});

test('overlapping summaries, capped tiers and cyclic legacy references cannot duplicate sources or loop', () => {
  const entries=[summary(1,6,['10']),summary(2,6,['1']),summary(3,3,['10','11'])];
  const book={entries:Object.fromEntries(entries.map(e=>[e.uid,e]))};
  assert.deepEqual(selectNonOverlappingCompressionEntries(entries,book).map(e=>e.uid),[2]);
  entries[0].stmbSourceEntryUids=['2'];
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

function runner({manualCompression=true,maxPasses=10,noProgress=false}={}) {
  const calls=[];
  const scope={simpleSettings,isRetiredStockPrompt,console:{debug(){},info(){}},createStmbInFlightTask:()=>({epoch:1,finish(){},throwIfStopped(){}}),
    throwIfStmbStopped(){},extension_settings:{},ArcPrompts:{isValid:async()=>true,getPrompt:async()=> 'Preset'},
    getDefaultArcPrompt:()=> 'Default',resolveConnection:()=>({}),
    buildBriefsFromEntries:entries=>entries.map((e,i)=>({id:String(e.uid),order:i,content:e.content})),
    buildSummaryAnalysisPrompt:args=>{assert.equal(args.manualCompression,manualCompression);return JSON.stringify(args.briefs)},
    estimateTokens:async()=>({total:100}),CONSOLIDATION_REGENERATION_PRESET_KEY:'regeneration',
    sendRawCompletionRequest:async({prompt})=>{const batch=JSON.parse(prompt);calls.push(batch);return {text:JSON.stringify({summaries:noProgress?[]:[{title:'Combined',summary:'Text',member_ids:batch.map(e=>e.id)}],unassigned_items:[]})}},
    parseSummaryJsonResponse:JSON.parse};
  vm.createContext(scope);vm.runInContext(extract('runSummaryAnalysisSequential',true),scope);
  return {calls,run:()=>scope.runSummaryAnalysisSequential([entry(1),entry(2),entry(3)],{presetKey:'chosen',manualCompression,minAssigned:5,maxItemsPerPass:2,maxPasses})};
}

test('manual compression processes the final one-item batch despite the saved automatic minimum',async()=>{
  const h=runner(),result=await h.run();
  assert.equal(h.calls.length,2);assert.equal(result.summaryCandidates.length,2);assert.equal(result.leftovers.length,0);
  const automatic=runner({manualCompression:false}),old=await automatic.run();
  assert.equal(old.summaryCandidates.length,1);assert.equal(old.leftovers.length,1);
});

test('manual compression still stops at the requested pass limit and when there is no progress',async()=>{
  const limited=runner({maxPasses:1}),result=await limited.run();
  assert.equal(limited.calls.length,1);assert.equal(result.leftovers.length,1);
  const idle=runner({noProgress:true}),unchanged=await idle.run();
  assert.equal(idle.calls.length,1);assert.equal(unchanged.leftovers.length,3);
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
    assert.equal(prepared.STMB_commitTitle,'New Year');
    const result=await scope.commitSummaryEntries({lorebookName:'book',lorebookData:book,
      manualCompression:true,targetTier,summaryCandidates:[prepared],disableOriginals:true,
      entryMetadata:{STMB_consolidationCommitId:`receipt-${targetTier}`,stmbSummary:true,stmbSummaryTier:6,type:'epic',stmbArc:true}});
    const saved=book.entries[result.results[0].summaryEntryId];
    assert.equal(saved.comment,'New Year');assert.equal(saved.stmbCompression,true);
    for(const key of ['stmbSummaryTier','stmbSummary','stmbArc','type']) assert.equal(Object.hasOwn(saved,key),false);
    assert.equal(Object.hasOwn(result.results[0],'targetTier'),false);
    assert.deepEqual(Array.from(saved.stmbSourceEntryUids),['1']);
    assert.equal(writes.at(-1).createNew,true);
    assert.equal(book.entries[1].content,'source');assert.equal(book.entries[1].disabledBySummaryId,saved.uid);
  }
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
  const checkpoint={id:'receipt',status:'pending',options:{targetTier:2},candidate:{title:'New Year',STMB_commitTitle:'[CHAPTER 001] - New Year'}};
  const book={entries:saved?{1:{STMB_consolidationCommitId:'receipt'}}:{}};
  const scope={simpleSettings,getCompressionTitle,loadWorldInfo:async()=>book,persist:async()=>{persisted++},
    reconcileConsolidationCheckpoint:async(cp,adapters)=>{
      if(!saved){assert.equal(cp.options.manualCompression,true);assert.equal(Object.hasOwn(cp.options,'targetTier'),false);await adapters.commit(book)}
      return {saved};
    },commitSummaryEntries:async options=>{assert.equal(options.manualCompression,true);assert.equal(Object.hasOwn(options,'targetTier'),false);committed++}};
  vm.createContext(scope);vm.runInContext(fn,scope);
  await scope.resumeConsolidationCheckpoint(checkpoint);
  assert.equal(persisted,saved?0:1);assert.equal(committed,saved?0:1);
  assert.equal(checkpoint.candidate.STMB_commitTitle,saved?'[CHAPTER 001] - New Year':'New Year');
  if(!saved){
    checkpoint.options={targetTier:2};checkpoint.candidate.STMB_commitTitle='[CHAPTER 001] - New Year';
    scope.persist=async()=>{throw new Error('settings offline')};
    await assert.rejects(scope.resumeConsolidationCheckpoint(checkpoint),/settings offline/);
    assert.deepEqual(checkpoint.options,{targetTier:2});assert.equal(committed,1);
  }
});
