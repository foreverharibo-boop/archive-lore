import { simpleSideItems } from './lore-simple-mode.js';
import { archiveSideTemplates, isArchiveSideRecordFormat, sidePresetInstructions, ARCHIVE_SIDE_PRESETS } from './lore-side-presets.js';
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
 const calls=[];const memories=Array.from({length:12},(_,i)=>({title:`memory ${i}`,content:`established fact ${i}`,entry:{ARCHIVE_LORE_end:i,ARCHIVE_LORE_chatId:'origin'}}));
 const scope={sidePresetInstructions,isArchiveSideRecordFormat,isRetiredMemoryAssistanceTemplate,archiveLoreFork:fork, SIDE_UPDATE_RULES, sideWriteMode, SIDE_CURRENT_RULES,
  getUnifiedSidePromptTitle:()=> 'Side',getCurrentStmbChatRef:()=>({chatId:'wrong-open-chat'}),
  getSidePromptHistory:(_tpl,_macros,_kinds,ref)=>({chatId:ref.chatId}),
  resolveSidePromptHistory:(_data,h)=>(calls.push(['history',h.chatId]),{latest:{content:'prior side facts'}}),
  loadWorldInfo:async name=>(calls.push(['load',name]),{entries:{},memories}),
  resolveMemoryDefaultLorebook:async()=>{throw Error('must use origin memory book')},
  identifyMemoryEntries:data=>data.memories,
  fetchPreviousSummaries:async n=>(calls.push(['previous',n]),{summaries:memories.slice(-n)}),chat_metadata:{},
  resolveSidePromptAdditionalContextEntries:async()=>({entries:[]}),
  resolveSidePromptConnection:()=>({}),PLAIN_SIDE_FORMAT:'plain',
  extension_settings:{ArchiveLore:{moduleSettings:{},profiles:[{}]}},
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

test('built-in legacy and fresh templates send mutually exclusive mode policies without editing template or headings', async () => {
 const legacy=ARCHIVE_SIDE_PRESETS.map(p=>({...archiveSideTemplates()[p.key],prompt:p.prompt,responseFormat:p.responseFormat}));
 for (const tpl of [...legacy,...Object.values(archiveSideTemplates())]) {
  const id=tpl.archiveLoreBuiltin.id;
  for(const mode of ['refresh','continue']){
   const t={...tpl,settings:{...tpl.settings,sideWriteMode:mode}};
   const before=structuredClone(t);
   const h=preparationHarness();
   const result=await h.scope.prepareSidePromptRun({tpl:t,loreData:{},compiledScene:{metadata:{sceneEnd:19},messages:[]}});
   const p=result.finalPrompt;
   assert.equal(result.conn.sideWriteMode,mode);
   assert(!p.includes('중요한 과거 변화는 이후 관계가 달라져도 보존하라'));
   assert(!p.includes('중요한 관계 변화는 별도의 이력으로 보존한다'));
   assert(!p.includes('종료된 사안은 핵심 결과와 이후에도 유효한 조건을 짧게 보존하라'));
   assert(!p.includes('새로운 사실이 없으면 기존 기록을 유지하라'));
   if(id==='feelings'){
    assert(p.includes('## Feelings and reasons'));assert(p.includes('## Relationship changes'));
    assert.equal(p.includes('인물 쌍마다 현재 확인되는 관계 상태 하나만'),mode==='refresh');
    assert.equal(p.includes('중요한 관계 변화 이력을 시간순으로'),mode==='continue');
   } else if(id==='commitments'){
    assert(p.includes('- [상태]'));
    assert.equal(p.includes('종료된 사안 구역은 만들지 마라'),mode==='refresh');
    assert.equal(p.includes('이력을 계속 보존하라'),mode==='continue');
   } else {
    assert(p.includes('- Preference:'));assert(p.includes('- Habit:'));
    assert.equal(p.includes('이미 바뀌거나 중단된 취향'),mode==='refresh');
    assert.equal(p.includes('중요한 변경 이력은 과거 상태로'),mode==='continue');
   }
   assert.deepEqual(t,before);assert(isArchiveSideRecordFormat(t));
  }
 }
});
test('custom template content and edited default additions remain intact',()=>{
 const custom={prompt:'Custom prompt',responseFormat:'Custom format',settings:{sideWriteMode:'refresh'}};
 assert.deepEqual(sidePresetInstructions(custom,'refresh'),{prompt:custom.prompt,responseFormat:custom.responseFormat});
 const tpl=archiveSideTemplates()['archive-lore-feelings'];
 tpl.prompt+='\nMy own preference.';tpl.responseFormat+='\nMy own format.';
 const r=sidePresetInstructions(tpl,'refresh');
 assert(r.prompt.includes('My own preference.'));assert(r.responseFormat.includes('My own format.'));
});
test('regeneration uses the current simple-mode runtime override instead of advanced stored mode',async()=>{
 const h=preparationHarness();
 const tpl=archiveSideTemplates()['archive-lore-feelings'];
 h.scope.getTemplate=async()=>tpl;
 h.scope.simpleMode=(await import('./lore-simple-mode.js')).simpleMode;
 h.scope.simpleSideItems=simpleSideItems;
 vm.runInContext(extract('prepareSidePromptRegenerationRun',true),h.scope);
 const args={snapshot:{templateKey:tpl.key,runtimeMacros:{},priorContent:'prior'},compiledScene:{metadata:{sceneEnd:19},messages:[]}};
 h.scope.extension_settings.ArchiveLore.moduleSettings.archiveLoreSimple={enabled:true,sides:{feelings:false}};
 const refresh=await h.scope.prepareSidePromptRegenerationRun(args);
 assert.equal(refresh.conn.sideWriteMode,'refresh');
 assert.equal(tpl.settings.sideWriteMode,'continue');
 h.scope.extension_settings.ArchiveLore.moduleSettings.archiveLoreSimple.enabled=false;
 const history=await h.scope.prepareSidePromptRegenerationRun(args);
 assert.equal(history.conn.sideWriteMode,'continue');
});
