// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SIMPLE_DATE_MEMORY,appendSimpleDateMemory,finishSimpleDateBatch,simpleDateRestorations,simpleDateMessageIndices} from './lore-simple-date-memory.js';
import {planCollectionUndo} from './lore-collection-undo.js';
import {EVENT_FIELD,contentFingerprint,recentEventCandidates,captureEventSources,bookmarkEvents} from './lore-recent-events.js';
import {simpleSettings,SIMPLE_COLLECTION_PROMPT} from './lore-simple-mode.js';

const date='2028-11-12', other='2028-11-13';
const batch=(id,start,end)=>({id,start,end});
const memory=(uid,start,end,content,day=date,chat='chat')=>({uid,content,comment:day,archiveLoreMemory:true,ARCHIVE_LORE_chatId:chat,
    ARCHIVE_LORE_start:start,ARCHIVE_LORE_end:end,ARCHIVE_LORE_memoryNumber:uid+1,ARCHIVE_LORE_collectedAt:'2026-12-14T01:00:00Z',position:1,order:100,key:[],displayIndex:uid});
function save(data,entry,run,day=entry.comment) {
    data.entries[entry.uid]=entry;
    const uid=appendSimpleDateMemory(data,entry.uid,day,run);
    finishSimpleDateBatch(data,run);
    return data.entries[uid];
}
const messages=Array.from({length:20},(_,i)=>({mes:`Message ${i}`,name:'Char'}));
const undo=(data,checkpoint)=>planCollectionUndo([{name:'Book',data}],{chatId:'chat',messages,checkpoint});

test('same date appends exact text to a stable UID across chunks; other dates stay separate',()=>{
    const data={entries:{}};
    const first=save(data,memory(0,0,1,'First.\n\nDetails.  '),batch('one',0,1));
    save(data,memory(1,2,3,'Second.'),batch('one',0,3));
    const next=save(data,memory(2,4,5,'Next day.',other),batch('one',0,5));
    assert.equal(Object.keys(data.entries).length,2);assert.equal(data.entries[0],first);
    assert.equal(first.content,'First.\n\nDetails.  \n\nSecond.');assert.equal(next.comment,other);
    assert.deepEqual(simpleDateMessageIndices(first),[0,1,2,3]);
    assert.equal(first.ARCHIVE_LORE_end,3);assert.equal(first.ARCHIVE_LORE_dateCollection.end,5);
    const reversed=undo(data,5);assert.deepEqual(reversed.states[0].data.entries,{});assert.equal(reversed.checkpoint,-1);
});
test('later collection click appends and undo restores the exact earlier daily entry, including prior undo',()=>{
    const data={entries:{}};
    save(data,memory(0,0,1,'Earlier.'),batch('first',0,1));
    const before=structuredClone(data.entries[0]);
    save(data,memory(1,2,3,'New facts.'),batch('second',2,3));
    save(data,memory(2,4,5,'New outcome.'),batch('second',2,5));
    assert.equal(Object.keys(data.entries).length,1);
    assert.equal(data.entries[0].content,'Earlier.\n\nNew facts.\n\nNew outcome.');
    assert.equal(data.entries[0][SIMPLE_DATE_MEMORY].undo.before[0].state.content,undefined,'prose is not duplicated in undo');
    const reversed=undo(data,5);assert.deepEqual(reversed.range,{start:2,end:5});assert.equal(reversed.checkpoint,1);
    assert.deepEqual(reversed.states[0].data.entries[0],before);
    assert.deepEqual(undo(reversed.states[0].data,1).states[0].data.entries,{});
});
test('existing split entries keep every published UID and only the last source receives new text',()=>{
    const old1=memory(0,0,1,'Old first.'),old2=memory(1,2,3,'Old second.');
    const data={entries:{0:old1,1:old2,9:memory(9,0,3,'Other chat.',date,'other-chat')}};
    const original=structuredClone(data);
    save(data,memory(2,4,5,'New.'),batch('new',4,5));
    assert.deepEqual(Object.keys(data.entries),['0','1','9']);
    assert.deepEqual(data.entries[0],original.entries[0]);
    assert.equal(data.entries[1].content,'Old second.\n\nNew.');
    assert.deepEqual(data.entries[9],original.entries[9]);
    const restored=undo(data,5).states[0].data;
    assert.deepEqual(restored.entries,original.entries);
});

