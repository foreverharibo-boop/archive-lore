import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {draftOverallCore,applyOverallCore,overallCoreResponseLimit,OVERALL_CORE_PROMPT} from './lore-overall-core.js';
import {simpleSettings} from './lore-simple-mode.js';
import {ask} from './lore-api.js';

const source=readFileSync(new URL('./archive-lore.js',import.meta.url),'utf8');
const start=source.indexOf('async function updateOverallCore(');
const updateSource=source.slice(start,source.indexOf('\n}',start)+2);
const memory={uid:1,comment:'Memory',content:'A confirmed event changes the story.',archiveLoreMemory:true,ARCHIVE_LORE_chatId:'room',ARCHIVE_LORE_start:0,ARCHIVE_LORE_end:19};
function fixture({maxTokens=12000,inherited=4000,simple=false,threshold=100000,reply,onRequest}={}){
    const calls=[],saved=[],reviewed=[],jobs=new Set();let finished=0;
    const data={entries:{1:{...memory}}};
    const native={profiles:[],moduleSettings:{maxTokens,tokenWarningThreshold:threshold,archiveLoreSimple:{enabled:simple}}};
    const ctx={extensionSettings:{connectionManager:{selectedProfile:'collector'}},ConnectionManagerRequestService:{
        getProfile:()=>({model:'test-model'}),validateProfile:()=>({selected:'openai',source:'makersuite'}),
        sendRequest:async(_id,messages,limit,_options,overrides)=>{
            calls.push({limit,overrides,messages});onRequest?.(native,calls.length);
            return reply?.(calls.length) ?? {choices:[{finish_reason:'stop',message:{content:'{"outline":"A confirmed change reshaped the story."}'}}]};
        },
    }};
    const scope={simpleSettings,overallCoreResponseLimit,draftOverallCore,applyOverallCore,coreJobs:jobs,
        target:()=> 'book',overallCoreContext:()=>({key:'room-key',chatId:'room',messages:[]}),
        extension_settings:{ArchiveLore:native},oai_settings:{openai_max_tokens:inherited},
        snapshotStateAsk:()=> (system,payload,signal,limit)=>ask(ctx,'collector',system,payload,signal,limit),
        overallCorePrompt:()=>OVERALL_CORE_PROMPT,coreEvidence:{ensure:async()=>{}},
        loadBook:async()=>data,saveBook:async(_book,value)=>saved.push(structuredClone(value)),
        createWorldInfoEntry:(_name,value)=>(value.entries[2]={uid:2}),
        chatContext:()=>({key:'room-key'}),controller:{clearRecall(){}},backgroundRecall:{cancel(){}},
        document:{createElement:()=>({style:{},append(){}})},
        archiveLoreMemoryBooks:{coreTask:()=>({throwIfStopped(){},finish(){finished++;}}),
            reviewStateDraft:async()=>{reviewed.push(true);return true;},writeLane:async(_book,work)=>work()},
    };
    vm.createContext(scope);vm.runInContext(updateSource,scope);
    return {run:ids=>scope.updateOverallCore('book',ids),calls,saved,native,data,reviewed,jobs,get finished(){return finished;}};
}
for(const automatic of [false,true])for(const [name,options,expected] of [
    ['general',{maxTokens:90000},90000],['inherit',{maxTokens:0,inherited:16000},16000],
    ['simple',{maxTokens:90000,simple:true},30000],
])test(`core ${automatic?'automatic refresh':'manual rebuild'} sends ${name} configured response limit through real transport`,async()=>{
    const f=fixture(options),before=structuredClone(f.native);
    await f.run(automatic?new Set(['1']):undefined);
    assert.equal(f.calls.length,1);assert.equal(f.calls[0].limit,expected);assert.equal(f.calls[0].overrides.max_tokens,expected);
    assert.equal(f.saved.length,1);assert.match(f.saved[0].entries[2].content,/confirmed change/);
    assert.deepEqual(f.native,before);assert.equal(f.reviewed.length,automatic?0:1);assert.equal(f.finished,1);assert.equal(f.jobs.size,0);
});
test('truncation retry keeps the captured response limit even when live settings change',async()=>{
    const f=fixture({maxTokens:18000,onRequest:native=>{native.moduleSettings.maxTokens=4000;},reply:n=>n===1?{candidates:[{finishReason:'MAX_TOKENS'}]}:undefined});
    await f.run(new Set(['1']));assert.deepEqual(f.calls.map(c=>c.limit),[18000,18000]);assert.equal(f.saved.length,1);
});
test('larger generation room never permits a saved core above 1500 tokens',async()=>{
    const f=fixture({maxTokens:90000,reply:()=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify({outline:'x'.repeat(7000)})}}]})});
    const before=structuredClone(f.data);await assert.rejects(f.run(new Set(['1'])),e=>e.code==='CORE_TOO_LONG');
    assert.deepEqual(f.calls.map(c=>c.limit),[90000,90000]);assert.equal(f.saved.length,0);assert.deepEqual(f.data,before);assert.equal(f.finished,1);assert.equal(f.jobs.size,0);
});
test('request threshold cannot silently lower the configured output limit or mutate data',async()=>{
    const f=fixture({maxTokens:90000,threshold:50000});const before=structuredClone(f.data);
    await assert.rejects(f.run(new Set(['1'])),/토큰 경고 임계값.*90000/);
    assert.equal(f.calls.length,0);assert.deepEqual(f.data,before);assert.equal(f.saved.length,0);
});
test('response limit normalizes saved numeric strings and inherits only when unset or zero',()=>{
    assert.equal(overallCoreResponseLimit('12345',5000),12345);
    assert.equal(overallCoreResponseLimit(0,'12000'),12000);
    assert.equal(overallCoreResponseLimit(undefined,8000),8000);
    assert.equal(overallCoreResponseLimit(NaN,NaN),4000);
});
