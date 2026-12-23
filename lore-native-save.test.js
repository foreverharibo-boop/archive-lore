import { simpleMode, simpleSettings, simpleSearchSettings, simpleSideItems } from './lore-simple-mode.js';
// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {buildSidePromptHistoryRequest,resolveSidePromptHistory,validateSidePromptHistoryRequest,
    formatSidePromptVersionTitle,SIDE_PROMPT_HISTORY_KEY} from './sidePromptHistory.js';
import {fingerprintRollbackEntry,sideRollbackFingerprintMatches,applySidePromptRestoration} from './memoryRollback.js';
import {buildSidePromptRegenerationSnapshot} from './memoryRegeneration.js';
import {isArchiveLoreDateFormat, ARCHIVE_LORE_TITLE_FORMAT} from './lore-native-title.js';
import {maintainArchiveDisplayOrder} from './lore-display-order.js';
import {collectionOptions,applyCollectionEntryOptions} from './lore-collection-options.js';

const src=fs.readFileSync(new URL('./addlore.js',import.meta.url),'utf8');
function extract(name) {const a=src.search(new RegExp('(?:export )?(?:async )?function '+name+'\\('));return src.slice(a,src.indexOf('\n}',a)+2).replace(/^export /,'');}
function harness() {
    const state={disk:{entries:{}},cache:new Map(),writes:0,notifications:0,progress:0,fail:false};
    const scope={simpleMode, simpleSettings, simpleSearchSettings, simpleSideItems,getContext:()=>({chat:[]}),applySavedMemoryAutoHide:async()=>true,structuredClone,console:{warn(){},error(){}},Date,archiveLoreFork:true,
        collectionOptions,applyCollectionEntryOptions,
        SIDE_PROMPT_HISTORY_KEY,resolveSidePromptHistory,validateSidePromptHistoryRequest,formatSidePromptVersionTitle,fingerprintRollbackEntry,sideRollbackFingerprintMatches,
        getRequestHeaders:()=>({}),worldInfoCache:state.cache,eventSource:{emit:async()=>{}},event_types:{WORLDINFO_UPDATED:'update'},
        fetch:async(_url,options)=>{state.writes++;if(state.fail)return {ok:false,status:500,statusText:'failed'};state.disk=JSON.parse(options.body).data;return {ok:true};},
        saveWorldInfo:async(_name,data)=>{state.disk=structuredClone(data);state.writes++;},
        createWorldInfoEntry:(_name,data)=>{let uid=0;while(Object.hasOwn(data.entries,uid))uid++;return data.entries[uid]={uid};},
        getEntryByTitle:(data,title)=>Object.values(data.entries).find(e=>e.comment===title),
        extension_settings:{ArchiveLore:{moduleSettings:{refreshEditor:false}}},i18n:(_key,fallback)=>fallback,
        maintainArchiveDisplayOrder, isArchiveLoreDateFormat, getNextEntryNumber:data=>Math.max(0,...Object.values(data.entries).map(e=>e.ARCHIVE_LORE_memoryNumber||0))+1,
        generateEntryTitle:()=> 'Story',sanitizeTitle:s=>s,populateLorebookEntry:(e,m,title)=>Object.assign(e,{content:m.content,comment:title,archiveLoreMemory:true}),
        isCharacterAwarenessDisabled:()=>false,updateHighestMemoryProcessed:()=>state.progress++,
        toastr:{success:()=>state.notifications++,error(){}},getAutoHideRanges:()=>({mode:'none'}),reloadEditor:async()=>{},MODULE_NAME:'test'};
    vm.createContext(scope);vm.runInContext(['createLorebookEntryAtEnd','saveSidePromptLorebookChecked','applySidePromptHistory','upsertLorebookEntryByTitle','upsertLorebookEntriesBatch','addMemoryToLorebook'].map(extract).join('\n'),scope);
    return {state,scope};
}

