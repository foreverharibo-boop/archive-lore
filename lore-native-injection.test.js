// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { entryId, normalizeSettings, applyNativePolicy, materializeEntry, isCore } from './lore-core.js';
import { fitRecentInjection } from './lore-recent-injection.js';
import { prepareNativeInjection, installNativeInjection, activateNativeInjection } from './lore-native-injection.js';
import { consolidationView } from './lore-maintenance.js';
import { entrySearchAllowed } from './lore-side-search.js';
import { fitWithStates } from './lore-state-recall.js';

const count=t=>t.length;
const row=(uid,extra={})=>({id:entryId('Book',uid),book:'Book',entry:{uid,comment:`Memory ${uid}`,content:'Selected fact. Unselected secret.',disable:false,constant:false,position:uid%2,order:100-uid,...extra}});
const unit=(row,extra={})=>({id:`u${row.entry.uid}`,entryId:row.id,book:row.book,title:row.entry.comment,text:'Selected fact.',index:0,...extra});
async function fixture(rows,units,patch={}) {
    const config=normalizeSettings({enabled:true,injectionTokens:4000,...patch});
    const fitted=await fitRecentInjection(units.filter(u=>u.lane!=='recent'),units.filter(u=>u.lane==='recent'),config,count);
    const result={...fitted,core:rows.filter(r=>isCore(r.entry)).map(r=>r.entry.content).join('\n\n'),books:['Book']};
    const recall={...result,records:rows};
    return {...await prepareNativeInjection(result,recall,config,count),source:rows,config,recall};
}

for(const position of [0,1,4])test(`partial overlap keeps the recent cancellation in final native placement ${position}`,async()=>{
    const shared='Maren agreed to deliver medicine to the palace.';
    const recentText=shared+' She later cancelled the delivery.';
    const searchText=shared+' She packed a wooden box.';
    const source=row(1,{position,depth:4,content:recentText+'\n\n'+searchText});
    const recent=unit(source,{lane:'recent',text:recentText,source:{start:0,end:3}});
    const search=unit(source,{index:1,text:searchText});
    const before=structuredClone(source);
    const plan=await fixture([source],[recent,search],{recentEventsEnabled:true,recentEventsPercent:50});
    const content=plan.entries.map(e=>e.content).join('\n');
    assert(content.includes(recentText));assert(content.includes(searchText));
    assert(plan.entries.every(e=>e.position===position));assert(plan.result.tokens<=plan.config.injectionTokens);
    assert.deepEqual(source,before);
});

for(const overall of [false,true])for(const enabled of [false,true])test(`${overall?'Overall Core':'Ordinary constant'} stays outside recall budget with State Index ${enabled?'on':'off'}`,async()=>{
    const core=row(0,{constant:true,content:'Maren left the palace. '.repeat(70),...(overall?{archiveLoreOverallCore:{owner:'room'}}:{})});
    const memory=row(1),units=[unit(memory)];
    const config=normalizeSettings({injectionTokens:700,mode:'embedding',recentEventsEnabled:false});
    const fit=(selected,limit)=>fitRecentInjection(selected,[],{...config,injectionTokens:limit},count);
    const coreUnit={entryId:core.id,title:core.entry.comment,text:core.entry.content};
    const states=[{id:'maren',type:'person',subject:'Maren',aliases:['Maren'],facet:'role',status:'Retired',
        description:'No longer employed at the palace.',history:[]}];
    const fitted=enabled?await fitWithStates({units,cores:[coreUnit],view:{states,books:new Map()},budget:700,fit,count})
        :await fit(units,700);
    assert.equal(fitted.units.length,1);
    if(enabled){assert.equal(fitted.activeCores.length,1);assert.match(fitted.stateText,/Retired/);}
    const plan=await prepareNativeInjection({...fitted,core:core.entry.content},{records:[core,memory]},config,count);
    assert.equal(plan.result.core,core.entry.content);
    assert.equal(plan.result.units.length,1);
    assert.equal(plan.result.overallCoreTokens,overall?count(core.entry.content):0);
    assert.equal(plan.result.coreTokens,count(core.entry.content));
    assert.ok(plan.result.coreTokens>700);
    assert.equal(plan.result.injectionTotalTokens,plan.result.tokens+plan.result.coreTokens);
    assert.ok(plan.result.tokens<=700);
    assert.equal(plan.result.tokens,Math.max(
        count([plan.result.text,plan.result.guidance].filter(Boolean).join('\n\n')),
        plan.result.memoryTokens+plan.result.guidanceTokens+plan.result.stateTokens));
    if(enabled)assert.match(plan.result.stateText,/Retired/);
    else assert.equal(plan.result.stateTokens,0);
});

