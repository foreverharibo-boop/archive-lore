import { simpleMode, simpleSettings, simpleSearchSettings, simpleSideItems } from './lore-simple-mode.js';
import {EVENT_FIELD,EVENT_BOOKMARK_PROMPT,withEventSchema,attachEventBookmarks,captureEventSources} from './lore-recent-events.js';
// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createCollectionDiagnostics} from './lore-collection-diagnostics.js';
import dirtyJson from 'dirty-json';
import {assertMemoryNarrative} from './lore-memory-response.js';
import {withCollectionDate,DATE_COLLECTION_JSON_SCHEMA,validateDateCollectionResponse,splitDateMemoryResult} from './lore-date-collection.js';
import {withArchiveLoreTitle,ARCHIVE_LORE_TITLE_FORMAT} from './lore-native-title.js';
import {collectionOptions,withoutCollectionKeywords,collectionSchemaWithoutKeywords,applyCollectionMemoryOptions} from './lore-collection-options.js';
const source=fs.readFileSync(new URL('./stmemory.js',import.meta.url),'utf8');
const extract=name=>{const a=source.search(new RegExp(`(?:export )?(?:async )?function ${name}\\(`));assert(a>=0,name);return source.slice(a,source.indexOf('\n}',a)+2).replace(/^export /,'');};
const ranges=[{start:0,end:1,date:'2028-11-12'},{start:2,end:3,date:'2028-11-13'}];
const response={memories:[{id:0,content:'Detailed events A.',keywords:['A']},{id:1,content:'Detailed events B.',keywords:['B']}]};
function harness() {
 const calls=[];
 const scope={simpleMode, simpleSettings, simpleSearchSettings, simpleSideItems,EVENT_FIELD,EVENT_BOOKMARK_PROMPT,withEventSchema,attachEventBookmarks,archiveLoreFork:true,console:{debug(){},warn(){}},dirtyJson,
   collectionOptions,withoutCollectionKeywords,collectionSchemaWithoutKeywords,applyCollectionMemoryOptions,
   withCollectionDate,withArchiveLoreTitle,DATE_COLLECTION_JSON_SCHEMA,validateDateCollectionResponse,splitDateMemoryResult,assertMemoryNarrative,
   AIResponseError:class extends Error{},TokenWarningError:class extends Error{},InvalidProfileError:class extends Error{},
   extension_settings:{ArchiveLore:{moduleSettings:{maxTokens:30000}}},oai_settings:{},MODULE_NAME:'test',
   applyGroupMemoryPolicy(){},getGroupMemoryProfile:p=>p,validateInputs(){},getEffectivePrompt:async()=> 'CUSTOM PROMPT: preserve all detailed events.',
   substituteParams:s=>s,resolveAdditionalContextEntries:async()=>({entries:[]}),appendAdditionalContextSection(){},translate:s=>s,tr:(_key,text)=>text,
   estimateTokenUsage:async()=>({total:20}),waitForCharacterData:async()=>true,normalizeCompletionSource:s=>s,getCurrentApiInfo:()=>({api:'openai'}),isStmbStopError:()=>false,
   sendRawCompletionRequest:async(request)=>{calls.push(request);return {text:JSON.stringify(response),full:{choices:[{finish_reason:'stop'}]}};},
 };
 vm.createContext(scope);
 vm.runInContext(source.slice(source.indexOf('const MEMORY_RESPONSE_JSON_SCHEMA'),source.indexOf('// --- ST Regex')),scope);
 for(const name of ['normalizeText','extractFencedBlocks','extractBalancedJson','uniqStrings','hasAnyJsonDelimiter','likelyUnbalanced','endsNicely','makeAIError','extractFromClaudeStructuredFormat','parseAIJsonResponse','assertProviderDidNotTruncate','shouldUseStructuredOutput','shouldFallbackFromStructuredOutput','formatSceneForAI','buildPrompt','generateMemoryWithAI','processJsonResult','prepareMemoryPrompt','createMemory'])vm.runInContext(extract(name),scope);
 const scene={metadata:{sceneStart:0,sceneEnd:3,messageCount:4,chatId:'chat',archiveLoreDateRanges:ranges},messages:[0,1,2,3].map(id=>({id,name:'Character',mes:`Message ${id}`}))};
 const profile={name:'Custom',titleFormat:ARCHIVE_LORE_TITLE_FORMAT,connection:{api:'openai'}};
 return {scope,calls,scene,profile,run:()=>scope.createMemory(scene,profile)};
}
test('actual generation sends full transcript once with batch schema and returns dated standard entries',async()=>{
 const h=harness(),result=await h.run();
 assert.equal(h.calls.length,1);assert.equal(h.calls[0].jsonSchema,DATE_COLLECTION_JSON_SCHEMA);assert.equal(h.calls[0].extra.max_tokens,30000);
 assert.match(h.calls[0].prompt,/CUSTOM PROMPT/);for(let i=0;i<4;i++)assert(h.calls[0].prompt.includes(`[Message #${i}] Character: Message ${i}`));
 assert.deepEqual(Array.from(result.dateMemories,m=>m.extractedTitle),['2028-11-12','2028-11-13']);
 assert.deepEqual(Array.from(result.dateMemories,m=>m.metadata.sceneRange),['0-1','2-3']);assert.equal(result.metadata.sceneRange,'0-3');
});
test('actual parser accepts complete fenced output, rejects truncated/missing/duplicate date groups',()=>{
 const h=harness();assert.equal(h.scope.parseAIJsonResponse('```json\n'+JSON.stringify(response)+'\n```',{dateRanges:ranges}).memories.length,2);
 for(const text of [JSON.stringify(response).slice(0,-2),JSON.stringify({memories:[response.memories[0]]}),JSON.stringify({memories:[response.memories[0],response.memories[0]]})])
  assert.throws(()=>h.scope.parseAIJsonResponse(text,{dateRanges:ranges}));
});

