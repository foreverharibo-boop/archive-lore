import { simpleSideItems } from './lore-simple-mode.js';
import { archiveSideTemplates, isArchiveSideRecordFormat } from './lore-side-presets.js';
import { isRetiredMemoryAssistanceTemplate } from './retiredMemoryAssistance.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { sideWriteMode, SIDE_CURRENT_RULES } from './lore-side-write-mode.js';
import { compileSideRefresh, SIDE_UPDATE_RULES } from './lore-side-story.js';
const source=fs.readFileSync(new URL('./sidePrompts.js',import.meta.url),'utf8');
const extract=(name,async=false)=>{const start=source.indexOf(`${async?'async ':''}function ${name}(`);return source.slice(start,source.indexOf('\n}\n',start)+2);};
test('manual refresh with no new dialogue keeps an empty scene without widening the range',async()=>{
 let calls=0;
 const compile=async(start,end)=>{calls++;return {start,end}};
 const result=await compileSideRefresh(20,19,{fileName:'origin'},compile);
 assert.equal(calls,0);assert.equal(result.metadata.sceneEnd,19);assert.equal(result.metadata.chatId,'origin');assert.deepEqual(result.messages,[]);
 assert.deepEqual(await compileSideRefresh(10,19,{},compile),{start:10,end:19});assert.equal(calls,1);
});
function preparationHarness(fork=true) {
 const calls=[];const memories=Array.from({length:12},(_,i)=>({title:`memory ${i}`,content:`established fact ${i}`,entry:{STMB_end:i,STMB_chatId:'origin'}}));
 const scope={isArchiveSideRecordFormat,isRetiredMemoryAssistanceTemplate,archiveLoreFork:fork, SIDE_UPDATE_RULES, sideWriteMode, SIDE_CURRENT_RULES,
  getUnifiedSidePromptTitle:()=> 'Side',getCurrentStmbChatRef:()=>({chatId:'wrong-open-chat'}),
  getSidePromptHistory:(_tpl,_macros,_kinds,ref)=>({chatId:ref.chatId}),
  resolveSidePromptHistory:(_data,h)=>(calls.push(['history',h.chatId]),{latest:{content:'prior side facts'}}),
  loadWorldInfo:async name=>(calls.push(['load',name]),{entries:{},memories}),
  resolveMemoryDefaultLorebook:async()=>{throw Error('must use origin memory book')},
  identifyMemoryEntries:data=>data.memories,
  fetchPreviousSummaries:async n=>(calls.push(['previous',n]),{summaries:memories.slice(-n)}),chat_metadata:{},
  resolveSidePromptAdditionalContextEntries:async()=>({entries:[]}),
  resolveSidePromptConnection:()=>({}),PLAIN_SIDE_FORMAT:'plain',
  extension_settings:{STMemoryBooks:{moduleSettings:{},profiles:[{}]}},
  applySidePromptMacros:s=>s,translate:s=>s,tr:(_k,s)=>s,
  appendSidePromptAdditionalContext(){},toReadableText:scene=>scene.messages.map(m=>m.mes).join('\n'),console,
 };
 vm.createContext(scope);vm.runInContext(extract('buildPrompt')+'\n'+extract('prepareSidePromptRun',true),scope);
 return {scope,calls};
}
test('zero context count sends only the prior record and current dialogue',async()=>{
 const h=preparationHarness();const scene={metadata:{chatId:'origin',sceneStart:10,sceneEnd:19},messages:[{id:19,mes:'new promise was fulfilled'}]};
 h.scope.loadWorldInfo=async()=>{throw Error('must not load stored memories')};
 h.scope.identifyMemoryEntries=()=>{throw Error('must not scan stored memories')};
 const args={tpl:{key:'side',prompt:'Update plans',responseFormat:'plain',settings:{previousMemoriesCount:0}},loreData:{},compiledScene:scene,chatRef:{chatId:'origin'}};
 const result=await h.scope.prepareSidePromptRun(args);
 assert(result.finalPrompt.includes('prior side facts'));assert(result.finalPrompt.includes('new promise was fulfilled'));
 assert(!/established fact \d/.test(result.finalPrompt));assert(!result.finalPrompt.includes('SAVED STORY MEMORIES'));
 assert(result.finalPrompt.includes('Preserve existing facts and wording'));assert(result.finalPrompt.includes('return the prior record unchanged'));
 assert.deepEqual(h.calls,[['history','origin']]);
 assert.equal(scene.archiveLoreStoryMemories,undefined);
 // Older snapshots may contain the now-removed full-history attachment.
 scene.archiveLoreStoryMemories=[{title:'old memory',content:'SECRET OLD STORY'}];
 const retry=await h.scope.prepareSidePromptRun(args);
 assert(!retry.finalPrompt.includes('SECRET OLD STORY'));
 assert.equal(retry.finalPrompt,result.finalPrompt);
});
test('removed context and AI overrides cannot affect side generation even with legacy saved settings',async()=>{
 const h=preparationHarness();
 h.scope.fetchPreviousSummaries=()=>{throw Error('must not fetch previous summaries')};
 h.scope.resolveSidePromptAdditionalContextEntries=()=>{throw Error('must not fetch additional context')};
 h.scope.resolveSidePromptConnection=(_p,opts)=>{assert.equal(opts,undefined);return {model:'default'}};
 const result=await h.scope.prepareSidePromptRun({tpl:{key:'side',prompt:'Update',settings:{
  previousMemoriesCount:7,additionalContext:{enabled:true,mode:'fixed',contextSettingKey:'secret'},
  overrideProfileEnabled:true,overrideProfileIndex:1}},loreData:{},
  compiledScene:{metadata:{sceneEnd:19},messages:[{mes:'new scene'}]}});
 assert.equal(result.conn.model,'default');
 assert(result.finalPrompt.includes('prior side facts'));
 assert(result.finalPrompt.includes('new scene'));
 assert(!result.finalPrompt.includes('DO NOT PROCESS'));
 assert.deepEqual(h.calls,[['history','wrong-open-chat']]);
});
test('no-new-dialogue refresh preserves the prior record without retrieving history',async()=>{
 const h=preparationHarness();
 const scene=await compileSideRefresh(20,19,{chatId:'origin'},()=>{throw Error('must not compile')});
 const result=await h.scope.prepareSidePromptRun({tpl:{key:'side',prompt:'Update',settings:{}},loreData:{},compiledScene:scene});
 assert(result.finalPrompt.includes('prior side facts'));assert(result.finalPrompt.includes('return the prior record unchanged'));
 assert.equal(h.calls.length,1);
});
test('refresh removes obsolete history instructions, keeps uncertainty safeguards and follows response format', async () => {
 const h=preparationHarness();
 const result=await h.scope.prepareSidePromptRun({tpl:{key:'side',prompt:'Keep historical events',responseFormat:'Return unchanged history',settings:{sideWriteMode:'refresh'}},loreData:{},compiledScene:{metadata:{sceneEnd:19},messages:[{mes:'The meeting is complete.'}]}});
 assert.equal(result.conn.sideWriteMode,'refresh');
 assert.equal(result.conn.sidePriorContent,'prior side facts');
 assert.equal(result.sidePromptHistory.expectedPriorContent,'prior side facts');
 assert(result.finalPrompt.lastIndexOf('CURRENT-STATE SIDE RECORD') > result.finalPrompt.indexOf('Return unchanged history'));
 assert(!result.finalPrompt.includes('=== INCREMENTAL SIDE UPDATE ==='));
 assert(result.finalPrompt.includes('Remove promises explicitly fulfilled or canceled'));
 assert(result.finalPrompt.includes('If completion, expiry or replacement is uncertain, retain'));
 assert(result.finalPrompt.includes('The meeting is complete.'));
});

