import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { build } from 'esbuild';
import { compileSideRefresh } from './lore-side-story.js';
import { SIDE_PROMPT_CONCURRENCY } from './lore-side-write-mode.js';
import { assertSoloChat } from './lore-solo-chat.js';

const source=fs.readFileSync(new URL('./sidePrompts.js',import.meta.url),'utf8');
function extract(text,name) {
 const start=text.indexOf(`export async function ${name}(`);
 assert(start>=0);
 return text.slice(start,text.indexOf('\n}\n',start)+2).replace('export ','');
}
function manualHarness({enabled=true,checkpoint=250,length=300}={}) {
 const tpl={key:'key',name:'Duplicate "quoted" name',enabled,triggers:{commands:[]},settings:{}};
 const jobs=[],ranges=[],errors=[],notices=[];
 const scope={
  assertSoloChat,getContext:()=>({}),
  createStmbInFlightTask:()=>({epoch:1,finish(){}}), getTemplate:async key=>key==='key'?tpl:null,
  findTemplateByName:()=>{throw Error('button must use stable key')},
  collectTemplateRuntimeMacros:()=>[], resolveSidePromptLorebook:async()=>({name:'book',data:{}}),
  chat:Array.from({length},(_,id)=>({id})), resolveSidePromptHistory:()=>({latest:{}}),
  getSidePromptHistory:()=>({}),getSidePromptLastMessageId:()=>checkpoint,
  compileSideRefresh, compileRange:async(start,end)=>{ranges.push([start,end]);return {metadata:{sceneStart:start,sceneEnd:end},messages:[]}},
  archiveLoreFork:true,getCurrentStmbChatRef:()=>({chatId:'origin'}),
  resolveSidePromptConnection:()=>({}),prepareSidePromptRun:async args=>args,
  areStmbJobsEnabled:()=>true,ensureSidePromptJobExecutorRegistered(){},
  buildSidePromptJob:args=>args,enqueueStmbJob:job=>jobs.push(job),
  translate:s=>s,__st_t_tag:parts=>parts.join(''),
  toastr:{error:text=>errors.push(text),info:text=>notices.push(text)},
  isStmbStopError:()=>false,reportSidePromptHistoryConflict:error=>{errors.push(error);},
 };
 vm.createContext(scope);vm.runInContext(extract(source,'runSidePrompt'),scope);
 return {scope,jobs,ranges,errors,notices};
}

test('Run now uses stable key, ignores removed manual gate, and keeps the since-last range without asking for input',async()=>{
 const h=manualHarness();await h.scope.runSidePrompt('',{templateKey:'key'});
 assert.deepEqual(h.errors,[]);assert.deepEqual(h.ranges,[[251,299]]);
 assert.equal(h.jobs.length,1);assert.equal(h.jobs[0].tpl.key,'key');
 assert.equal(h.notices.length,1,'only queued feedback, no range-input/tip popup');
});
test('Run now caps original dialogue at 200 and does not reread old messages when nothing is new',async()=>{
 const h=manualHarness({checkpoint:50,length:500});await h.scope.runSidePrompt('',{templateKey:'key'});
 assert.deepEqual(h.errors,[]);assert.deepEqual(h.ranges,[[300,499]]);
 const idle=manualHarness({checkpoint:299});await idle.scope.runSidePrompt('',{templateKey:'key'});
 assert.deepEqual(idle.errors,[]);assert.deepEqual(idle.ranges,[]);
 assert.equal(idle.jobs[0].compiledScene.metadata.messageCount,0);
});
test('powered-off prompt cannot run through the button runner',async()=>{
 const h=manualHarness({enabled:false});await h.scope.runSidePrompt('',{templateKey:'key'});
 assert.deepEqual(h.errors,[]);assert.equal(h.jobs.length,0);assert.equal(h.ranges.length,0);
});

test('creation order survives toggles/renames/reloads, and powered-off set items are skipped before macro validation',async()=>{
 const bundled=await build({entryPoints:[fileURLToPath(new URL('./sidePromptsManager.js',import.meta.url))],bundle:true,write:false,format:'cjs',platform:'node',plugins:[{name:'host',setup(b){
  b.onResolve({filter:/^\.\.\//},a=>({path:a.path,namespace:'host'}));
  b.onLoad({filter:/.*/,namespace:'host'},()=>({contents:'export const getRequestHeaders=()=>({}),translate=s=>s,t=s=>s[0],substituteParamsExtended=s=>s,sha256=()=>"unused-for-fresh-install";'}));
 }}]});
 let saved=null;
 const scope={module:{exports:{}},exports:{},console,structuredClone,btoa,unescape,encodeURIComponent,
  fetch:async(_url,options)=>options.method==='GET'?{ok:!!saved,status:saved?200:404,text:async()=>saved}:{ok:true,...(saved=Buffer.from(JSON.parse(options.body).data,'base64').toString('utf8'),{})}};
 vm.runInNewContext(bundled.outputFiles[0].text,scope);const m=scope.module.exports;
 const first=await m.upsertTemplate({name:'First',enabled:true,prompt:'First',settings:{},triggers:{commands:[]}});
 const second=await m.upsertTemplate({name:'Second',enabled:true,prompt:'Second',settings:{},triggers:{commands:[]}});
 const order=()=>m.listTemplates().then(list=>Array.from(list.filter(t=>[first,second].includes(t.key)),t=>t.key));
 assert.deepEqual(await order(),[first,second]);
 await m.upsertTemplate({key:first,enabled:false});await m.upsertTemplate({key:second,name:'A rename'});
 m.clearCache();assert.deepEqual(await order(),[first,second]);
 await m.upsertTemplate({key:first,prompt:'Needs {{person}}'});
 const setKey=await m.upsertSet({name:'Test',items:[{promptKey:first},{promptKey:second}]});
 const result=await m.resolveSetItemsForRun(setKey,{}, {allowUnresolved:false});
 assert.deepEqual(Array.from(result.runnable,item=>item.tpl.key),[second]);
 assert.equal(result.skipped.length,0,'disabled prompt must not block a set for missing macros');
});

test('queue limit stays six even with a previously stored concurrency of one',()=>{
 const jobs=fs.readFileSync(new URL('./stmbJobs.js',import.meta.url),'utf8');
 const start=jobs.indexOf('function getSidePromptJobLimit(');
 const limit=jobs.slice(start,jobs.indexOf('\n}\n',start)+2);
 const scope={SIDE_PROMPT_CONCURRENCY,getStmbModuleSettings:()=>({sidePromptsMaxConcurrent:1})};
 vm.createContext(scope);vm.runInContext(limit,scope);assert.equal(scope.getSidePromptJobLimit(),6);
});