const taskReceipt='Completed the memory archivist writing task from task.json and formatted the output as the requested JSON object.';
test('valid JSON containing only a task receipt is rejected in ordinary and date collection with raw diagnostics',async()=>{
 for(const dated of [false,true]){
  const h=harness(),d=createCollectionDiagnostics({enabled:()=>true});h.scope.archiveLoreCollectionDiagnostics=d;
  if(!dated)delete h.scene.metadata.archiveLoreDateRanges;
  const body=dated?{memories:[response.memories[0],{id:1,content:taskReceipt,keywords:[]}]}:{title:'Completed',content:taskReceipt,keywords:[]};
  h.scope.sendRawCompletionRequest=async()=>({text:JSON.stringify(body),full:{choices:[{finish_reason:'stop'}]}});
  await assert.rejects(h.run(),e=>e.code==='TASK_ACKNOWLEDGEMENT'&&e.recoverable===false&&e.rawResponse.includes(taskReceipt));
  assert.match(d.preview(),/task\.json/);assert.match(d.preview(),/작업 완료 안내문/);
 }
});

test('receipt guard handles task-status variants but preserves real narrative, quotes and custom titles',()=>{
 for(const text of [taskReceipt,"I've completed the memory archivist task. The requested JSON object has been generated.",
  'Successfully finished the summarization task. Formatted the output as JSON.'])
  assert.throws(()=>assertMemoryNarrative(text),e=>e.code==='TASK_ACKNOWLEDGEMENT');
 const h=harness();
 for(const content of ['They completed the mission and returned home.',
  'The memory archivist completed the writing task from task.json and gave it to the king.',
  'Dana read task.json. Vincent found an error in its output.',
  'Completed the memory archivist writing task. Dana left the hospital.',
  '"Completed the memory archivist task," the robot said.',
  'JSON was the name of their ship.']){
  const result=h.scope.parseAIJsonResponse(JSON.stringify({title:'Completed',content,keywords:[]}));
  assert.equal(result.content,content);assert.equal(result.title,'Completed');
 }
 for(const alias of ['summary','memory_content'])
  assert.throws(()=>h.scope.parseAIJsonResponse(JSON.stringify({title:'Completed',[alias]:taskReceipt,keywords:[]})),e=>e.code==='TASK_ACKNOWLEDGEMENT');
});
test('provider truncation is rejected even if the returned batch happens to be valid JSON',async()=>{
 const h=harness();h.scope.sendRawCompletionRequest=async()=>({text:JSON.stringify(response),full:{choices:[{finish_reason:'length'}]}});
 await assert.rejects(h.run(),e=>e.code==='PROVIDER_TRUNCATION');
});

test('real collection validation adds failed response and usage to debug without changing failure',async()=>{
 const h=harness(),d=createCollectionDiagnostics({enabled:()=>true});h.scope.archiveLoreCollectionDiagnostics=d;
 h.scope.sendRawCompletionRequest=async request=>{
   request.onDiagnostic('request',{body:{model:'collection-model',max_tokens:30000},transport:'test'});
   return {text:JSON.stringify(response),full:{choices:[{finish_reason:'length'}],usage:{completion_tokens:30000,completion_tokens_details:{reasoning_tokens:29000}}}};
 };
 await assert.rejects(h.run(),/truncated/);
 const text=d.preview();assert.match(text,/구간: 0-3/);assert.match(text,/종료 사유: length/);assert.match(text,/생각 29000/);assert.match(text,/Detailed events A/);assert.match(text,/실패/);
});

