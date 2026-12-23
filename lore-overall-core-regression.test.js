// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {convertLegacyData} from './lore-namespace.js';
import {draftOverallCore,applyOverallCore,materializeOverallCore,trimOverallCoresForBranch} from './lore-overall-core.js';
import {appendSimpleDateMemory,finishSimpleDateBatch,simpleDateRestorations} from './lore-simple-date-memory.js';
import {coreSource,upgradeOverallCoreEvidence,createCoreEvidenceUpgrade} from './lore-overall-core-evidence.js';

const context={key:JSON.stringify(['char.png','parent']),chatId:'parent',messages:[
    {mes:'They sailed.',name:'Narrator'},{mes:'The ship sank.',name:'Narrator'}]};
const memory=(uid,content,start,end,chat='parent')=>({uid,content,comment:'2026-01-01',archiveLoreMemory:true,
    ARCHIVE_LORE_chatId:chat,ARCHIVE_LORE_start:start,ARCHIVE_LORE_end:end});
const create=data=>(data.entries[9]={uid:9});
const build=(data,ctx,request,extra={})=>draftOverallCore({entries:Object.values(data.entries),context:ctx,request,...extra});

test('renaming only a memory title preserves core injection; changing its body still invalidates it',async()=>{
    const data={entries:{0:memory(0,'They sailed.',0,0)}};
    applyOverallCore(data,context,await build(data,context,async()=>({outline:'The voyage began.'})),create);
    data.entries[0].comment='Opening scene';
    assert.equal(materializeOverallCore(data.entries[9],Object.values(data.entries),context)?.content,'The voyage began.');
    data.entries[0].content='They never sailed.';
    assert.equal(materializeOverallCore(data.entries[9],Object.values(data.entries),context),null);
});

test('always-active collected and consolidated memories supply the core, without disabled originals or side records',async()=>{
    const data={entries:{
        0:{...memory(0,'Disabled original.',0,0),disable:true,disabledBySummaryId:'2'},
        1:{...memory(1,'Second disabled original.',1,1),disable:true,disabledBySummaryId:'2'},
        2:{uid:2,comment:'Consolidated',content:'The voyage ended safely.',archiveLoreCompression:true,constant:true,archiveLoreSourceEntryUids:['0','1'],ARCHIVE_LORE_chatId:'parent'},
        3:{...memory(3,'A new destination.',1,1),constant:true},
        4:{uid:4,comment:'Character',content:'Unrelated character definition.',constant:true},
        5:{...memory(5,'Side preferences.',1,1),constant:true,ARCHIVE_LORE_sidePromptHistory:{key:'side'}},
    }};
    const before=structuredClone(data);
    const draft=await build(data,context,async(_s,payload)=>{
        assert.deepEqual(new Set(payload.memories.map(m=>m.text)),new Set(['The voyage ended safely.','A new destination.']));
        return {outline:'They completed a voyage and chose a new destination.'};
    });
    assert.deepEqual(data,before);
    applyOverallCore(data,context,draft,create);
    assert.equal(materializeOverallCore(data.entries[9],Object.values(data.entries),context)?.content,draft.outline);
});

test('same-date collection after a branch reaches core without the parent future and can be undone',async()=>{
    const data={entries:{0:memory(0,'They sailed.',0,0)}};
    applyOverallCore(data,context,await build(data,context,async()=>({outline:'The voyage began.'})),create);
    data.entries[0].content+='\n\nThe ship sank.';data.entries[0].ARCHIVE_LORE_end=1;
    applyOverallCore(data,context,await build(data,context,async()=>({outline:'The ship sank.'})),create);
    const copy=trimOverallCoresForBranch(structuredClone(data),{parentChatId:'parent',messages:context.messages.slice(0,1)});
    copy.entries[0].ARCHIVE_LORE_chatId='child';
    const child={key:JSON.stringify(['char.png','child']),chatId:'child',messages:[context.messages[0],
        {mes:'A different course.',name:'Narrator'},{mes:'They reached land.',name:'Narrator'}]};
    const run={id:'child-run',start:2,end:2};
    copy.entries[1]=memory(1,'They reached land.',2,2,'child');
    const uid=appendSimpleDateMemory(copy,1,'2026-01-01',run);finishSimpleDateBatch(copy,run);
    let calls=0;
    const draft=await build(copy,child,async(_s,payload)=>{
        calls++;assert.equal(payload.previousOutline,'The voyage began.');
        assert.match(JSON.stringify(payload.memories),/They reached land/);
        assert.doesNotMatch(JSON.stringify(payload),/ship sank/);
        return {outline:'The voyage reached land.'};
    },{entryIds:new Set([uid])});
    assert(draft,'The new child memory must not be skipped');assert.equal(calls,1);
    applyOverallCore(copy,child,draft,create);
    delete copy.entries[uid];
    assert.equal(materializeOverallCore(copy.entries[9],Object.values(copy.entries),child)?.content,'The voyage began.');
    assert.equal(data.entries[9].content,'The ship sank.');
});

