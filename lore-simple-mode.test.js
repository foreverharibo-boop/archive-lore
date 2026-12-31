import { applyNativePolicy } from './lore-core.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { simpleMode, simpleSettings, simpleSearchSettings, simpleSideItems, SIMPLE_COLLECTION_PROMPT } from './lore-simple-mode.js';
import { planDateCollection } from './lore-date-collection.js';
import { nextCollectionRange } from './lore-native-progress.js';
import { archiveSideTemplates } from './lore-side-presets.js';

const enabled = () => ({defaultProfile:0,profiles:[{name:'Mine',prompt:'My edited prompt',connection:{api:'current_st'},archiveLoreConnectionProfileId:'personal'}],moduleSettings:{archiveLoreSimple:{enabled:true},maxTokens:777,defaultMemoryCount:5,showMemoryPreviews:true,showConsolidationPreviews:true,autoHideMode:'none',archiveLoreCollectionNoKeywords:false,archiveLoreBookMode:'fixed',archiveLoreBook:'My book'}});
test('simple runtime settings preserve edited profiles and advanced values through an on/off cycle', () => {
    const saved=enabled(), before=structuredClone(saved), effective=simpleSettings(saved);
    assert.equal(effective.profiles[0].prompt,SIMPLE_COLLECTION_PROMPT);
    assert.equal(effective.profiles[0].archiveLoreConnectionProfileId,'personal');
    assert.deepEqual([effective.profiles[0].position,effective.profiles[0].preventRecursion,effective.profiles[0].orderMode,effective.profiles[0].orderValue],[1,true,'manual',100]);
    const m=effective.moduleSettings;
    assert.equal(m.maxTokens,30000);assert.equal(m.tokenWarningThreshold,100000);assert.equal(m.defaultMemoryCount,1);
    assert.equal(m.archiveLoreCollectionNoKeywords,true);assert.equal(m.showMemoryPreviews,false);assert.equal(m.showConsolidationPreviews,false);
    assert.equal(m.autoHideMode,'all');assert.equal(m.unhiddenEntriesCount,5);assert.equal(m.archiveLoreBookMode,'chat');assert.equal(m.autoCreateLorebook,true);
    assert.deepEqual(saved,before);
    saved.moduleSettings.archiveLoreSimple.enabled=false;
    assert.equal(simpleSettings(saved),saved);assert.equal(simpleSettings(saved).profiles[0].prompt,'My edited prompt');
    assert.equal(simpleSettings(saved).moduleSettings.archiveLoreBook,'My book');
});
test('search overlay fixes requested values while preserving private connections and advanced settings', () => {
    const saved={enabled:false,autoEmbed:false,mode:'dialogue',recentCount:8,reviewTokens:900,injectionTokens:50,selectionConcurrency:1,candidateCount:80,recentEventsEnabled:false,recentEventsPercent:90,embeddingKey:'private',searchProfile:'my-search',embeddingProvider:'vertex',embeddingModels:{vertex:'mine'}};
    const before=structuredClone(saved), native=enabled(), effective=simpleSearchSettings(saved,native);
    assert.deepEqual([effective.enabled,effective.autoEmbed,effective.mode,effective.recentCount,effective.reviewTokens,effective.injectionTokens,effective.selectionConcurrency,effective.candidateCount,effective.recentEventsEnabled,effective.recentEventsPercent],[true,true,'questions',2,5000,3000,2,24,true,25]);
    assert.equal(effective.embeddingKey,'private');assert.equal(effective.searchProfile,'my-search');assert.deepEqual(saved,before);
    native.moduleSettings.archiveLoreSimple.enabled=false;assert.equal(simpleSearchSettings(saved,native),saved);
});
test('simple sides use only selected Archive defaults, keep installed identities and never overwrite edits', () => {
    const native=enabled(), templates=Object.values(archiveSideTemplates());
    templates[0].key='renamed-installed';templates[0].prompt='User edit';
    templates.push({key:'custom',prompt:'Custom',enabled:true});const before=structuredClone(templates);
    assert.equal(simpleSideItems(native,templates).length,3);
    for(const {tpl} of simpleSideItems(native,templates)) assert.deepEqual([tpl.settings.lorebook.position,tpl.settings.lorebook.preventRecursion,tpl.settings.lorebook.orderMode,tpl.settings.lorebook.orderValue],[1,true,'manual',100]);
    const first=simpleSideItems(native,templates)[0].tpl;assert.equal(first.settings.lorebook.constVectMode,'green');assert.equal(first.key,'renamed-installed');assert.notEqual(first.prompt,'User edit');
    native.moduleSettings.archiveLoreSimple.sides={preferences:false,commitments:false,feelings:true};
    assert.deepEqual(simpleSideItems(native,templates).map(item=>item.tpl.archiveLoreBuiltin.id),['feelings']);
    native.moduleSettings.archiveLoreSimple.sides.feelings=false;assert.deepEqual(simpleSideItems(native,templates),[]);
    assert.deepEqual(templates,before);
});
test('greeting inherits the first story date only when no date marker or time jump intervenes', () => {
    const plan=texts=>planDateCollection(texts.map(mes=>({mes,send_date:'2039-01-01'})),0,texts.length-1,{mergeUndatedOpening:true});
    assert.deepEqual(plan(['Greeting','Reply','Date: 2025-08-01','Date: 2025-08-02']).map(({start,end,date})=>({start,end,date})),[{start:0,end:2,date:'2025-08-01'},{start:3,end:3,date:'2025-08-02'}]);
    for(const shift of ['다음 날 아침','며칠 후','The following morning','Three days later'])assert.equal(plan(['Greeting',shift+'\nDate: 2025-08-01'])[0].date,null);
    assert.equal(plan(['Date: unknown','Date: 2025-08-01'])[0].date,null);
    assert.equal(plan(['Greeting','No story date'])[0].date,null);
    assert.equal(planDateCollection([{mes:'Greeting'},{mes:'Date: 2025-08-01'}],0,1)[0].date,null,'advanced planner unchanged');
});
const source=fs.readFileSync(new URL('./index.js',import.meta.url),'utf8');
const extract=name=>{const start=source.indexOf(`async function ${name}(`);assert(start>=0);return source.slice(start,source.indexOf('\n}\n',start)+2);};
test('real collect entry point uses the checkpoint and date planner only while simple mode is enabled', async () => {
    const saved=enabled(), dated=[],regular=[];
    let checked=0;
    const scope={recoverCollectionFollowups:async()=>{checked++;return false;},simpleMode,planDateCollection,nextCollectionRange,initializeSettings:()=>saved,isMemoryProcessing:()=>false,getSceneMarkers:()=>({}),chat:[{mes:'Greeting'},{mes:'Date: 2025-08-01'},{mes:'Date: 2025-08-02'}],collectArchiveDates:async arg=>dated.push(arg),runSceneMemoryRange:async(...args)=>regular.push(args),toastr:{info(){}}};
    vm.runInNewContext(extract('collectNextArchiveLore'),scope);
    await scope.collectNextArchiveLore();assert.equal(dated.length,1);assert.equal(dated[0].autoSplit,true);assert.equal(dated[0].ranges.length,2);assert.equal(dated[0].ranges[0].start,0);assert.equal(regular.length,0);
    saved.moduleSettings.archiveLoreSimple.enabled=false;await scope.collectNextArchiveLore();assert.deepEqual(regular,[[0,2]]);
    scope.getSceneMarkers=()=>({highestMemoryProcessed:2});await scope.collectNextArchiveLore();assert.equal(regular.length,1);assert.equal(checked,1);
});
test('real memory settings resolve one previous memory, the Archive prompt and saved AI without mutating the profile', async () => {
    const saved=enabled();saved.moduleSettings.archiveLoreSimple.connectionId='simple-ai';const before=structuredClone(saved);
    const scope={simpleSettings,initializeSettings:()=>saved,clampInt:(n,min,max)=>Math.min(max,Math.max(min,n)),getEffectivePromptAsync:async profile=>profile.prompt,getCurrentApiInfo:()=>({completionSource:'openai'}),getUIModelSettings:()=>({model:'test',temperature:.4}),console:{log(){}}};
    vm.runInNewContext(extract('showAndGetMemorySettings'),scope);
    const result=await scope.showAndGetMemorySettings({},{});
    assert.equal(result.summaryCount,1);assert.equal(result.tokenThreshold,100000);assert.equal(result.profileSettings.effectivePrompt,SIMPLE_COLLECTION_PROMPT);
    assert.equal(result.profileSettings.archiveLoreConnectionProfileId,'simple-ai');assert.equal(result.settings.moduleSettings.showMemoryPreviews,false);assert.deepEqual(saved,before);
});

