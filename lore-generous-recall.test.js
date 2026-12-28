// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import { generousRecall, parseGenerousSelections } from './lore-generous-recall.js';
import { normalizeSettings, formatInjection, reviewUnits } from './lore-core.js';
import { reviewCandidates, reviewBatches } from './lore-retrieval.js';
import { fitFocusedInjection } from './lore-focus-injection.js';
import { createDiagnostics } from './lore-diagnostics.js';
import { selectionOutputSchema } from './lore-selection-output.js';

const unit=(id,index=0,entryId='entry')=>({id,entryId,index,title:'Memory',text:`Source fact ${id}.`});
const accept=memories=>JSON.stringify({selections:memories.map(m=>({id:m.id,priority:2,contextIds:[]}))});
const chunk=(id,text='Relevant background. ')=>( {id,index:0,book:'book',title:'Memory',units:[{index:0,text}]} );
function fixture(count=4,patch={}){
    const chunks=Array.from({length:count},(_,i)=>chunk('entry'+i,('Related detail '+i+' ').repeat(5)));
    const calls=[],events=[];
    return {chunks,calls,events,options:{candidates:chunks.slice(0,1),chunks,
        config:normalizeSettings({generousRecall:true,injectionTokens:3000,...patch}),latestUser:'An outing',dialogue:'An outing',questions:[],
        ask:async(system,data)=>{calls.push({system,data});return accept(data.memories);},countTokens:async text=>Math.ceil(text.length/4),
        signal:new AbortController().signal,log:async(stage,data)=>events.push({stage,data})}};
}

test('generous selector receives stronger scored sources before a low-score reserved anchor exhausts its budget',async()=>{
    const f=fixture(3,{reviewTokens:1000});
    f.chunks.forEach((c,i)=>{c.score=[.1,.9,.8][i];c.units[0].text=c.id+' '+('x'.repeat(2390));});
    f.chunks[0].anchorRank=1;f.options.candidates=f.chunks;
    await generousRecall(f.options);
    const seen=f.calls.flatMap(call=>call.data.memories);
    assert.equal(seen.length,1);assert.equal(seen[0].text,f.chunks[1].units[0].text);
    const plan=f.events.find(e=>e.stage==='selection.plan').data;
    assert.deepEqual(plan.reviewOrder.map(r=>r.entryId),['entry1','entry2','entry0']);
    assert.deepEqual(plan.reviewOrder.map(r=>r.status),['reviewed','budget','budget']);
});

test('generous mode stays opt-in and does not treat string false as enabled',()=>{
    assert.equal(normalizeSettings().generousRecall,false);
    assert.equal(normalizeSettings({generousRecall:'false'}).generousRecall,false);
    assert.equal(normalizeSettings({generousRecall:true}).generousRecall,true);
});
test('selected IDs need no explanation or rejected-unit accounting; invalid source IDs fail closed',()=>{
    const units=[unit('u0'),unit('u1')];
    assert.deepEqual(parseGenerousSelections('{"selections":[]}',units),[]);
    const selected=parseGenerousSelections(accept([units[0]]),units);
    assert.equal(selected.length,1);assert.equal(selected[0].text,units[0].text);assert.equal('reason' in selected[0],false);
    assert.throws(()=>parseGenerousSelections(accept([units[0],units[0]]),units),/형식/);
    assert.throws(()=>parseGenerousSelections(accept([unit('unknown')]),units),/형식/);
    assert.throws(()=>parseGenerousSelections('{"selections":[{"id":"u0","priority":0}]}',units),/형식/);
    assert.throws(()=>parseGenerousSelections('{"reviews":[]}',units),/형식/);
});
test('related background survives without an essential fact and is not limited to 24 sentences',async()=>{
    const units=Array.from({length:30},(_,i)=>unit('u'+i,i));
    const selected=parseGenerousSelections(accept(units),units);
    assert.equal(selected.length,30);
    const fitted=await fitFocusedInjection(selected,normalizeSettings({generousRecall:true,injectionTokens:3000}));
    assert.equal(fitted.units.length,30);assert(fitted.tokens<=3000);
    for(const original of units)assert(fitted.text.includes(original.text));
});
test('attribution dependencies stay atomic and unknown references are rejected',async()=>{
    const units=[unit('u0',0),unit('u1',1),unit('u2',0,'other')];
    const rows=[{id:'u0',priority:2,contextIds:['u1']},{id:'u1',priority:2,contextIds:['u0']}];
    const parsed=parseGenerousSelections(JSON.stringify({selections:rows}),units);
    const one=await fitFocusedInjection(parsed,{injectionTokens:formatInjection([units[0]]).length,selectionFocus:[]},text=>text.length);
    assert.equal(one.units.length,0);
    for(const contextIds of [['unknown']]){
        rows[0].contextIds=contextIds;assert.throws(()=>parseGenerousSelections(JSON.stringify({selections:rows}),units),/연결 문장/);
    }
});
test('unused budget never expands candidates or runs a second pass',async()=>{
    const f=fixture(60);const result=await generousRecall(f.options);
    assert.equal(f.calls.length,1);assert.equal(result.candidateTotal,1);assert.equal(result.units.length,1);
    assert(result.tokens<2700);assert.equal(result.fill,undefined);
    assert.deepEqual(f.calls[0].data.memories.map(m=>m.text),[f.chunks[0].units[0].text]);
    assert.match(f.calls[0].system,/Select distinct useful related context generously/);
    assert.match(f.calls[0].system,/No reasons or rejected IDs/);
    const validated=f.events.find(e=>e.stage==='selection.validated').data;
    assert(!('reviews' in validated));assert(!('rejectedOrUnselected' in validated));
});
test('even an empty or partial valid selection costs just the existing review batch',async()=>{
    for(const count of [0,1]){
        const f=fixture();f.options.candidates=f.chunks;
        f.options.ask=async(_system,data)=>{f.calls.push(data);return accept(data.memories.slice(0,count));};
        const result=await generousRecall(f.options);
        assert.equal(f.calls.length,1);assert.equal(result.units.length,count);assert.equal(result.candidateTotal,4);
    }
});
test('final budget remains a hard cap without padding',async()=>{
    const f=fixture(5,{injectionTokens:256});f.options.candidates=f.chunks;
    for(const c of f.chunks)c.units[0].text=c.id+' '+('x'.repeat(650));
    const result=await generousRecall(f.options);
    assert(result.units.length>0 && result.units.length<5);assert(result.tokens<=256);assert.equal(f.calls.length,1);
});
test('malformed selections retry once; transport errors do not retry',async()=>{
    const f=fixture(1);let calls=0;
    f.options.ask=async()=>{calls++;return '{}';};
    await assert.rejects(generousRecall(f.options),/형식/);assert.equal(calls,2);
    calls=0;f.options.ask=async()=>{calls++;throw Error('provider failed');};
    await assert.rejects(generousRecall(f.options),/provider failed/);assert.equal(calls,1);
});