for(const stageOnly of [false,true]) test(`keyword suppression preserves save order despite a stale order override (${stageOnly})`,async()=>{
 const {state,scope}=harness(),data={entries:{9:{uid:9,order:24,key:['existing'],content:'Existing memory'}}};
 const original=structuredClone(data.entries[9]);
 Object.assign(scope.extension_settings.ArchiveLore.moduleSettings,{archiveLoreCollectionOrder100:true,archiveLoreCollectionNoKeywords:true});
 scope.populateLorebookEntry=(entry,m,title)=>Object.assign(entry,{comment:title,content:m.content,key:m.suggestedKeys,keysecondary:['secondary'],order:9000,archiveLoreMemory:true});
 const memory={content:'Complete memory',suggestedKeys:['generated'],titleFormat:ARCHIVE_LORE_TITLE_FORMAT,metadata:{}};
 const result=await scope.addMemoryToLorebook(memory,{valid:true,name:'book',data},{stageOnly,entryMetadata:{order:700,key:['preview keyword']}});
 assert.equal(result.success,true);assert.equal(data.entries[0].order,700);
 assert.equal(data.entries[0].key.length,0);assert.equal(data.entries[0].keysecondary.length,0);
 assert.equal(data.entries[0].content,memory.content);assert.equal(data.entries[0].ARCHIVE_LORE_memoryNumber,1);
 assert.deepEqual(data.entries[9],original);assert.deepEqual(memory.suggestedKeys,['generated']);
 if(!stageOnly){assert.equal(result.keywordCount,0);assert.equal(state.disk.entries[0].order,700);}
 // The old order toggle is ignored; ordinary saves keep their configured order.
 const next=await scope.addMemoryToLorebook(memory,{valid:true,name:'book',data},{stageOnly});
 assert.equal(next.success,true);assert.equal(data.entries[1].order,9000);assert.equal(data.entries[1].key.length,0);
 scope.extension_settings.ArchiveLore.moduleSettings.archiveLoreCollectionNoKeywords=false;
 assert.equal((await scope.addMemoryToLorebook(memory,{valid:true,name:'book',data},{stageOnly})).success,true);
 assert.equal(data.entries[2].key[0],'generated');assert.equal(data.entries[2].order,9000);
});
const template={key:'relationship',name:'Relationship',settings:{}};
test('staging multiple date entries makes no server, cache, progress, hide or notification changes',async()=>{
    const {state,scope}=harness(),data={entries:{}};
    let hides=0;scope.applySavedMemoryAutoHide=async()=>hides++;
    for(const content of ['day one','day two']) {
        const result=await scope.addMemoryToLorebook({content,titleFormat:ARCHIVE_LORE_TITLE_FORMAT,metadata:{}},
            {valid:true,name:'book',data},{stageOnly:true,entryMetadata:{ARCHIVE_LORE_dateCollection:{id:'batch',start:0,end:3}}});
        assert.equal(result.success,true);
    }
    assert.equal(Object.keys(data.entries).length,2);
    assert.equal(state.writes,0);assert.equal(state.cache.size,0);assert.equal(state.progress,0);assert.equal(state.notifications,0);assert.equal(hides,0);
    assert.equal(data.entries[1].ARCHIVE_LORE_dateCollection.id,'batch');
});
const history=(tpl=template)=>buildSidePromptHistoryRequest(tpl,{}, {chatId:'chat',chatRef:{type:'character',avatarUrl:'avatar',fileName:'chat'}},tpl.name,[tpl.name+' (STMB SidePrompt)']);
const factory=({entry,priorEntry})=>({ARCHIVE_LORE_sidePromptRegeneration:buildSidePromptRegenerationSnapshot({templateKey:template.key,priorEntry,writtenEntry:entry,compiledScene:{metadata:{chatId:'chat',sceneStart:0,sceneEnd:1}}})});
test('actual overwrite saves a stable identity, reuses UID after rename, and preserves the story entry',async()=>{
    const {state,scope}=harness();state.disk.entries[0]={uid:0,comment:'Story',content:'Narrative',archiveLoreMemory:true};
    const save=async(tpl,text)=>scope.upsertLorebookEntryByTitle('book',structuredClone(state.disk),tpl.name+' (STMB SidePrompt)',text,{sidePromptHistory:history(tpl),metadataFactory:factory,refreshEditor:false});
    await save(template,'old');const entry=state.disk.entries[1];assert(entry.ARCHIVE_LORE_sidePromptHistory);
    await save({...template,name:'Renamed'},'new');assert.equal(Object.keys(state.disk.entries).length,2);
    assert.equal(state.disk.entries[1].content,'new');assert.equal(state.disk.entries[1].comment,'Renamed (STMB SidePrompt)');
    assert.equal(state.disk.entries[1].ARCHIVE_LORE_sidePromptRegeneration.priorEntryState.content,'old');
    assert.equal(fingerprintRollbackEntry(state.disk.entries[1],{excludeSidePromptSnapshot:true}),state.disk.entries[1].ARCHIVE_LORE_sidePromptRegeneration.writtenFingerprint);
    assert.equal(state.disk.entries[0].content,'Narrative');
});
test('batch side writes preserve narrative and update existing records instead of allocating new ones',async()=>{
    const {state,scope}=harness();state.disk.entries[0]={uid:0,comment:'Story',content:'Narrative',archiveLoreMemory:true};
    for(const content of ['first','second'])await scope.upsertLorebookEntriesBatch('book',structuredClone(state.disk),[{title:template.name+' (STMB SidePrompt)',content,sidePromptHistory:history(),metadataFactory:factory}],{refreshEditor:false});
    assert.equal(Object.keys(state.disk.entries).length,2);assert.equal(state.disk.entries[0].content,'Narrative');assert.equal(state.disk.entries[1].content,'second');
});
test('side lookup never adopts a story memory just because it has the same title',()=>{
    const h=history(),book={entries:{0:{comment:h.legacyTitles[0],archiveLoreMemory:true}}};assert.equal(resolveSidePromptHistory(book,h).latest,null);
});
test('legacy overwrite identity survives a renamed template, but ambiguous matches are rejected',()=>{
    const h=history({...template,name:'Renamed'}),old={comment:'Old (STMB SidePrompt)',ARCHIVE_LORE_sidePromptRegeneration:{templateKey:template.key,chatId:'chat'}};
    assert.equal(resolveSidePromptHistory({entries:{0:old}},h).latest,old);
    assert.throws(()=>resolveSidePromptHistory({entries:{0:old,1:structuredClone(old)}},h));
    assert.equal(resolveSidePromptHistory({entries:{0:old}},{...h,titleSource:'override'}).latest,null);
});
test('rejected memory write does not advance progress or mutate caller/cache; accepted save updates shared group data',async()=>{
    const {state,scope}=harness(),data={entries:{0:{uid:0,content:'previous side'}}};state.fail=true;
    const call=()=>scope.addMemoryToLorebook({content:'Story',metadata:{}},{valid:true,name:'book',data},{refreshEditor:false});
    assert.equal((await call()).success,false);assert.equal(Object.keys(data.entries).length,1);assert.equal(state.cache.size,0);assert.equal(state.progress,0);assert.equal(state.notifications,0);
    state.fail=false;assert.equal((await call()).success,true);assert.equal(data.entries[1].content,'Story');assert.equal(state.progress,1);assert.equal(state.notifications,0, "Archive collection receipt replaces the duplicate save toast");assert(state.disk.entries[1].ARCHIVE_LORE_collectedAt);
});
test('explicit version history still appends and disables the older version',async()=>{
    const {state,scope}=harness();const h={...history(),append:true};
    for(const content of ['first','second'])await scope.upsertLorebookEntryByTitle('book',structuredClone(state.disk),template.name+' (STMB SidePrompt)',content,{sidePromptHistory:h,metadataFactory:factory,refreshEditor:false});
    assert.equal(Object.keys(state.disk.entries).length,2);assert.equal(state.disk.entries[0].disable,true);assert.equal(state.disk.entries[1].disable,false);assert.equal(state.disk.entries[1].ARCHIVE_LORE_sidePromptHistory.sequence,2);
});

