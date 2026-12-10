import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { assertSoloChat, isGroupChatContext, isGroupChatJob } from './lore-solo-chat.js';
function load(file,name,scope) {
 const source=fs.readFileSync(new URL(file,import.meta.url),'utf8');
 const match=source.match(new RegExp(`(?:export )?((?:async )?function ${name}\\([^\\n]*\\) \\{[\\s\\S]*?^})`,'m'));
 assert(match,name);vm.runInNewContext(match[1],scope);return scope[name];
}
const groupScope=()=>({archiveLoreFork:true,assertSoloChat,isGroupChatContext,isGroupChatJob,getContext:()=>({groupId:'group-1'})});
test('solo and narrator remain supported; host and persisted group contexts are recognized',()=>{
 for(const ctx of [{groupId:'g'},{isGroupChat:true},{type:'group'},{chatMode:'group'}])assert.throws(()=>assertSoloChat(ctx),/개인 채팅/);
 for(const ctx of [{},{groupId:null},{isNarratorMode:true,chatMode:'narrator'}])assert.doesNotThrow(()=>assertSoloChat(ctx));
 for(const job of [{chatRef:{type:'group'}},{chatKey:'group:g:chat'},{payload:{sceneContext:{isGroupChat:true}}},{payload:{compiledScene:{metadata:{groupId:'g'}}}}])assert.equal(isGroupChatJob(job),true);
 assert.equal(isGroupChatJob({chatRef:{type:'solo'}}),false);
});
test('new and persisted group jobs never reach an executor',()=>{
 const scope={...groupScope(),isRetiredMemoryAssistanceJob:()=>false,areStmbJobsEnabled:()=>true,normalizeJobInput:x=>x};
 const enqueue=load('./stmbJobs.js','enqueueStmbJob',scope);
 assert.equal(enqueue({chatRef:{type:'group'},payload:{}}),null);
 const finished=[];Object.assign(scope,{getRunningJobs:s=>s.running,touchStore(){},finishJob:(_s,j,status)=>finished.push(status)});
 const start=load('./stmbJobs.js','startQueuedJob',scope);
 start('group:g:c',{queue:[{type:'memory',chatKey:'group:g:c'}],running:[]});
 assert.deepEqual(finished,['skipped']);
});
test('group collection and manual side prompts stop before markers, AI requests or writes',async()=>{
 for(const [file,name,args] of [['index.js','runSceneMemoryRange',[0,1]],['index.js','initiateMemoryCreation',[]],['index.js','collectArchiveDates',[{}]],['sidePrompts.js','runSidePrompt',['x']],['sidePrompts.js','runSidePromptSet',['x']]]){
  const run=load('./'+file,name,groupScope());await assert.rejects(()=>run(...args),/개인 채팅/);
 }
});
test('group background triggers do not invoke automatic collection or interval side prompts',async()=>{
 for(const name of ['handleMessageReceived','handleStmbJobStateChanged','processExistingMessages']) await load('./index.js',name,groupScope())();
 assert.equal(await load('./sidePrompts.js','evaluateTrackers',groupScope())(),0);
 let cleared=0;const scope={...groupScope(),clearAutoSummaryState:()=>cleared++};
 await load('./autosummary.js','handleAutoSummaryMessageReceived',scope)();
 await load('./autosummary.js','retryAutoSummaryAfterJobIdle',scope)();
 assert.equal(cleared,2);
});
test('group validation never creates a lorebook or mutates chat metadata',async()=>{
 const scope=groupScope();const metadata={STMemoryBooks:{sceneStart:9}};
 scope.getContext=()=>({groupId:'g',chatMetadata:metadata});
 const before=JSON.stringify(metadata);
 const result=await load('./lorebookValidation.js','validateLorebookRequirement',scope)();
 assert.equal(result.valid,false);
 const markers=load('./sceneManager.js','getSceneMarkers',scope)();assert.equal(markers.sceneStart,null);
 assert.equal(load('./sceneManager.js','createSceneButtons',scope)({}),false);
 assert.equal(JSON.stringify(metadata),before);
});
test('retired group controls and legacy profile tools are absent from templates',()=>{
 const profile=fs.readFileSync(new URL('./profileManager.js',import.meta.url),'utf8');
 assert.doesNotMatch(profile,/stmb-profile-use-group-specific-prompts|stmb-open-prompt-manager|stmb-refresh-presets|al-legacy-connection/);
 const templates=fs.readFileSync(new URL('./templates.js',import.meta.url),'utf8');
 assert.doesNotMatch(templates,/id="stmb-(manual-group|character-aware|use-separate-group|auto-accept-group|default-group)/);
});