test('oversized constant-linked states cannot remove constant bodies or unrelated recalled facts',async()=>{
    const a=row(0,{constant:true,content:'Maren is the palace cook. '.repeat(100)});
    const b=row(2,{constant:true,content:'The expedition continues. '.repeat(100),archiveLoreOverallCore:{owner:'room'}});
    const memory=row(1),units=[unit(memory)];
    const config=normalizeSettings({injectionTokens:700,mode:'embedding',recentEventsEnabled:false});
    const fit=(selected,limit)=>fitRecentInjection(selected,[],{...config,injectionTokens:limit},count);
    const cores=[a,b].map(r=>({entryId:r.id,title:r.entry.comment,text:r.entry.content}));
    for(const oversized of [false,true]){
        const states=[{id:'maren',type:'person',subject:'Maren',aliases:['Maren'],status:'Departed',
            description:oversized?'A confirmed change. '.repeat(100):'No longer works at the palace.',history:[]}];
        if(oversized)states.push({...states[0],id:'maren-condition',status:'Recovered'});
        const fitted=await fitWithStates({units,cores,view:{states,books:new Map()},budget:700,fit,count});
        const active=[a,b].filter(r=>fitted.activeCores.some(u=>u.entryId===r.id));
        assert.deepEqual(active.map(r=>r.id),[a.id,b.id]);
        const core=active.map(r=>r.entry.content).join('\n\n');
        const plan=await prepareNativeInjection({...fitted,core},{records:[...active,memory]},config,count);
        assert.equal(plan.result.core,core);
        assert.equal(plan.result.coreTokens,count(core));
        assert.equal(plan.entries.some(e=>e.uid===a.entry.uid),true);
        assert.equal(plan.result.units.length,1);
        assert.ok(plan.result.tokens<=700);
        assert.ok(plan.result.injectionTotalTokens>700);
        if(oversized){assert.equal(plan.result.stateText,'');assert(fitted.stateOmitted.some(u=>u.entryId===a.id));assert(!fitted.stateDropped.some(u=>u.entryId===a.id));}
        else assert.match(plan.result.stateText,/Departed/);
    }
});

test('selected excerpts and cores use original WI identity, position, order, depth and role without rewriting storage',async()=>{
    const core=row(0,{constant:true,content:'Core context',position:0});
    const memory=row(1,{position:4,depth:7,role:1,order:77,key:['never matches'],sticky:4,cooldown:2,delay:3,group:'exclusive',probability:0,useProbability:true});
    const before=structuredClone([core,memory]);
    const plan=await fixture([core,memory],[unit(memory)]);
    assert.deepEqual([core,memory],before);
    assert.equal(plan.entries.length,2);
    const entry=plan.entries.find(e=>e.uid===1);
    assert.deepEqual([entry.world,entry.position,entry.depth,entry.role,entry.order],['Book',4,7,1,77]);
    assert(entry.content.includes('Selected fact.'));assert(!entry.content.includes('Unselected secret.'));
    assert.equal(entry.disable,false);assert.equal(entry.ignoreBudget,true);assert.equal(entry.useProbability,false);
    assert.equal(entry.sticky,0);assert.equal(entry.cooldown,0);assert.equal(entry.delay,0);assert.equal(entry.group,'');
    assert.equal(entry.preventRecursion,true);assert.equal(plan.entries[0].content,'Core context');
});