test('generous format failures identify the exact rule without changing source data',()=>{
    const offered=[unit('u0')], before=structuredClone(offered);
    const valid={id:'u0',priority:2};
    const cases=[
        [[], 'expected-object', '$'],
        [null, 'expected-object', '$'],
        [{}, 'missing-selections', 'selections'],
        [{selections:{}}, 'expected-array', 'selections'],
        [{selections:[null]}, 'expected-object', 'selections',0],
        [{selections:[[]]}, 'expected-object', 'selections',0],
        [{selections:[{priority:2}]}, 'expected-string', 'id',0],
        [{selections:[{...valid,id:0}]}, 'expected-string', 'id',0],
        [{selections:[{...valid,id:'u99'}]}, 'id-not-in-batch', 'id',0],
        [{selections:[valid,valid]}, 'duplicate-id', 'id',1],
        ...['2',1,4,2.5,null].map(priority=>[{selections:[{...valid,priority}]},'invalid-priority','priority',0]),
    ];
    for(const [payload,code,field,rowIndex] of cases){
        assert.throws(()=>parseGenerousSelections(JSON.stringify(payload),offered),error=>{
            assert.equal(error.code,'SELECTION_FORMAT');assert.equal(error.stage,'selection.validate');
            assert.equal(error.category,'response-format');assert.equal(error.details.field,field);
            assert.equal(error.details.rowIndex,rowIndex);assert.equal(error.details.problems[0].code,code);
            assert(error.details.problems[0].expected);assert.match(error.message,/선별 형식 오류:/);return true;
        });
        assert.deepEqual(offered,before);
    }
    assert.throws(()=>parseGenerousSelections('{"selections":[',offered),{code:'INCOMPLETE_JSON'});
    assert.throws(()=>parseGenerousSelections('not JSON',offered),{code:'INVALID_JSON'});
    assert.equal(parseGenerousSelections(JSON.stringify({selections:[valid]}),offered)[0].priority,2);
});

test('specific validation feedback repairs the existing single retry with unchanged sources',async()=>{
    const f=fixture(1);let count=0,first;
    f.options.ask=async(_system,data)=>{
        count++;
        if(count===1){first=structuredClone(data.memories);return JSON.stringify({selections:[{id:data.memories[0].id,priority:'2'}]});}
        assert.equal(data.selectionRepair.details.problems[0].code,'invalid-priority');
        assert.equal(data.selectionRepair.details.problems[0].actualType,'string');
        assert.match(data.selectionRepair.message,/숫자 2 또는 3/);
        assert.deepEqual(data.memories,first);
        return accept(data.memories);
    };
    const result=await generousRecall(f.options);
    assert.equal(count,2);assert.equal(result.units.length,1);assert(result.tokens<=3000);
});

