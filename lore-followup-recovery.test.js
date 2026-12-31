// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {acknowledge,pendingFor,stageFollowups,runSideRequest,sideRecovery} from './lore-followup-recovery.js';
import {validatePlainSideRecord} from './lore-native-side.js';
import {createBookStateManager} from './lore-book-state.js';
import {draftOverallCore} from './lore-overall-core.js';
import {resolveAutomaticSidePromptSet,filterAutomaticSidePromptSetItems} from './sidePromptSetDefaults.js';
import {sideRecordChatTarget,sidePresetInstructions} from './lore-side-presets.js';
import {sideWriteMode,filterSidePromptsForCollection} from './lore-side-write-mode.js';
import {sideAutoEnabled} from './lore-native-side-toggle.js';
import {stableHashString} from './stableHash.js';
import {runCollectionSide} from './lore-collection-followups.js';
import {simpleMode,simpleSettings} from './lore-simple-mode.js';

const book='Book',chatKey='chat',sides={commitments:true,feelings:false};
const memory=(uid,content)=>({uid,content,comment:'2026-12-31',constant:true,archiveLoreMemory:true,
    ARCHIVE_LORE_chatId:chatKey,ARCHIVE_LORE_start:uid,ARCHIVE_LORE_end:uid});
function fixture(text){
    const chat=text.map(mes=>({mes})),data={entries:{0:memory(0,'First memory')}};
    data.entries[0].ARCHIVE_LORE_end=chat.length-1;
    const scene={metadata:{sceneStart:0,sceneEnd:chat.length-1},messages:chat.flatMap((m,id)=>m.mes==='hidden'?[]:[{id}])};
    stageFollowups(data,{entries:{}},{book,chatKey,chat,batch:{id:'a',start:0},scene,ids:['0'],sides});
    return {data,chat};
}

test('recovery requires the same book, chat, original visible messages and unedited memory prefix',()=>{
    const {data,chat}=fixture(['sensitive text','hidden','last']);
    chat.forEach(m=>m.is_system=true);
    assert(!JSON.stringify(data).includes('sensitive text'));
    assert.deepEqual(pendingFor(data,'Branch',chatKey,chat),[]);
    assert.deepEqual(pendingFor(data,book,'other',chat),[]);
    const rows=pendingFor(data,book,chatKey,chat);
    assert.equal(rows.length,1);
    const pending=sideRecovery(rows,sides,null,ids=>({messages:ids}));
    assert.deepEqual(pending.commitments.messages,[0,2]);assert(!pending.feelings);
    chat[0].mes='replacement';
    assert.equal(pendingFor(data,book,chatKey,chat).length,0);
    chat[0].mes='sensitive text';
    data.entries[0].content+=' more';
    assert.equal(pendingFor(data,book,chatKey,chat).length,1);
    data.entries[0].content='replacement';
    assert.equal(pendingFor(data,book,chatKey,chat).length,0);
    delete data.entries[0];assert.deepEqual(pendingFor(data,book,chatKey,chat),[]);
});

function stateFixture(lines,ask,simpleBatch=true){
    const {chat,data}=fixture(lines);
    let disk=data;
    const context={key:chatKey,chatId:chatKey,messages:chat,metadata:{}};
    const run=()=>{
        const manager=createBookStateManager({target:()=>book,context:()=>context,books:()=>[book],ask,
            tokenThreshold:()=>100000,loadBook:async()=>structuredClone(disk),writeLane:async(_,job)=>job(),
            saveBook:async(_,value)=>{disk=structuredClone(value);}});
        return manager.run({book,range:{start:0,end:chat.length-1},simpleBatch,autoCollection:true,
            recovery:pendingFor(disk,book,chatKey,chat).filter(r=>r.tasks.includes('state'))});
    };
    return {run,chat,read:()=>disk};
}
const person=quote=>({type:'person',subject:'Meg',facet:'story role',source:0,quote,scope:'durable',
    temporal:'current',confirmed:true,status:'Doctor',description:'Meg is a doctor.'});