test('different books with the same UID remain distinct; repeated native listings do not duplicate recall',async()=>{
    const a=row(1),b={...row(1),id:entryId('Other',1),book:'Other'};
    const plan=await fixture([a,b],[unit(a),unit(b,{id:'other',text:'Other fact.'})]);
    const original={...a.entry,world:'Book'};
    const lists={globalLore:[original],characterLore:[original],chatLore:[]};
    installNativeInjection(lists,plan.entries,{books:['Book','Other']});
    const all=Object.values(lists).flat();
    assert.equal(all.filter(e=>!e.disable&&e._archiveLoreNative).length,2);
    assert.equal(all.filter(e=>e.world==='Book'&&!e.disable).length,1);
    assert.equal(lists.chatLore[0].world,'Other');assert.equal(original.disable,false);
    assert.equal(original.content,'Selected fact. Unselected secret.');
    installNativeInjection({chatLore:[]},plan.entries,{books:['Other'],excluded:new Set(['Other'])});
    const excluded={chatLore:[]};installNativeInjection(excluded,plan.entries,{books:['Book'],excluded:new Set(['Book'])});
    assert.deepEqual(excluded,{chatLore:[]});
});

test('real native policy keeps unrelated lore and keyword option, installs selected excerpts once, never edits originals',async()=>{
    const a=row(1),b=row(2),core=row(0,{constant:true,content:'Core'}),plan=await fixture([a,b,core],[unit(a)]);
    const source=readFileSync(new URL('./archive-lore.js',import.meta.url),'utf8');
    const original=[a,b,core].map(r=>({...r.entry,world:r.book}));
    const before=structuredClone(original);
    const config={...plan.config,keywordActivation:true};
    const scope={Set,chatSettings:()=>({}),settings:()=>config,books:()=>['Book'],chatContext:()=>({key:'chat',messages:[]}),
        materializeEntry,consolidationView,isCore,entrySearchAllowed,applyNativePolicy,installNativeInjection,
        activeBooks:['Book'],recalled:plan.result.selected,nativeInjection:plan.entries,pendingGeneration:null,event_types:{},generationEpoch:1};
    vm.createContext(scope);
    vm.runInContext(source.slice(source.indexOf('function nativePolicy('),source.indexOf('\nfunction init()')),scope);
    const lists={characterLore:original.slice()};scope.nativePolicy(lists);
    assert.deepEqual(original,before);
    assert.equal(lists.characterLore.find(e=>e.uid===2).disable,false);
    assert.equal(lists.characterLore.find(e=>e.uid===1).content,plan.entries.find(e=>e.uid===1).content);
    assert.equal(lists.characterLore.find(e=>e.uid===0).disable,false);
    config.keywordActivation=false;
    const next={characterLore:structuredClone(original)};scope.nativePolicy(next);
    assert.equal(next.characterLore.find(e=>e.uid===2).disable,true);
    // No native plan survives a cleared generation; nothing is force-enabled.
    scope.nativeInjection=null;scope.recalled=new Set();scope.activeBooks=[];
    const cleared={characterLore:structuredClone(original)};scope.nativePolicy(cleared);
    assert.equal(cleared.characterLore.find(e=>e.uid===1).disable,true);
});

