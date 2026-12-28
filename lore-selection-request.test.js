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
test('both selection modes request no reasons and override custom explanation instructions without changing saved prompts',()=>{
    for(const generousRecall of [false,true]){
        const config=normalizeSettings({generousRecall,prompts:{select:'Legacy custom request: explain every choice and rejection.'}});
        const before=structuredClone(config);
        for(const repair of [false,true]){
            const prompt=selectionRequestPrompt(config,repair);
            assert.match(prompt,/No reasons or rejected IDs, even if earlier rules ask for them/);
            assert.match(prompt,/copy units\[n\]\[0\] exactly/);
            assert.match(prompt,/No duplicate anchor IDs/);
            assert.match(prompt,/numeric 2 or 3, not strings/);
            assert(!prompt.includes('"reason":'));
        }
        const schema=selectionOutputSchema({selectionFormat:generousRecall?'generous':'ranked',memories:[]});
        const row=schema.value.properties.selections.items;
        assert(!('reason' in row.properties));assert(!row.required.includes('reason'));
        assert.deepEqual(config,before);
    }
});

test('reason-free normal results retain exact anchors, context and outcomes; legacy reasons are ignored',async()=>{
    const units=[{id:'u0',entryId:'a',index:0,text:'Lee borrowed a coat.'},{id:'u1',entryId:'a',index:1,text:'The owner agreed.'},{id:'u2',entryId:'b',index:0,text:'Lee returned the coat.'}];
    const row={id:'u0',priority:3,contextIds:['u1'],outcomeIds:['u2']};
    for(const extra of [{},{reason:'Previously required explanation'},{reason:''},{reason:null}]){
        const selected=selectedUnits(JSON.stringify({selections:[{...row,...extra}]}),units);
        assert.equal(selected.length,1);assert.equal(selected[0].text,units[0].text);
        assert(!('reason' in selected[0]));assert.deepEqual(selected[0].requiredContext.map(u=>u.id),['u1','u2']);
        const injection=await fitInjection(selected,3000);
        for(const u of units)assert(injection.text.includes(u.text));
        assert(!injection.text.includes('Previously required explanation'));
    }
    assert.deepEqual(selectedUnits(JSON.stringify({selections:[{...row,id:'invented'}]}),units),[]);
    assert.deepEqual(selectedUnits(JSON.stringify({selections:[{...row,priority:9}]}),units),[]);
    assert.throws(()=>selectedUnits(JSON.stringify({selections:[{...row,contextIds:['invented']}]}),units),/id-not-in-batch/);
});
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
    // Allow the explicit ID/type rules, still bounded independently of sources.
    assert(system.length<2350);assert.equal(unpack(compactSelectionData(data)).length,160);
    const audit=createRecallAudit();audit.capture('selection.request-size',diagnosticSummary(diagnosticSummary({selectionInput:stats})));
    assert.match(audit.details(),/최근 대화 재전송 없음/);assert.match(audit.details(),/추정/);
    assert.match(audit.details(),/확장 구성 요청/);assert(!audit.details().includes('private'));
});

test('revision fifteen migrates only the shipped selector and preserves custom settings and prompts',()=>{
    const saved={promptRevision:14,reviewTokens:5000,injectionTokens:3000,recentCount:2,prompts:{select:PREVIOUS_EXPANDED_SELECT,questions:'My questions',collect:'My collector'}};
    const before=structuredClone(saved),next=normalizeSettings(saved);
    assert.equal(next.promptRevision,16);assert.equal(next.prompts.select,SELECT_PROMPT);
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

for(const selectionFormat of ['ranked','generous'])test(`ordinal task presents early behavioral evidence before a later labeled match: ${selectionFormat}`,()=>{
    const units=[
        {id:'u6',entryId:'later',title:'2027-08-09 Summary',index:1,text:'A small fight brews when calls are missed.'},
        {id:'u21',entryId:'unknown',title:'Relationship turning points',index:0,text:'The disagreement was later remembered.'},
        {id:'u125',entryId:'early',title:'2026-05-03 Summary',index:1,text:'One week into dating, a false rumor makes Morgan doubt Lee and refuse calls.'},
        {id:'u140',entryId:'early',title:'2026-05-03 Summary',index:16,text:'Lee explains the misunderstanding; Morgan believes Lee and they reconcile.'},
        {id:'u40',entryId:'same-day',title:'2026-05-03 Summary',index:1,text:'An unrelated errand on the same date.'},
        {id:'u50',entryId:'invalid-date',title:'2025-02-30 Summary',index:0,text:'A date that must not be repaired or guessed.'},
    ];
    const data={questions:['When was their first argument?', 'When did they marry?'],selectionFormat,memories:selectorMemories(units)};
    const before=structuredClone(data),wire=compactSelectionData(data);
    assert.deepEqual(wire.memories.map(e=>e.entryId),['e2','e3','e0','e1','e4']);
    assert.deepEqual(data,before);
    assert.deepEqual(unpack(wire).sort((a,b)=>a.id.localeCompare(b.id)),[...data.memories].sort((a,b)=>a.id.localeCompare(b.id)));
    assert.deepEqual(selectionOutputSchema(wire),selectionOutputSchema(data));
    assert.match(wire.memoryFormat,/Return id unchanged.*no entry prefix/);
    assert.match(wire.memoryFormat,/title date only; verify event dates in text/);
    // A supplied later recollection keeps its title/date; the sorter does not
    // infer an event date from prose or choose the oldest entry as the answer.
    assert.equal(wire.memories.find(e=>e.entryId==='e1').units[0][2],units[1].text);
    assert.throws(()=>selectedUnits(JSON.stringify({selections:[{id:'u125',priority:3,reason:'conflict',contextIds:['e0:u140']}]}),units),/id-not-in-batch/);
});

test('latest ordering, mixed directions and non-ordinal questions preserve source fidelity',()=>{
    const memories=selectorMemories([
        {id:'u1',entryId:'early',title:'2020-01-01',index:1,text:'Original early event.'},
        {id:'u2',entryId:'unknown',title:'Undated',index:0,text:'Undated event.'},
        {id:'u3',entryId:'late',title:'2022-01-01–2022-02-01',index:0,text:'Later recollection of an earlier event.'},
    ]);
    const ids=questions=>compactSelectionData({selectionFormat:'ranked',memories,questions}).memories.map(e=>e.entryId);
    for(const q of ['What was their latest argument?','When did they last argue?','마지막으로 다툰 날은?'])assert.deepEqual(ids([q]),['e2','e0','e1']);
    assert.deepEqual(ids(['When was the first argument and the most recent reconciliation?']),['e0','e2','e1']);
    for(const q of ['What is their first name?','Who provided first aid?','What happened last week?','What caused the argument?'])assert.deepEqual(ids([q]),['e0','e1','e2']);
    assert.deepEqual(ids([]),['e0','e1','e2']);
});