for(const simple of [true,false])test('a late 503 preserves accepted state batches across reload and same-day append, simple='+simple,async()=>{
    const calls=[];
    const h=stateFixture(['Meg is the doctor. '.repeat(1800)],async(_,payload)=>{
        calls.push(payload.sources.map(s=>s.text));
        if(calls.length===1)return {changes:[person('Meg is the doctor.')]};
        if(calls.length<=3)throw Error('HTTP 503');
        return {changes:[]};
    },simple);
    await assert.rejects(h.run(),/503/);
    assert.equal(h.read().archiveLoreStateIndex.changes.length,1);
    assert.equal(h.read().archiveLoreStateIndex.processed.length,8);
    const data=h.read(),original=structuredClone(data);
    h.chat[0].is_system=true;h.chat.push({mes:'New source'});
    data.entries[0].content+='\n\nMore';data.entries[0].ARCHIVE_LORE_end=1;
    stageFollowups(data,original,{book,chatKey,chat:h.chat,batch:{id:'b',start:1},
        scene:{metadata:{sceneStart:1,sceneEnd:1},messages:[{id:1}]},ids:['0'],sides});
    await h.run();
    assert.deepEqual(calls.map(c=>c.length),[8,2,2,3]);assert.deepEqual(calls[1],calls[2]);
    assert.deepEqual(calls[3],[...calls[1],'New source']);
    assert.equal(h.read().archiveLoreStateIndex.processed.length,11);
    assert(!h.read().archiveLorePendingFollowups.some(row=>row.tasks.includes('state')));
});
test('unverified quotes retry just that source once and never replace verified facts',async()=>{
    const calls=[];
    const h=stateFixture(['Meg is the doctor. '.repeat(300)],async(_,payload)=>{
        calls.push(payload.sources);
        return {changes:[person(calls.length<3?'Invented fact':'Meg is the doctor.')]};
    });
    await assert.rejects(h.run(),/근거/);
    assert.equal(h.read().archiveLoreStateIndex.changes.length,0);
    await h.run();
    assert.deepEqual(calls.map(c=>c.length),[2,1,1]);
    assert.equal(h.read().archiveLoreStateIndex.changes.length,1);
});
test('supported side statuses are readable, JSON and commentary stay rejected, retry limited to one',async()=>{
    assert.equal(validatePlainSideRecord('[Planned] Meet Meg\n[On hold] Travel'),'- [Planned] Meet Meg\n- [On hold] Travel');
    for(const text of ['[{"task":"Meet"}]','{"record":true}','No changes.','[Unknown] more','[Planned]'])
        assert.throws(()=>validatePlainSideRecord(text));
    for(const [error,count] of [[Error('HTTP 503'),2],[Error('Failed to fetch'),2],[Error('HTTP 401'),1],
        [Error('HTTP 403'),1],[Error('HTTP 429'),1],[new DOMException('Cancelled','AbortError'),1]]){
        let calls=0;
        await assert.rejects(runSideRequest(true,null,async()=>{calls++;throw error;}));
        assert.equal(calls,count);
    }
    let attempts=0;
    assert.equal(await runSideRequest(true,null,()=>validatePlainSideRecord(++attempts===1?'{}':'[Planned] Meet')),'- [Planned] Meet');
    assert.equal(attempts,2);
});
for(const simple of [true,false])test('core resumes an unchanged prefix after a repeated outage and rejects changed evidence, simple='+simple,async()=>{
    const entries=Array.from({length:12},(_,n)=>memory(n,('Story '+n+' ').repeat(500)));
    const params={entries,context:{key:chatKey,chatId:chatKey,book,messages:[]},entryIds:new Set(['0']),simple};
    let checkpoint;
    const calls=[];
    await assert.rejects(draftOverallCore({...params,onPartial:value=>{checkpoint=value;},request:async(_,payload)=>{
        calls.push(payload);if(calls.length===1)return {outline:'Partial'};
        throw Error('HTTP 503');
    }}),/503/);
    assert.equal(calls.length,3);assert.deepEqual(calls[1],calls[2]);assert(checkpoint);
    const next=[];
    const request=async(_,payload)=>{next.push(payload);return {outline:'Revised'};};
    await draftOverallCore({...params,checkpoint,request});assert.deepEqual(next[0],calls[1]);
    entries[0].content='Edited.';next.length=0;
    await draftOverallCore({...params,checkpoint,request});assert.equal(next[0].previousOutline,'');
});
test('simple state and core inherit the memory profile even when ST has no selected profile',()=>{
    const src=readFileSync(new URL('./archive-lore.js',import.meta.url),'utf8');
    const select=new Function('extension_settings',src.match(/function stateProfile\(\)\{[\s\S]*?\n\}/)[0]+';return stateProfile()');
    for(const connectionId of ['','simple']){
        const native={moduleSettings:{archiveLoreSimple:{enabled:true,connectionId}},defaultProfile:0,profiles:[{archiveLoreConnectionProfileId:'saved'}]};
        assert.equal(select({ArchiveLore:native}),simpleSettings(native).profiles[0].archiveLoreConnectionProfileId);
    }
});

