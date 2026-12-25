// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {entryId,normalizeSettings,materializeEntry,isCore,applyNativePolicy} from './lore-core.js';
import {consolidationView} from './lore-maintenance.js';
import {entrySearchAllowed} from './lore-side-search.js';
import {fitRecentInjection} from './lore-recent-injection.js';
import {fitWithStates} from './lore-state-recall.js';
import {prepareNativeInjection,installNativeInjection,activateNativeInjection} from './lore-native-injection.js';
import {createSimulationCapture} from './lore-simulation.js';
import {errorInfo} from './lore-telemetry.js';

const count=text=>text.length;
async function fixture({position=1,core=false,enabled=true,budget=3000,stateDescription='No longer employed at the palace.'}={}){
    const row={id:entryId('Book',1),book:'Book',entry:{uid:1,position,order:100,depth:4,role:0,outletName:'archive',
        constant:core,content:'Maren baked a pie.',comment:'Memory'}};
    const unit={entryId:row.id,...(!core?{index:0}:{}),title:row.entry.comment,text:row.entry.content};
    const config=normalizeSettings({enabled:true,injectionTokens:budget,recentEventsEnabled:false});
    const fit=(units,limit)=>fitRecentInjection(units,[],{...config,injectionTokens:limit},count);
    const states=enabled?[{id:'maren',type:'person',subject:'Maren',aliases:['Maren'],status:'Departed',
        description:stateDescription,history:[]}]:[];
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
test(`state block follows native source position ${position}, constant=${core}`,async()=>{
    const {plan,recall,config}=await fixture({position,core});
    const state=plan.entries.find(e=>e._archiveLoreState);
    assert.ok(state,'State must participate in native WI assembly');
    assert.equal(state.position,position);
    if(position===4)assert.deepEqual([state.depth,state.role],[4,0]);
    if(position===7)assert.equal(state.outletName,'archive');
    assert.equal(state._archiveLoreStateText,plan.result.stateText);
    assert.equal(state.uid,1);
    assert.equal(plan.entries.length,1,'State text must not create another activated UID');
    assert(state.content.endsWith(plan.result.stateText));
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
    const after=[...scan.activated.entries.values()].filter(e=>e.position===position).sort((a,b)=>b.order-a.order);
    if(position!==7)after.reverse();
    const text=after.map(e=>e.content).join('\n');
    assert.equal(text.split('<ARCHIVE_LORE_STATE_INDEX>').length-1,1);
    assert.equal(scan.activated.entries.get('Book.1')._archiveLoreStateText,plan.result.stateText);
    assert.equal(scan.activated.entries.size,2,'Only the real memory and unrelated lore activate');
    assert.equal(scan.activated.entries.get('Other.0'),ordinary);
    assert.ok(plan.result.tokens<=config.injectionTokens);
    assert.equal(recall.records[0].entry.content,'Maren baked a pie.');
});

async function multiFixture(placements,{budget=15000,core=false,people,tokenizer=count}={}){
    const records=placements.map((placement,i)=>({id:entryId('Book',i),book:'Book',entry:{uid:i,
        position:1,order:100,constant:core,comment:'Visit '+i,content:`${people?.[i] || 'Maren'} visited the palace.`,...placement}}));
    const units=records.map(row=>({entryId:row.id,...(!core?{index:0,priority:row.entry.uid===0?3:1}:{}),
        title:row.entry.comment,text:row.entry.content}));
    const config=normalizeSettings({enabled:true,injectionTokens:budget,recentEventsEnabled:false});
    const states=[...new Set(people || ['Maren'])].map(subject=>({id:subject,type:'person',subject,aliases:[subject],
        status:'Departed',description:'No longer employed at the palace.',history:[]}));
    const fitted=await fitWithStates({units:core?[]:units,cores:core?units:[],view:{states,books:new Map()},
        budget,fit:(rows,limit)=>fitRecentInjection(rows,[],{...config,injectionTokens:limit},tokenizer),count:tokenizer});
    const active=core?records.filter(row=>fitted.activeCores.some(u=>u.entryId===row.id)):records;
    const input={...fitted,core:core?active.map(row=>row.entry.content).join('\n\n'):'',books:['Book']};
    const before=structuredClone(active);
    const plan=await prepareNativeInjection(input,{records:active},config,tokenizer);
    assert.deepEqual(active,before);
    return {plan,input,recall:{records:active},config};
}

test('states deduplicate within each position, depth, role and outlet but repeat across distinct placements',async()=>{
    const slots=[{position:0},{position:1},{position:2},{position:3},{position:4,depth:2,role:0},
        {position:4,depth:3,role:0},{position:4,depth:3,role:1},{position:7,outletName:'a'},{position:7,outletName:'b'}];
    const {plan}=await multiFixture(slots.flatMap(slot=>[slot,{...slot,order:50}]));
    const states=plan.entries.filter(e=>e._archiveLoreState);
    assert.equal(states.length,slots.length);
    assert.equal(new Set(states.map(e=>e.uid)).size,states.length);
    for(const state of states)assert.equal(state.content.split('- Maren |').length-1,1);
    assert.equal(plan.result.stateText.split('- Maren |').length-1,slots.length);
    assert.ok(plan.result.stateTokens>=states.reduce((n,e)=>n+count(e._archiveLoreStateText),0));
    const lists={chatLore:[]};installNativeInjection(lists,plan.entries,{books:['Book'],defer:true,generation:1});
    const scan={sortedEntries:lists.chatLore,activated:{entries:new Map()}};
    activateNativeInjection(scan,plan.entries,1);activateNativeInjection(scan,plan.entries,1);
    assert.equal([...scan.activated.entries.values()].filter(e=>e._archiveLoreState).length,slots.length);
});

test('state-bearing activation exposes only stored identities in modern and legacy host scans',async()=>{
 for(const defer of [false,true]){
  const {plan,recall}=await multiFixture([{position:1,order:25},{position:1,order:80},{position:0}],{people:['Maren','Dorian','Maren']});
  const originals=new Map(recall.records.map(row=>[row.id,structuredClone(row.entry)]));
  const lists={chatLore:[]};installNativeInjection(lists,plan.entries,{books:['Book'],defer,generation:4});
  const scan={sortedEntries:lists.chatLore,activated:{entries:new Map()}};
  if(defer)activateNativeInjection(scan,plan.entries,4);
  const activated=defer?[...scan.activated.entries.values()]:lists.chatLore.filter(e=>!e.disable);
  assert.equal(activated.length,originals.size);
  for(const entry of activated){
   const original=originals.get(entryId(entry.world,entry.uid));
   assert(original,'Every activated UID resolves to a saved entry');
   assert.equal(entry.order,original.order);assert.equal(entry.position,original.position);
   assert(entry.content.includes(original.content));
   if(entry._archiveLoreStateText){
    assert(entry.content.endsWith(entry._archiveLoreStateText));
    assert.equal(entry.content.split('<ARCHIVE_LORE_STATE_INDEX>').length-1,1);
    if(entry._archiveLoreSections)assert(entry.content.indexOf('</ARCHIVE_LORE>')<entry.content.indexOf('<ARCHIVE_LORE_STATE_INDEX>'));
   }
  }
  assert.deepEqual(recall.records.map(row=>row.entry),[...originals.values()]);
 }
});

test('state suffix survives repeated native activation, tied ordering and unrelated interleaved lore',async()=>{
 const {plan}=await multiFixture([{position:1,order:100},{position:1,order:100}]);
 const lists={chatLore:[]};installNativeInjection(lists,plan.entries,{books:['Book'],defer:true,generation:1});
 const unrelated={uid:9,world:'Other',position:1,order:100,content:'Unrelated original.'};
 const scan={sortedEntries:lists.chatLore,activated:{entries:new Map([['Book.0',{...lists.chatLore[0]}],['Other.9',unrelated]])}};
 for(let i=0;i<3;i++){
  activateNativeInjection(scan,plan.entries,1);
  const text=[...scan.activated.entries.values()].sort((a,b)=>b.order-a.order).reverse().map(e=>e.content).join('\n');
  assert.equal(text.split('<ARCHIVE_LORE_STATE_INDEX>').length-1,1);
  assert.equal(text.split('<ARCHIVE_LORE>').length-1,text.split('</ARCHIVE_LORE>').length-1);
  assert.equal(scan.activated.entries.get('Other.9'),unrelated);
  assert.equal(scan.activated.entries.size,3);
 }
});

test('only states linked to that placement appear there, including default depth and system role equivalence',async()=>{
    const {plan}=await multiFixture([{position:0},{position:1},{position:4},{position:4,depth:4,role:0}],
        {people:['Maren','Dorian','Maren','Maren']});
    const states=plan.entries.filter(e=>e._archiveLoreState);
    assert.equal(states.length,3);
    assert.match(states.find(e=>e.position===0).content,/Maren/);
    assert.doesNotMatch(states.find(e=>e.position===0).content,/Dorian/);
    assert.match(states.find(e=>e.position===1).content,/Dorian/);
    assert.doesNotMatch(states.find(e=>e.position===1).content,/Maren/);
    assert.deepEqual([states.find(e=>e.position===4).depth,states.find(e=>e.position===4).role],[4,0]);
});

test('repeated placement costs fit the existing cap by dropping whole memories with their required states',async()=>{
    const slots=[{position:0},{position:1}];
    const wide=(await multiFixture(slots)).plan;
    const single=(await multiFixture([{position:1},{position:1}])).plan;
    assert.ok(wide.result.tokens>single.result.tokens);
    const budget=Math.floor((wide.result.tokens+single.result.tokens)/2);
    const {plan,input}=await multiFixture(slots,{budget});
    assert.equal(input.units.length,2,'The globally deduplicated preliminary pass can fit both');
    assert.equal(plan.result.units.length,1);
    assert.equal(plan.result.units[0].entryId,entryId('Book',0));
    assert.equal(plan.entries.filter(e=>e._archiveLoreState).length,1);
    assert.equal(plan.entries.find(e=>e._archiveLoreState).position,0);
    assert.deepEqual(plan.result.nativeExcludedIds,[entryId('Book',1)]);
    assert.ok(plan.result.tokens<=budget);
    assert.ok(plan.entries.filter(e=>!e.constant).reduce((n,e)=>n+count(e.content),0)<=budget);
});

test('native keyword activation cannot restore a source dropped to fit its repeated state',async()=>{
    const {plan,input,recall,config}=await multiFixture([{position:0},{position:1}],{budget:600});
    assert.equal(plan.result.units.length,1);
    const source=readFileSync(new URL('./archive-lore.js',import.meta.url),'utf8');
    const scope={Date,DOMException,Set,Error,errorInfo,normalizeSettings,prepareNativeInjection,
        materializeEntry,isCore,applyNativePolicy,consolidationView,entrySearchAllowed,installNativeInjection,
        chatSettings:()=>({}),event_types:{WORLDINFO_SCAN_DONE:'scan'},
        kitSource:()=>null,simulationCapture:createSimulationCapture(),injectionRecorder:{invalidate(){},stage(){}},
        backgroundRecall:{prepare:async()=>null,cancel(){}},pendingGeneration:null,generationEpoch:0,generationStopped:false,writing:false,
        settings:()=>({...config,keywordActivation:true}),books:()=>['Book'],chatContext:()=>({key:'chat',messages:[]}),
        diagnostics:{begin:()=>({finish:async()=>{},event:async()=>{}})},
        getContext:()=>({getTokenCountAsync:count,setExtensionPrompt(){}}),
        extension_prompt_types:{IN_CHAT:1},PROMPT:'recall',CORE_PROMPT:'core',GUIDANCE_PROMPT:'guidance',STATE_PROMPT_SLOT:'state',
        error:e=>assert.fail(e.message),controller:{recall:async()=>input,markInjected(){},state:()=>({lastRecall:recall})}};
    vm.createContext(scope);
    vm.runInContext(source.slice(source.indexOf('function clearPrompts('),source.indexOf('\nfunction error(')),scope);
    vm.runInContext(source.slice(source.indexOf('async function intercept('),source.indexOf('\nfunction init()')),scope);
    await scope.intercept([],0,()=>assert.fail('Unexpected abort'),'normal');
    const originals=recall.records.map(row=>({...row.entry,world:row.book,key:['palace']}));
    const lists={chatLore:structuredClone(originals)};scope.nativePolicy(lists);
    const dropped=lists.chatLore.find(entry=>entry.uid===1);
    assert.equal(dropped.disable,true);
    assert.equal(scope.nativeInjection.some(entry=>entry.uid===1),false);
    assert.equal(originals[1].disable,undefined);
});

test('repeated core-linked states remain budgeted even though constant bodies are outside the cap',async()=>{
    const {plan}=await multiFixture([{position:0},{position:1}],{core:true,budget:400});
    assert.equal(plan.entries.filter(e=>e.constant).length,2);
    assert.equal(plan.entries.filter(e=>e._archiveLoreState).length,1);
    assert(plan.entries.some(e=>e.constant&&e.position===plan.entries.find(e=>e._archiveLoreState).position));
    assert.equal(plan.result.stateOmitted.length,1);
    assert.ok(plan.result.tokens<=400);
});

for(const position of [0,1,4,7])test(`constant survives an unfit state at position ${position} through actual native activation`,async()=>{
    const {plan,recall,config,result}=await fixture({core:true,position,budget:256,stateDescription:'A confirmed lasting change. '.repeat(30)});
    assert.equal(result.activeCores.length,1);assert.equal(plan.result.core,recall.records[0].entry.content);
    assert.equal(plan.result.stateText,'');assert.equal(plan.entries.length,1);
    const lists={chatLore:[]};installNativeInjection(lists,plan.entries,{books:['Book'],defer:true,generation:4});
    const scan={sortedEntries:lists.chatLore,activated:{entries:new Map()}};
    activateNativeInjection(scan,plan.entries,4);
    const entry=[...scan.activated.entries.values()][0];
    assert.equal(entry.content,'Maren baked a pie.');assert.equal(entry.constant,true);assert.equal(entry.position,position);
    assert(plan.result.tokens<=config.injectionTokens);
});

test('omitting core state links keeps a shared required state with the recalled memory',async()=>{
    const {input,recall,config}=await multiFixture([{position:0},{position:1}],{budget:3000});
    const core=recall.records[0];core.entry.constant=true;
    const coreUnit={entryId:core.id,text:core.entry.content,title:core.entry.comment};
    const memory=input.units[1];
    const states=[{id:'Maren',type:'person',subject:'Maren',aliases:['Maren'],status:'Departed',description:'No longer employed at the palace.',history:[]}];
    const fitted=await fitWithStates({units:[memory],cores:[coreUnit],view:{states,books:new Map()},budget:600,count,
        fit:(rows,limit)=>fitRecentInjection(rows,[],{...config,injectionTokens:limit},count)});
    const plan=await prepareNativeInjection({...fitted,core:core.entry.content},recall,{...config,injectionTokens:600},count);
    assert.equal(plan.entries.filter(e=>e.constant).length,1);assert.equal(plan.result.units.length,1);
    assert.equal(plan.entries.filter(e=>e._archiveLoreState).length,1);
    assert.equal(plan.entries.find(e=>e._archiveLoreState).position,1);
    assert.match(plan.result.stateText,/Departed/);assert(plan.result.tokens<=600);
});

test('search, recent and constant sources share one state block at the same placement',async()=>{
    const {input,recall,config}=await multiFixture([{position:1},{position:1},{position:1}]);
    const units=input.units.map(u=>({...u,source:{start:0,end:10},lane:u.entryId===entryId('Book',1)?'recent':'search'}));
    const core=recall.records[2];core.entry.constant=true;
    const coreUnit={entryId:core.id,text:core.entry.content,title:core.entry.comment};
    const settings={...config,recentEventsEnabled:true,recentEventsPercent:50};
    const fitted=await fitWithStates({units:units.slice(0,2),cores:[coreUnit],view:{states:[{
        id:'Maren',type:'person',subject:'Maren',aliases:['Maren'],status:'Departed',
        description:'No longer employed at the palace.',history:[]}],books:new Map()},budget:settings.injectionTokens,count,
        fit:(rows,limit)=>fitRecentInjection(rows.filter(u=>u.lane!=='recent'),rows.filter(u=>u.lane==='recent'),
            {...settings,injectionTokens:limit},count)});
    const plan=await prepareNativeInjection({...fitted,core:core.entry.content},recall,settings,count);
    assert.equal(plan.result.units.length,2);
    assert.equal(plan.entries.filter(e=>e.constant).length,1);
    assert.equal(plan.entries.filter(e=>e._archiveLoreState).length,1);
    assert.equal(plan.result.stateText.split('- Maren |').length-1,1);
    assert.ok(plan.result.tokens<=settings.injectionTokens);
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
    const scope={Date,DOMException,Set,Error,errorInfo,normalizeSettings,prepareNativeInjection,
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
