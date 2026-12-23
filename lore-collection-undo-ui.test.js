// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {COLLECTION_UNDO_PENDING,planCollectionUndo,saveCollectionUndo} from './lore-collection-undo.js';
import {matchesRange,sourceRange} from './lore-core.js';
import {collectionResetInventory,planCollectionReset,createCollectionResetForm} from './lore-collection-reset.js';
import {nextCollectionRange} from './lore-native-progress.js';
const text=fs.readFileSync(new URL('./index.js',import.meta.url),'utf8');
const start=text.indexOf('async function loadArchiveCollectionBooks(');
const code=text.slice(start,text.indexOf('\nfunction setupEventListeners(',start))
    .replace("const manager=await import('./sidePromptsManager.js');",'const manager=sideManager;');
function harness() {
    const state={chatKey:'chat',messages:[{mes:'a',is_system:true},{mes:'b',is_system:true}],markers:{highestMemoryProcessed:1},
        disk:{entries:{0:{uid:0,archiveLoreMemory:true,ARCHIVE_LORE_chatId:'chat',ARCHIVE_LORE_start:0,ARCHIVE_LORE_end:1,comment:'Latest story',content:'memory'}}},
        events:[],inputs:[],nodes:[],pending:[],accept:true,failSave:false,failUnhide:false,busy:false};
    const search={books:()=>['book'],loadBook:async()=>{if(state.readError)throw state.readError;return structuredClone(state.disk);},saveBook:async(_name,data)=>{if(state.failSave)throw Error('disk failed');state.disk=structuredClone(data);state.events.push('book');},
        clearPrompts:()=>state.events.push('clear-prompts'),controller:{state:()=>({busy:state.busy}),restore:async()=>{},clearRecall(){},invalidateEmbeddingCounts(){}}};
    const scope={structuredClone,Date,Math,console,collectionResetInventory,planCollectionReset,createCollectionResetForm:args=>createCollectionResetForm({...args,document:scope.document}),planCollectionUndo,saveCollectionUndo,COLLECTION_UNDO_PENDING,matchesUndoSource:matchesRange,collectionRecoverySource:sourceRange,
        archiveLoreSearch:search,sideManager:{listTemplates:async()=>[]},streamingProcessor:null,
        getStmbInFlightCount:()=>0,hasActiveStmbJobs:()=>false,getContext:()=>({saveMetadata:async()=>{if(state.failMetadata)throw Error('metadata failed');state.events.push('metadata');},saveChat:async()=>state.events.push('chat')}),
        getStmbChatKey:()=>state.chatKey,getMemoryRollbackChatId:()=>state.chatKey,chat:state.messages,
        initializeSettings:()=>({}),getSceneMarkers:()=>state.markers,getCurrentChatLorebookNames:()=>['book'],world_names:['book'],
        document:{createTextNode:text=>({text}),createElement:tag=>{const node={tag,dataset:{},children:[],events:{},append(...nodes){this.children.push(...nodes);},addEventListener(event,handler){this.events[event]=handler;}};state.nodes.push(node);if(tag==='input')state.inputs.push(node);return node;}},Popup:class{async show(){state.previewCount=(state.previewCount || 0)+1;state.onPreview?.();return state.accept?1:0;}},POPUP_TYPE:{CONFIRM:1},POPUP_RESULT:{AFFIRMATIVE:1},markStmbPopup(){},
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
    const {state,undo}=harness();state.disk.entries[0].ARCHIVE_LORE_end=0;await undo();
    assert(state.disk.entries[0]);assert.equal(state.markers.highestMemoryProcessed,0);
    assert.equal(state.messages[0].is_system,true);assert.equal(state.messages[1].is_system,false);
    assert.equal(nextCollectionRange(state.markers,2).start,1);assert(!state.events.includes('book'));
});
test('manual recovery is available with retained records, allows a chosen restart, and preserves those records',async()=>{
    const {state,recover}=harness();const before=structuredClone(state.disk);state.onPreview=()=>state.inputs.find(input=>input.type==='number').value='1';await recover();
    assert.deepEqual(state.disk,before);assert.equal(state.markers.highestMemoryProcessed,0);
    assert.equal(state.messages[0].is_system,true);assert.equal(state.messages[1].is_system,false);
});
test('recovery cancellation, invalid input, changed source/chat/progress, active work and read failure never reset progress',async()=>{
    for(const change of [
        h=>h.state.accept=false,
        h=>h.state.onPreview=()=>h.state.inputs.find(input=>input.type==='number').value='',
        h=>h.state.onPreview=()=>h.state.inputs.find(input=>input.type==='number').value='0.5',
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
    const {state,recover}=harness();state.onPreview=()=>state.inputs.find(input=>input.dataset.resetOption==='unhide').checked=false;await recover();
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

function selectReset(h,{ids=[],progress=false,pending=false,unhide=false}={}) {
    h.state.onPreview=()=>{
        if(h.state.previewCount!==1)return;
        for(const input of h.state.inputs) {
            const id=input.dataset.resetOption;
            if(id==='progress')input.checked=progress;
            else if(id==='pending')input.checked=pending;
            else if(id==='unhide')input.checked=unhide;
            else if(ids.includes(id))input.checked=true;
        }
    };
}
test('selected reset deletes only selected memory entries, preserves book file/manual entries and unchanged options',async()=>{
    const h=harness();h.state.disk.entries[1]={uid:1,comment:'manual',content:'keep'};
    selectReset(h,{ids:[JSON.stringify(['book','0'])]});await h.recover();
    assert.deepEqual(h.state.disk.entries,{1:{uid:1,comment:'manual',content:'keep'}});
    assert.equal(h.state.markers.highestMemoryProcessed,1);assert(h.state.messages.every(m=>m.is_system));
    assert(!h.state.events.includes('discard'));assert(!h.state.events.includes('metadata'));
    assert(!h.state.disk[COLLECTION_UNDO_PENDING]);assert.equal(h.state.previewCount,2);
});
test('all selected reset deletes generated records and clears cursor, pending updates and hides',async()=>{
    const h=harness();h.state.pending=[{chatKey:'chat',end:1}];selectReset(h,{ids:[JSON.stringify(['book','0'])],progress:true,pending:true,unhide:true});
    await h.recover();assert.deepEqual(h.state.disk.entries,{});assert.equal(h.state.markers.highestMemoryProcessed,undefined);
    assert.deepEqual(h.state.pending,[]);assert(h.state.messages.every(m=>!m.is_system));
});
test('destructive confirmation cancel or stale preview never deletes records',async()=>{
    for(const mode of ['cancel','book-change','chat-change']) {
        const h=harness();selectReset(h,{ids:[JSON.stringify(['book','0'])]});const first=h.state.onPreview;
        h.state.onPreview=()=>{first();if(h.state.previewCount===2){
            if(mode==='cancel')h.state.accept=false;
            if(mode==='book-change')h.state.disk.entries[0].content='edited';
            if(mode==='chat-change')h.state.chatKey='other';
        }};
        if(mode==='cancel')await h.recover();else await assert.rejects(h.recover());
        assert(h.state.disk.entries[0]);assert(!h.state.events.includes('book'));assert(!h.state.events.includes('metadata'));
    }
});
test('failed reset book write leaves cursor, pending and visibility untouched',async()=>{
    const h=harness();selectReset(h,{ids:[JSON.stringify(['book','0'])],progress:true,pending:true,unhide:true});h.state.failSave=true;
    await assert.rejects(h.recover(),/disk failed/);assert(h.state.disk.entries[0]);assert.equal(h.state.markers.highestMemoryProcessed,1);
    assert(h.state.messages.every(m=>m.is_system));assert(!h.state.events.includes('discard'));
});
test('reset after committed deletion resumes pending cleanup without deleting new or earlier entries',async()=>{
    for(const viaUndo of [false,true]) {
        const h=harness();selectReset(h,{ids:[JSON.stringify(['book','0'])],progress:true,pending:true,unhide:true});h.state.failDiscard=true;
        await assert.rejects(h.recover(),/pending save failed/);assert.equal(h.state.disk[COLLECTION_UNDO_PENDING].kind,'reset');assert(!h.state.disk.entries[0]);
        h.state.disk.entries[2]={uid:2,content:'created afterwards'};h.state.failDiscard=false;
        if(viaUndo)await h.undo();else await h.recover();
        assert.equal(h.state.disk.entries[2].content,'created afterwards');assert(!h.state.disk[COLLECTION_UNDO_PENDING]);assert(h.state.events.includes('success'));
    }
});
test('no selections makes no changes',async()=>{
    const h=harness();selectReset(h);await assert.rejects(h.recover(),/하나 이상/);assert.equal(h.state.events.length,0);
});

test('side-only reset preserves memory records, cursor and hidden messages',async()=>{
    const h=harness();h.state.disk.entries[1]={uid:1,comment:'Side',content:'output',ARCHIVE_LORE_sidePromptHistory:{version:1,templateKey:'state',chatId:'chat',chatKey:'chat',sequence:1}};
    selectReset(h,{ids:[JSON.stringify(['book','1'])]});await h.recover();
    assert(h.state.disk.entries[0]);assert(!h.state.disk.entries[1]);assert.equal(h.state.markers.highestMemoryProcessed,1);
    assert(h.state.messages.every(m=>m.is_system));assert(!h.state.events.includes('discard'));
});
test('committed reset survives unhide and metadata failures and retry uses its original selection',async()=>{
    for(const field of ['failUnhide','silentUnhideFailure','failMetadata']) {
        const h=harness();selectReset(h,{ids:[JSON.stringify(['book','0'])],progress:true,pending:true,unhide:true});h.state[field]=true;
        await assert.rejects(h.recover());assert(!h.state.disk.entries[0]);assert.equal(h.state.disk[COLLECTION_UNDO_PENDING].kind,'reset');
        h.state.disk.entries[2]={uid:2,content:'keep on retry'};h.state[field]=false;await h.recover();
        assert(h.state.disk.entries[2]);assert(!h.state.disk[COLLECTION_UNDO_PENDING]);assert.equal(h.state.markers.highestMemoryProcessed,undefined);
        assert(h.state.messages.every(m=>!m.is_system));
    }
});

test('explicit legacy selection uses final confirmation and leaves the connected book empty without changing chat settings',async()=>{
    for(const accept of [false,true]) {
        const {state,scope,recover}=harness();
        state.disk={entries:{0:{uid:0,archiveLoreMemory:true,comment:'Legacy memory',content:'old story'}},config:{keep:true}};
        state.markers.sidePromptLorebookOverrides={relationship:'book'};
        const original=structuredClone(state.disk),markers=structuredClone(state.markers),messages=structuredClone(state.messages);
        state.onPreview=()=>{
            if(state.previewCount===1) {
                for(const input of state.inputs)if(['progress','pending','unhide'].includes(input.dataset.resetOption))input.checked=false;
                const opt=state.inputs.find(input=>input.dataset.resetOption==='allowUnverified');opt.checked=true;opt.events.change();
                state.inputs.find(input=>input.dataset.resetOption===JSON.stringify(['book','0'])).checked=true;
            } else {
                assert(state.nodes.some(node=>node.tag==='li'&&node.textContent.includes('[소속 미확인]')));
                state.accept=accept;
            }
        };
        await recover();
        assert.deepEqual(state.disk,accept?{entries:{},config:{keep:true}}:original);
        assert.deepEqual(state.markers,markers);assert.deepEqual(state.messages,messages);
        assert.deepEqual(scope.getCurrentChatLorebookNames(),['book']);
        assert.equal(state.events.includes('book'),accept);
    }
});

test('side destination discovery keeps only verified current-chat records and pending recovery, not other characters or unknown entries',async()=>{
    const {state,scope}=harness();
    const side=(uid,chatId)=>({uid,comment:chatId+' side',ARCHIVE_LORE_sidePromptHistory:{templateKey:'side',chatId,chatKey:chatId}});
    const legacy={uid:3,comment:'unknown old memory',archiveLoreMemory:true};
    const disk={book:{entries:{3:legacy}},other:{entries:{1:side(1,'other'),3:legacy}},mixed:{entries:{1:side(1,'chat'),2:side(2,'other'),3:legacy}},
        override:{entries:{3:legacy}},pending:{entries:{},[COLLECTION_UNDO_PENDING]:{kind:'reset',id:'retry',chatKey:'chat',chatId:'chat'}}};
    scope.sideManager.listTemplates=async()=>['other','mixed','pending','gone'].map(name=>({settings:{lorebook:{targetLorebookName:name}}}));
    scope.world_names.push('other','mixed','pending','gone');
    state.markers.sidePromptLorebookOverrides={side:'override'};
    scope.archiveLoreSearch.loadBook=async name=>{if(name==='gone')throw Object.assign(Error('missing'),{status:404});return structuredClone(disk[name]);};
    const loaded=await scope.loadArchiveCollectionBooks(scope.archiveLoreSearch,{},state.markers,()=>{});
    assert.deepEqual(Array.from(loaded.books,b=>b.name),['book','override','mixed','pending']);
    assert.equal(loaded.missing.length,0);
    const inventory=collectionResetInventory(loaded.books,{chatId:'chat',chatKey:'chat'});
    assert.deepEqual(inventory.items.map(item=>[item.book,item.key]),[['mixed','1']]);
    assert.deepEqual(inventory.excluded.map(item=>item.book),['book','override']);
    assert.equal(state.events.length,0);
});
