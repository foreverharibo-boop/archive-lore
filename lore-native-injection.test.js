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