test('real collection success does not retain output and debug-disabled collection is unchanged',async()=>{
 const h=harness(),d=createCollectionDiagnostics({enabled:()=>true});h.scope.archiveLoreCollectionDiagnostics=d;
 await h.run();assert.match(d.preview(),/응답 검증 완료/);assert.doesNotMatch(d.preview(),/Detailed events A/);
 const off=createCollectionDiagnostics();h.scope.archiveLoreCollectionDiagnostics=off;await h.run();assert.equal(off.preview(),'');
});
test('ordinary single-memory generation retains original JSON schema and result',async()=>{
 const h=harness();delete h.scene.metadata.archiveLoreDateRanges;
 h.scope.sendRawCompletionRequest=async(request)=>{h.calls.push(request);return{text:JSON.stringify({content:'Normal memory',title:'Normal title',keywords:['normal']}),full:{}};};
 const result=await h.run();assert.equal(h.calls[0].jsonSchema.name,'archive_lore_memory');assert.equal(result.content,'Normal memory');assert.equal(result.dateMemories,undefined);
});

for (const dated of [false, true]) for (const structured of [false, true]) test(`keyword suppression keeps profile order despite a stale order override (${dated ? 'dates' : 'single'}, structured=${structured})`, async () => {
 const h=harness();
 if(!dated) delete h.scene.metadata.archiveLoreDateRanges;
 Object.assign(h.scope.extension_settings.ArchiveLore.moduleSettings,{archiveLoreCollectionOrder100:true,archiveLoreCollectionNoKeywords:true});
 Object.assign(h.profile,{orderMode:'reverse',reverseStart:9000,skipStructuredOutput:!structured});
 const before=structuredClone(h.profile);
 h.scope.sendRawCompletionRequest=async request=>{h.calls.push(request);return {text:JSON.stringify(dated?response:{content:'All detailed events.',title:'Title',keywords:['unwanted']}),full:{}};};
 const result=await h.run();
 assert.match(h.calls[0].prompt,/Do not generate activation keywords/);
 assert.match(h.calls[0].prompt,/"keywords": \[\]/);
 if(structured){
  const schema=h.calls[0].jsonSchema.value;
  assert.equal((dated?schema.properties.memories.items:schema).properties.keywords.maxItems,0);
 }else assert.equal(h.calls[0].jsonSchema,null);
 for(const item of dated?result.dateMemories:[result]) {
  assert.equal(item.suggestedKeys.length,0);assert.equal(item.lorebook.key.length,0);
  assert.equal(item.lorebookSettings.orderMode,'reverse');assert.equal(item.lorebookSettings.reverseStart,9000);
  assert(item.content.includes(dated?'Detailed events':'All detailed events'));
 }
 assert.deepEqual(h.profile,before);
 // Turning keyword suppression off restores the original shared schema.
 h.scope.extension_settings.ArchiveLore.moduleSettings.archiveLoreCollectionNoKeywords=false;
 const normal=await h.run();
 assert.doesNotMatch(h.calls.at(-1).prompt,/COLLECTION KEYWORD OVERRIDE/);
 assert.equal((dated?normal.dateMemories[0]:normal).suggestedKeys.length,1);
 assert.equal(normal.lorebookSettings.orderMode,'reverse');
 if(structured){const schema=h.calls.at(-1).jsonSchema.value;assert.equal((dated?schema.properties.memories.items:schema).properties.keywords.maxItems,undefined);}
});

test('keyword suppression survives structured-output fallback',async()=>{
 const h=harness();h.scope.extension_settings.ArchiveLore.moduleSettings.archiveLoreCollectionNoKeywords=true;
 h.scope.sendRawCompletionRequest=async request=>{h.calls.push(request);if(h.calls.length===1)throw Error('json_schema is unsupported');return{text:JSON.stringify(response),full:{}};};
 const result=await h.run();assert.equal(h.calls.length,2);assert.equal(h.calls[1].jsonSchema,null);
 assert.match(h.calls[1].prompt,/COLLECTION KEYWORD OVERRIDE/);
 assert(result.dateMemories.every(m=>m.suggestedKeys.length===0));
});

test('shared settings do not alter original Memory Books behavior when fork is disabled',async()=>{
 const h=harness();h.scope.archiveLoreFork=false;delete h.scene.metadata.archiveLoreDateRanges;
 Object.assign(h.scope.extension_settings.ArchiveLore.moduleSettings,{archiveLoreCollectionOrder100:true,archiveLoreCollectionNoKeywords:true});
 h.profile.orderMode='auto';h.scope.sendRawCompletionRequest=async request=>{h.calls.push(request);return{text:JSON.stringify({content:'Original memory',title:'Title',keywords:['keep']}),full:{}};};
 const result=await h.run();assert.equal(result.suggestedKeys[0],'keep');assert.equal(result.lorebookSettings.orderMode,'auto');
 assert.doesNotMatch(h.calls[0].prompt,/COLLECTION KEYWORD OVERRIDE/);
});

