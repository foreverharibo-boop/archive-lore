// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {COLLECTION_UNDO_PENDING,planCollectionUndo,saveCollectionUndo} from './lore-collection-undo.js';
import {matchesRange,sourceRange} from './lore-core.js';
import {nextCollectionRange} from './lore-native-progress.js';
const text=fs.readFileSync(new URL('./index.js',import.meta.url),'utf8');
const start=text.indexOf('async function loadArchiveCollectionBooks(');
const code=text.slice(start,text.indexOf('\nfunction getLorebookDataFingerprint(',start))
    .replace("const manager=await import('./sidePromptsManager.js');",'const manager=sideManager;');
function harness() {
    const state={chatKey:'chat',messages:[{mes:'a',is_system:true},{mes:'b',is_system:true}],markers:{highestMemoryProcessed:1},
        disk:{entries:{0:{uid:0,stmemorybooks:true,STMB_chatId:'chat',STMB_start:0,STMB_end:1,comment:'Latest story',content:'memory'}}},
        events:[],inputs:[],pending:[],accept:true,failSave:false,failUnhide:false,busy:false};
    const search={books:()=>['book'],loadBook:async()=>{if(state.readError)throw state.readError;return structuredClone(state.disk);},saveBook:async(_name,data)=>{if(state.failSave)throw Error('disk failed');state.disk=structuredClone(data);state.events.push('book');},
        clearPrompts:()=>state.events.push('clear-prompts'),controller:{state:()=>({busy:state.busy}),restore:async()=>{},clearRecall(){},invalidateEmbeddingCounts(){}}};
    const scope={structuredClone,Date,Math,console,planCollectionUndo,saveCollectionUndo,COLLECTION_UNDO_PENDING,matchesUndoSource:matchesRange,collectionRecoverySource:sourceRange,
        archiveLoreSearch:search,sideManager:{listTemplates:async()=>[]},streamingProcessor:null,
        getStmbInFlightCount:()=>0,hasActiveStmbJobs:()=>false,getContext:()=>({saveMetadata:async()=>{if(state.failMetadata)throw Error('metadata failed');state.events.push('metadata');},saveChat:async()=>state.events.push('chat')}),
        getStmbChatKey:()=>state.chatKey,getMemoryRollbackChatId:()=>state.chatKey,chat:state.messages,
        initializeSettings:()=>({}),getSceneMarkers:()=>state.markers,getCurrentChatLorebookNames:()=>['book'],world_names:['book'],
        document:{createTextNode:text=>({text}),createElement:tag=>{const node={append(){}};if(tag==='input')state.inputs.push(node);return node;}},Popup:class{async show(){state.onPreview?.();return state.accept?1:0;}},POPUP_TYPE:{CONFIRM:1},POPUP_RESULT:{AFFIRMATIVE:1},markStmbPopup(){},
        withLorebookWriteLanes:async(_names,run)=>run(),invalidatePendingProgress:()=>{state.events.push('invalidate');for(const p of state.pending)p.invalidated=true;},
        discardPendingCollectionProgress:async(key,{start=0,end=Infinity}={})=>{if(state.failDiscard)throw Error('pending save failed');state.pending=state.pending.filter(p=>p.chatKey!==key || p.end<start || p.end>end);state.events.push('discard');},
        executeSlashCommands:async cmd=>{if(state.failUnhide)throw Error('unhide failed');state.events.push(cmd);if(!state.silentUnhideFailure){const [start,end]=cmd.split(' ')[1].split('-').map(Number);for(const m of state.messages.slice(start,end+1))m.is_system=false;}},
        dismissCollectionResult:()=>state.events.push('dismiss'),clearAutoSummaryState(){},refreshMemoryBoundaryUi(){},reloadEditor:async()=>{},refreshPopupContent:async()=>{},toastr:{success:()=>state.events.push('success')}};
    scope.isMemoryProcessing=()=>!!scope.archiveLoreUndoing;
    vm.createContext(scope);vm.runInContext(code,scope);return {state,scope,undo:()=>scope.undoLastArchiveCollection(),recover:()=>scope.recoverArchiveCollectionProgress()};
}
test('actual UI command deletes the lorebook entry, rewinds progress, unhides and clears recall without retaining a log',async()=>{
    const {state,scope,undo}=harness();await undo();assert.deepEqual(state.disk.entries,{});assert.equal(state.markers.highestMemoryProcessed,undefined);
    assert(!state.disk[COLLECTION_UNDO_PENDING]);assert(state.messages.every(m=>!m.is_system));assert(state.events.includes('clear-prompts'));assert(state.events.includes('success'));assert.equal(scope.archiveLoreUndoing,false);
});
test('cancel and changed chat/source during confirmation do not write or rewind',async()=>{
    const cancelled=harness();cancelled.state.accept=false;await cancelled.undo();assert.equal(cancelled.state.events.length,0);assert.equal(cancelled.state.markers.highestMemoryProcessed,1);
    const changed=harness();changed.state.onPreview=()=>changed.state.messages[0].mes='edited';await assert.rejects(changed.undo(),/수정/);assert.equal(changed.state.events.length,0);
    const switched=harness();switched.state.onPreview=()=>switched.state.chatKey='other';await assert.rejects(switched.undo(),/채팅/);assert.equal(switched.state.events.length,0);
});
test('failed book save leaves progress and visibility intact',async()=>{
    const {state,undo}=harness();state.failSave=true;await assert.rejects(undo(),/disk failed/);assert.equal(state.markers.highestMemoryProcessed,1);assert(state.disk.entries[0]);assert(state.messages.every(m=>m.is_system));
});
test('retry after unhide failure resumes the pending receipt, never removes an earlier collection',async()=>{
    const {state,undo}=harness();state.failUnhide=true;await assert.rejects(undo(),/unhide failed/);assert(state.disk[COLLECTION_UNDO_PENDING]);assert(!state.disk.entries[0]);
    state.failUnhide=false;state.accept=false;await undo();assert(!state.disk[COLLECTION_UNDO_PENDING]);assert(state.events.includes('success'));
});
test('active work blocks undo before reading or deleting any entries',async()=>{
    const {state,undo}=harness();state.busy=true;await assert.rejects(undo(),/진행 중/);assert(state.disk.entries[0]);assert.equal(state.events.length,0);
});

