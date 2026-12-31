import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyOverallCore, draftOverallCore, materializeOverallCore, overallCoreEntry, overallCoreAutomatic, trimOverallCoresForBranch, OVERALL_CORE_PROMPT, resolveOverallCorePrompt } from './lore-overall-core.js';
import { entryAvailable, estimateTokens } from './lore-core.js';

const context={key:'room-A',chatId:'chat-A',messages:[]};
const memory=(uid,text,chatId='chat-A')=>({uid,comment:'Memory '+uid,content:text,
    archiveLoreMemory:true,ARCHIVE_LORE_chatId:chatId,ARCHIVE_LORE_start:uid,ARCHIVE_LORE_end:uid});
const newEntry=data=>(data.entries[9]={uid:9});

test('automatic core refresh defaults on in old and new chats, preserving explicit off outside simple mode',()=>{
    assert.equal(overallCoreAutomatic(),true);
    assert.equal(overallCoreAutomatic({unrelated:'kept'}),true);
    assert.equal(overallCoreAutomatic({overallCoreAuto:true}),true);
    assert.equal(overallCoreAutomatic({overallCoreAuto:false}),false);
    assert.equal(overallCoreAutomatic({overallCoreAuto:false},true),true);
});

test('a new room continues the old lorebook core and preserves user placement without a duplicate',async()=>{
    const data={entries:{1:{...memory(1,'They began the journey.'),ARCHIVE_LORE_collectedAt:'2026-01-01',ARCHIVE_LORE_start:80,ARCHIVE_LORE_end:90}}};
    const original=await draftOverallCore({entries:Object.values(data.entries),context,request:async()=>({outline:'The journey began.'})});
    const core=applyOverallCore(data,context,original,newEntry);
    delete core.archiveLoreOverallCore.bookScoped;delete core.archiveLoreOverallCore.updatedAt;
    Object.assign(core,{position:4,order:42});
    const next={key:'room-B',chatId:'chat-B',messages:[]};
    assert.equal(materializeOverallCore(core,Object.values(data.entries),next).content,original.outline);
    data.entries[2]={...memory(2,'They reached the coast.','chat-B'),ARCHIVE_LORE_start:0,ARCHIVE_LORE_end:0,ARCHIVE_LORE_collectedAt:'2026-01-02'};
    const draft=await draftOverallCore({entries:Object.values(data.entries),context:next,entryIds:new Set(['2']),request:async(_system,payload)=>{
        assert.equal(payload.previousOutline,original.outline);
        assert.deepEqual(payload.memories,[{title:'Memory 2',text:'They reached the coast.'}]);
        return {outline:'Their journey reached the coast.'};
    }});
    assert.equal(applyOverallCore(data,next,draft,()=>assert.fail('No duplicate core')),core);
    assert.deepEqual([core.position,core.order],[4,42]);
    assert.equal(materializeOverallCore(core,Object.values(data.entries),context).content,draft.outline);
    assert.equal(Object.values(data.entries).filter(e=>e.archiveLoreOverallCore).length,1);
});

test('legacy per-room core duplicates remain stored but only one is rendered and refreshed',async()=>{
    const data={entries:{1:memory(1,'Premise')}};
    const first=await draftOverallCore({entries:Object.values(data.entries),context,request:async()=>({outline:'Old core'})});
    const core=applyOverallCore(data,context,first,newEntry);
    delete core.archiveLoreOverallCore.bookScoped;delete core.archiveLoreOverallCore.updatedAt;
    data.entries[10]=structuredClone(core);data.entries[10].uid=10;
    data.entries[10].content='Later core';data.entries[10].archiveLoreOverallCore.owner='room-B';
    const rows=Object.values(data.entries);
    assert.equal(materializeOverallCore(core,rows,context),null);
    assert.equal(materializeOverallCore(data.entries[10],rows,context).content,'Later core');
    const draft=await draftOverallCore({entries:rows,context,request:async()=>({outline:'Refreshed'})});
    applyOverallCore(data,context,draft,()=>assert.fail('Must reuse'));
    assert.equal(core.content,'Old core');
    assert.equal(data.entries[10].content,'Refreshed');
});

