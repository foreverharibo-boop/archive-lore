// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pendingFor,stageFollowups,runSideRequest,sideRecovery} from './lore-followup-recovery.js';
import {validatePlainSideRecord} from './lore-native-side.js';
import {createBookStateManager} from './lore-book-state.js';
import {draftOverallCore} from './lore-overall-core.js';
import {simpleSettings} from './lore-simple-mode.js';

const book='Book',chatKey='chat',sides={commitments:true,feelings:false};
const memory=(uid,content)=>({uid,content,comment:'2026-12-31',constant:true,archiveLoreMemory:true,
    ARCHIVE_LORE_chatId:chatKey,ARCHIVE_LORE_start:uid,ARCHIVE_LORE_end:uid});
function fixture(text){
    const chat=text.map(mes=>({mes})),data={entries:{0:memory(0,'First memory')}};
    data.entries[0].ARCHIVE_LORE_end=chat.length-1;
    const scene={metadata:{sceneStart:0,sceneEnd:chat.length-1},messages:chat.flatMap((m,id)=>m.mes==='hidden'?[]:[{id}])};
    stageFollowups(data,{entries:{}},{book,chatKey,chat,batch:{id:'a',start:0},scene,ids:['0'],sides});
    return {data,chat};
}

test('recovery requires the same book, chat, original visible messages and unedited memory prefix',()=>{
    const {data,chat}=fixture(['sensitive text','hidden','last']);
    chat.forEach(m=>m.is_system=true);
    assert(!JSON.stringify(data).includes('sensitive text'));
    assert.deepEqual(pendingFor(data,'Branch',chatKey,chat),[]);
    assert.deepEqual(pendingFor(data,book,'other',chat),[]);
    const rows=pendingFor(data,book,chatKey,chat);
    assert.equal(rows.length,1);
    const pending=sideRecovery(rows,sides,null,ids=>({messages:ids}));
    assert.deepEqual(pending.commitments.messages,[0,2]);assert(!pending.feelings);
    chat[0].mes='replacement';
    assert.equal(pendingFor(data,book,chatKey,chat).length,0);
    chat[0].mes='sensitive text';
    data.entries[0].content+=' more';
    assert.equal(pendingFor(data,book,chatKey,chat).length,1);
    data.entries[0].content='replacement';
    assert.equal(pendingFor(data,book,chatKey,chat).length,0);
    delete data.entries[0];assert.deepEqual(pendingFor(data,book,chatKey,chat),[]);
});

function stateFixture(lines,ask){
    const {chat,data}=fixture(lines);
    let disk=data;
    const context={key:chatKey,chatId:chatKey,messages:chat,metadata:{}};
    const run=()=>{
        const manager=createBookStateManager({target:()=>book,context:()=>context,books:()=>[book],ask,
            tokenThreshold:()=>100000,loadBook:async()=>structuredClone(disk),writeLane:async(_,job)=>job(),
            saveBook:async(_,value)=>{disk=structuredClone(value);}});
        return manager.run({book,range:{start:0,end:chat.length-1},simpleBatch:true,
            recovery:pendingFor(disk,book,chatKey,chat).filter(r=>r.tasks.includes('state'))});
    };
    return {run,chat,read:()=>disk};
}
const person=quote=>({type:'person',subject:'Meg',facet:'story role',source:0,quote,scope:'durable',
    temporal:'current',confirmed:true,status:'Doctor',description:'Meg is a doctor.'});