test('repeated chunks keep old UIDs, source numbers and metadata without duplicating earlier prose',()=>{
    // Source order, not UID order or editor order, chooses the append target.
    const data={entries:{10:memory(10,0,1,'Morning.'),0:memory(0,2,3,'Evening.')}};
    const original=structuredClone(data);
    assert.equal(save(data,memory(11,4,5,'Night.'),batch('new',4,5)).uid,0);
    assert.equal(save(data,memory(11,6,7,'Dawn.'),batch('new',4,7)).uid,0);
    assert.deepEqual(Object.keys(data.entries),['0','10']);
    assert.deepEqual(data.entries[10],original.entries[10]);
    assert.equal(data.entries[0].ARCHIVE_LORE_memoryNumber,original.entries[0].ARCHIVE_LORE_memoryNumber);
    assert.equal(data.entries[0].content,'Evening.\n\nNight.\n\nDawn.');
    assert.deepEqual(simpleDateMessageIndices(data.entries[0]),[2,3,4,5,6,7]);
    const restored=undo(data,7);
    assert.equal(restored.checkpoint,3);assert.deepEqual(restored.states[0].data.entries,original.entries);
});

test('an external edit to a retained earlier entry survives append and undo of a later entry',()=>{
    const data={entries:{0:memory(0,0,1,'First.'),1:memory(1,2,3,'Second.')}};
    const targetBefore=structuredClone(data.entries[1]);
    save(data,memory(2,4,5,'Third.'),batch('new',4,5));
    data.entries[0].content='Edited through the original UID.';
    save(data,memory(2,6,7,'Fourth.'),batch('new',4,7));
    const restored=undo(data,7).states[0].data;
    assert.deepEqual(restored.entries[0],data.entries[0]);
    assert.deepEqual(restored.entries[1],targetBefore);
});

test('pre-update merge receipts still restore all original UIDs, including after another append',()=>{
    const {original,merged}=JSON.parse(readFileSync(new URL('./tests/fixtures/simple-date-merge-0544.json',import.meta.url),'utf8'));
    assert.deepEqual(undo(merged,5).states[0].data.entries,original.entries);
    const data=structuredClone(merged);
    save(data,memory(1,6,7,'Later.'),batch('new',6,7));
    const restored=undo(data,7).states[0].data;
    assert.deepEqual(restored.entries,merged.entries);
    assert.deepEqual(undo(restored,5).states[0].data.entries,original.entries);
});

test('overlap with a retained earlier entry still rejects the collection without changing any UID',()=>{
    const data={entries:{0:memory(0,0,1,'First.'),1:memory(1,2,3,'Second.'),2:memory(2,0,1,'Duplicate.')}};
    const before=structuredClone(data);
    assert.throws(()=>appendSimpleDateMemory(data,2,date,batch('new',0,1)),/이미 저장/);
    assert.deepEqual(data,before);
});