test('copied branch cores and rebuild inputs exclude parent future even after the branch grows',async()=>{
    const parent={key:JSON.stringify(['char.png','parent']),chatId:'parent',messages:[
        {mes:'The voyage begins.',name:'Narrator'},{mes:'The ship sinks.',name:'Narrator'}]};
    const data={entries:{0:{...memory(0,parent.messages[0].mes,'parent'),ARCHIVE_LORE_start:0,ARCHIVE_LORE_end:0}}};
    const first=await draftOverallCore({entries:Object.values(data.entries),context:parent,request:async()=>({outline:'Voyage began.'})});
    applyOverallCore(data,parent,first,newEntry);
    data.entries[1]={...memory(1,parent.messages[1].mes,'parent'),ARCHIVE_LORE_start:1,ARCHIVE_LORE_end:1};
    const second=await draftOverallCore({entries:Object.values(data.entries),context:parent,entryIds:new Set(['1']),request:async()=>({outline:'Ship sank.'})});
    applyOverallCore(data,parent,second,newEntry);
    const original=structuredClone(data);
    const copy=trimOverallCoresForBranch(structuredClone(data),{parentChatId:'parent',messages:parent.messages.slice(0,1)});
    for(const entry of Object.values(copy.entries))if(entry.ARCHIVE_LORE_chatId==='parent')entry.ARCHIVE_LORE_chatId='child';
    const child={key:JSON.stringify(['char.png','child']),chatId:'child',book:'Copy',branchCopies:{Copy:'parent'},messages:[parent.messages[0],{mes:'A calm day.',name:'Narrator'}]};
    assert.equal(materializeOverallCore(copy.entries[9],Object.values(copy.entries),child).content,'Voyage began.');
    const rebuilt=await draftOverallCore({entries:Object.values(copy.entries),context:child,request:async(_s,payload)=>{
        assert.deepEqual(payload.memories.map(m=>m.text),['The voyage begins.']);
        return {outline:'Voyage continues.'};
    }});
    applyOverallCore(copy,child,rebuilt,newEntry);
    assert.deepEqual(data,original);
    assert.equal(copy.entries[1].content,'The ship sinks.');
});

test('editing a core while analysis runs rejects the stale save',async()=>{
    const data={entries:{1:memory(1,'Premise')}};
    const request=async()=>({outline:'Outline'});
    const build=()=>draftOverallCore({entries:Object.values(data.entries),context,request});
    applyOverallCore(data,context,await build(),newEntry);
    const draft=await build();data.entries[9].content='Manual correction';
    assert.throws(()=>applyOverallCore(data,context,draft,newEntry),/다른 작업/);
    assert.equal(data.entries[9].content,'Manual correction');
});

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

test('0.5.34 saved defaults upgrade at request time; edited copies survive reload byte for byte',async()=>{
    const previous=JSON.parse(readFileSync(new URL('./tests/fixtures/overall-core-prompt-0534.json',import.meta.url),'utf8')).prompt;
    for(const saved of [previous,'\n'+previous+'\n']){
        const settings=JSON.parse(JSON.stringify({prompt:saved}));
        const before=JSON.stringify(settings);let calls=0;
        await draftOverallCore({entries:[memory(1,'An established change.')],context,prompt:settings.prompt,request:async(system)=>{
            calls++;assert.ok(system.startsWith(OVERALL_CORE_PROMPT+'\n\n'));
            assert.match(system,/entire core body ONLY in English/);
            assert.doesNotMatch(system,/Use the language of the saved memories/);
            return {outline:'An established change.'};
        }});
        assert.equal(calls,1);assert.equal(JSON.stringify(settings),before);
    }
    for(const saved of [previous+'\nMy custom instruction.',previous.replace('any genre','a mystery'),
        '  My custom core prompt.\n',OVERALL_CORE_PROMPT+'\nMy chosen format.']){
        const restored=JSON.parse(JSON.stringify({prompt:saved}));
        assert.equal(resolveOverallCorePrompt(restored.prompt),saved);
        await draftOverallCore({entries:[memory(1,'Source')],context,prompt:restored.prompt,request:async(system)=>{
            assert.ok(system.startsWith(saved+'\n\n'));return {outline:'Source'};
        }});
    }
});

