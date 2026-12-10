import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { isEligibleManualCompressionEntry, getManualCompressionTargetTier, selectNonOverlappingCompressionEntries } from './manualCompressionPolicy.js';
import { getSummaryTierLabel, getSourceTierForTarget, isEligibleSummarySourceEntry } from './summaryTiers.js';

const entry = (uid, extra = {}) => ({uid, content: `Memory ${uid}`, ...extra});
const summary = (uid, tier, sources) => entry(uid, {stmemorybooks:true,stmbSummary:true,stmbSummaryTier:tier,stmbSourceEntryUids:sources});

test('manual compression accepts ordinary lorebook text and mixed summary tiers without changing automatic eligibility', () => {
  const entries=[entry(1),entry(2,{stmemorybooks:true}),summary(3,1,['10']),summary(4,5,['20']),entry(5,{disable:true}),entry(6,{content:' '})];
  assert.deepEqual(entries.filter(isEligibleManualCompressionEntry).map(e=>e.uid),[1,2,3,4]);
  assert.deepEqual(entries.filter(e=>isEligibleSummarySourceEntry(e,0)).map(e=>e.uid),[2]);
  assert.equal(getManualCompressionTargetTier([entries[0],entries[2]]),2);
  assert.equal(getManualCompressionTargetTier([summary(7,6,[])]),6);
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
  const scope={getSummaryTierLabel,getSourceTierForTarget};vm.createContext(scope);
  vm.runInContext(extract('resolveSummaryPromptPlaceholders'),scope);
  const template='Combine {{stmbchildtier}} into {{stmbtier}} before {{stmbparenttier}}';
  assert.equal(scope.resolveSummaryPromptPlaceholders(template,{targetTier:3,manualCompression:true}),'Combine Source Entry into Summary before Summary');
  assert.equal(scope.resolveSummaryPromptPlaceholders(template,{targetTier:3}),'Combine Chapter into Book before Legend');
});

function runner({manualCompression=true,maxPasses=10,noProgress=false}={}) {
  const calls=[];
  const scope={console:{debug(){},info(){}},createStmbInFlightTask:()=>({epoch:1,finish(){},throwIfStopped(){}}),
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
