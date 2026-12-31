// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {COLLECTION_LIMIT,collectionRunning,runCollectionFollowups} from './lore-collection-followups.js';
import {COMPACT_BOOKMARK_PROMPT,bookmarkEvents,captureEventSources,withEventSchema} from './lore-recent-events.js';
import {DATE_COLLECTION_JSON_SCHEMA} from './lore-date-collection.js';

function sourceFunction(file,name,env){
    const source=readFileSync(new URL(file,import.meta.url),'utf8');
    const start=source.search(new RegExp('(?:async )?function '+name+'\\('));
    assert(start>=0);
    return new Function(...Object.keys(env),source.slice(start,source.indexOf('\n}\n',start)+2)+';return '+name)(...Object.values(env));
}
test('only side children of a committed parent can start early and remain bounded',async()=>{
    const canStart=sourceFunction('stmbJobs.js','canStartQueuedJob',{
        getRunningJobs:s=>s,CONCURRENT_JOB_TYPES:new Set(['sidePrompt']),
        getSidePromptJobLimit:()=>6,collectionRunning,COLLECTION_LIMIT,
    });
    const parent={id:'p',type:'memory',state:'post_save',result:{memorySaved:true}};
    const side={type:'sidePrompt',parentJobId:'p',payload:{trigger:'onAfterMemory'}};
    assert(!canStart([parent],side));
    await runCollectionFollowups('p',async()=>{},async()=>{},async()=>{
        assert(canStart([parent],side));
        assert(!canStart([{...parent,state:'saving'}],side));
        assert(!canStart([{...parent,result:null}],side));
        assert(!canStart([{...parent,cancelled:true}],side));
        assert(!canStart([parent],{...side,parentJobId:'other'}));
        assert(!canStart([parent],{...side,payload:{trigger:'manual'}}));
        assert(!canStart([parent],{type:'memory'}));
        assert(!canStart([parent,side,side,side],side));
    });
    assert(!canStart([side,side,side],side));
    assert(!collectionRunning('p'));
});
test('compact event ranges yield identical source hashes and paragraph spans for both memory schemas',()=>{
    const data='First event.\n\nContinuation.\n\nAnother event.';
    const source=captureEventSources(['A','B','C'].map(mes=>({mes})),'chat',[0,1,2]);
    const legacy=[{start:0,end:1,paragraphStart:0,paragraphEnd:1},{start:2,end:2,paragraphStart:2,paragraphEnd:2}];
    const compact=[[0,1,0,1],[2,2,2,2]];
    const run=events=>bookmarkEvents(data,events,source,0,2);
    assert.deepEqual(run(compact),run(legacy));assert.equal(run(compact).status,'ready');
    for(const wrong of [[0,1,0],[0,1,0,1,2],[0,4,0,1],['0',1,0,1],[0,1,1,0]])assert.equal(run([wrong]).status,'invalid');
    const single={value:{properties:{},required:[]}};
    for(const base of [single,DATE_COLLECTION_JSON_SCHEMA]){
        const schema=withEventSchema(base,{compact:true}).value;
        const memory=schema.properties.memories?.items || schema;
        assert.equal(memory.properties.events.items.type,'array');
        assert.equal(memory.properties.events.items.items.type,'integer');
        assert(memory.required.includes('events'));
    }
    assert(COMPACT_BOOKMARK_PROMPT.includes('[[0,3,0,2]]'));
    assert(!single.value.properties.events);
});
test('previous summaries reuse only a validated, matching book snapshot',async()=>{
    let reads=0;
    const fetchPrevious=sourceFunction('confirmationPopup.js','fetchPreviousSummaries',{
        getEffectiveLorebookName:async()=>'Book',loadWorldInfo:async()=>{reads++;return {entries:[{content:'fresh'}]};},
        identifyMemoryEntries:data=>data.entries,simpleMode:()=>({enabled:false}),
    });
    const snapshot={valid:true,name:'Book',data:{entries:[{content:'saved'}]}};
    const read=async value=>(await fetchPrevious(1,{},null,value)).summaries[0].content;
    assert.equal(await read(snapshot),'saved');assert.equal(reads,0);
    assert.equal(await read({...snapshot,name:'Other'}),'fresh');
    assert.equal(await read(null),'fresh');assert.equal(reads,2);
});

test('canceling the saved parent retains waiting and running side retries, skipping completed siblings',async()=>{
    const {collectCanceledAfterMemoryJobs,buildRetryJobInput}=await import('./stmbJobRetryPolicy.js');
    const retain=sourceFunction('stmbJobs.js','retainInterruptedSides',{
        getRunningJobs:s=>s.runningJobs,collectCanceledAfterMemoryJobs,buildRetryJobInput,
    });
    const parent={type:'memory',id:'p',payload:{}};
    const child=(title,state)=>({type:'sidePrompt',parentJobId:'p',title,state,payload:{trigger:'onAfterMemory'}});
    const done=child('done','completed');
    retain({recentHistory:[done,child('queued','canceled')],runningJobs:[parent,{...child('active','generating'),cancelled:true}]},parent);
    assert.deepEqual(parent.payload.retryAfterMemoryJobs.map(j=>j.title).sort(),['active','queued']);
    parent.payload={};
    retain({recentHistory:[done],runningJobs:[parent]},parent);
    assert.equal(parent.payload.skipAfterMemoryJobs,true);
});
test('a 429 temporarily restores the shared limit, with no extra calls',async()=>{
    const {runCollectionFollowups,runCollectionSide}=await import('./lore-collection-followups.js?cooldown-test');
    const original=Date.now;
    let now=original();
    Date.now=()=>now;
    async function measure(){
        let active=0,peak=0,calls=0;
        const wait=async()=>{
            calls++;peak=Math.max(peak,++active);
            await new Promise(resolve=>setImmediate(resolve));
            active--;
        };
        await runCollectionFollowups('parent',wait,wait,()=>Promise.all(
            Array.from({length:6},()=>runCollectionSide('parent',null,wait))));
        assert.equal(calls,8);
        return peak;
    }
    try {
        assert.equal(await measure(),5);
        await assert.rejects(runCollectionSide('queued',null,async()=>{throw Error('HTTP 429');}),/429/);
        assert.equal(await measure(),3);
        now+=300001;
        assert.equal(await measure(),5);
    } finally { Date.now=original; }
});