test('0.5.38 defaults migrate but edited relationship instructions survive reload and requests',async()=>{
    const previous=JSON.parse(readFileSync(new URL('./tests/fixtures/overall-core-prompt-0538.json',import.meta.url),'utf8')).prompt;
    for(const saved of [undefined,'',previous,'\n'+previous+'\n']){
        const settings=JSON.parse(JSON.stringify({prompt:saved}));
        assert.equal(resolveOverallCorePrompt(settings.prompt),OVERALL_CORE_PROMPT);
        const before=structuredClone(settings);
        await draftOverallCore({entries:[memory(1,'They agreed to meet once next week.')],context,prompt:settings.prompt,request:async(system)=>{
            assert.ok(system.startsWith(OVERALL_CORE_PROMPT+'\n\n'));
            assert.match(system,/Relationship labels require explicit source confirmation/);
            assert.match(system,/One invitation, promise or scheduled meeting remains one occasion/);
            return {outline:'They agreed to meet once next week.'};
        }});
        assert.deepEqual(settings,before);
    }
    for(const custom of [previous+'\nKeep my format.',previous.replace('any genre','a mystery'),previous.replace('ONLY in English','in Korean')]){
        const restored=JSON.parse(JSON.stringify({prompt:custom}));
        assert.equal(resolveOverallCorePrompt(restored.prompt),custom);
        await draftOverallCore({entries:[memory(1,'Source')],context,prompt:restored.prompt,request:async(system)=>{
            assert.ok(system.startsWith(custom+'\n\n'));
            assert.doesNotMatch(system,/Relationship labels require explicit source confirmation/);
            return {outline:'Source'};
        }});
    }
});

test('English-only default survives retries with mixed-language evidence and preserves existing source data',async()=>{
    const entries=[memory(1,'한국어로 기록된 과거 기억. A later confirmed change.')],before=structuredClone(entries);let calls=0;
    await draftOverallCore({entries,context,request:async(system,payload)=>{
        assert.match(system,/entire core body ONLY in English/);
        assert.match(system,/Aim for 1000 tokens, never exceed 1500 tokens/);
        assert.match(system,/Relationship labels require explicit source confirmation/);
        assert.match(system,/One invitation, promise or scheduled meeting remains one occasion/);
        assert.match(system,/Preserve explicitly confirmed relationships/);
        assert.match(system,/absence from that batch is not grounds to delete an established important thread/);
        assert.match(payload.memories[0].text,/한국어/);
        return ++calls===1?{outline:''}:{outline:'A confirmed change shapes the present.'};
    }});
    assert.equal(calls,2);assert.deepEqual(entries,before);
});

test('overall core creates one lorebook entry and refreshes it from newly saved memories',async()=>{
    const data={entries:{2:memory(2,'Second turn'),1:memory(1,'Premise')}};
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
    assert.equal(materializeOverallCore(entry,Object.values(data.entries),{...context,key:'room-B'}).content,first.outline);
    data.entries[2].content+='\n\nNew evidence';
    data.entries[2].ARCHIVE_LORE_end=3;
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
    await draftOverallCore({entries:[memory(1,'x'.repeat(40000))],context,threshold:8000,maxResponseTokens:2000,request:async(_system,payload)=>{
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
    // Include the expanded story-level instructions in the request budget.
    const threshold=8000;
    const draft=await draftOverallCore({entries:[memory(1,'Saved events. '.repeat(2000))],context,threshold,maxResponseTokens:2000,
        request:async(system,payload,_signal,limit)=>{
            calls++;
            assert.match(system,/Aim for 1000 tokens, never exceed 1500 tokens/);
            assert.ok(limit>=1500);
            assert.ok(estimateTokens(system)+estimateTokens(JSON.stringify(payload))+limit<=threshold);
            if(calls>1)assert.equal(payload.previousOutline,outline);
            return {outline};
        }});
    assert.ok(calls>1);
    assert.equal(draft.outline,outline);
});

test('an insufficient request threshold never sends an over-budget request or mutates a saved core',async()=>{
    const entries=[memory(1,'Source'),{uid:9,content:'Existing saved core.',archiveLoreOverallCore:{owner:context.key,versions:[]}}];
    const before=structuredClone(entries);let calls=0;
    await assert.rejects(draftOverallCore({entries,context,threshold:6000,request:async()=>{calls++;return {outline:'Unreachable'};}}),/토큰 경고 임계값/);
    assert.equal(calls,0);assert.deepEqual(entries,before);
});

test('both automatic modes pack more core evidence without changing manual batch boundaries or losing text',async()=>{
    const text='오후에 만났다. '.repeat(910);
    async function collect(entryIds,simple=false){
        const calls=[];
        await draftOverallCore({entries:[memory(1,text)],context,entryIds,simple,request:async(_,payload)=>{
            calls.push(payload);
            assert(estimateTokens(JSON.stringify(payload))<=(entryIds?12000:6500));
            return {outline:'Story'};
        }});
        assert.equal(calls.flatMap(c=>c.memories).map(m=>m.text).join(''),text.trim());
        return calls;
    }
    const manual=await collect(),auto=await collect(new Set(['1']));
    assert.equal(auto.length,1);
    assert(manual.length>auto.length);
    assert.deepEqual(auto[0].memories,manual.flatMap(call=>call.memories));
    assert.deepEqual(await collect(new Set(['1']),true),auto);
});
