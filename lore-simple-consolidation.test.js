import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {simpleMode, simpleSettings, SIMPLE_CONSOLIDATION_ENTRY_SETTINGS} from './lore-simple-mode.js';

const source=fs.readFileSync(new URL('./index.js',import.meta.url),'utf8');
const arc=fs.readFileSync(new URL('./arcanalysis.js',import.meta.url),'utf8');
const add=fs.readFileSync(new URL('./addlore.js',import.meta.url),'utf8');
function extract(text,name){const start=text.search(new RegExp(`(?:export )?(?:async )?function ${name}\\(`));assert(start>=0,name);return text.slice(start,start+text.slice(start).search(/\n}\r?(?:\n|$)/)+2).replace(/^export /,'');}
const savedSettings=enabled=>({profiles:[],moduleSettings:{archiveLoreSimple:{enabled},showConsolidationPreviews:false,summaryEntrySettings:{position:0,preventRecursion:false,orderMode:'manual',orderValue:900,constVectMode:'green'}}});
const values=entry=>[entry.position,entry.preventRecursion,entry.orderMode,entry.orderValue];

test('simple consolidation overrides are temporary and preserve other entry preferences',()=>{
    const saved=savedSettings(true),before=structuredClone(saved),effective=simpleSettings(saved);
    assert.deepEqual(values(effective.moduleSettings.summaryEntrySettings),[1,true,'manual',100]);
    assert.equal(effective.moduleSettings.summaryEntrySettings.constVectMode,'blue');
    assert.deepEqual(saved,before);
    saved.moduleSettings.archiveLoreSimple.enabled=false;
    assert.deepEqual(values(simpleSettings(saved).moduleSettings.summaryEntrySettings),[0,false,'manual',900]);
});

for(const enabled of [false,true])test(`real consolidation form fixes simple values without saving over advanced preferences (${enabled})`,()=>{
    const saved=savedSettings(enabled),before=structuredClone(saved);let writes=0;
    const scope={simpleMode,SIMPLE_CONSOLIDATION_ENTRY_SETTINGS,settings:simpleSettings(saved),summaryEntrySettings:simpleSettings(saved).moduleSettings.summaryEntrySettings,
        dlg:{querySelector:selector=>selector.includes('order-mode')?{value:'manual'}:selector.includes('const-vect')?{value:'green'}:{value:'9',checked:false}},
        readIntInput:(control,fallback)=>control?Number(control.value):fallback,normalizeLorebookEntrySettings:x=>x,
        initializeSettings:()=>saved,saveSettingsDebounced:()=>writes++};
    const start=source.indexOf('    const readSummaryEntrySettings = () =>');
    const end=source.indexOf('    const updateCompressionSelection',start);
    const persistStart=source.indexOf('    const persistSummaryConsolidationPopupSettings =');
    const persistEnd=source.indexOf('    const summaryPopupOptions',persistStart);
    vm.runInNewContext(source.slice(start,end)+source.slice(persistStart,persistEnd)+'\nglobalThis.read=readSummaryEntrySettings;globalThis.persist=persistSummaryConsolidationPopupSettings;',scope);
    assert.deepEqual(values(scope.read()),enabled?[1,true,'manual',100]:[9,false,'manual',9]);
    assert.equal(scope.read().constVectMode,enabled?'blue':'green');
    scope.persist(scope.dlg);
    if(enabled){assert.deepEqual(saved,before);assert.equal(writes,0);}
    else{assert.deepEqual(values(saved.moduleSettings.summaryEntrySettings),[9,false,'manual',9]);assert.equal(writes,1);}
    const chosenStart=source.indexOf('    const chosenSummaryEntrySettings = readSummaryEntrySettings();');
    const chosenEnd=source.indexOf('    const selectedCanonicalNumbers',chosenStart);
    assert(source.slice(chosenStart,chosenEnd).includes('persistSummaryConsolidationPopupSettings(dlg)'));
    assert(!source.slice(chosenStart,chosenEnd).includes('extension_settings.'),'submit must use the same guarded persistence path');
});

