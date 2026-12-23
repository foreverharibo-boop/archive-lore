import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOverallCore, draftOverallCore, materializeOverallCore, overallCoreEntry, OVERALL_CORE_PROMPT, resolveOverallCorePrompt } from './lore-overall-core.js';
import { entryAvailable, estimateTokens } from './lore-core.js';

const context={key:'room-A',chatId:'chat-A',messages:[]};
const memory=(uid,text,chatId='chat-A')=>({uid,comment:'Memory '+uid,content:text,
    stmemorybooks:true,STMB_chatId:chatId,STMB_start:uid,STMB_end:uid});
const newEntry=data=>(data.entries[9]={uid:9});

test('unmodified saved defaults adopt the new core prompt while custom instructions remain unchanged',async()=>{
    const savedDefault='Write the durable overall story outline for a fictional chat of any genre. Preserve the premise and central stakes, then the few turning points that materially changed the story, then its current direction and unresolved central thread. Keep those points in chronological story order. Merge related developments into the same turning point. Omit minor events, repeated scenes, and routine details. Preserve the actual names, roles and direction of relationships. Do not turn plans into completed events or speculate. Rewrite one self-contained outline rather than appending a recap of the newest scene. Use the language of the saved memories. Aim for 3–6 brief paragraphs.';
    for(const value of [undefined,'',savedDefault,'\n'+savedDefault+'\n'])
        assert.equal(resolveOverallCorePrompt(value),OVERALL_CORE_PROMPT);
    const custom=savedDefault+'\nKeep my customized format.';
    assert.equal(resolveOverallCorePrompt(custom),custom);
    await draftOverallCore({entries:[memory(1,'Premise')],context,prompt:savedDefault,request:async(system)=>{
        assert.ok(system.startsWith(OVERALL_CORE_PROMPT+'\n\n'));
        return {outline:'Premise'};
    }});
});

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

for(const [label,response] of [
    ['overlong',{outline:'긴'.repeat(1300)}],['empty',{outline:' '}],['missing',{summary:'Wrong field'}],
    ['malformed','This is not JSON'],['incomplete','{"outline":"Unfinished'],
    ['truncated',Object.assign(Error('Output truncated'),{code:'OUTPUT_TRUNCATED'})],
])test(`overall core retries a ${label} batch once with unchanged evidence`,async()=>{
    const calls=[];
    const draft=await draftOverallCore({entries:[memory(1,'Premise')],context,request:async(system,payload,_signal,limit)=>{
        calls.push(structuredClone(payload));
        assert.ok(estimateTokens(system)+estimateTokens(JSON.stringify(payload))+limit<=30000);
        if(calls.length===1){if(response instanceof Error)throw response;return response;}
        assert.match(system,/Aim for 1000 tokens, never exceed 1500 tokens/);
        return {outline:'A concise complete outline.'};
    }});
    assert.equal(draft.outline,'A concise complete outline.');
    assert.equal(calls.length,2);
    assert.deepEqual(calls[1],calls[0]);
});

test('failed core retry preserves existing lorebook and reports the specific reason',async()=>{
    const data={entries:{1:memory(1,'Premise')}};
    const draft=await draftOverallCore({entries:Object.values(data.entries),context,request:async()=>({outline:'Original'})});
    applyOverallCore(data,context,draft,newEntry);
    const before=structuredClone(data);
    let calls=0;
    await assert.rejects(draftOverallCore({entries:Object.values(data.entries),context,request:async()=>{
        calls++;return {outline:'x'.repeat(5000)};
    }}),error=>error.code==='CORE_TOO_LONG' && /기존 코어는 보존/.test(error.message));
    assert.equal(calls,2);
    assert.deepEqual(data,before);
});

test('core retry does not restart completed batches',async()=>{
    const calls=[];
    await draftOverallCore({entries:[memory(1,'x'.repeat(20000))],context,threshold:6000,request:async(_system,payload)=>{
        calls.push(structuredClone(payload));
        return calls.length===2?{outline:''}:{outline:'Outline '+calls.length};
    }});
    assert.ok(calls.length>3);
    assert.equal(calls[0].previousOutline,'');
    assert.deepEqual(calls[2],calls[1]);
    assert.equal(calls[3].previousOutline,'Outline 3');
});

test('core does not retry connection errors or cancelled requests',async()=>{
    let calls=0;
    const failure=Error('Connection failed');
    await assert.rejects(draftOverallCore({entries:[memory(1,'Premise')],context,request:async()=>{
        calls++;throw failure;
    }}),error=>error===failure);
    assert.equal(calls,1);
    const controller=new AbortController();
    await assert.rejects(draftOverallCore({entries:[memory(1,'Premise')],context,signal:controller.signal,request:async()=>{
        calls++;controller.abort();return {outline:''};
    }}),{name:'AbortError'});
    assert.equal(calls,2);
});

test('long cores below 1500 estimated tokens survive every batch within the request threshold',async()=>{
    const outline='가'.repeat(1200);
    assert.ok(estimateTokens(outline)>1000 && estimateTokens(outline)<=1500);
    let calls=0;
    const draft=await draftOverallCore({entries:[memory(1,'Saved events. '.repeat(2000))],context,threshold:6000,
        request:async(system,payload,_signal,limit)=>{
            calls++;
            assert.match(system,/Aim for 1000 tokens, never exceed 1500 tokens/);
            assert.ok(limit>=1500);
            assert.ok(estimateTokens(system)+estimateTokens(JSON.stringify(payload))+limit<=6000);
            if(calls>1)assert.equal(payload.previousOutline,outline);
            return {outline};
        }});
    assert.ok(calls>1);
    assert.equal(draft.outline,outline);
});
