import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { removeSideIntervalTrigger, isRetiredSideIntervalJob, isRetiredSideIntervalRun } from './lore-retired-side-interval.js';
import { buildJobRetryPlan } from './stmbJobRetryPolicy.js';
const interval={key:'old',enabled:true,triggers:{onInterval:{visibleMessages:5}}};
const both={...interval,key:'both',triggers:{...interval.triggers,onAfterMemory:{enabled:true}}};
const job=(tpl,trigger='onAfterMemory')=>({type:'sidePrompt',payload:{tpl,trigger}});
function install(scope,file,names){const source=fs.readFileSync(new URL(file,import.meta.url),'utf8');for(const name of names){const m=source.match(new RegExp(`^(?:export )?((?:async )?function ${name}\\([^]*?^}\\r?$)`,'m'));assert(m,name);vm.runInContext(m[1],scope);}}

test('retiring the setting retains user content and does not mutate shared original triggers',()=>{
 const old={...interval,prompt:'Keep this',responseFormat:'Format',settings:{intervalVisibleMessages:5,other:true}};
 const clean=removeSideIntervalTrigger({...old});
 assert.deepEqual(clean.triggers,{});assert.deepEqual(clean.settings,{other:true});assert.equal(clean.prompt,'Keep this');assert.equal(clean.responseFormat,'Format');
 assert.equal(old.triggers.onInterval.visibleMessages,5);assert.equal(old.settings.intervalVisibleMessages,5);
});

test('legacy intervals cannot enter the queue or resume after reload/retry',()=>{
 const scope=vm.createContext({isRetiredSideIntervalJob,isRetiredMemoryAssistanceJob:()=>false,
  areStmbJobsEnabled:()=>assert.fail('reached enqueue'),getRunningJobs:s=>s.running,touchStore(){},
  finishJob:(s,_j,state)=>s.finished=state,jobExecutors:{get:()=>assert.fail('reached executor')}});
 install(scope,'stmbJobs.js',['enqueueStmbJob','startQueuedJob']);
 for(const snapshot of [job(both,'onInterval'),job(interval),{type:'sidePromptBatch',payload:{trigger:'onInterval',items:[]}},
  {type:'sidePromptBatch',payload:{trigger:'onAfterMemory',items:[{tpl:interval}]}}]){
  assert.equal(scope.enqueueStmbJob(snapshot),null);const store={queue:[snapshot],running:[]};scope.startQueuedJob('chat',store);assert.equal(store.finished,'skipped');
 }
 for(const normal of [job(both),job(interval,'manual'),{type:'memory',payload:{trigger:'onInterval'}}])assert.equal(isRetiredSideIntervalJob(normal),false);
 const retry=buildJobRetryPlan({id:'memory',type:'memory',payload:{retryAfterMemoryJobs:[job(interval),job(both)]}});
 assert.deepEqual(retry.retryInput.payload.retryAfterMemoryJobs,[job(both)]);
});

test('mixed old after-memory batches run only real after-memory rows; manual execution remains eligible',async()=>{
 const calls=[];const stop=new Error('stop at provider');
 const scope=vm.createContext({isRetiredSideIntervalRun,isRetiredMemoryAssistanceTemplate:()=>false,runLLM:async p=>{calls.push(p);throw stop;}});
 install(scope,'sidePrompts.js',['executeQueuedSidePromptJob','executeQueuedSidePromptBatchJob']);
 await scope.executeQueuedSidePromptJob(job(both,'onInterval'),{});await scope.executeQueuedSidePromptJob(job(interval),{});
 const item=tpl=>({tpl,finalPrompt:tpl.key,conn:{},unifiedTitle:'Side',lorebookName:'Book'});
 await assert.rejects(scope.executeQueuedSidePromptBatchJob({payload:{trigger:'onAfterMemory',compiledScene:{},items:[item(interval),item(both)]}},
  {setState(){},isCancelled:()=>true}),e=>e===stop);assert.deepEqual(calls,['both']);
 await assert.rejects(scope.executeQueuedSidePromptJob({payload:{...item(interval),trigger:'manual'}},{setState(){}}),e=>e===stop);
 assert.deepEqual(calls,['both','old']);
});