for(const explicit of [false,true])test(`real consolidation writer stores the simple settings (${explicit?'captured settings':'runtime fallback'})`,async()=>{
    const saved=savedSettings(true),before=structuredClone(saved),book={entries:{1:{uid:1,content:'Original'}}};
    const snapshot=structuredClone(simpleSettings(saved).moduleSettings.summaryEntrySettings);
    // A resumed job keeps its captured settings even after simple mode is turned off.
    if(explicit)saved.moduleSettings.archiveLoreSimple.enabled=false;
    const scope={simpleSettings,structuredClone,extension_settings:{STMemoryBooks:saved},console:{info(){}},
        normalizeLorebookEntrySettings:x=>x,computeLorebookEntryOrder:(s,n)=>s.orderMode==='manual'?s.orderValue:n,
        CONTROLLED_WORLD_INFO_DEFAULT_FIELDS:[],getWorldInfoDefaultValue:()=>null,
        getCompressionTitle:()=>'Combined',collectNarratorSourceMetadata:()=>({}),collectSummarySourceCharacterFilter:()=>null,
        createStmbInFlightTask:()=>({epoch:1,finish(){}}),throwIfStmbStopped(){},reloadEditor:async()=>{},
        upsertLorebookEntriesBatch:async(_name,data,items)=>items.map(item=>{
            const entry={uid:2,comment:item.title,content:item.content,...item.entryOverrides};data.entries[2]=entry;return entry;
        })};
    vm.createContext(scope);vm.runInContext(extract(add,'applyLorebookEntrySettings')+'\n'+extract(arc,'commitSummaryEntries'),scope);
    await scope.commitSummaryEntries({lorebookName:'book',lorebookData:book,manualCompression:true,summaryCandidates:[{title:'Combined',summary:'Facts',keywords:[],memberIds:['1']}],skipKeywordGeneration:true,
        ...(explicit?{summaryEntrySettings:snapshot}:{})});
    assert.deepEqual([book.entries[2].position,book.entries[2].preventRecursion,book.entries[2].order],[1,true,100]);
    assert.equal(book.entries[2].constant,true);assert.equal(book.entries[2].vectorized,false);
    assert.deepEqual(saved.moduleSettings.summaryEntrySettings,before.moduleSettings.summaryEntrySettings);
    assert.equal(book.entries[1].content,'Original');
});

test('queued consolidation passes the captured simple entry settings to the writer',async()=>{
    const captured=[],settings=savedSettings(true);
    const entrySettings=structuredClone(simpleSettings(settings).moduleSettings.summaryEntrySettings);
    const scope={simpleSettings,translate:x=>x,initializeSettings:()=>savedSettings(false),
        runSummaryAnalysisSequential:async()=>({summaryCandidates:[{title:'Combined',summary:'Facts',memberIds:['1']}]}),
        withStmbWriteLane:async(_lane,run)=>run(),loadWorldInfo:async()=>({entries:{1:{uid:1}}}),
        verifyConsolidationSourceFingerprints(){},collectSummaryMemberIds:()=>['1'],
        commitSummaryEntries:async options=>{captured.push(options);return {results:[{summaryEntryId:2}]}},
        runPostConsolidationCommitFlow:async()=>{}};
    vm.runInNewContext(extract(source,'executeQueuedConsolidationJob'),scope);
    const job={id:'job',payload:{lorebookName:'book',selectedEntries:[{uid:1}],summaryEntrySettings:entrySettings}};
    await scope.executeQueuedConsolidationJob(job,{job,setState(){},throwIfCancelled(){},setResult(){}});
    assert.equal(captured.length,1);assert.deepEqual(values(captured[0].summaryEntrySettings),[1,true,'manual',100]);
    assert.equal(captured[0].summaryEntrySettings.constVectMode,'blue');
});