test('simple mode blocks existing keyword activation and restores either saved preference when disabled', () => {
    for (const keywordActivation of [true, false]) {
        const saved={enabled:true,keywordActivation}, before=structuredClone(saved), native=enabled();
        const effective=simpleSearchSettings(saved,native);
        assert.equal(effective.keywordActivation,false);
        const makeEntries=()=>({entries:[
            {world:'memory',uid:1,constant:false,key:['existing'],content:'An old keyed memory'},
            {world:'memory',uid:2,constant:true,content:'Consolidated memory'},
            {world:'other',uid:3,constant:false,key:['existing'],content:'Unrelated lorebook'},
        ]});
        const entries=makeEntries();
        applyNativePolicy(entries,{...effective,books:['memory'],messages:[]});
        assert.equal(entries.entries[0].disable,true);
        assert.notEqual(entries.entries[1].disable,true);
        assert.notEqual(entries.entries[2].disable,true);
        assert.deepEqual(entries.entries[0].key,['existing']);
        assert.deepEqual(saved,before);
        native.moduleSettings.archiveLoreSimple.enabled=false;
        assert.equal(simpleSearchSettings(saved,native),saved);
        const restored=makeEntries();
        applyNativePolicy(restored,{...simpleSearchSettings(saved,native),books:['memory'],messages:[]});
        assert.equal(restored.entries[0].disable===true,!keywordActivation);
        assert.deepEqual(saved,before);
    }
});

test('simple undo reports errors even when the previous menu status node is detached',async()=>{
 const {runSimpleHomeAction}=await import('./lore-simple-ui.js');
 const calls=[],button={disabled:false},status={textContent:'old'},handle={};
 const toast={info:(message)=>{calls.push(['info',message]);return handle;},error:(message)=>calls.push(['error',message]),clear:h=>calls.push(['clear',h])};
 await runSimpleHomeAction({id:'al-native-undo',action:async()=>{assert(button.disabled);throw Error('Actual undo failure');},button,status,toast});
 assert.deepEqual(calls,[['info','저장된 수집 기록 확인 중…'],['error','Actual undo failure'],['clear',handle]]);
 assert.equal(status.textContent,'Actual undo failure');assert(!button.disabled);
});