test('native activation preserves ordinary WI budget and rejects an older generation scan',async()=>{
    const a=row(1),plan=await fixture([a],[unit(a)]),lists={chatLore:[]};
    installNativeInjection(lists,plan.entries,{books:['Book'],defer:true,generation:12});
    assert(lists.chatLore.every(e=>e.disable));
    const ordinary={world:'Other',uid:0,content:'Ordinary keyword lore'};
    const scan={sortedEntries:lists.chatLore,activated:{entries:new Map([['Other.0',ordinary]]),text:'Ordinary keyword lore'},budget:{current:20,overflowed:false},new:{successful:[ordinary]}};
    activateNativeInjection(scan,plan.entries,13);assert.equal(scan.activated.entries.size,1);
    activateNativeInjection(scan,plan.entries,12);
    assert.equal(scan.activated.entries.size,2);assert.equal(scan.activated.entries.get('Other.0'),ordinary);
    assert.deepEqual(scan.budget,{current:20,overflowed:false});assert.equal(scan.activated.text,'Ordinary keyword lore');
    assert.deepEqual(scan.new.successful,[ordinary]);assert.equal(scan.activated.entries.get('Book.1').disable,false);
    activateNativeInjection(scan,plan.entries,12);assert.equal(scan.activated.entries.size,2);
});

test('per-entry wrappers and guidance stay inside the hard cap without cutting atomic dependencies',async()=>{
    const a=row(1),b=row(2),c=row(3);
    const support=unit(b,{text:'The apology resolved the misunderstanding.',contextOnly:true});
    const root=unit(a,{text:'They argued about the late arrival.',requiredContext:[support]});
    for(const limit of [256,400,700,1000]){
        const plan=await fixture([a,b,c],[root,support,unit(c,{text:'Other memory. '.repeat(18)})],{injectionTokens:limit});
        const text=plan.entries.map(e=>e.content).join('\n\n');
        assert(text.length<=limit);assert(plan.result.tokens<=limit);
        assert.equal(plan.result.selected.has(a.id),plan.result.selected.has(b.id));
        for(const entry of plan.entries)assert(!entry.content.includes('Unselected secret.'));
    }
});

test('recent hidden events and searched facts from one source share one native entry and keep distinct wrappers',async()=>{
    const a=row(1),recent=unit(a,{id:'recent',lane:'recent',text:'Recent hidden event.',source:{start:10,end:11}});
    const plan=await fixture([a],[recent,unit(a,{index:1,text:'Older searched fact.'})],{recentEventsEnabled:true,recentEventsPercent:50});
    assert.equal(plan.entries.length,1);
    assert(plan.entries[0].content.includes('<ARCHIVE_LORE_RECENT_EVENTS>'));
    assert(plan.entries[0].content.includes('<ARCHIVE_LORE>'));
    assert.equal(plan.entries[0].content.split('Recent hidden event.').length,2);
    assert(plan.result.recentTokens<=plan.config.injectionTokens/2);
});

test('empty recall yields no phantom entry; absent source and invalid tokenizer fail closed',async()=>{
    assert.deepEqual((await fixture([],[])).entries,[]);
    const a=row(1),result={text:'Text',core:'',units:[unit(a)]};
    await assert.rejects(prepareNativeInjection(result,{records:[]},normalizeSettings({}),count),/원본/);
    await assert.rejects(prepareNativeInjection({...result,units:[]},{records:[]},normalizeSettings({}),count),/원본/);
    await assert.rejects(prepareNativeInjection(result,{records:[a]},normalizeSettings({}),()=>NaN),/토큰/);
});

test('guidance precedes the first rendered After memory, including equal-order reversal, exactly once',async()=>{
    const a=row(1,{position:1,order:100}),b=row(2,{position:1,order:30}),c=row(3,{position:1,order:30});
    const original=structuredClone([a,b,c]);
    const plan=await fixture([a,b,c],[unit(a),unit(b),unit(c)]);
    const rendered=plan.entries.slice().sort((a,b)=>b.order-a.order).reverse();
    assert.equal(rendered[0].uid,3);
    assert(rendered[0].content.startsWith('<ARCHIVE_LORE_RESPONSE_GUIDANCE>'));
    const text=rendered.map(e=>e.content).join('\n');
    assert.equal(text.split('<ARCHIVE_LORE_RESPONSE_GUIDANCE>').length-1,1);
    assert(text.indexOf('</ARCHIVE_LORE_RESPONSE_GUIDANCE>')<text.indexOf('<ARCHIVE_LORE>'));
    assert(!text.includes('[Archive Lore'));assert(!text.includes('[/Archive Lore'));
    assert.deepEqual([a,b,c],original);
    assert(plan.result.tokens<=plan.config.injectionTokens);
});

