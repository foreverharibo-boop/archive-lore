import { assertSoloChat, isGroupChatContext } from './lore-solo-chat.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('./index.js',import.meta.url),'utf8');
const extract=(name,async=false)=>{const start=source.indexOf(`${async?'async ':''}function ${name}(`);return source.slice(start,source.indexOf('\n}\n',start)+2);};
function harness() {
 const calls=[];let busy=false,epoch=1,key='origin';
 const scope={
  assertSoloChat,isGroupChatContext,getContext:()=>({}),archiveLoreFork:true,archiveSideIntervalRetry:null,autoSummaryJobRetryInFlight:false,
  getStmbChatKey:()=>key,getStmbStopEpoch:()=>epoch,isMemoryProcessing:()=>busy,
  setTimeout(){},validateSceneMarkers(){},refreshMemoryBoundaryUi(){},SCENE_MANAGEMENT:{VALIDATION_DELAY_MS:0},
  handleAutoSummaryMessageReceived:async()=>calls.push('memory check'),
  evaluateTrackers:async()=>calls.push('interval check'),getMemoryReminderController:()=>({check(){}}),
  hasPendingProgress:()=>false,hasActiveStmbJobs:()=>busy,retryAutoSummaryAfterJobIdle:async()=>{},
  console,translate:s=>s,
 };
 vm.createContext(scope);vm.runInContext(extract('notifyCollectionCompletion')+'\n'+extract('handleMessageReceived',true)+'\n'+extract('handleStmbJobStateChanged',true),scope);
 return {scope,calls,set busy(v){busy=v},stop(){epoch++},changeChat(){key='other'}};
}
test('incoming messages run side intervals without automatic memory generation',async()=>{
 const h=harness();await h.scope.handleMessageReceived();assert.deepEqual(h.calls,['interval check']);
});
test('an active manual collection defers intervals until idle and consumes them once',async()=>{
 const h=harness();h.busy=true;await h.scope.handleMessageReceived();assert.deepEqual(h.calls,[]);
 h.busy=false;await h.scope.handleStmbJobStateChanged();await h.scope.handleStmbJobStateChanged();assert.deepEqual(h.calls,['interval check']);
});
test('stop cancels a deferred interval',async()=>{
 const h=harness();h.busy=true;await h.scope.handleMessageReceived();h.stop();h.busy=false;await h.scope.handleStmbJobStateChanged();assert.deepEqual(h.calls,[]);
});
test('changing chat cannot run an interval captured in the previous chat',async()=>{
 const h=harness();h.busy=true;await h.scope.handleMessageReceived();h.changeChat();h.busy=false;await h.scope.handleStmbJobStateChanged();assert.deepEqual(h.calls,[]);
});