test('already-appended legacy branch memory recovers its verified child additions without parent future',async()=>{
    const {data,child}=convertLegacyData(JSON.parse(readFileSync(new URL('./tests/fixtures/overall-core-legacy-append.json',import.meta.url))));
    let calls=0;
    const draft=await build(data,child,async(_s,payload)=>{
        calls++;assert.match(JSON.stringify(payload),/They reached land/);
        assert.doesNotMatch(JSON.stringify(payload),/ship sank/);
        return {outline:'The voyage reached land.'};
    },{entryIds:new Set(['0'])});
    assert(draft);assert.equal(calls,1);
    applyOverallCore(data,child,draft,create);
    assert.equal(materializeOverallCore(data.entries[9],Object.values(data.entries),child)?.content,draft.outline);
});

test('legacy evidence migration survives title edits without changing source bodies or their undo snapshots',()=>{
    const {data,child}=convertLegacyData(JSON.parse(readFileSync(new URL('./tests/fixtures/overall-core-legacy-append.json',import.meta.url))));
    const source=structuredClone(data.entries[0]),restored=simpleDateRestorations(source);
    assert.equal(upgradeOverallCoreEvidence(data),true);
    assert.deepEqual(data.entries[0],source);
    assert.deepEqual(simpleDateRestorations(data.entries[0]),restored);
    assert.equal(upgradeOverallCoreEvidence(data),false);
    data.entries[0].comment='Changed title';
    assert.equal(materializeOverallCore(data.entries[9],Object.values(data.entries),child)?.content,'The voyage began.');
    // A migrated proof also keeps a limited legacy prefix readable after rename.
    const refs=data.entries[9].archiveLoreOverallCore.versions[0].refs;
    assert.equal(coreSource(data.entries[0],refs)?.content,'They sailed.');
    data.entries[0].content='They never sailed.';
    assert.equal(materializeOverallCore(data.entries[9],Object.values(data.entries),child),null);
});

test('legacy evidence that no longer verifies is not silently upgraded or trusted',()=>{
    const {data,child}=convertLegacyData(JSON.parse(readFileSync(new URL('./tests/fixtures/overall-core-legacy-append.json',import.meta.url))));
    data.entries[0].content='A different story.';
    const before=structuredClone(data);
    assert.equal(upgradeOverallCoreEvidence(data),false);
    assert.deepEqual(data,before);
    assert.equal(materializeOverallCore(data.entries[9],Object.values(data.entries),child),null);
});

test('title edits during a draft do not block its save or cause another AI request',async()=>{
    const data={entries:{0:memory(0,'They sailed.',0,0)}};
    const draft=await build(data,context,async()=>({outline:'The voyage began.'}));
    data.entries[0].comment='Renamed during analysis';
    applyOverallCore(data,context,draft,create);
    assert.equal(await build(data,context,()=>assert.fail('No new body to summarize'),{entryIds:new Set(['0'])}),null);
});