test('ordinary automatic state and core retry transient errors once without retrying auth, cancellation or 429',async()=>{
    for (const [error,expected] of [[Error('HTTP 503'),2],[Error('Failed to fetch'),2],[Error('HTTP 401'),1],
        [Error('HTTP 429'),1],[new DOMException('Cancelled','AbortError'),1],[new DOMException('Timeout','TimeoutError'),1]]){
        let stateCalls=0,coreCalls=0;
        const state=stateFixture(['Meg is the doctor.'],async()=>{
            if(++stateCalls===1)throw error;
            return {changes:[person('Meg is the doctor.')]};
        },false);
        const core=()=>draftOverallCore({entries:[memory(0,'Story')],entryIds:new Set(['0']),
            context:{key:chatKey,chatId:chatKey,book,messages:[]},request:async()=>{
                if(++coreCalls===1)throw error;
                return {outline:'Recovered'};
            }});
        if(expected===2){
            await state.run();
            assert.equal(state.read().archiveLoreStateIndex.changes.length,1);
            assert(!state.read().archiveLorePendingFollowups[0].tasks.includes('state'));
            assert.equal((await core()).outline,'Recovered');
        }else{
            await assert.rejects(state.run());
            assert(state.read().archiveLorePendingFollowups[0].tasks.includes('state'));
            await assert.rejects(core());
        }
        assert.equal(stateCalls,expected);assert.equal(coreCalls,expected);
    }
});

const sideSource=readFileSync(new URL('./sidePrompts.js',import.meta.url),'utf8');
function sideFunctions(env,names){
    const code=names.map(name=>{
        const start=sideSource.search(new RegExp('(?:async )?function '+name+'\\('));
        assert(start>=0);
        return sideSource.slice(start,sideSource.indexOf('\n}\n',start)+2);
    }).join('\n');
    return new Function(...Object.keys(env),code+';return {'+names.join(',')+'}')(...Object.values(env));
}
const sideEnv={simpleMode,sideAutoEnabled,resolveAutomaticSidePromptSet,filterAutomaticSidePromptSetItems,
    sideRecordChatTarget,stableHashString,filterSidePromptsForCollection};
const custom={key:'custom',name:'Custom',enabled:true,settings:{},prompt:'Write',responseFormat:'English',
    triggers:{onAfterMemory:{enabled:true}}};
test('ordinary side plan separates set items and respects disabled triggers, destination and final-chunk rules',async()=>{
    const options={settings:{moduleSettings:{}},sceneContext:{},sceneMarkers:{sidePromptAfterMemorySetKey:'selected'}};
    const {planCollectionSides}=sideFunctions({...sideEnv,logSkippedSetItems(){},summarizeMissingSetMacros:()=>[],
        resolveSetItemsForRun:async key=>({set:{key},skipped:[],runnable:[
            ...[1,2].map(id=>({tpl:custom,set:{key},item:{id},runtimeMacros:{role:'private'}})),
            {tpl:{...custom,enabled:false}},{tpl:{...custom,key:'refresh',settings:{sideWriteMode:'refresh'}}},
        ]})},['getAutomaticSetSkippedItems','planCollectionSides']);
    const first=await planCollectionSides({...options,collectionChunk:{isLast:false}});
    assert.equal(first.items.length,2);assert.equal(Object.keys(first.sides).length,2);
    assert(!JSON.stringify(first.sides).includes('private'));
    const last=await planCollectionSides(options);
    assert.equal(last.items.length,3);
    assert.equal(first.items[0].taskId,last.items[0].taskId);
    options.sceneMarkers.sidePromptLorebookOverrides={custom:'other'};
    assert.notEqual((await planCollectionSides(options)).items[0].taskId,first.items[0].taskId);
    options.sceneMarkers.archiveLoreSideAfterMemoryEnabled=false;
    assert.deepEqual((await planCollectionSides(options)).items,[]);
});