test('split-entry recent events retain their original entry links and each paragraph appears once',()=>{
    const source=messages.map(m=>({...m,is_system:true}));
    const data={entries:{0:memory(0,0,1,'Morning.'),1:memory(1,2,3,'Evening.')}};
    const fresh=memory(2,4,5,'Night.');
    for(const entry of [...Object.values(data.entries),fresh])entry[EVENT_FIELD]=bookmarkEvents(entry.content,
        [{start:entry.ARCHIVE_LORE_start,end:entry.ARCHIVE_LORE_end,paragraphStart:0,paragraphEnd:0}],
        captureEventSources(source,'chat',[0,1,2,3,4,5]),entry.ARCHIVE_LORE_start,entry.ARCHIVE_LORE_end);
    const earlier=structuredClone(data.entries[0]);
    save(data,fresh,batch('new',4,5));
    assert.deepEqual(data.entries[0],earlier);
    const result=recentEventCandidates(Object.values(data.entries).map(entry=>({id:`Book:${entry.uid}`,book:'Book',entry})),{key:'chat',messages:source});
    assert.deepEqual(result.units.map(unit=>unit.text),['Night.','Evening.','Morning.']);
    assert.deepEqual(result.skipped,[]);
    assert.deepEqual(result.units.map(unit=>unit.entryId),['Book:1','Book:1','Book:0']);
});
test('noncontiguous same-date ranges retain only their own sources for regeneration',()=>{
    const data={entries:{}};
    save(data,memory(0,0,1,'First date.'),batch('one',0,1));
    save(data,memory(1,2,3,'Second date.',other),batch('one',0,3));
    save(data,memory(2,4,5,'Return to first date.'),batch('one',0,5));
    assert.equal(Object.keys(data.entries).length,2);
    assert.deepEqual(simpleDateMessageIndices(data.entries[0]),[0,1,4,5]);
    assert.deepEqual(simpleDateMessageIndices(data.entries[1]),[2,3]);
});
test('unknown dates, different chats, multi-day titles and side records are not merged',()=>{
    const data={entries:{0:memory(0,0,1,'Unknown.','날짜 미상'),1:memory(1,2,3,'Range.',`${date}–${other}`),
        2:{...memory(2,0,1,'Side.'),archiveLoreMemory:false,ARCHIVE_LORE_sidePromptHistory:{templateKey:'side'}},
        3:memory(3,0,1,'Foreign.',date,'foreign')}};
    save(data,memory(4,4,5,'Still unknown.','날짜 미상'),batch('new',4,5),null);
    save(data,memory(5,6,7,'Known.'),batch('new',4,7));
    assert.equal(Object.keys(data.entries).length,6);
    assert.equal(data.entries[5].content,'Known.');assert.equal(data.entries[4][SIMPLE_DATE_MEMORY],undefined);
});
test('overlapping ranges are rejected instead of appended a second time',()=>{
    const data={entries:{0:memory(0,0,3,'Already saved.'),1:memory(1,2,4,'Duplicate.')}};
    const before=structuredClone(data);
    assert.throws(()=>appendSimpleDateMemory(data,1,date,batch('retry',2,4)),/이미 저장/);
    assert.deepEqual(data,before);
});
test('manual changes after collection block undo; manual edits before a later collection are preserved',()=>{
    const data={entries:{}};save(data,memory(0,0,1,'First.'),batch('one',0,1));
    data.entries[0].content='Edited first.';
    assert.throws(()=>undo(data,1),/수정/);
    const edited=structuredClone(data.entries[0]);
    save(data,memory(1,2,3,'Second.'),batch('two',2,3));
    assert.deepEqual(undo(data,3).states[0].data.entries[0],edited);
});
test('existing consolidation and linked-copy dependencies block changes to their sources',()=>{
    for(const linked of [false,true]){
        const data={entries:{0:memory(0,0,1,'Source.'),1:memory(1,2,3,'New.')}};
        if(linked)data.entries[0].ARCHIVE_LORE_canonicalLorebook='Elsewhere';
        else data.entries[5]={uid:5,archiveLoreMemory:true,archiveLoreCompression:true,archiveLoreSourceEntryUids:['0']};
        const before=structuredClone(data);
        assert.throws(()=>appendSimpleDateMemory(data,1,date,batch('two',2,3)),linked?/연결/:/압축/);
        assert.deepEqual(data,before);
    }
});
test('event offsets and source hashes still retrieve the exact old and appended text',()=>{
    const source=messages.slice(0,4).map(m=>({...m,is_system:true})),key='current-chat';
    const first=memory(0,0,1,'They made a promise.'),second=memory(1,2,3,'They fulfilled it.');
    for(const entry of [first,second])entry[EVENT_FIELD]=bookmarkEvents(entry.content,[{start:entry.ARCHIVE_LORE_start,end:entry.ARCHIVE_LORE_end,paragraphStart:0,paragraphEnd:0}],
        captureEventSources(source,key,[0,1,2,3]),entry.ARCHIVE_LORE_start,entry.ARCHIVE_LORE_end);
    const data={entries:{}};save(data,first,batch('one',0,1));save(data,second,batch('one',0,3));
    const entry=data.entries[0],meta=entry[EVENT_FIELD];
    assert.equal(meta.contentHash,contentFingerprint(entry.content));
    const result=recentEventCandidates([{id:'Book:0',book:'Book',entry}],{key,messages:source});
    assert.deepEqual(result.units.map(e=>e.text),['They fulfilled it.','They made a promise.']);assert.deepEqual(result.skipped,[]);
});
test('a missing bookmark in a new fragment does not discard valid earlier provenance',()=>{
    const first=memory(0,0,1,'Known event.'),data={entries:{}};
    first[EVENT_FIELD]=bookmarkEvents(first.content,[{start:0,end:1,paragraphStart:0,paragraphEnd:0}],captureEventSources(messages,'chat',[0,1]),0,1);
    save(data,first,batch('one',0,1));save(data,memory(1,2,3,'No metadata.'),batch('one',0,3));
    assert.equal(data.entries[0][EVENT_FIELD].events.length,1);assert.equal(data.entries[0][EVENT_FIELD].partial,true);
});