test('guidance respects depth/role and outlet groups without moving or duplicating memories',async()=>{
    for(const slot of [{position:4,depth:3,role:0},{position:7,outletName:'archive'}]){
        const a=row(1,{...slot,order:100}),b=row(2,{...slot,order:30});
        const other=row(3,{...slot,order:1,...(slot.position===4?{role:1}:{outletName:'other'})});
        const plan=await fixture([a,b,other],[unit(a),unit(b),unit(other)]);
        const guided=plan.entries.filter(e=>e.content.startsWith('<ARCHIVE_LORE_RESPONSE_GUIDANCE>'));
        assert.equal(guided.length,1);assert.equal(guided[0].uid,slot.position===7?1:2);
        for(const r of [a,b,other]){
            const e=plan.entries.find(e=>e.uid===r.entry.uid);
            for(const k of ['position','depth','role','outletName','order'])assert.equal(e[k],r.entry[k]);
        }
    }
});

function activatePlan(plan,ordinary=[]) {
    const lists={chatLore:[]};
    installNativeInjection(lists,plan.entries,{books:['Book'],defer:true,generation:5});
    const scan={sortedEntries:lists.chatLore,activated:{entries:new Map(ordinary.map(e=>[`${e.world}.${e.uid}`,e]))}};
    activateNativeInjection(scan,plan.entries,5);
    return scan;
}
const renderedSlot=scan=>[...scan.activated.entries.values()].sort((a,b)=>b.order-a.order).reverse().map(e=>e.content).join('\n');
const occurrences=(text,part)=>text.split(part).length-1;

test('four contiguous After records share one wrapper and retain four green native identities',async()=>{
    const rows=[1,2,3,4].map(uid=>row(uid,{position:1,order:100}));
    const units=rows.map(r=>unit(r,{text:`Selected fact ${r.entry.uid}.`}));
    const before=structuredClone(rows);
    const plan=await fixture(rows,units),scan=activatePlan(plan),text=renderedSlot(scan);
    assert.equal(scan.activated.entries.size,4);
    assert.equal(occurrences(text,'<ARCHIVE_LORE>'),1);
    assert.equal(occurrences(text,'</ARCHIVE_LORE>'),1);
    assert.equal(occurrences(text,'<ARCHIVE_LORE_RESPONSE_GUIDANCE>'),1);
    assert(text.startsWith('<ARCHIVE_LORE_RESPONSE_GUIDANCE>'));
    for(const r of rows){
        const e=scan.activated.entries.get(`Book.${r.entry.uid}`);
        assert.equal(e.constant,false);assert.equal(e.vectorized,false);
        assert(e.content.includes(`Selected fact ${r.entry.uid}.`));
        assert.equal(occurrences(text,`Selected fact ${r.entry.uid}.`),1);
    }
    assert(text.indexOf('Selected fact 4.')<text.indexOf('Selected fact 1.'));
    assert(text.length<plan.entries.map(e=>e.content).join('\n').length);
    assert.deepEqual(rows,before);
    activateNativeInjection(scan,plan.entries,5);
    assert.equal(renderedSlot(scan),text);
});

test('ordinary WI and core entries split shared wrappers without being enclosed or altered',async()=>{
    const rows=[1,2,3,4].map((uid,i)=>row(uid,{position:1,order:10+i*20}));
    const core=row(9,{position:1,order:60,constant:true,content:'Core must stay separate.'});
    const plan=await fixture([...rows,core],rows.map(r=>unit(r,{text:`Fact ${r.entry.uid}.`})));
    const ordinary={world:'Other',uid:1,position:1,order:20,constant:false,content:'Other lore stays separate.'};
    const original=structuredClone(ordinary),scan=activatePlan(plan,[ordinary]),text=renderedSlot(scan);
    assert.equal(occurrences(text,'<ARCHIVE_LORE>'),3);
    assert.equal(occurrences(text,'</ARCHIVE_LORE>'),3);
    assert(text.includes('</ARCHIVE_LORE>\nOther lore stays separate.\n<ARCHIVE_LORE>'));
    assert(text.includes('</ARCHIVE_LORE>\nCore must stay separate.\n<ARCHIVE_LORE>'));
    assert.equal(scan.activated.entries.size,6);assert.deepEqual(ordinary,original);
    assert.equal(scan.activated.entries.get('Book.9').constant,true);
});