for(const queued of [true,false])test('ordinary custom sides retry only missing work, preserve overrides and acknowledge after save, queued='+queued,async()=>{
    const signal=new AbortController().signal,settings={moduleSettings:{},profiles:[{archiveLoreConnectionProfileId:'profile'}]};
    const jobs=[],calls=[],writes=[],data={entries:{}},other={entries:{}};
    const options={settings,sceneContext:{},sceneMarkers:{},chatKey,chatRef:{},lorebookName:book,parentJobId:'parent'};
    const env={...sideEnv,runCollectionSide,runSideRequest,sidePresetInstructions,sideWriteMode,acknowledge,
        globalThis:{archiveLoreFork:true},isGroupChatContext:()=>false,createStmbInFlightTask:()=>({signal,throwIfStopped(){},finish(){}}),
        listByTrigger:async()=>[custom,{...custom,key:'done'}],isRetiredMemoryAssistanceTemplate:()=>false,
        getUnifiedSidePromptTitle:tpl=>tpl.key,getSidePromptHistory:()=>({}),resolveSidePromptHistory:()=>({}),
        buildPrompt:(_,prior,scene)=>scene.messages.map(m=>m.id).join(','),isRetiredSideIntervalRun:()=>false,
        extension_settings:{ArchiveLore:settings},throwIfStmbStopped(){},areStmbJobsEnabled:()=>queued,
        resolveSidePromptConnection:()=>({api:'custom'}),MODULE_NAME:'test',SIDE_PROMPT_CONCURRENCY:6,
        loadWorldInfo:async name=>name===book?data:other,ensureSidePromptJobExecutorRegistered(){},
        resolveSidePromptLorebook:async()=>({name:'Other',data:other}),getEffectiveLorebookSettingsForTemplate:()=>({}),
        makeUpsertParamsFromLorebook:()=>({}),enqueueStmbJob:job=>jobs.push(structuredClone(job)),
        isStmbStopError:()=>false,reportSidePromptHistoryConflict:()=>false,ensureSidePromptTextNotBlank:()=>true,
        resolveSidePromptPreview:({initialText})=>({approved:true,text:initialText}),createSidePromptRegenerationMetadataFactory(){},
        getStmbChatKey:()=>chatKey,withStmbWriteLane:(_,work)=>work(),withFreshSidePromptLorebook:(name,work)=>work(name===book?data:other),
        runLLM:async(prompt,conn)=>{
            calls.push([prompt,conn.archiveLoreConnectionProfileId]);
            if(calls.length===1)throw Error('HTTP 503');
            return 'Record';
        },
        upsertLorebookEntriesBatch:(name,d,items)=>writes.push([name,items[0].title]),
        upsertLorebookEntryByTitle:(name,d,title)=>writes.push([name,title]),
        saveSidePromptLorebookChecked:name=>writes.push([name,'ack']),
        console:{log(){},warn(){},debug(){},error(){}},
    };
    const api=sideFunctions(env,['planCollectionSides','finishSideFollowups','runAfterMemory','prepareSidePromptRun',
        'runSidePromptAttempt','buildSidePromptJob','executeQueuedSidePromptJob']);
    const plan=await api.planCollectionSides(options);
    const [missing,done]=Object.keys(plan.sides);
    assert(missing && done);
    const rows=data.archiveLorePendingFollowups=[{book,key:'a',batchStart:0,end:2,batch:'prev',messages:[{id:0},{id:2}],tasks:[missing]}];
    const followupSides=sideRecovery(rows,plan.sides,null,ids=>({messages:ids.map(id=>({id}))}));
    let summary;
    await api.runAfterMemory({metadata:{},messages:[]},null,{...options,sidePlan:plan,followupSides,recoveryOnly:true,onSummary:s=>summary=s});
    assert.equal(summary.failed,0,JSON.stringify(summary));
    if(queued){
        assert.equal(jobs.length,1);assert.deepEqual(writes,[]);
        await api.executeQueuedSidePromptJob(jobs[0],{signal,setState(){},setResult(){},throwIfCancelled(){}});
    }
    assert.deepEqual(calls,[['0,2','profile'],['0,2','profile']]);
    assert.deepEqual(writes,[['Other','custom'],[book,'ack']]);
    assert.equal(data.archiveLorePendingFollowups,undefined);
});