for (const batch of [false, true]) test(`imported chat reuses legacy and stamped side UID, preserves facts for generation and undo (${batch ? 'batch' : 'single'})`,async()=>{
    const {state,scope}=harness();
    const tpl={...template,settings:{lorebook:{entryTitleOverride:'Relationship'}}};
    const h=history(tpl),title='Relationship (STMB SidePrompt)';
    const original={uid:1,comment:title,content:'Established earlier facts',ARCHIVE_LORE_sidePromptRegeneration:{templateKey:tpl.key,chatId:'parent-chat'}};
    state.disk.entries={0:{uid:0,comment:'Story',content:'Narrative',archiveLoreMemory:true},1:structuredClone(original)};
    const originalBook=structuredClone(state.disk);
    const save=async(request,content)=>{
        const previous=resolveSidePromptHistory(state.disk,request).latest;
        const options={sidePromptHistory:request,metadataFactory:({entry,priorEntry})=>({ARCHIVE_LORE_sidePromptRegeneration:buildSidePromptRegenerationSnapshot({
            templateKey:tpl.key,priorContent:previous?.content,priorEntry,writtenEntry:entry,
            compiledScene:{metadata:{chatId:request.chatId,sceneStart:2,sceneEnd:3}},
        })})};
        return batch
            ? scope.upsertLorebookEntriesBatch('book',structuredClone(state.disk),[{title,content,...options}],{refreshEditor:false})
            : scope.upsertLorebookEntryByTitle('book',structuredClone(state.disk),title,content,{...options,refreshEditor:false});
    };
    await save(h,'Updated facts');
    assert.equal(Object.keys(state.disk.entries).length,2);
    assert.equal(state.disk.entries[1].ARCHIVE_LORE_sidePromptRegeneration.priorContent,original.content);
    assert.equal(state.disk.entries[1].ARCHIVE_LORE_sidePromptRegeneration.priorEntryExisted,true);
    assert.deepEqual(state.disk.entries[0],originalBook.entries[0]);
    const undoBook=structuredClone(state.disk);
    assert.equal(applySidePromptRestoration(undoBook,{entryKey:'1'}).deleted,false);
    assert.equal(undoBook.entries[1].content,original.content);
    const next={...h,chatId:'imported-again',chatKey:JSON.stringify(['character','avatar','imported-again'])};
    await save(next,'Updated again');
    assert.equal(Object.keys(state.disk.entries).length,2);
    assert.equal(state.disk.entries[1].ARCHIVE_LORE_sidePromptRegeneration.priorContent,'Updated facts');
    assert.equal(state.disk.entries[1].ARCHIVE_LORE_sidePromptHistory.chatId,next.chatId);
    assert.deepEqual(originalBook.entries[1],original);
});

