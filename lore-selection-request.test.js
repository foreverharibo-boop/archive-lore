// Archive Lore — AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import { compactSelectionData, selectionRequestPrompt, selectionTask, selectionInputStats } from './lore-selection-request.js';
import { normalizeSettings, selectedUnits, fitInjection } from './lore-core.js';
import { selectorMemories } from './lore-retrieval.js';
import { SELECT_PROMPT, PREVIOUS_EXPANDED_SELECT } from './lore-prompts.js';
import { selectionOutputSchema } from './lore-selection-output.js';
import { diagnosticSummary } from './lore-retention.js';
import { createRecallAudit } from './lore-recall-diagnostics.js';

const unpack=data=>data.memories.flatMap(e=>e.units.map(([id,index,text])=>({id,index,text,entryId:e.entryId,title:e.title})));
test('grouped wire evidence preserves identities, same-title entries, source gaps, Unicode and negated outcomes',async()=>{
    const units=[
        {id:'u8',entryId:'book-a:1',title:'2021-05-03',index:1,text:'Lee borrowed the telescope. \"Return it\", Morgan said.'},
        {id:'u20',entryId:'book-b:1',title:'2021-05-03',index:1,text:'다른 기록: 반납은 취소되었다.'},
        {id:'u9',entryId:'book-a:1',title:'2021-05-03',index:12,text:'Lee returned the telescope.\nMorgan received it.'},
    ];
    const data={selectionFormat:'ranked',memories:selectorMemories(units),selectionRepair:{previousResponse:'invalid',message:'invalid ID'}};
    const before=structuredClone(data),wire=compactSelectionData(data),restored=unpack(wire);
    assert.equal(wire.memories.length,2);assert.deepEqual(wire.selectionRepair,data.selectionRepair);
    for(const unit of data.memories)assert.deepEqual(restored.find(u=>u.id===unit.id),unit);
    assert.deepEqual(data,before);assert.deepEqual(selectionOutputSchema(wire),selectionOutputSchema(data));
    const result=await fitInjection(selectedUnits('{"selections":[{"id":"u8","priority":3,"reason":"Borrowing and return","outcomeIds":["u9"]}]}',units),3000);
    assert(result.text.includes(units[0].text));assert(result.text.includes(units[2].text));assert(!result.text.includes(units[1].text));
    assert.throws(()=>selectedUnits('{"selections":[{"id":"u8","priority":3,"reason":"x","contextIds":["e0"]}]}',units),/id-not-in-batch/);
});

test('question selection carries only planner questions; dialogue and plain modes keep their task context',()=>{
    const questions=['When did Lee first borrow the telescope, excluding simulations?'];
    assert.deepEqual(selectionTask({mode:'questions'},'PRIVATE LATEST','PRIVATE HISTORY',questions),{questions});
    for(const mode of ['dialogue','embedding'])assert.deepEqual(selectionTask({mode},'latest','history',[]),{latestUser:'latest',dialogue:'history'});
    assert.deepEqual(selectionTask({mode:'questions'},'latest','history',[]),{latestUser:'latest',dialogue:'history'},'empty standalone input keeps context');
});

test('request compaction does not touch question planning, collection or other calls',()=>{
    for(const data of [{latestUser:'now',dialogue:'history'},{entries:[]},{memories:[]},{selectionFormat:'ranked'}])assert.equal(compactSelectionData(data),data);
});

test('repeated source metadata shrinks materially without removing any original evidence',()=>{
    const memories=selectorMemories(Array.from({length:160},(_,i)=>({id:'u'+i,entryId:'entry-'+Math.floor(i/10),title:'2021-05-03 Recorded event',index:i,
        text:'The original agreement remained subject to the stated conditions.'})));
    const data={...selectionTask({mode:'questions'},'private','private',['Which agreement?']),selectionFormat:'ranked',memories,batch:1};
    const system=selectionRequestPrompt(normalizeSettings({mode:'questions'})),stats=selectionInputStats(system,data);
    assert(stats.memoryPayload.chars<stats.flatMemoryPayload.chars*.7);
    assert(system.length<2200);assert.equal(unpack(compactSelectionData(data)).length,160);
    const audit=createRecallAudit();audit.capture('selection.request-size',diagnosticSummary(diagnosticSummary({selectionInput:stats})));
    assert.match(audit.details(),/최근 대화 재전송 없음/);assert.match(audit.details(),/추정/);
    assert.match(audit.details(),/확장 구성 요청/);assert(!audit.details().includes('private'));
});

test('revision fifteen migrates only the shipped selector and preserves custom settings and prompts',()=>{
    const saved={promptRevision:14,reviewTokens:5000,injectionTokens:3000,recentCount:2,prompts:{select:PREVIOUS_EXPANDED_SELECT,questions:'My questions',collect:'My collector'}};
    const before=structuredClone(saved),next=normalizeSettings(saved);
    assert.equal(next.promptRevision,15);assert.equal(next.prompts.select,SELECT_PROMPT);
    assert.equal(next.prompts.questions,'My questions');assert.equal(next.prompts.collect,'My collector');
    assert.equal(next.reviewTokens,5000);assert.equal(next.injectionTokens,3000);assert.equal(next.recentCount,2);
    assert.deepEqual(saved,before);assert.deepEqual(normalizeSettings(next),next);
    const custom=normalizeSettings({...saved,prompts:{...saved.prompts,select:PREVIOUS_EXPANDED_SELECT+'\nMy custom rule.'}});
    assert.equal(custom.prompts.select,PREVIOUS_EXPANDED_SELECT+'\nMy custom rule.');
    assert(selectionRequestPrompt(custom).startsWith(custom.prompts.select));
});

test('request accounting survives diagnostic hops without copying arbitrary text',()=>{
    const input={selectionInput:{batch:1,context:'questions-only',units:3,entries:2,total:{chars:100,estimatedTokens:40,text:'secret conversation'},memories:['secret memory'],apiKey:'secret key'}};
    const once=diagnosticSummary(input),twice=diagnosticSummary(once);
    assert.deepEqual(twice,{selectionInput:{batch:1,units:3,entries:2,context:'questions-only',total:{chars:100,estimatedTokens:40}}});
    assert(!JSON.stringify(twice).includes('secret'));
});