test('verified legacy child slices survive title edits and another branch without the forbidden parent events',async()=>{
    const {data,child}=convertLegacyData(JSON.parse(readFileSync(new URL('./tests/fixtures/overall-core-legacy-append.json',import.meta.url))));
    upgradeOverallCoreEvidence(data);
    const draft=await build(data,child,async()=>({outline:'The voyage reached land.'}));
    applyOverallCore(data,child,draft,create);
    data.entries[0].comment='Child journey';
    let rows=Object.values(data.entries);
    assert.equal(materializeOverallCore(data.entries[9],rows,child)?.content,draft.outline);
    assert.equal(coreSource(data.entries[0],draft.refs)?.content,'They sailed.\n\nThey reached land.');
    const copy=trimOverallCoresForBranch(structuredClone(data),{parentChatId:'child',messages:child.messages});
    copy.entries[0].ARCHIVE_LORE_chatId='grandchild';
    const grandchild={...child,key:JSON.stringify(['char.png','grandchild']),chatId:'grandchild'};
    await build(copy,grandchild,async(_s,payload)=>{
        assert.match(JSON.stringify(payload),/They reached land/);
        assert.doesNotMatch(JSON.stringify(payload),/ship sank/);
        return {outline:'The voyage reached land.'};
    });
    // Even extending the transcript later cannot authorize the excluded story.
    grandchild.messages.push({mes:'A new home.',name:'Narrator'});
    await build(copy,grandchild,async(_s,payload)=>{
        assert.doesNotMatch(JSON.stringify(payload),/ship sank/);
        return {outline:'They settled on land.'};
    });
    const early=trimOverallCoresForBranch(structuredClone(data),{parentChatId:'child',messages:child.messages.slice(0,1)});
    await build(early,{...grandchild,messages:child.messages.slice(0,1)},async(_s,payload)=>{
        assert.deepEqual(payload.memories.map(m=>m.text),['They sailed.']);
        return {outline:'The voyage began.'};
    });
    data.entries[0].content=data.entries[0].content.replace('reached land','changed course');
    assert.equal(materializeOverallCore(data.entries[9],Object.values(data.entries),child)?.content,'The voyage began.');
});

test('a branch with no safe parent prefix still collects its own new daily entry',async()=>{
    const data={entries:{0:{...memory(0,'Parent future only.',0,8,'child'),archiveLoreOverallCoreLimit:{length:0}}}};
    const child={...context,key:'child',chatId:'child'};
    const batch={id:'new-child',start:1,end:1};
    data.entries[1]=memory(1,'The child story.',1,1,'child');
    const uid=appendSimpleDateMemory(data,1,'2026-01-01',batch);finishSimpleDateBatch(data,batch);
    assert.equal(uid,'1');
    await build(data,child,async(_s,payload)=>{
        assert.deepEqual(payload.memories.map(m=>m.text),['The child story.']);
        return {outline:'The child story.'};
    });
});

test('evidence migration persists once under the book write lane and retries failed saves',async()=>{
    const {data}=convertLegacyData(JSON.parse(readFileSync(new URL('./tests/fixtures/overall-core-legacy-append.json',import.meta.url))));
    let saved=structuredClone(data),inLane=false,loads=0,saves=0,fail=true;
    const upgrade=createCoreEvidenceUpgrade({
        writeLane:async(name,work)=>{assert.equal(name,'Book');assert.equal(inLane,false);inLane=true;try{return await work();}finally{inLane=false;}},
        loadBook:async()=>{assert(inLane);loads++;return saved;},
        saveBook:async(_name,next)=>{assert(inLane);saves++;if(fail)throw Error('Disk unavailable');saved=structuredClone(next);},
    });
    await assert.rejects(upgrade.ensure('Book'),/Disk unavailable/);
    assert.deepEqual(saved,data);
    fail=false;
    await Promise.all([upgrade.ensure('Book'),upgrade.ensure('Book')]);
    assert.equal(loads,2);assert.equal(saves,2);
    await upgrade.ensure('Book');assert.equal(loads,2);
    upgrade.invalidate('Book');await upgrade.ensure('Book');
    assert.equal(loads,3);assert.equal(saves,2);
    assert.deepEqual(saved.entries[0],data.entries[0]);
    assert.ok(saved.entries[9].archiveLoreOverallCore.versions[0].refs[0].bodyDigest);
});