for(const dated of [false,true]) test(`recent event bookmarks in actual collection request, dated=${dated}`,async()=>{
 const h=harness();h.scope.extension_settings.archiveLore={recentEventsEnabled:true};
 if(!dated)delete h.scene.metadata.archiveLoreDateRanges;
 h.scene.metadata[EVENT_FIELD]=captureEventSources(h.scene.messages,'chat',[0,1,2,3]);
 const events=(start,end)=>[{start,end,paragraphStart:0,paragraphEnd:1}];
 h.scope.sendRawCompletionRequest=async request=>{
  h.calls.push(request);
  return {text:JSON.stringify(dated?{memories:[
   {id:0,content:'They argued.\n\nThey reconciled.',keywords:[],events:events(0,1)},
   {id:1,content:'They chose a present.\n\nThey bought it.',keywords:[],events:events(2,3)},
  ]}:{title:'Memory',content:'They argued.\n\nThey reconciled.',keywords:[],events:events(0,3)}),full:{}};
 };
 const result=await h.run();assert.equal(h.calls.length,1);
 const schema=h.calls[0].jsonSchema.value;
 assert((dated?schema.properties.memories.items:schema).required.includes('events'));
 assert.match(h.calls[0].prompt,/RECENT EVENT BOOKMARKS/);
 for(let i=0;i<4;i++)assert(h.calls[0].prompt.includes(`[Message #${i}]`));
 for(const item of dated?result.dateMemories:[result]){
  assert.equal(item.metadata[EVENT_FIELD].status,'ready');
  assert.equal(item.metadata[EVENT_FIELD].events.length,1);
  assert(item.content.includes('\n\n'));
 }
});

test('simple collection enforces keyword-free dated JSON, 30000 output tokens and recent-event bookmarks over advanced settings',async()=>{
 const h=harness();Object.assign(h.scope.extension_settings.ArchiveLore.moduleSettings,{archiveLoreSimple:{enabled:true},maxTokens:1200,archiveLoreCollectionNoKeywords:false});
 h.scope.extension_settings.archiveLore={recentEventsEnabled:false};
 const result=await h.run();assert.equal(h.calls.length,1);assert.equal(h.calls[0].extra.max_tokens,30000);
 assert.match(h.calls[0].prompt,/Do not generate activation keywords/);assert.equal(h.calls[0].jsonSchema.value.properties.memories.items.properties.keywords.maxItems,0);
 assert(h.calls[0].jsonSchema.value.properties.memories.items.properties.events);
 assert(result.dateMemories.every(memory=>memory.suggestedKeys.length===0));
});

test('simple date memories carry after-character/manual-100/recursion-prevention settings through the real generator',async()=>{
 const h=harness();const saved={profiles:[{...h.profile,position:0,preventRecursion:false,orderMode:'reverse',orderValue:900}],defaultProfile:0,moduleSettings:{archiveLoreSimple:{enabled:true}}};
 const before=structuredClone(saved);Object.assign(h.profile,simpleSettings(saved).profiles[0]);h.scope.extension_settings.ArchiveLore=saved;
 const result=await h.run();assert.equal(result.dateMemories.length,2);
 for(const memory of result.dateMemories)assert.deepEqual([memory.lorebookSettings.position,memory.lorebookSettings.preventRecursion,memory.lorebookSettings.orderMode,memory.lorebookSettings.orderValue],[1,true,'manual',100]);
 assert.deepEqual(saved,before);
});

test('chunk preflight uses the same full prompt, context, overrides and outgoing text that generation sends',async()=>{
 const h=harness();h.scope.extension_settings.ArchiveLore.moduleSettings.archiveLoreSimple={enabled:true};
 h.scene.previousSummariesContext=[{content:'Previously saved memory',title:'Earlier'}];
 h.scope.estimateTokenUsage=async prompt=>({input:Math.ceil(prompt.length/4),output:300,total:Math.ceil(prompt.length/4)+300});
 const prepared=await h.scope.prepareMemoryPrompt(h.scene,h.profile);
 assert.match(prepared.promptString,/Previously saved memory/);assert.match(prepared.promptString,/RECENT EVENT BOOKMARKS/);
 assert.match(prepared.promptString,/Do not generate activation keywords/);
 h.scope.getEffectivePrompt=async()=>{throw Error('Must send the measured prompt, not rebuild');};
 await h.scope.createMemory(h.scene,h.profile,{preparedPrompt:prepared,tokenWarningThreshold:100000});
 assert.equal(h.calls[0].prompt,prepared.promptString);
 const tooLarge={...prepared,tokenEstimate:{total:100001}};
 await assert.rejects(h.scope.createMemory(h.scene,h.profile,{preparedPrompt:tooLarge,tokenWarningThreshold:100000}));
 assert.equal(h.calls.length,1,'the original threshold guard still runs');
});