test('actual generous failure pipeline reaches debug preview and copy with both attempts',async()=>{
    for(const enabled of [true,false]){
        const secret='selector-private-key';
        const d=createDiagnostics({detailed:()=>enabled,secrets:()=>[secret]}),trace=d.begin({kind:'search'}),f=fixture(1);
        let calls=0,fits=0;
        f.options.log=trace.event;
        f.options.ask=async(_system,data)=>{
            calls++;
            return calls===1 ? JSON.stringify({selections:[{id:secret,priority:2}]}) :
                JSON.stringify({selections:[{id:data.memories[0].id,priority:'3'}]});
        };
        f.options.fit=async()=>{fits++;throw Error('must not fit invalid selection');};
        await assert.rejects(generousRecall(f.options),error=>{
            assert.equal(error.details.problems[0].code,'invalid-priority');return true;
        });
        for(let i=0;i<20;i++)await trace.event('request',{model:'fixture'});
        await trace.finish('error');
        const text=await d.preview();assert.equal(text,await d.export());
        assert.equal(calls,2);assert.equal(fits,0);assert(!text.includes(secret));
        if(enabled){
            for(const expected of ['시도 1','시도 2','id-not-in-batch','invalid-priority','REDACTED','허용 ID'])assert(text.includes(expected));
            assert(!text.includes('주입 슬롯 등록 완료'));
        }else assert.equal((await d.list()).length,0);
    }
});

for(const corrected of [true,false])test(`reported 103-unit entry-alias failure: targeted correction, corrected=${corrected}`,async()=>{
    const f=fixture(8,{reviewTokens:32000});f.options.candidates=f.chunks;
    const counts=[11,8,18,19,15,19,4,9];
    f.chunks.forEach((chunk,i)=>{chunk.units=Array.from({length:counts[i]},(_,index)=>({index,text:`Record ${i} source ${index}.`}));});
    // Exact identifiers and structure from the report; no private story text.
    const rejected={selections:[
        {id:'e2',priority:3,contextIds:['u34','u35','u36'],outcomeIds:[]},
        {id:'e0',priority:2,contextIds:['u5','u6','u7','u8','u9','u10'],outcomeIds:[]},
        {id:'e1',priority:2,contextIds:['u11','u12','u13','u14','u15'],outcomeIds:[]},
        {id:'e4',priority:2,contextIds:['u56','u57','u58','u59','u60','u61','u62','u63','u66','u67','u68'],outcomeIds:[]},
        {id:'e5',priority:2,contextIds:['u81','u82'],outcomeIds:[]},
    ]};
    let calls=0,original;
    f.options.ask=async(_system,data)=>{
        calls++;
        const fields=selectionOutputSchema(data).value.properties.selections.items.properties;
        assert.equal(fields.id.enum.length,103);assert(!fields.id.enum.includes('e2'));
        if(calls===1){original=structuredClone(data.memories);return JSON.stringify(rejected);}
        assert.equal(calls,2);assert.deepEqual(data.memories,original);
        const hints=data.selectionRepair.entryIdHints;
        assert.deepEqual(hints.map(row=>row.entryId),['e2','e0','e1','e4','e5']);
        assert.deepEqual(hints[0].sourceIds,Array.from({length:18},(_,i)=>'u'+(19+i)));
        assert.equal(data.selectionRepair.previousResponse,JSON.stringify(rejected));
        const anchors={e2:'u34',e0:'u5',e1:'u11',e4:'u56',e5:'u81'};
        return JSON.stringify(corrected?{selections:rejected.selections.map(row=>({...row,id:anchors[row.id]}))}:rejected);
    };
    if(corrected){
        const result=await generousRecall(f.options);
        assert.equal(calls,2);assert(result.units.some(unit=>unit.id==='u34'));assert(!result.units.some(unit=>unit.id==='u2'));
        assert(result.units.some(unit=>unit.id==='u82'));assert(result.tokens<=3000);
    }else{
        await assert.rejects(generousRecall(f.options),error=>error.details.problems[0].actual==='e2');
        assert.equal(calls,2);assert(!f.events.some(event=>event.stage==='injection.budget'));
    }
});
test('dense source units use normal input batching without the former 48-unit restriction',async()=>{
    const f=fixture(1);f.chunks[0].units=Array.from({length:140},(_,i)=>({index:i,text:'Fact '+i+'.'}));
    const normal=reviewBatches(reviewUnits(reviewCandidates(f.options.candidates,f.chunks)));
    const result=await generousRecall(f.options);
    assert.equal(f.calls.length,normal.length);assert(f.calls.some(call=>call.data.memories.length>48));
    assert.equal(result.units.length,140);
});
test('cancellation discards noncooperative late output',async()=>{
    const f=fixture(),abort=new AbortController();f.options.signal=abort.signal;
    f.options.ask=async(_system,data)=>{abort.abort();return accept(data.memories);};
    await assert.rejects(generousRecall(f.options),{name:'AbortError'});
});
test('overlapping normal batches preserve accepted related context when later omitted',async()=>{
    const f=fixture(1),reviewed=new Set();f.chunks[0].units=Array.from({length:100},(_,i)=>({index:i,text:('Fact '+i+' ').repeat(50)}));
    f.options.config.injectionTokens=32000;f.options.config.reviewTokens=64000;
    f.options.ask=async(_system,data)=>{f.calls.push(data);return accept(data.memories.filter(m=>{if(reviewed.has(m.id))return false;reviewed.add(m.id);return true;}));};
    const result=await generousRecall(f.options);assert(f.calls.length>1);assert.equal(result.units.length,100);
});