test('continue and old settings retain incremental history without verbatim concatenation instructions', async () => {
 for(const mode of [undefined,'append','update','continue']) {
  const h=preparationHarness();
  const result=await h.scope.prepareSidePromptRun({tpl:{key:'side',prompt:'Update',settings:{sideWriteMode:mode}},loreData:{},compiledScene:{metadata:{sceneEnd:19},messages:[]}});
  assert.equal(result.conn.sideWriteMode,'continue');
  assert(result.finalPrompt.includes('=== INCREMENTAL SIDE UPDATE ==='));
  assert(!result.finalPrompt.includes('=== APPEND-ONLY SIDE RECORD ==='));
  assert(!result.finalPrompt.includes('=== CURRENT-STATE SIDE RECORD ==='));
  assert(result.finalPrompt.includes('Return the complete updated record'));
 }
});

test('refresh with no new dialogue still requests cleanup from the prior record without widening the scene', async () => {
 const h=preparationHarness();
 const scene=await compileSideRefresh(20,19,{chatId:'origin'},()=>{throw Error('must not read entire chat')});
 const result=await h.scope.prepareSidePromptRun({tpl:{key:'side',prompt:'Update',settings:{sideWriteMode:'refresh'}},loreData:{},compiledScene:scene});
 assert(result.finalPrompt.includes('prior side facts'));
 assert(result.finalPrompt.includes('Even when the scene is empty'));
 assert(!result.finalPrompt.includes('If the scene contains no relevant changes or is empty, return the prior record unchanged.'));
 assert.equal(h.calls.length,1);
});

test('all simple-mode side categories send current-state replacement rules while saved advanced templates stay intact', async () => {
 const templates=Object.values(archiveSideTemplates()), before=structuredClone(templates);
 const items=simpleSideItems({moduleSettings:{archiveLoreSimple:{enabled:true}}},templates);
 assert.equal(items.length,3);
 for(const {tpl} of items) {
  const h=preparationHarness();
  const result=await h.scope.prepareSidePromptRun({tpl,loreData:{},compiledScene:{metadata:{sceneEnd:19},messages:[{mes:'The promised meeting is complete.'}]}});
  assert.equal(result.conn.sideWriteMode,'refresh');
  assert.equal(result.sidePromptHistory.expectedPriorContent,'prior side facts');
  assert(result.finalPrompt.includes('prior side facts'));
  assert(result.finalPrompt.includes('The promised meeting is complete.'));
  assert(result.finalPrompt.endsWith(SIDE_CURRENT_RULES));
  assert(!result.finalPrompt.includes('=== INCREMENTAL SIDE UPDATE ==='));
 }
 assert.deepEqual(templates,before);
});