test('new memories append after custom display positions even when SillyTavern reuses a low UID',async()=>{
    const {state,scope}=harness();
    const data={entries:{3:{uid:3,comment:'Earlier memory',displayIndex:2030,content:'Keep me'},4:{uid:4,comment:'Side',displayIndex:4}}};
    const before=structuredClone(data);
    assert.equal((await scope.addMemoryToLorebook({content:'New memory',metadata:{}},{valid:true,name:'book',data},{refreshEditor:false})).success,true);
    assert.equal(state.disk.entries[0].displayIndex,2031);
    assert.deepEqual(data.entries[3],before.entries[3]);
    assert.deepEqual(data.entries[4],before.entries[4]);
});

for(const batch of [false,true])test(`new sides append, overwrites stay put and explicit versions append (${batch?'batch':'single'})`,async()=>{
    const {state,scope}=harness();
    state.disk.entries={5:{uid:5,comment:'Existing',displayIndex:2030,order:100}};
    const save=async(content,h=history())=>{
        const item={title:'Relationship (STMB SidePrompt)',content,sidePromptHistory:h};
        return batch
            ? scope.upsertLorebookEntriesBatch('book',structuredClone(state.disk),[item],{refreshEditor:false})
            : scope.upsertLorebookEntryByTitle('book',structuredClone(state.disk),item.title,item.content,{...item,refreshEditor:false});
    };
    await save('First');assert.equal(state.disk.entries[0].displayIndex,2031);
    await save('Second');assert.equal(state.disk.entries[0].displayIndex,2031);assert.equal(Object.keys(state.disk.entries).length,2);
    await save('Third',{...history(),append:true});assert.equal(state.disk.entries[1].displayIndex,2032);
    assert.equal(state.disk.entries[0].displayIndex,2031);assert.equal(state.disk.entries[5].displayIndex,2030);
});

