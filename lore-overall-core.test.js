import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOverallCore, draftOverallCore, materializeOverallCore, overallCoreEntry } from './lore-overall-core.js';
import { entryAvailable } from './lore-core.js';

const context={key:'room-A',chatId:'chat-A',messages:[]};
const memory=(uid,text,chatId='chat-A')=>({uid,comment:'Memory '+uid,content:text,
    stmemorybooks:true,STMB_chatId:chatId,STMB_start:uid,STMB_end:uid});
const newEntry=data=>(data.entries[9]={uid:9});

test('overall core creates one lorebook entry and refreshes it from newly saved memories',async()=>{
    const data={entries:{2:memory(2,'Second turn'),1:memory(1,'Premise'),8:memory(8,'Other room','chat-B')}};
    const calls=[];
    const request=async(system,payload)=>{
        assert.match(system,/Custom outline rules/);
        assert.match(system,/"outline"/);
        calls.push(payload);
        return {outline:calls.length===1?'Premise and central stakes':'Premise through the latest turning point'};
    };
    const build=()=>draftOverallCore({entries:Object.values(data.entries),context,request,
        entryIds:new Set(['2']),prompt:'Custom outline rules'});
    const first=await build();
    assert.deepEqual(calls[0].memories.map(row=>row.text),['Premise','Second turn']);
    const entry=applyOverallCore(data,context,first,newEntry);
    assert.equal(entry.comment,'전체 코어');
    assert.equal(entry.constant,true);
    assert.equal(entry.disable,false);
    assert.equal(entryAvailable(entry,context.messages),false);
    assert.equal(entryAvailable(materializeOverallCore(entry,Object.values(data.entries),context),context.messages),true);
    assert.equal(materializeOverallCore(entry,Object.values(data.entries),context).disable,false);
    assert.equal(materializeOverallCore(entry,Object.values(data.entries),{...context,key:'room-B'}),null);
    data.entries[2].content+='\n\nNew evidence';
    data.entries[2].STMB_end=3;
    const second=await build();
    assert.deepEqual(calls[1],{previousOutline:first.outline,memories:[{title:'Memory 2',text:'New evidence'}]});
    assert.equal(applyOverallCore(data,context,second,()=>assert.fail('Must reuse the existing entry')),entry);
    assert.equal(overallCoreEntry(Object.values(data.entries),context).content,second.outline);
    assert.equal(await build(),null);
    data.entries[2].content='Second turn';
    assert.equal(materializeOverallCore(entry,Object.values(data.entries),context).content,first.outline);
});

test('ordinary refresh preserves lorebook placement and strategy while simple refresh reapplies its defaults',async()=>{
    const data={entries:{1:memory(1,'Premise')}};
    const build=()=>draftOverallCore({entries:Object.values(data.entries),context,request:async()=>({outline:'Outline'})});
    const entry=applyOverallCore(data,context,await build(),newEntry);
    Object.assign(entry,{position:4,order:42,depth:3,constant:false,key:['anchor'],preventRecursion:false,disable:true});
    applyOverallCore(data,context,await build(),newEntry);
    assert.deepEqual([entry.position,entry.order,entry.depth,entry.constant,entry.key,entry.preventRecursion,entry.disable],
        [4,42,3,false,['anchor'],false,true]);
    applyOverallCore(data,context,await build(),newEntry,{simple:true});
    assert.deepEqual([entry.position,entry.order,entry.constant,entry.key,entry.preventRecursion,entry.disable],
        [1,100,true,[],true,false]);
});

test('manual overall core drafts cannot overwrite edited evidence or another saved core',async()=>{
    const data={entries:{1:memory(1,'Premise')}};
    let outline='First outline';
    const build=()=>draftOverallCore({entries:Object.values(data.entries),context,request:async()=>({outline})});
    const first=await build();
    outline='Second outline';
    const second=await build();
    applyOverallCore(data,context,second,newEntry);
    assert.throws(()=>applyOverallCore(data,context,first,newEntry),/다른 작업에서 변경/);
    const stale=await build();
    data.entries[1].content='Changed';
    assert.throws(()=>applyOverallCore(data,context,stale,newEntry),/근거 기억이 바뀌었어요/);
    assert.equal(data.entries[9].content,second.outline);
});