test('deleted entries fall back to confirmed progress recovery and make the same messages collectable again',async()=>{
    const {state,scope,undo}=harness();state.disk.entries={};await undo();
    assert.equal(state.markers.highestMemoryProcessed,undefined);assert(state.messages.every(m=>!m.is_system));
    assert.equal(nextCollectionRange(state.markers,state.messages.length).start,0);
    assert(!state.events.includes('book'));assert(state.events.includes('metadata'));assert.equal(scope.archiveLoreUndoing,false);
});
test('deleted lorebook permits recovery without recreating or writing the deleted book',async()=>{
    const {state,undo}=harness();state.readError=Object.assign(Error('deleted book'),{status:404});await undo();
    assert.equal(state.markers.highestMemoryProcessed,undefined);assert(!state.events.includes('book'));assert(state.events.includes('success'));
});
test('missing last collection offers its first missing message instead of deleting an earlier memory',async()=>{
    const {state,undo}=harness();state.disk.entries[0].STMB_end=0;await undo();
    assert(state.disk.entries[0]);assert.equal(state.markers.highestMemoryProcessed,0);
    assert.equal(state.messages[0].is_system,true);assert.equal(state.messages[1].is_system,false);
    assert.equal(nextCollectionRange(state.markers,2).start,1);assert(!state.events.includes('book'));
});
test('manual recovery is available with retained records, allows a chosen restart, and preserves those records',async()=>{
    const {state,recover}=harness();const before=structuredClone(state.disk);state.onPreview=()=>state.inputs[0].value='1';await recover();
    assert.deepEqual(state.disk,before);assert.equal(state.markers.highestMemoryProcessed,0);
    assert.equal(state.messages[0].is_system,true);assert.equal(state.messages[1].is_system,false);
});
test('recovery cancellation, invalid input, changed source/chat/progress, active work and read failure never reset progress',async()=>{
    for(const change of [
        h=>h.state.accept=false,
        h=>h.state.onPreview=()=>h.state.inputs[0].value='',
        h=>h.state.onPreview=()=>h.state.inputs[0].value='0.5',
        h=>h.state.onPreview=()=>h.state.messages[0].mes='changed',
        h=>h.state.onPreview=()=>h.state.messages.push({mes:'new'}),
        h=>h.state.onPreview=()=>h.state.chatKey='other',
        h=>h.state.onPreview=()=>h.state.markers.highestMemoryProcessed=0,
        h=>h.state.busy=true,
        h=>h.state.readError=Object.assign(Error('network unavailable'),{status:500}),
    ]) {
        const h=harness();change(h);await h.recover().catch(()=>{});
        assert(!h.state.events.includes('metadata'));assert(!h.state.events.includes('book'));assert(!h.state.events.some(e=>e.startsWith('/unhide')));
        assert(!h.scope.archiveLoreUndoing);
    }
});
test('recovery keeps the checkpoint on unhide or metadata failure, and retry can finish',async()=>{
    for(const field of ['failUnhide','silentUnhideFailure','failMetadata']) {
        const h=harness();h.state[field]=true;await assert.rejects(h.recover());
        assert.equal(h.state.markers.highestMemoryProcessed,1);assert(!h.state.events.includes('success'));
        h.state[field]=false;await h.recover();assert.equal(h.state.markers.highestMemoryProcessed,undefined);
    }
});
test('normal undo detects silent unhide failure and retry resumes rather than deleting an earlier memory',async()=>{
    const {state,undo,recover}=harness();state.silentUnhideFailure=true;await assert.rejects(undo(),/숨김 해제/);
    assert(state.disk[COLLECTION_UNDO_PENDING]);assert(!state.events.includes('success'));
    await assert.rejects(recover(),/중단된 되돌리기/);
    state.silentUnhideFailure=false;await undo();assert(!state.disk[COLLECTION_UNDO_PENDING]);assert(state.messages.every(m=>!m.is_system));
});
test('recovery can retain hidden messages when the option is explicitly unchecked',async()=>{
    const {state,recover}=harness();state.onPreview=()=>state.inputs[1].checked=false;await recover();
    assert(state.messages.every(m=>m.is_system));assert.equal(state.markers.highestMemoryProcessed,undefined);
});

test('undo retires only its pending cursor update and retry after persistence failure completes that same undo',async()=>{
    const {state,undo}=harness();state.pending=[{chatKey:'chat',end:1},{chatKey:'other',end:1}];state.failDiscard=true;
    await assert.rejects(undo(),/pending save failed/);assert(state.disk[COLLECTION_UNDO_PENDING]);assert.equal(state.pending.length,2);assert(!state.events.includes('success'));
    state.failDiscard=false;await undo();assert.deepEqual(state.pending,[{chatKey:'other',end:1,invalidated:true}]);
    assert(!state.disk[COLLECTION_UNDO_PENDING]);assert(state.events.includes('success'));
});
test('explicit progress recovery retires stale pending updates for this chat, allowing recollection',async()=>{
    const {state,recover}=harness();state.pending=[{chatKey:'chat',end:1}];await recover();
    assert.deepEqual(state.pending,[]);assert.equal(nextCollectionRange(state.markers,2).start,0);
});