test('batched summary-style upserts append in saved order and preserve position on update',async()=>{
    const {state,scope}=harness();state.disk.entries={8:{uid:8,displayIndex:500,comment:'Existing'}};
    const items=['[ARC 001]','[ARC 002]'].map((title,index)=>({title,content:'Summary',entryOverrides:{order:index+1,archiveLoreMemory:true}}));
    await scope.upsertLorebookEntriesBatch('book',state.disk,items,{refreshEditor:false});
    assert.equal(state.disk.entries[0].displayIndex,501);assert.equal(state.disk.entries[1].displayIndex,502);
    await scope.upsertLorebookEntriesBatch('book',state.disk,[{...items[0],content:'Updated'}],{refreshEditor:false});
    assert.equal(state.disk.entries[0].displayIndex,501);assert.equal(state.disk.entries[0].order,1);
});

test('title numbering and insertion order settings never overwrite editor position',()=>{
    const scope={simpleMode, simpleSettings, simpleSearchSettings, simpleSideItems,normalizeLorebookEntrySettings:s=>s,computeLorebookEntryOrder:(s,n)=>s.orderMode==='manual'?s.orderValue:n,
        CONTROLLED_WORLD_INFO_DEFAULT_FIELDS:[],getWorldInfoDefaultValue:()=>null};
    vm.createContext(scope);vm.runInContext(extract('applyLorebookEntrySettings'),scope);
    const entry={displayIndex:2031};
    scope.applyLorebookEntrySettings(entry,{constVectMode:'link',position:1,orderMode:'auto'},{orderNumber:24});
    assert.equal(entry.displayIndex,2031);assert.equal(entry.order,24);
    scope.applyLorebookEntrySettings(entry,{constVectMode:'link',position:1,orderMode:'manual',orderValue:900},{orderNumber:25});
    assert.equal(entry.displayIndex,2031);assert.equal(entry.order,900);
    const summaryOverrides={};scope.applyLorebookEntrySettings(summaryOverrides,{}, {orderNumber:1});
    assert.equal(Object.hasOwn(summaryOverrides,'displayIndex'),false);
});

test('two same-date collections create separate memories with persistent internal sequence',async()=>{
 const {scope,state}=harness();
 scope.extension_settings.ArchiveLore.titleFormat=ARCHIVE_LORE_TITLE_FORMAT;
 scope.generateEntryTitle=()=> '2029-10-23';
 const data={entries:{0:{uid:0,comment:'2029-10-22',archiveLoreMemory:true,ARCHIVE_LORE_memoryNumber:24}}};
 for(let index=0;index<2;index++)assert.equal((await scope.addMemoryToLorebook({content:'Memory '+index,metadata:{}},{valid:true,name:'book',data},{refreshEditor:false})).success,true);
 assert.equal(Object.keys(state.disk.entries).length,3);
 assert.equal(state.disk.entries[1].comment,'2029-10-23');
 assert.equal(state.disk.entries[2].comment,'2029-10-23');
 assert.equal(state.disk.entries[1].ARCHIVE_LORE_memoryNumber,25);
 assert.equal(state.disk.entries[2].ARCHIVE_LORE_memoryNumber,26);
});

test('actual collection appends before sides and repeated side overwrites retain UID and valid undo',async()=>{
 const {scope,state}=harness();
 await scope.upsertLorebookEntryByTitle('book',state.disk,'Relationship (STMB SidePrompt)','First side',{sidePromptHistory:history(),metadataFactory:factory,refreshEditor:false});
 const sideUid=Object.values(state.disk.entries)[0].uid;
 const data=structuredClone(state.disk);
 assert.equal((await scope.addMemoryToLorebook({content:'New memory',metadata:{}},{valid:true,name:'book',data},{refreshEditor:false})).success,true);
 assert.equal(data.entries[1].displayIndex,0);
 assert.equal(data.entries[sideUid].displayIndex,1);
 assert.equal(data.entries[sideUid].ARCHIVE_LORE_sidePromptRegeneration.writtenFingerprint,fingerprintRollbackEntry(data.entries[sideUid],{excludeSidePromptSnapshot:true}));
 await scope.upsertLorebookEntryByTitle('book',data,'Relationship (STMB SidePrompt)','Updated side',{sidePromptHistory:history(),metadataFactory:factory,refreshEditor:false});
 assert.equal(Object.keys(state.disk.entries).length,2);
 assert.equal(state.disk.entries[sideUid].content,'Updated side');
 assert.equal(state.disk.entries[sideUid].displayIndex,1);
 assert.equal(applySidePromptRestoration(state.disk,{entryKey:String(sideUid)}).changed,true);
 assert.equal(state.disk.entries[sideUid].content,'First side');
});