test('a late 503 preserves accepted state batches across reload and same-day append, including constant memories',async()=>{
    const calls=[];
    const h=stateFixture(['Meg is the doctor. '.repeat(1800)],async(_,payload)=>{
        calls.push(payload.sources.map(s=>s.text));
        if(calls.length===1)return {changes:[person('Meg is the doctor.')]};
        if(calls.length<=3)throw Error('HTTP 503');
        return {changes:[]};
    });
    await assert.rejects(h.run(),/503/);
    assert.equal(h.read().archiveLoreStateIndex.changes.length,1);
    assert.equal(h.read().archiveLoreStateIndex.processed.length,8);
    const data=h.read(),original=structuredClone(data);
    h.chat[0].is_system=true;h.chat.push({mes:'New source'});
    data.entries[0].content+='\n\nMore';data.entries[0].ARCHIVE_LORE_end=1;
    stageFollowups(data,original,{book,chatKey,chat:h.chat,batch:{id:'b',start:1},
        scene:{metadata:{sceneStart:1,sceneEnd:1},messages:[{id:1}]},ids:['0'],sides});
    await h.run();
    assert.deepEqual(calls.map(c=>c.length),[8,2,2,3]);assert.deepEqual(calls[1],calls[2]);
    assert.deepEqual(calls[3],[...calls[1],'New source']);
    assert.equal(h.read().archiveLoreStateIndex.processed.length,11);
    assert(!h.read().archiveLorePendingFollowups.some(row=>row.tasks.includes('state')));
});
test('unverified quotes retry just that source once and never replace verified facts',async()=>{
    const calls=[];
    const h=stateFixture(['Meg is the doctor. '.repeat(300)],async(_,payload)=>{
        calls.push(payload.sources);
        return {changes:[person(calls.length<3?'Invented fact':'Meg is the doctor.')]};
    });
    await assert.rejects(h.run(),/근거/);
    assert.equal(h.read().archiveLoreStateIndex.changes.length,0);
    await h.run();
    assert.deepEqual(calls.map(c=>c.length),[2,1,1]);
    assert.equal(h.read().archiveLoreStateIndex.changes.length,1);
});
test('supported side statuses are readable, JSON and commentary stay rejected, retry limited to one',async()=>{
    assert.equal(validatePlainSideRecord('[Planned] Meet Meg\n[On hold] Travel'),'- [Planned] Meet Meg\n- [On hold] Travel');
    for(const text of ['[{"task":"Meet"}]','{"record":true}','No changes.','[Unknown] more','[Planned]'])
        assert.throws(()=>validatePlainSideRecord(text));
    for(const [error,count] of [[Error('HTTP 503'),2],[Error('Failed to fetch'),2],[Error('HTTP 401'),1],
        [Error('HTTP 403'),1],[Error('HTTP 429'),1],[new DOMException('Cancelled','AbortError'),1]]){
        let calls=0;
        await assert.rejects(runSideRequest(true,null,async()=>{calls++;throw error;}));
        assert.equal(calls,count);
    }
    let attempts=0;
    assert.equal(await runSideRequest(true,null,()=>validatePlainSideRecord(++attempts===1?'{}':'[Planned] Meet')),'- [Planned] Meet');
    assert.equal(attempts,2);
});
test('core resumes an unchanged prefix after a repeated outage and rejects changed evidence',async()=>{
    const entries=Array.from({length:12},(_,n)=>memory(n,('Story '+n+' ').repeat(500)));
    const params={entries,context:{key:chatKey,chatId:chatKey,book,messages:[]},entryIds:new Set(['0']),simple:true};
    let checkpoint;
    const calls=[];
    await assert.rejects(draftOverallCore({...params,onPartial:value=>{checkpoint=value;},request:async(_,payload)=>{
        calls.push(payload);if(calls.length===1)return {outline:'Partial'};
        throw Error('HTTP 503');
    }}),/503/);
    assert.equal(calls.length,3);assert.deepEqual(calls[1],calls[2]);assert(checkpoint);
    const next=[];
    const request=async(_,payload)=>{next.push(payload);return {outline:'Revised'};};
    await draftOverallCore({...params,checkpoint,request});assert.deepEqual(next[0],calls[1]);
    entries[0].content='Edited.';next.length=0;
    await draftOverallCore({...params,checkpoint,request});assert.equal(next[0].previousOutline,'');
});
test('simple state and core inherit the memory profile even when ST has no selected profile',()=>{
    const src=readFileSync(new URL('./archive-lore.js',import.meta.url),'utf8');
    const select=new Function('extension_settings',src.match(/function stateProfile\(\)\{[\s\S]*?\n\}/)[0]+';return stateProfile()');
    for(const connectionId of ['','simple']){
        const native={moduleSettings:{archiveLoreSimple:{enabled:true,connectionId}},defaultProfile:0,profiles:[{archiveLoreConnectionProfileId:'saved'}]};
        assert.equal(select({ArchiveLore:native}),simpleSettings(native).profiles[0].archiveLoreConnectionProfileId);
    }
});