test('appending a partial entry retains verified old and new events and undo restores exact provenance',()=>{
    const source=messages.map(m=>({...m,is_system:true})),data={entries:{}};
    const first=memory(0,0,1,'Old verified event.');
    first[EVENT_FIELD]=bookmarkEvents(first.content,[{start:0,end:1,paragraphStart:0,paragraphEnd:0}],captureEventSources(source,'chat',[0,1]),0,1);
    save(data,first,batch('one',0,1));const before=structuredClone(data.entries[0]);
    const second=memory(1,2,3,'Unverified paragraph.\n\nNew verified event.');
    second[EVENT_FIELD]=bookmarkEvents(second.content,[{start:2,end:99,paragraphStart:0,paragraphEnd:0},{start:2,end:3,paragraphStart:1,paragraphEnd:1}],captureEventSources(source,'chat',[2,3]),2,3);
    save(data,second,batch('two',2,3));
    const result=recentEventCandidates([{id:'Book:0',book:'Book',entry:data.entries[0]}],{key:'chat',messages:source});
    assert.deepEqual(result.units.map(u=>u.text),['New verified event.','Old verified event.']);
    assert(data.entries[0].content.includes('Unverified paragraph.'));
    assert.deepEqual(undo(data,3).states[0].data.entries[0],before);
});
test('new-content instructions exist only in the simple runtime overlay',()=>{
    const native={profiles:[{prompt:'My custom prompt',effectivePrompt:'My custom prompt'}],moduleSettings:{archiveLoreSimple:{enabled:true}}};
    assert.match(simpleSettings(native).profiles[0].prompt,/Previous memories are reference context only/);
    assert.match(SIMPLE_COLLECTION_PROMPT,/new consequence, correction, resolution or changed state/);
    assert.equal(native.profiles[0].prompt,'My custom prompt');native.moduleSettings.archiveLoreSimple.enabled=false;
    assert.equal(simpleSettings(native).profiles[0].prompt,'My custom prompt');
});

test('host-added inactive native defaults do not invalidate a same-day append or delete newly collected dates',()=>{
 const data={entries:{}};
 const before=save(data,{...memory(0,0,1,'Earlier.'),role:0},batch('first',0,1));
 // SillyTavern adds these defaults when opening/exporting a lorebook.
 Object.assign(before,{role:null,outletName:'',characterFilter:[]});
 const previous=structuredClone(before);
 save(data,{...memory(1,2,3,'Append.'),role:0},batch('second',2,3));
 save(data,{...memory(2,4,5,'New day.',other),role:0},batch('second',2,5));
 for(const e of Object.values(data.entries))Object.assign(e,{role:null,outletName:'',characterFilter:[]});
 const result=undo(data,5);
 assert.equal(result.checkpoint,1);assert.deepEqual(result.states[0].data.entries,{0:previous});
 const original=structuredClone(data);
 for(const edit of [e=>e.content+=' edit',e=>e.order=200,e=>e.characterFilter={names:['Other'],isExclude:false},e=>e.role=1,e=>e.outletName='custom']){
  const altered=structuredClone(original);edit(altered.entries[0]);assert.throws(()=>undo(altered,5),/수정/);
 }
});
test('role and outlet normalization never ignores changes in an active slot',()=>{
 for(const [position,field,initial,next] of [[4,'role',0,null],[7,'outletName',undefined,'']]){
  const data={entries:{}};save(data,{...memory(0,0,1,'Text.'),position,[field]:initial},batch('first',0,1));
  data.entries[0][field]=next;assert.throws(()=>undo(data,1),/수정/);
 }
});
