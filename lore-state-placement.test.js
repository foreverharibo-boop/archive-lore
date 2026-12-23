// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {entryId,normalizeSettings} from './lore-core.js';
import {fitRecentInjection} from './lore-recent-injection.js';
import {fitWithStates} from './lore-state-recall.js';
import {prepareNativeInjection,installNativeInjection,activateNativeInjection} from './lore-native-injection.js';
import {createSimulationCapture} from './lore-simulation.js';
import {recallMentionMessages} from './lore-mention-context.js';
import {errorInfo} from './lore-telemetry.js';

const count=text=>text.length;
async function fixture({position=1,core=false,enabled=true,budget=3000}={}){
    const row={id:entryId('Book',1),book:'Book',entry:{uid:1,position,order:100,depth:4,role:0,
        constant:core,content:'Maren baked a pie.',comment:'Memory'}};
    const unit={entryId:row.id,...(!core?{index:0}:{}),title:row.entry.comment,text:row.entry.content};
    const config=normalizeSettings({enabled:true,injectionTokens:budget,recentEventsEnabled:false});
    const fit=(units,limit)=>fitRecentInjection(units,[],{...config,injectionTokens:limit},count);
    const states=enabled?[{id:'maren',type:'person',subject:'Maren',aliases:['Maren'],status:'Departed',
        description:'No longer employed at the palace.',history:[]}]:[];
    const fitted=await fitWithStates({units:core?[]:[unit],cores:core?[unit]:[],
        view:{states,books:new Map()},budget,fit,count});
    const records=core&&!fitted.activeCores.length?[]:[row];
    const result={...fitted,core:core&&records.length?row.entry.content:'',books:['Book'],selected:new Set(fitted.units.map(u=>u.entryId))};
    const recall={...result,records};
    const before=structuredClone(records);
    const plan=await prepareNativeInjection(result,recall,config,count);
    assert.deepEqual(records,before);
    return {plan,recall,config,result};
}

for(const core of [false,true])for(const position of [0,1,4,7])
test(`state block uses native World Info After once with source position ${position}, constant=${core}`,async()=>{
    const {plan,recall,config}=await fixture({position,core});
    const state=plan.entries.find(e=>e._archiveLoreState);
    assert.ok(state,'State must participate in native WI assembly');
    assert.equal(state.position,1);
    assert.equal(state.content,plan.result.stateText);
    assert.match(state.content,/Departed/);
    assert.equal(state.preventRecursion,true);assert.equal(state.ignoreBudget,true);
    const memory=plan.entries.find(e=>e.uid===1);
    assert.equal(memory.position,position);assert.equal(memory.order,100);
    const lists={chatLore:[],globalLore:[{...memory}]};
    installNativeInjection(lists,plan.entries,{books:['Book'],defer:true,generation:7});
    const ordinary={world:'Other',uid:0,position:1,order:100,content:'Other lore.'};
    const scan={sortedEntries:Object.values(lists).flat(),activated:{entries:new Map([['Other.0',ordinary]])}};
    activateNativeInjection(scan,plan.entries,6);assert.equal(scan.activated.entries.size,1);
    activateNativeInjection(scan,plan.entries,7);
    activateNativeInjection(scan,plan.entries,7);
    const after=[...scan.activated.entries.values()].filter(e=>e.position===1).sort((a,b)=>b.order-a.order).reverse();
    const text=after.map(e=>e.content).join('\n');
    assert.equal(text.split('<ARCHIVE_LORE_STATE_INDEX>').length-1,1);
    assert.equal(after.at(-1)._archiveLoreState,true);
    assert.equal(scan.activated.entries.get('Other.0'),ordinary);
    assert.ok(plan.result.tokens<=config.injectionTokens);
    assert.equal(recall.records[0].entry.content,'Maren baked a pie.');
});

test('disabled or budget-excluded states leave no empty transient entry',async()=>{
    for(const options of [{enabled:false},{budget:256}]){
        const {plan}=await fixture(options);
        assert.equal(plan.result.stateText,'');
        assert.equal(plan.entries.some(e=>e._archiveLoreState),false);
        if(options.budget)assert.equal(plan.result.units.length,0);
    }
});

test('the real prompt hook carries states only through WI entries and clears the old in-chat slot',async()=>{
    const {result,recall,config}=await fixture();
    const prompts=new Map([['state','Old in-chat state']]),events=[];
    const source=readFileSync(new URL('./archive-lore.js',import.meta.url),'utf8');
    const scope={Date,DOMException,Set,Error,errorInfo,normalizeSettings,prepareNativeInjection,recallMentionMessages,
        kitSource:()=>null,simulationCapture:createSimulationCapture(),injectionRecorder:{invalidate(){},stage(){}},
        backgroundRecall:{prepare:async()=>null,cancel(){}},pendingGeneration:null,generationEpoch:0,generationStopped:false,writing:false,
        settings:()=>config,books:()=>['Book'],chatContext:()=>({key:'chat',messages:[]}),
        diagnostics:{begin:()=>({finish:async()=>{},event:async(stage,data)=>events.push({stage,data})})},
        getContext:()=>({getTokenCountAsync:count,setExtensionPrompt:(key,text)=>prompts.set(key,text)}),
        extension_prompt_types:{IN_CHAT:1},PROMPT:'recall',CORE_PROMPT:'core',GUIDANCE_PROMPT:'guidance',STATE_PROMPT_SLOT:'state',
        error:e=>assert.fail(e.message),controller:{recall:async()=>result,markInjected(){},state:()=>({lastRecall:recall})}};
    vm.createContext(scope);
    vm.runInContext(source.slice(source.indexOf('function clearPrompts('),source.indexOf('\nfunction error(')),scope);
    vm.runInContext(source.slice(source.indexOf('async function intercept('),source.indexOf('\nfunction nativePolicy(')),scope);
    await scope.intercept([],0,()=>assert.fail('Unexpected abort'),'normal');
    assert.equal(prompts.get('state'),'');
    assert.ok([...prompts.values()].every(text=>!text.includes('Departed')));
    const state=scope.nativeInjection.find(e=>e._archiveLoreState);assert.equal(state.position,1);
    const slots=events.find(e=>e.stage==='injection.installed').data.slots;
    assert.equal(slots.filter(s=>s.text.includes('Departed')).length,1);
    assert.equal(slots.find(s=>s.text.includes('Departed')).position,1);
});