test('shared wrappers never cross position, depth, role or outlet boundaries',async()=>{
    const placements=[{position:0},{position:1},{position:4,depth:2,role:0},{position:4,depth:3,role:0},
        {position:4,depth:3,role:1},{position:7,outletName:'a'},{position:7,outletName:'b'}];
    const rows=placements.map((slot,i)=>row(i+1,slot));
    const plan=await fixture(rows,rows.map(unit),{injectionTokens:8000}),scan=activatePlan(plan);
    for(const e of scan.activated.entries.values()){
        assert.equal(occurrences(e.content,'<ARCHIVE_LORE>'),1);
        assert.equal(occurrences(e.content,'</ARCHIVE_LORE>'),1);
    }
});

test('recent and searched sections share only matching boundaries; literal source tags survive',async()=>{
    const a=row(1,{position:1,order:10}),b=row(2,{position:1,order:20}),c=row(3,{position:1,order:30});
    const literal='A note literally says </ARCHIVE_LORE> and <ARCHIVE_LORE>.';
    const recent=(r,text)=>unit(r,{id:`recent${r.entry.uid}`,lane:'recent',text,source:{start:10,end:11}});
    const plan=await fixture([a,b,c],[recent(a,'Hidden A.'),recent(b,'Hidden B.'),unit(b,{text:literal}),unit(c,{text:'Search C.'})],{recentEventsEnabled:true,recentEventsPercent:50});
    const scan=activatePlan(plan),text=renderedSlot(scan);
    assert.equal(occurrences(text,'<ARCHIVE_LORE_RECENT_EVENTS>'),1);
    assert.equal(occurrences(text,'</ARCHIVE_LORE_RECENT_EVENTS>'),1);
    assert(text.includes(literal));assert(text.includes('Search C.'));
    assert.equal(occurrences(text,'<ARCHIVE_LORE>'),2); // One generated, one literal.
    assert.equal(occurrences(text,'</ARCHIVE_LORE>'),2);
});

test('native display retains vector and core strategies; legacy scan still force-activates selected entries',async()=>{
    const green=row(1),vector=row(2,{vectorized:true}),core=row(3,{constant:true,content:'Core.'});
    const plan=await fixture([green,vector,core],[unit(green),unit(vector)]),scan=activatePlan(plan);
    assert.equal(scan.activated.entries.get('Book.1').constant,false);
    assert.equal(scan.activated.entries.get('Book.2').vectorized,true);
    assert.equal(scan.activated.entries.get('Book.3').constant,true);
    const lists={chatLore:[]};installNativeInjection(lists,plan.entries,{books:['Book'],defer:false});
    assert(lists.chatLore.every(e=>e.constant===true&&e.vectorized===false&&!e.disable));
    assert.equal(plan.entries.find(e=>e.uid===1).constant,false);
});

test('individually parsed examples and unspecified-depth host messages keep standalone wrappers',async()=>{
    for(const slot of [{position:5},{position:6},{position:4}]){
        const a=row(1,slot),b=row(2,slot),plan=await fixture([a,b],[unit(a),unit(b)]);
        const scan=activatePlan(plan);
        for(const e of scan.activated.entries.values()){
            assert.equal(occurrences(e.content,'<ARCHIVE_LORE>'),1);
            assert.equal(occurrences(e.content,'</ARCHIVE_LORE>'),1);
        }
    }
});