for (const batch of [false, true]) test(`append refuses a stale prior record before mutating or writing (${batch ? 'batch' : 'single'})`, async () => {
    const {state, scope} = harness();
    const title = template.name + ' (STMB SidePrompt)';
    await scope.upsertLorebookEntryByTitle('book', structuredClone(state.disk), title, 'Original', {sidePromptHistory:history(), refreshEditor:false});
    const expected = {...history(), expectedPriorContent:'Original'};
    await scope.upsertLorebookEntryByTitle('book', structuredClone(state.disk), title, 'Newer edit', {sidePromptHistory:history(), refreshEditor:false});
    const writes = state.writes;
    const data = structuredClone(state.disk);
    const save = () => batch
        ? scope.upsertLorebookEntriesBatch('book',data,[{title,content:'Original\n\nAddition',sidePromptHistory:expected}],{refreshEditor:false})
        : scope.upsertLorebookEntryByTitle('book',data,title,'Original\n\nAddition',{sidePromptHistory:expected,refreshEditor:false});
    await assert.rejects(save(), /최신 기록을 보존/);
    assert.equal(state.writes,writes);
    assert.equal(state.disk.entries[0].content,'Newer edit');
    assert.equal(data.entries[0].content,'Newer edit');
});


test('tierless compression creates independent entries with identical titles without replacing sources',async()=>{
    const {state,scope}=harness();
    state.disk.entries[1]={uid:1,comment:'New Year',content:'original'};
    const data=structuredClone(state.disk);
    const items=['compressed once','compressed again'].map(content=>({title:'New Year',content,createNew:true,
        entryOverrides:{archiveLoreMemory:true,archiveLoreCompression:true,archiveLoreSourceEntryUids:['1']}}));
    const saved=await scope.upsertLorebookEntriesBatch('book',data,items,{refreshEditor:false});
    assert.equal(saved.length,2);assert.notEqual(saved[0].uid,saved[1].uid);
    assert.equal(data.entries[1].content,'original');
    assert.equal(Object.values(data.entries).filter(e=>e.comment==='New Year').length,3);
});

for(const batch of [false,true])test('simple side entry settings apply to both new and existing records ('+batch+')',async()=>{
 const {scope,state}=harness(),source=fs.readFileSync(new URL('./sidePrompts.js',import.meta.url),'utf8');
 scope.toNumberOr=(value,fallback)=>Number.isFinite(Number(value))?Number(value):fallback;
 for(const name of ['getEffectiveLorebookSettingsForTemplate','resolveLorebookEntryKeywords','makeUpsertParamsFromLorebook']){
  const start=source.indexOf('function '+name+'(');vm.runInContext(source.slice(start,source.indexOf('\n}',start)+2),scope);
 }
 const items=simpleSideItems({moduleSettings:{archiveLoreSimple:{enabled:true}}});
 for(const {tpl} of items)for(const existing of [false,true]){
  state.disk={entries:existing?{0:{uid:0,comment:tpl.name,content:'Original',position:0,order:900,preventRecursion:false,constant:true,vectorized:true}}:{}};
  const params=scope.makeUpsertParamsFromLorebook(scope.getEffectiveLorebookSettingsForTemplate(tpl));
  if(batch)await scope.upsertLorebookEntriesBatch('book',structuredClone(state.disk),[{title:tpl.name,content:'Updated',...params}],{refreshEditor:false});
  else await scope.upsertLorebookEntryByTitle('book',structuredClone(state.disk),tpl.name,'Updated',{...params,refreshEditor:false});
  assert.deepEqual([state.disk.entries[0].position,state.disk.entries[0].order,state.disk.entries[0].preventRecursion],[1,100,true]);
  assert.equal(state.disk.entries[0].constant,false);assert.equal(state.disk.entries[0].vectorized,false);
 }
 const advanced=scope.makeUpsertParamsFromLorebook(scope.getEffectiveLorebookSettingsForTemplate({settings:{lorebook:{position:0,orderMode:'auto'}}}));
 assert.equal(Object.hasOwn(advanced.entryOverrides,'position'),false);
});
