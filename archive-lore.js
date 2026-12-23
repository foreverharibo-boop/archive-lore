import { simpleSearchSettings, simpleSettings } from './lore-simple-mode.js';
import { createBookStateManager } from './lore-book-state.js';
import { createLegacyStateReader } from './lore-state-legacy.js';
import { applyOverallCore, draftOverallCore, materializeOverallCore, overallCoreEntry, overallCoreAutomatic, OVERALL_CORE_PROMPT, resolveOverallCorePrompt } from './lore-overall-core.js';
import { createCoreEvidenceUpgrade } from './lore-overall-core-evidence.js';
import { createStateSaveStore } from './lore-state-save-store.js';
import { createStateDraftSelection } from './lore-state-ui.js';
import { STATE_TYPES } from './lore-state-index.js';
import { archiveToast as toastr } from './lore-scoped-toast.js';
import { recallMentionMessages } from './lore-mention-context.js';
import { createSearchPolicyStore } from './lore-search-policy-store.js';
import { availableNarrativeNotes } from './lore-search-policy.js';
// Archive Lore modifications Copyright (C) 2026 foreverharibo-boop
// Forked from Memory Books, Copyright (C) 2024–2026 Aiko Hanasaki.
// SPDX-License-Identifier: AGPL-3.0-only
import { createSimulationCapture, simulationSearchContext, readActiveSimulation } from './lore-simulation.js';
import { entrySearchAllowed } from './lore-side-search.js';
import { normalizeBookNames, resolveSearchBooks } from './lore-book-sources.js';
import { loreIcon } from './lore-icons.js';
import { getContext, extension_settings } from '../../../extensions.js';
import { getRequestHeaders, eventSource, event_types, saveSettingsDebounced, extension_prompt_types } from '../../../../script.js';
import { world_names, worldInfoCache, updateWorldInfoList, createWorldInfoEntry, METADATA_KEY } from '../../../world-info.js';
import { executeSlashCommands } from '../../../slash-commands.js';
import { consolidationView } from './lore-maintenance.js';
import { SlashCommandParser } from '../../../slash-commands/SlashCommandParser.js';
import { SlashCommand } from '../../../slash-commands/SlashCommand.js';
import { SlashCommandArgument, ARGUMENT_TYPE } from '../../../slash-commands/SlashCommandArgument.js';
import { generateLorebookName } from './autocreate.js';
import { NS, normalizeSettings, applyNativePolicy, materializeEntry, isCore, entryAvailable, SIDE_PROMPT, sideSnapshot, sourceRange } from './lore-core.js';
import { dateDay, relationshipPhase, relationshipLabel, formatRelationship } from './lore-relationship.js';
import { ask, embed, createVectorStore, makeId, resolveConnection, connectionInfo, completionText } from './lore-api.js';
import { testSearchConnection } from './lore-connection-test.js';
import { errorInfo, observer, redact } from './lore-telemetry.js';
import { createLoreController } from './lore-controller.js';
import { formatDiagnosticPreview } from './lore-diagnostic-preview.js';
import { createDiagnostics, createDiagnosticStore } from './lore-diagnostics.js';
import { linkedTranslation } from './lore-translations.js';
import { createInjectionRecorder } from './lore-injection-view.js';
import { proxies } from '../../../openai.js';
import { createServerClient,createServerController,profileTemplate,serverChatSnapshot } from './lore-server.js';
import { sharedVectorStore } from './lore-shared-embeddings.js';
import { fileVectorStore } from './lore-file-vectors.js';
import { sha256 } from '../../../../lib.js';
import { matchesRange } from './lore-core.js';
import { createLoreUI } from './lore-ui.js';
import { syncServerBooks } from './lore-automation.js';
import { createBackgroundRecall } from './lore-background.js';
import { prepareNativeInjection, installNativeInjection, activateNativeInjection } from './lore-native-injection.js';
import { translate } from '../../../i18n.js';

// Native reader support: installers must not patch this source for Weave Kit.
export const WEAVE_KIT_ARCHIVE_PROTOCOL = 2;
const PROMPT = 'archive-lore-recalled', CORE_PROMPT = 'archive-lore-core', GUIDANCE_PROMPT = 'archive-lore-guidance';
const STATE_PROMPT_SLOT = 'archive-lore-state-index';
let ui, recalled = new Set(), activeBooks = [], writing = false, generationInFlight=false;
let nativeInjection=null;
const simulationCapture=createSimulationCapture();
// Use the native manager's cache (including edits/imports), not a second module instance.
await globalThis.archiveLoreMemoryBooks?.sideTemplates?.();
const settings = () => {
    const {characterSearchPolicies,...general}=extension_settings[NS] || {};
    return simpleSearchSettings({...general,...searchPolicy.effective(),excludedSidePromptKeys:globalThis.archiveLoreMemoryBooks?.sideSearchExclusions?.() || []}, extension_settings.STMemoryBooks);
};
function saveSettings(patch = {}) {
    if(Object.hasOwn(patch,'serverEnabled') && controller.state().busy)throw Error('진행 중인 작업이 끝난 뒤 실행 위치를 바꿔 줘.');
    if(Object.hasOwn(patch,'selectionFocus') || Object.hasOwn(patch,'mode') || Object.hasOwn(patch,'generousRecall') || Object.hasOwn(patch,'recentEventsEnabled') || Object.hasOwn(patch,'recentEventsPercent'))controller.clearRecall();
    extension_settings[NS] = normalizeSettings({ ...extension_settings[NS], ...patch });
    extension_settings[NS].cacheNamespace ||= makeId();
    saveSettingsDebounced(); clearPrompts();controller.invalidateEmbeddingCounts();
}
function chatContext() {
    const c = getContext(), char = c.characters?.[c.characterId];
    const id = c.getCurrentChatId?.() || c.chatId;
    const branch=c.chatMetadata?.STMemoryBooks?.branchLorebookCopies;
    return { key: id && (c.groupId || char?.avatar) ? JSON.stringify([c.groupId || char.avatar, id]) : '',
        name: c.groupId ? c.name2 || '그룹 대화' : `${c.name2 || ''} × ${c.name1 || ''}`, messages: c.chat || [],
        ...(branch?.status==='completed' && branch.branchChatId===id?{branchCopies:Object.fromEntries((branch.mappings || []).map(m=>[m.copyName,branch.parentChatId]))}:{}) };
}
function chatSettings() { return getContext().chatMetadata?.[NS] || {}; }
function stateProfile(){
    const native=extension_settings.STMemoryBooks;
    return native?.moduleSettings?.archiveLoreSimple?.enabled
        ? native.moduleSettings.archiveLoreSimple.connectionId
        : native?.profiles?.[native.defaultProfile]?.archiveLoreConnectionProfileId || settings().profile;
}
function snapshotStateAsk(){
    const c=getContext(),connectionManager=structuredClone(c.extensionSettings?.connectionManager || {});
    const profile=stateProfile() || connectionManager.selectedProfile;
    const frozen={...c,extensionSettings:{...c.extensionSettings,connectionManager}};
    return (system,data,signal,maxTokens)=>ask(frozen,profile,system,data,signal,maxTokens);
}
const coreJobs=new Set();
const coreEvidence=createCoreEvidenceUpgrade({loadBook,saveBook,
    writeLane:(name,work)=>globalThis.archiveLoreMemoryBooks?.writeLane(name,work) || work()});
const upgradeOverallCoreBooks=()=>Promise.all(storedSearchBooks().map(name=>coreEvidence.ensure(name)));
const overallCorePrompt=()=>resolveOverallCorePrompt(extension_settings.STMemoryBooks?.moduleSettings?.archiveLoreOverallCorePrompt);
const automaticOverallCore=()=>overallCoreAutomatic(chatSettings(),extension_settings.STMemoryBooks?.moduleSettings?.archiveLoreSimple?.enabled===true);
function overallCoreContext(book=target()){
    const c=getContext();
    return {...chatContext(),chatId:c.getCurrentChatId?.() || c.chatId,book};
}
async function readOverallCore(){
    const context=overallCoreContext(),book=target();
    if(!context.key || !book)return '';
    await coreEvidence.ensure(book);
    const entries=Object.values((await loadBook(book)).entries);
    if(context.key!==chatContext().key)throw Error('현재 채팅에서 전체 코어를 다시 열어 주세요.');
    const entry=overallCoreEntry(entries,context);
    return entry?materializeOverallCore(entry,entries,context)?.content || '':'';
}
async function updateOverallCore(book=target(),ids){
    const origin=overallCoreContext(book);
    if(!origin.key || !book)throw Error('전체 코어를 저장할 채팅과 로어북을 먼저 연결해 주세요.');
    if(coreJobs.has(book))throw Error('이 로어북의 전체 코어를 갱신 중이에요.');
    const task=globalThis.archiveLoreMemoryBooks.coreTask();
    const simple=extension_settings.STMemoryBooks?.moduleSettings?.archiveLoreSimple?.enabled===true;
    coreJobs.add(book);
    try{
        const request=snapshotStateAsk();
        const prompt=overallCorePrompt();
        const threshold=simpleSettings(extension_settings.STMemoryBooks)?.moduleSettings?.tokenWarningThreshold;
        await coreEvidence.ensure(book);
        task.throwIfStopped();
        const entries=Object.values((await loadBook(book)).entries);
        const draft=await draftOverallCore({entries,context:origin,request,threshold,entryIds:ids,prompt,signal:task.signal});
        task.throwIfStopped();
        if(!draft)return false;
        if(!ids){
            const root=document.createElement('section'),title=document.createElement('h3'),text=document.createElement('p');
            title.textContent='전체 코어 초안';
            text.textContent=draft.outline;
            text.style.cssText='text-align:left;white-space:pre-wrap;overflow-wrap:anywhere';
            const source=document.createElement('p');source.textContent=origin.chatId;
            root.append(title,source,text);
            if(!await globalThis.archiveLoreMemoryBooks?.reviewStateDraft(root,'전체 코어 적용'))return false;
        }
        await globalThis.archiveLoreMemoryBooks.writeLane(book,async()=>{
            const data=await loadBook(book);
            task.throwIfStopped();
            applyOverallCore(data,origin,draft,current=>createWorldInfoEntry('',current),{simple});
            await saveBook(book,data);
        });
        if(chatContext().key===origin.key){controller.clearRecall();backgroundRecall.cancel();}
        return true;
    }finally{task.finish();coreJobs.delete(book);}
}
globalThis.archiveLoreOverallCore={
    read:readOverallCore,update:updateOverallCore,automatic:automaticOverallCore,
    setAutomatic:async enabled=>{
        if(generationInFlight || writing || controller.state().busy)throw Error('진행 중인 작업이 끝난 뒤 전체 코어 설정을 바꿔 주세요.');
        const c=getContext(),previous=c.chatMetadata[NS];
        const next={...previous,overallCoreAuto:enabled};
        c.chatMetadata[NS]=next;
        try{await c.saveMetadata();}
        catch(error){
            if(c.chatMetadata[NS]===next){
                if(previous===undefined)delete c.chatMetadata[NS];
                else c.chatMetadata[NS]=previous;
            }
            throw error;
        }
    },
    prompt:overallCorePrompt,defaultPrompt:OVERALL_CORE_PROMPT,
    savePrompt:value=>{
        const settings=extension_settings.STMemoryBooks;
        settings.moduleSettings ||= {};
        settings.moduleSettings.archiveLoreOverallCorePrompt=value.trim();
        saveSettingsDebounced();
    },
};
const stateIndex=createBookStateManager({
    legacyStates:createLegacyStateReader({headers:getRequestHeaders,pendingStore:createStateSaveStore({headers:getRequestHeaders,hash:sha256})}),
    target,
    writeLane:(name,work)=>globalThis.archiveLoreMemoryBooks?.writeLane(name,work) || work(),
    saveBook,
    onSaveError:error,
    context:()=>{
        const c=getContext();
        return {...chatContext(),chatId:c.getCurrentChatId?.() || c.chatId,metadata:c.chatMetadata,save:()=>c.saveMetadata()};
    },
    books:()=>baseBooks(),loadBook,bookExists:name=>world_names.includes(name),
    tokenThreshold:()=>simpleSettings(extension_settings.STMemoryBooks)?.moduleSettings?.tokenWarningThreshold,
    canBuild:()=>!globalThis.archiveLoreMemoryBooks?.busy?.() && !controller.state().busy && !generationInFlight && !writing,
    ask:(system,data,signal,maxTokens=5500)=>ask(getContext(),stateProfile(),system,data,signal,maxTokens),
    snapshotAsk:snapshotStateAsk,
    changed:()=>{controller.clearRecall();backgroundRecall.cancel();},
});
globalThis.archiveLoreStateIndex=stateIndex;
stateIndex.subscribeReady(draft=>void (async()=>{
    if(!draft.states.length){toastr.info('추가할 상태가 없어요.','Archive Lore');return;}
    const chatLabel=draft.chatId && draft.chatId!==draft.name ? `${draft.name} · ${draft.chatId}` : draft.name;
    const {content,checked}=createStateDraftSelection(draft.states,chatLabel,draft.task.personOnly);
    while(await globalThis.archiveLoreMemoryBooks?.reviewStateDraft(content)){
        const ids=checked();
        if(!ids.length)return;
        try{
            await stateIndex.selectBackground(draft,ids);
            toastr.success('선택한 상태를 원래 채팅에 저장했어요.','Archive Lore');
            return;
        }catch(saveError){error(saveError);}
    }
})().catch(error).finally(()=>stateIndex.finishReview(draft.task)));
async function lookupStates() {
    const started=Date.now();
    try {
        await upgradeOverallCoreBooks();
        const view=await stateIndex.lookup();
        if(!view.doc.enabled)return null;
        return {states:view.states,books:view.books,lookupMs:Date.now()-started,error:view.doc.error,types:STATE_TYPES};
    } catch(error) {
        return {states:[],books:new Map(),lookupMs:Date.now()-started,error:error.message};
    }
}
const searchPolicy=createSearchPolicyStore({
    context:()=>{const c=getContext();return {key:chatContext().key,avatar:c.characters?.[c.characterId]?.avatar,groupId:c.groupId,
        characterName:c.name2,chatName:c.getCurrentChatId?.() || c.chatId};},
    settings:()=>extension_settings[NS] || {},metadata:chatSettings,
    busy:()=>controller.state().busy || generationInFlight || writing,
    saveMetadata:async policy=>{
        const c=getContext(),previous=c.chatMetadata[NS],next={...chatSettings(),searchPolicy:policy};
        c.chatMetadata[NS]=next;
        try{await c.saveMetadata();}catch(error){if(c.chatMetadata[NS]===next){if(previous===undefined)delete c.chatMetadata[NS];else c.chatMetadata[NS]=previous;}throw error;}
    },
    saveCharacter:(key,policy)=>saveSettings({characterSearchPolicies:{...extension_settings[NS]?.characterSearchPolicies,[key]:policy}}),
    invalidate:()=>{controller.clearRecall();backgroundRecall.cancel();clearPrompts();notifySearchViews();},
});
const searchPolicyApi={...searchPolicy,preview:async snapshot=>{
    if(snapshot.key!==chatContext().key)throw Error('채팅방이 바뀌었어. 설정창을 다시 열어 줘.');
    const entries=[];
    for(const book of books()){
        const data=await loadBook(book);
        if(snapshot.key!==chatContext().key)throw Error('채팅방이 바뀌어서 미리보기를 중단했어.');
        for(const raw of consolidationView(Object.values(data.entries || {}),chatContext().messages)){
            const entry=materializeEntry(raw,chatContext().messages);
            if(entryAvailable(entry,chatContext().messages))entries.push({label:`${book} · ${entry.comment || entry.uid}`,content:entry.content});
        }
    }
    return entries;
}};

function primaryBook() {
    const c = getContext();
    return (globalThis.archiveLoreFork ? c.chatMetadata?.[METADATA_KEY] : '') || c.characters?.[c.characterId]?.data?.extensions?.world || c.chatMetadata?.[METADATA_KEY] || '';
}
function target() { const route=globalThis.archiveLoreMemoryBooks?.route?.(); if(route)return route.name; const s=chatSettings(); return Object.hasOwn(s,'target') ? s.target : primaryBook(); }
function baseBooks() {
    const route=globalThis.archiveLoreMemoryBooks?.route?.();
    if(route)return [...(globalThis.archiveLoreMemoryBooks.books() || [])].filter(n=>world_names.includes(n));
    let selected = chatSettings().books;
    if (globalThis.archiveLoreFork && (chatSettings().nativeFormat || !chatSettings().target)) {
        const nativeBooks = [...(globalThis.archiveLoreMemoryBooks?.books() || [])];
        // Once using native books, follow the current Memory Books binding.
        // The migration's old snapshot must not keep a replaced book in search.
        if (nativeBooks.length) selected = nativeBooks;
    }
    if(globalThis.archiveLoreFork && !selected?.length)selected=[target()].filter(Boolean);
    return [...new Set(Array.isArray(selected) ? selected : [target()].filter(Boolean))].filter(n => world_names.includes(n));
}
function additionalBooks() { return normalizeBookNames(chatSettings().additionalBooks); }
function storedSearchBooks() { return resolveSearchBooks(baseBooks(), additionalBooks(), world_names); }
function kitSource() { return globalThis.weaveKitArchiveSource?.(2); }
function books() { const names=storedSearchBooks(),kit=kitSource(); return kit?[...names,kit.name]:names; }
async function saveAdditionalBooks(names, expectedKey) {
    const c=getContext(),key=chatContext().key;
    if(!key || key!==expectedKey)throw Error('채팅이 변경되었습니다. 로어북 연결 설정을 다시 열어 주세요.');
    if(controller.state().busy || generationInFlight || writing || globalThis.archiveLoreMemoryBooks?.busy?.())throw Error('작업이 끝난 뒤 연결을 변경해 주세요.');
    const selected=normalizeBookNames(names);
    if(selected.some(name=>!world_names.includes(name)))throw Error('선택한 로어북을 찾을 수 없습니다. 다시 선택해 주세요.');
    if(resolveSearchBooks(baseBooks(),selected,world_names).length>100)throw Error(translate('검색할 로어북은 기본 연결을 포함하여 최대 100개입니다.','ArchiveLore_SearchBookLimit'));
    const previous=c.chatMetadata[NS],next={...previous,additionalBooks:selected};
    c.chatMetadata[NS]=next;
    try { await c.saveMetadata(); }
    catch(error) { if(c.chatMetadata[NS]===next){if(previous===undefined)delete c.chatMetadata[NS];else c.chatMetadata[NS]=previous;}throw error; }
    if(chatContext().key!==key)throw Error('원래 채팅에 저장했습니다. 현재 채팅의 연결 설정을 다시 열어 주세요.');
    clearPrompts();controller.clearRecall();controller.invalidateEmbeddingCounts();notifySearchViews();
}
async function saveChatSettings(patch) {
    const c = getContext(); if (!chatContext().key) throw new Error('채팅방에서 설정해 줘.');
    if (controller.state().busy) throw new Error('작업이 끝난 뒤 설정을 바꿔 줘.');
    c.chatMetadata[NS] = { ...chatSettings(), ...patch }; await c.saveMetadata(); clearPrompts();controller.invalidateEmbeddingCounts();
}
async function loadBook(name) {
    if(name?.startsWith('weave-kit/') && name.endsWith('/archive')){
        const kit=kitSource();return name===kit?.name?structuredClone(kit.data):{entries:{}};
    }
    const response = await fetch('/api/worldinfo/get', { method:'POST', headers:getRequestHeaders(), body:JSON.stringify({name}), cache:'no-cache' });
    if (!response.ok) throw Object.assign(new Error(`로어북을 읽을 수 없어 (${response.status}): ${name}`),{status:response.status});
    const data = await response.json(); if (!data?.entries || typeof data.entries !== 'object') throw new Error('로어북 형식을 확인해 줘.');
    return data;
}
async function saveBook(name, data) {
    if(name?.startsWith('weave-kit/') && name.endsWith('/archive'))throw Error('이 항목은 Weave Kit 슬롯에서 편집하세요.');
    const response = await fetch('/api/worldinfo/edit', { method:'POST', headers:getRequestHeaders(), body:JSON.stringify({name,data}) });
    if (!response.ok) throw new Error(`로어북 저장 실패 (${response.status}). 수집 위치는 이동하지 않았어.`);
    worldInfoCache.set(name, structuredClone(data));
    await eventSource.emit(event_types.WORLDINFO_UPDATED, name, data);
}
async function ensureBook() {
    const c = getContext(), key = chatContext().key;
    if (!key) throw new Error('채팅방을 먼저 열어 줘.');
    let name = target();
    if (name && !world_names.includes(name)) throw new Error('저장할 로어북이 없어졌어. 다른 책을 선택해 줘.');
    if (!name) {
        name = generateLorebookName('Archive Lore - {{char}} - {{chat}}');
        await saveBook(name,{entries:{},[NS]:{receipts:[]}});
        await updateWorldInfoList();
        if (chatContext().key !== key) throw new Error('채팅방이 바뀌었어. 생성한 로어북은 목록에서 선택할 수 있어.');
        if (c.groupId) c.chatMetadata[METADATA_KEY] = name;
        else {
            const character = c.characters?.[c.characterId];
            if (!character) throw new Error('캐릭터 정보를 찾을 수 없어.');
            const response = await fetch('/api/characters/merge-attributes', {method:'POST',headers:getRequestHeaders(),
                body:JSON.stringify({avatar:character.avatar,data:{extensions:{world:name}}})});
            if (!response.ok) throw new Error('로어북은 만들었지만 캐릭터 연결에 실패했어. 목록에서 책을 선택해 줘.');
            character.data ||= {}; character.data.extensions ||= {}; character.data.extensions.world=name;
            if(character.json_data){const json=JSON.parse(character.json_data);json.data ||= {};json.data.extensions ||= {};json.data.extensions.world=name;character.json_data=JSON.stringify(json);}
            if (chatContext().key === key) {
                document.querySelector('#character_world') && (document.querySelector('#character_world').value=name);
                if(document.querySelector('#character_json_data') && character.json_data) document.querySelector('#character_json_data').value=character.json_data;
            }
        }
    }
    if (chatContext().key !== key) throw new Error('채팅방이 바뀌어서 작업을 멈췄어.');
    c.chatMetadata[NS] = { ...chatSettings(), target:name, books:[...new Set([...storedSearchBooks(),name])] };
    await c.saveMetadata(); return name;
}
function clearPrompts() {
    getContext().setExtensionPrompt(STATE_PROMPT_SLOT,'',extension_prompt_types.IN_CHAT,1,false);
    getContext().setExtensionPrompt(PROMPT,'',extension_prompt_types.IN_CHAT,1,false);
    getContext().setExtensionPrompt(CORE_PROMPT,'',extension_prompt_types.IN_CHAT,1,false);
    getContext().setExtensionPrompt(GUIDANCE_PROMPT,'',extension_prompt_types.IN_CHAT,1,false);
    recalled=new Set(); activeBooks=[];nativeInjection=null;
}
function error(error) {
    if(error?.name === 'AbortError') return;
    toastr.error(error?.message || '작업을 완료하지 못했어.','Archive Lore');
}
const diagnosticStore=createDiagnosticStore();
const diagnostics = createDiagnostics({
    detailed:()=>settings()?.diagnosticsDetailed===true,
    secrets:()=>[settings()?.embeddingKey,...Object.values(settings()?.embeddingKeys || {}),...proxies.map(p=>p.password)],
    warning:message=>toastr.warning(message,'Archive Lore'),
});
let pendingGeneration = null, generationEpoch = 0, generationStopped = false;
const serverCall=createServerClient({headers:getRequestHeaders});
const vectorStore=sharedVectorStore({local:createVectorStore(),call:serverCall,
    files:fileVectorStore({headers:getRequestHeaders,hash:sha256}),
    required:()=>!!(settings()?.serverEnabled||settings()?.sharedEmbeddingStorage),
    onShared:()=>{if(!settings()?.sharedEmbeddingStorage)saveSettings({sharedEmbeddingStorage:true});},
});
const searchViewListeners=new Set();
function notifySearchViews(){for(const listener of searchViewListeners){try{listener();}catch(e){console.warn('[Archive Lore] View refresh failed',e);}}}
const localController = createLoreController({
    lookupStates,
    diagnostics,profileInfo:()=>{const profiles=getContext().extensionSettings?.connectionManager?.profiles || [];return profiles.filter(p=>[settings().profile,settings().searchProfile,getContext().extensionSettings?.connectionManager?.selectedProfile].includes(p.id)).map(p=>({id:p.id,name:p.name,model:p.model}));},
    settings, context:chatContext, books, target, initialStart:()=>chatSettings().initialStart || 0,
    ensureBook, loadBook:async name=>{
        if(!(name?.startsWith('weave-kit/') && name.endsWith('/archive')))await coreEvidence.ensure(name);
        return loadBook(name);
    }, saveBook,
    generating:()=>generationInFlight || writing,
    hideRange:async(range,key)=>{
        if(chatContext().key!==key)throw Error('채팅방이 바뀌어서 숨기기를 멈췄어.');
        if(!Number.isInteger(range.start)||!Number.isInteger(range.end)||range.start<0||range.end<range.start||range.end>=chatContext().messages.length)throw Error('숨길 메시지 범위를 확인해 줘.');
        await executeSlashCommands(`/hide ${range.start}-${range.end}`);
        if(chatContext().key!==key)throw Error('채팅방이 바뀌어서 숨기기를 멈췄어.');
        if(chatContext().messages.slice(range.start,range.end+1).some(m=>!m.is_system))throw Error('기억은 저장했지만 자동 숨기기에 실패했어. 수집 버튼으로 재시도해 줘.');
    },
    newEntry:data=>{const entry=createWorldInfoEntry('',data);if(!entry)throw new Error('새 기억 항목을 만들 수 없어.');entry.position=1;return entry;},
    store:vectorStore, embed:(config,text,query,signal,observe)=>config.serverEnabled?serverCall('/embedding',{settings:config,text,query},{signal}).then(r=>r.vector):embed(config,text,query,signal,undefined,observe),
    ask:(profile,system,data,signal,tokens,observe)=>ask(getContext(),profile,system,data,signal,tokens,observe),
    countTokens:text=>getContext().getTokenCountAsync(text,0),
    changed:()=>{notifySearchViews();void ui?.refresh().catch(error);},
});
const serverInput=async(kind,options,report=async()=>{})=>{
        const step=async(name,work)=>{const start=Date.now();try{return await work();}finally{await report(name,Date.now()-start);}};
        await step('embedding-storage',()=>vectorStore.ready());
        if(globalThis.archiveLoreUndoing)throw Error('직전 수집 되돌리기가 끝난 뒤 실행해 줘.');
        if(options?.simulationContext){
            const status=await step('simulation-capability',()=>serverCall('/status'));
            if(!status.capabilities?.includes('simulationRecallV1'))throw Error('시뮬 기억 검색을 사용하려면 아카이브 로어 서버 플러그인도 업데이트하고 실리를 재시작해 줘.');
        }
        const key=chatContext().key;if(!key)throw Error('채팅방에서 실행해 줘.');
        if(kind==='collect')await ensureBook();
        const c=getContext();if(typeof c.saveChat!=='function')throw Error('실리태번 대화 저장 기능을 찾을 수 없어.');await step('save-chat',()=>c.saveChat());
        if(chatContext().key!==key)throw Error('채팅방이 바뀌어서 접수하지 않았어.');
        const config=normalizeSettings(settings()),templates={};
        if(kind==='recall' && (config.storySubjects.length || config.mentionOnlyMemoryNames.length || availableNarrativeNotes(config).length)){
            const status=await step('search-policy-capability',()=>serverCall('/status'));
            if(!status.capabilities?.includes('searchPolicyV1'))throw Error('서사 메모를 서버에서 적용하려면 아카이브 로어 서버 플러그인을 업데이트하고 실리를 재시작해 줘.');
            if(config.storySubjects.length && !status.capabilities?.includes('storySubjectsV1'))throw Error('이름에 연결된 서사 메모를 사용하려면 아카이브 로어 서버 플러그인을 업데이트하고 실리를 재시작해 줘.');
            if(config.mentionOnlyMemoryNames.length && !status.capabilities?.includes('inputMentionMemoryV1'))throw Error('이번 입력에 직접 언급할 때만 검색하려면 아카이브 로어 서버 플러그인을 업데이트하고 실리를 재시작해 줘.');
        }
        if(kind!=='index' && !(kind==='recall' && config.mode==='embedding')){
            templates.collection=await step('collection-profile',()=>profileTemplate(c,config.profile,proxies));
            templates.search=config.searchProfile?await step('search-profile',()=>profileTemplate(c,config.searchProfile,proxies)):templates.collection;
        }
        if(chatContext().key!==key)throw Error('채팅방이 바뀌어서 접수하지 않았어.');
        const data={entries:{}},entryTemplate=createWorldInfoEntry('',data);
        if(entryTemplate)entryTemplate.position=1;
        const context=await step('snapshot',()=>serverChatSnapshot(chatContext()));
        const kit=['index','recall'].includes(kind)?kitSource():null;
        if(kit){
            const status=await step('weave-kit-capability',()=>serverCall('/status'));
            if(!status.capabilities?.includes('weaveKitArchiveV2'))throw Error('Weave Kit 슬롯을 검색하려면 아카이브 로어 서버 플러그인을 업데이트하고 실리를 재시작해 줘.');
        }
        const stateView=kind==='recall'?await lookupStates():null;
        if(chatContext().key!==key)throw Error('채팅방이 바뀌어서 접수하지 않았어.');
        return {context,weaveKit:kit,chat:{group:!!c.groupId,id:c.getCurrentChatId?.()||c.chatId,avatar:c.characters?.[c.characterId]?.avatar},settings:config,templates,books:kit?[...storedSearchBooks(),kit.name]:storedSearchBooks(),target:target(),initialStart:chatSettings().initialStart||0,options,entryTemplate,
            ...(stateView?{stateView:{states:stateView.states,lookupMs:stateView.lookupMs,error:stateView.error}}:{})};
};
const controller=createServerController({local:localController,enabled:()=>!!settings()?.serverEnabled,settings,context:chatContext,call:serverCall,
    cancelBackground:()=>backgroundRecall.cancel(),
    changed:()=>{notifySearchViews();void ui?.refresh().catch(error);},
    generating:()=>generationInFlight||writing,countTokens:text=>getContext().getTokenCountAsync(text,0),
    input:serverInput,
    sync:async job=>{
        vectorStore.clear();
        if(job.chatKey!==chatContext().key)return;
        for(const source of job.hidden || [])if(matchesRange(source,chatContext().messages)){
            const indices=(source.indices || []).filter(i=>!chatContext().messages[i]?.is_system);let start=null,end=null;
            const hide=async()=>{if(start!==null){if(job.chatKey!==chatContext().key)throw new DOMException('채팅방 변경','AbortError');await executeSlashCommands(`/hide ${start}-${end}`);}};
            for(const index of indices){if(start===null){start=index;end=index;}else if(index===end+1)end=index;else {await hide();start=end=index;}}await hide();
        }
        await syncServerBooks(job,{loadBook,cache:worldInfoCache,emit:(...args)=>eventSource.emit(event_types.WORLDINFO_UPDATED,...args)});
        if(!generationInFlight)clearPrompts();
    },
});
const injectionRecorder=createInjectionRecorder({
    enabled:()=>extension_settings.STMemoryBooks?.moduleSettings?.archiveLoreShowInjection===true,
    key:()=>chatContext().key,read:()=>chatSettings().lastInjection,
    settings:()=>extension_settings,countTokens:text=>getContext().getTokenCountAsync(text,0),
    write:async snapshot=>{const c=getContext();c.chatMetadata[NS]={...chatSettings(),lastInjection:snapshot};await c.saveMetadata();},
    onError:e=>console.warn('[Archive Lore] 주입 내용 기록 실패',e),
});
const backgroundRecall=createBackgroundRecall({
    settings:()=>normalizeSettings(settings()),context:chatContext,input:serverInput,call:serverCall,generation:()=>generationEpoch,
    countTokens:text=>getContext().getTokenCountAsync(text,0),
    relay:()=>globalThis.sillyRelayPreparation,
    supported:type=>!!event_types.GENERATE_AFTER_DATA && !!event_types.CHAT_COMPLETION_SETTINGS_READY
        && !getContext().groupId && getContext().mainApi==='openai' && [undefined,'normal','regenerate','swipe'].includes(type),
    tokenizer:async()=>{const module=await import('../../../tokenizers.js');return module.getTokenizerModel();},
    accept:(job,epoch)=>{
        controller.acceptBackgroundRecall(job);
        if(epoch===generationEpoch && !generationStopped && job.chatKey===chatContext().key && job.status==='completed' && job.result?.lastRecall)
            void injectionRecorder.capture(job.result,job.result.lastRecall);
    },
});
const diagnosticView={
    async armSearch(chatKey){
        if(settings()?.serverEnabled)return serverCall('/debug/search/arm',{chatKey});
        return diagnostics.armSearch(chatKey);
    },
    async exportSearch(chatKey){
        if(settings()?.serverEnabled)return (await serverCall('/debug/search/export',{chatKey})).text;
        return diagnostics.exportSearch(chatKey);
    },
    async preview(key){
        const local=await diagnostics.previewRuns(key);if(!settings()?.serverEnabled)return formatDiagnosticPreview(local);
        try{
            const server=await serverCall('/debug/recent',{chatKey:key},{signal:AbortSignal.timeout(5000)});
            if(server.diagnosticMode!=='memory-errors-v1'||!Array.isArray(server.runs))throw Error('서버 플러그인을 업데이트하고 재시작해 줘.');
            return formatDiagnosticPreview([...local,...server.runs])+(server.fullRecallDiagnostics?'':'\n\n서버 선별·주입 원문 전체를 보려면 서버 플러그인 업데이트 후 재시작해야 합니다.');
        }catch(error){return formatDiagnosticPreview(local)+'\n\n서버 진단 요약 확인 불가 · '+String(redact(errorInfo(error)).message).slice(0,600);}
    },
    async list(key){
        const local=await diagnostics.list(key);if(!settings()?.serverEnabled)return local;
        try{const server=await serverCall('/debug/recent',{}, {signal:AbortSignal.timeout(5000)});return [...local,...(server.runs||[])];}catch{return local;}
    },
    async export(){return this.preview();},
};
async function replayTransport(captured,log) {
    for(const event of captured?.events||[])await log(event.stage,{...event.data,...(event.detailOmitted?{detailOmitted:true}:{})});
    if(captured?.error)throw Object.assign(new Error(captured.error.message),captured.error);
    return captured?.result;
}
async function checkSearchConnection() {
    const config=normalizeSettings(settings()),context=getContext();
    return testSearchConnection({settings:config,context:chatContext(),diagnostics,
        request:async(profile,system,data,signal,tokens,observe)=>{
            if(!config.serverEnabled)return ask(context,profile,system,data,signal,tokens,observe);
            const log=observer(observe,proxies.map(p=>p.password));
            const connection=resolveConnection(context,profile);
            await log('profile.resolved',{...connectionInfo(context,profile,connection),transport:'server'});
            const template=await profileTemplate(context,profile,proxies);
            await log('ai.transport.prepared',{template});
            const captured=await serverCall('/connection-test',{template,detailed:config.diagnosticsDetailed},{signal});
            const response=await replayTransport(captured,log);
            try{return completionText(response);}catch(error){error.category='response-format';error.stage='ai.extract';throw error;}
        }});
}
async function checkEmbeddingConnection() {
    const config=normalizeSettings(settings()),context=chatContext();
    const trace=diagnostics.begin({kind:'embedding-test',chatKey:context.key,chatName:context.name,mode:config.mode});
    const log=observer((stage,data)=>trace.event(stage,data));
    try {
        await log('configuration.snapshot',{settings:config});
        const result=config.serverEnabled?await serverCall('/embedding-test',{settings:config}):
            {dimensions:(await embed(config,'Archive Lore connection test.',false,undefined,undefined,log)).length,model:config.embeddingModel};
        if(result.diagnostic)await replayTransport(result.diagnostic,log);
        await trace.finish('success',{dimensions:result.dimensions,model:result.model});return result;
    } catch(error) {
        for(const event of error.diagnostic?.events||[])await log(event.stage,event.data);
        await trace.finish('error',errorInfo(error));throw error;
    }
}

async function saveRecord(id, changes) {
    if(controller.state().busy || writing)throw new Error('진행 중인 작업이 끝난 뒤 수정해 줘.');
    const [book,uid]=JSON.parse(id); if(!books().includes(book))throw new Error('현재 검색 대상이 아닌 로어북이야.');
    const key=chatContext().key; writing=true;
    try {
        const data=await loadBook(book), entry=data.entries[uid]; if(!entry)throw new Error('기억 항목이 없어졌어.');
        const visible=materializeEntry(entry,chatContext().messages);
        if(visible[NS]?.sideCategory){
            const prior=structuredClone(entry[NS]);
            let facts=structuredClone(visible[NS].facts || []), content, storyDate=visible[NS].storyDate;
            if(visible[NS].sideCategory === 'relationship') {
                const r=changes.relationship;
                if(!r)throw new Error('관계 날짜 입력을 확인해 줘.');
                const label=relationshipLabel(r.label), phase=relationshipPhase(label,{kind:r.kind,since:r.since});
                if(r.today!==null && dateDay(r.today)===null)throw new Error('현재 RP 날짜를 확인해 줘.');
                if(phase.since && r.today && dateDay(phase.since)>dateDay(r.today))throw new Error('시작일이 현재 RP 날짜보다 늦어. 날짜를 확인해 줘.');
                storyDate=r.today;
                facts=[{id:facts[0]?.id || makeId(),text:label,relationship:phase,manual:true}];
                content=formatRelationship(facts[0],storyDate);
                const messages=chatContext().messages;
                const source=sourceRange(messages,messages.length-1,messages.length-1);
                data[NS]={...data[NS],storyDates:[...(data[NS]?.storyDates || []),{date:storyDate,source,manual:true}]};
            } else {
                for(const change of changes.facts){const fact=facts.find(f=>f.id===change.id);if(!fact || !change.text.trim())throw new Error('사이드 항목을 빈칸으로 저장할 수 없어.');fact.text=change.text.trim();}
                content=facts.map(f=>`• ${f.text}`).join('\n');
            }
            if(content!==entry.content || storyDate!==visible[NS].storyDate || JSON.stringify(facts)!==JSON.stringify(visible[NS].facts)){
                const messages=chatContext().messages;
                entry[NS]={...visible[NS],facts,storyDate,source:sourceRange(messages,messages.length-1,messages.length-1),
                    history:[...(prior.history||[]),sideSnapshot(entry)]};
                entry.content=content;
            }
        } else { if(!changes.content?.trim())throw new Error('빈 기억은 저장할 수 없어.');entry.content=changes.content.trim(); }
        entry.constant=changes.core;
        if(chatContext().key!==key)throw new Error('채팅방이 바뀌어서 저장하지 않았어.');
        await saveBook(book,data);clearPrompts();
    } finally {writing=false;}
}
async function intercept(_chat,_contextSize,abort,type) {
    const started=Date.now();
    const detectedSimulation=simulationCapture.take(type);
    const simulation=settings().simulationEnabled===true?detectedSimulation:null;
    const epoch=++generationEpoch, kitSnapshot=JSON.stringify(kitSource()??null);
    injectionRecorder.invalidate();
    clearPrompts();
    generationInFlight=true;
    const context=chatContext(),searchChoice=JSON.stringify([settings().mode,settings().selectionFocus,settings().generousRecall]);
    const injectionSettings=JSON.stringify(normalizeSettings(settings()));
    const trace=diagnostics.begin({kind:'generation',chatKey:context.key,chatName:context.name,mode:settings().mode,generationType:type,messageCount:context.messages.length});
    if(!settings().enabled || !context.key || !books().length || type==='impersonate' || (type==='quiet' && !simulation)) {
        if(!['quiet','impersonate'].includes(type))injectionRecorder.stage({},null);
        await trace.finish('skipped',{enabled:settings().enabled,chat:!!context.key,books:books(),type});return;
    }
    if(pendingGeneration)await pendingGeneration.trace.finish('superseded',{nextAttempt:trace.id});
    pendingGeneration=null;
    try {
        if(writing)throw new Error('기억 저장이 끝난 뒤 다시 전송해 줘.');
        const simulationContext=simulation?simulationSearchContext(simulation,simulation.kind==='initial'?null:await readActiveSimulation(),{userName:getContext().name1,characterName:getContext().name2}):null;
        if(epoch!==generationEpoch || generationStopped || chatContext().key!==context.key)throw new DOMException('생성이 중지되었어.','AbortError');
        let result=(!simulation && !kitSource() && await backgroundRecall.prepare(type,trace)) || await controller.recall({kind:'generation',generationType:type,trace,...(simulationContext?{simulationContext}:{})});
        if(epoch!==generationEpoch || generationStopped || chatContext().key!==context.key)throw new DOMException('생성이 중지되어 검색 결과를 주입하지 않았어.','AbortError');
        // Relay fills its reserved slots after WI scanning; retain that private
        // path. Ordinary browser and server recalls use native WI entries.
        const native=result.deferred?null:await prepareNativeInjection(result,controller.state().lastRecall,normalizeSettings(settings()),text=>getContext().getTokenCountAsync(text,0));
        if(native)result=native.result;
        if(epoch!==generationEpoch || generationStopped || chatContext().key!==context.key)throw new DOMException('생성이 중지되어 검색 결과를 주입하지 않았어.','AbortError');
        if(searchChoice!==JSON.stringify([settings().mode,settings().selectionFocus,settings().generousRecall]))throw Error('검색 중 기억 선별 설정이 바뀌어서 주입하지 않았어. 다시 시도해 줘.');
        if(injectionSettings!==JSON.stringify(normalizeSettings(settings())))throw Error('검색 중 주입 설정이 바뀌어서 주입하지 않았어. 다시 시도해 줘.');
        if(kitSnapshot!==JSON.stringify(kitSource()??null))throw Error('검색 중 Weave Kit 슬롯이 바뀌었습니다. 다시 전송하세요.');
        activeBooks=result.books;recalled=result.selected;
        nativeInjection=native?.entries || null;
        let slots;
        if(native){
            controller.markInjected(Date.now()-started,result);
            slots=native.entries.map(e=>({name:`${e.world}:${e.uid}`,text:e.content,position:e.position,depth:e.depth,role:e.role}));
        }else{
            getContext().setExtensionPrompt(PROMPT,result.text,extension_prompt_types.IN_CHAT,1,false);
            getContext().setExtensionPrompt(CORE_PROMPT,result.core,extension_prompt_types.IN_CHAT,1,false);
            getContext().setExtensionPrompt(GUIDANCE_PROMPT,result.guidance||'',extension_prompt_types.IN_CHAT,1,false);
            slots=[{name:PROMPT,text:result.text,position:'IN_CHAT',depth:1},{name:CORE_PROMPT,text:result.core,position:'IN_CHAT',depth:1},{name:GUIDANCE_PROMPT,text:result.guidance||'',position:'IN_CHAT',depth:1}];
        }
        if(native && result.stateText){
            getContext().setExtensionPrompt(STATE_PROMPT_SLOT,result.stateText,extension_prompt_types.IN_CHAT,1,false);
            slots.push({name:STATE_PROMPT_SLOT,text:result.stateText,position:'IN_CHAT',depth:1});
        }
        await trace.event(result.deferred?'injection.reserved':'injection.installed',{timings:controller.state().lastRecall?.timings,route:native?'world-info':'relay-slots',slots,selected:[...result.selected],
            ...(!result.deferred?{tokenUsage:{tokens:result.tokens,coreTokens:result.coreTokens,injectionTotalTokens:result.injectionTotalTokens}}:{})});
        if(epoch===generationEpoch && !generationStopped){
            pendingGeneration={trace,key:context.key,messageCount:context.messages.length,simulation:!!simulation,mentionMessages:recallMentionMessages(context.messages,{generationType:type,simulationContext})};
            if(!result.deferred && !simulation)injectionRecorder.stage(result,controller.state().lastRecall);
        }
    } catch(e){if(epoch===generationEpoch)backgroundRecall.cancel();await trace.finish(e.name==='AbortError'?'stopped':'error',errorInfo(e));if(epoch===generationEpoch && chatContext().key===context.key){generationInFlight=false;clearPrompts();abort(true);if(kitSnapshot!=="null" && e.name!=="AbortError" && globalThis.weaveKitArchiveError)globalThis.weaveKitArchiveError(e);else error(e);}}
}
function nativePolicy(lists) {
    // Per-chat source exclusions prevent copied books and retained originals firing together.
    const excluded=new Set(chatSettings().nativeExcludedBooks || []);
    const context=chatContext();
    const listed=Object.values(lists).filter(Array.isArray);
    const byBook=new Map();
    for(const list of listed)for(const entry of list){
        if(!byBook.has(entry.world))byBook.set(entry.world,[]);
        byBook.get(entry.world).push(entry);
    }
    for(const list of listed)for(let i=0;i<list.length;i++){
        const entry=list[i];
        if(!entry.archiveLoreOverallCore)continue;
        const scoped=materializeOverallCore(entry,byBook.get(entry.world),{...context,book:entry.world});
        list[i]=scoped || {...entry,disable:true};
    }
    if(excluded.size)for(const list of Object.values(lists))if(Array.isArray(list))for(let i=0;i<list.length;i++){
        if(excluded.has(list[i].world))list[i]={...list[i],disable:true};
    }
    if(!settings().enabled)return;
    const selectedBooks=books(), messages=chatContext().messages;
    // Modify transient WI scan copies only. Stored keys and entry enabled state are untouched.
    for(const list of Object.values(lists))if(Array.isArray(list))for(let i=0;i<list.length;i++){
        if(!selectedBooks.includes(list[i].world))continue;
        list[i]={...materializeEntry(list[i],messages)};
    }
    for(const list of Object.values(lists))if(Array.isArray(list))for(const book of selectedBooks){
        const mapped=new Map(consolidationView(list.filter(e=>e.world===book),messages).map(e=>[String(e.uid),e]));
        for(let i=0;i<list.length;i++)if(list[i].world===book)list[i]=mapped.get(String(list[i].uid)) || list[i];
    }
    for(const list of Object.values(lists))if(Array.isArray(list))for(const entry of list)if(activeBooks.includes(entry.world)&&isCore(entry)&&entrySearchAllowed(entry,settings().excludedSidePromptKeys))entry.disable=true;
    applyNativePolicy(lists,{enabled:true,mentionOnlyMemoryNames:settings().mentionOnlyMemoryNames,mentionMessages:pendingGeneration?.key===chatContext().key?pendingGeneration.mentionMessages:messages,keywordActivation:settings().keywordActivation,books:selectedBooks,messages,selected:recalled});
    if(nativeInjection)installNativeInjection(lists,nativeInjection,{books:selectedBooks,excluded,defer:!!event_types.WORLDINFO_SCAN_DONE,generation:generationEpoch});
    if(pendingGeneration?.key===chatContext().key)void pendingGeneration.trace.event('native-world-info.policy',{keywordActivation:settings().keywordActivation,entries:Object.values(lists).filter(Array.isArray).flat().filter(e=>selectedBooks.includes(e.world)).map(e=>({book:e.world,uid:e.uid,disabled:e.disable,core:isCore(e)}))});
}
function init() {
    saveSettings();
    void vectorStore.ready().then(()=>controller.invalidateEmbeddingCounts()).catch(error);
    void diagnosticStore.ready().catch(error);
    ui=createLoreUI({settings,saveSettings,searchPolicy:searchPolicyApi,controller,context:chatContext,error,diagnostics:diagnosticView,translate,
        retrievalOnly:!!globalThis.archiveLoreFork,openHome:globalThis.archiveLoreFork?()=>globalThis.archiveLoreMemoryBooks.open():null,
        serverCheck:()=>serverCall('/status'),serverJobs:()=>controller.jobs(),
        connectionTest:checkSearchConnection,embeddingTest:checkEmbeddingConnection,
        translation:(book,entry)=>linkedTranslation(extension_settings,book,entry),
        profiles:()=>getContext().extensionSettings?.connectionManager?.profiles || [],
        bookNames:()=>[...world_names],books,target,
        setTarget:async name=>saveChatSettings({target:name,books:[...new Set([...storedSearchBooks(),name].filter(Boolean))]}),
        setBooks:async names=>saveChatSettings({books:names}),
        setInitialStart:async n=>{if(!Number.isInteger(n)||n<0||n>chatContext().messages.length)throw new Error('시작 번호를 확인해 줘.');await saveChatSettings({initialStart:n});},
        saveRecord,
    });
    if(settings().serverEnabled){void serverCall('/status').catch(error);void controller.restore(true).catch(error);}
    if(!globalThis.archiveLoreFork){
    const settingsNode=document.createElement('div'); settingsNode.id='archive-lore-settings';settingsNode.className='extension_container';
    settingsNode.innerHTML='<div class="inline-drawer"><div class="inline-drawer-toggle inline-drawer-header"><b class="al-brand">'+loreIcon('book')+'Archive Lore</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div><div class="inline-drawer-content" data-al-settings></div></div>';
    document.querySelector('#extensions_settings2')?.append(settingsNode);
    ui.mountSettings(settingsNode.querySelector('[data-al-settings]'));
    const menu=document.createElement('div');menu.id='archive-lore-menu';menu.className='list-group-item flex-container flexGap5 interactable';menu.tabIndex=0;menu.setAttribute('role','button');
    menu.innerHTML=`${loreIcon('book')}<span>아카이브 로어</span>`;
    menu.addEventListener('click',()=>void ui.open().catch(error));menu.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();void ui.open().catch(error);}});
    document.querySelector('#extensionsMenu')?.append(menu);
    }
    globalThis.archiveLoreSearch={busy:()=>controller.state().busy || generationInFlight || writing,modeChanged:()=>{controller.clearRecall();backgroundRecall.cancel();clearPrompts();controller.invalidateEmbeddingCounts();notifySearchViews();},subscribe:listener=>{searchViewListeners.add(listener);return ()=>searchViewListeners.delete(listener);},openSettings:()=>ui.openSettings(),controller,settings,saveSettings,books,baseBooks,additionalBooks,saveAdditionalBooks,target,loadBook,saveBook,store:vectorStore,diagnostics:diagnosticView,context:chatContext,clearPrompts,injectionRecorder};
    globalThis.archiveLoreInterceptor=intercept;
    if(event_types.GENERATE_AFTER_DATA)eventSource.on(event_types.GENERATE_AFTER_DATA,(data,dryRun)=>{backgroundRecall.capture(data,dryRun);void injectionRecorder.commit(dryRun);});
    if(event_types.CHAT_COMPLETION_SETTINGS_READY)backgroundRecall.bindSettings(eventSource,event_types.CHAT_COMPLETION_SETTINGS_READY);
    eventSource.on(event_types.WORLDINFO_ENTRIES_LOADED,nativePolicy);
    if(event_types.WORLDINFO_SCAN_DONE)eventSource.on(event_types.WORLDINFO_SCAN_DONE,scan=>{
        if(settings().enabled && nativeInjection)activateNativeInjection(scan,nativeInjection,generationEpoch);
    });
    eventSource.on(event_types.WORLDINFO_UPDATED,name=>{coreEvidence.invalidate(name);controller.invalidateEmbeddingCounts();});
    for(const event of [event_types.CHAT_CHANGED,event_types.MESSAGE_EDITED,event_types.MESSAGE_DELETED,event_types.MESSAGE_SWIPED,event_types.MESSAGE_RECEIVED])if(event)eventSource.on(event,()=>controller.invalidateEmbeddingCounts());
    eventSource.on(event_types.CHAT_CHANGED,()=>{stateIndex.cancelForeground();void stateIndex.flushBackground().then(()=>stateIndex.restoreSaved()).then(upgradeOverallCoreBooks).catch(error);simulationCapture.clear();injectionRecorder.invalidate();backgroundRecall.detach();generationInFlight=false;controller.detach();controller.discardDraft();if(pendingGeneration)void pendingGeneration.trace.event('generation.chat-changed');pendingGeneration=null;controller.clearRecall();clearPrompts();void ui.refresh().catch(error);});
    void upgradeOverallCoreBooks().catch(error);
    for(const event of [event_types.MESSAGE_EDITED,event_types.MESSAGE_DELETED,event_types.MESSAGE_SWIPED])if(event)eventSource.on(event,()=>{injectionRecorder.invalidate();backgroundRecall.cancel();controller.cancel();clearPrompts();});
    if(event_types.GENERATION_STARTED)eventSource.on(event_types.GENERATION_STARTED,(_type,_options,dryRun)=>{simulationCapture.capture({type:_type,options:_options,dryRun,prompts:getContext().extensionPrompts,chat:getContext().chat});if(dryRun)return;generationStopped=false;generationInFlight=true;});
    if(event_types.MESSAGE_RECEIVED)eventSource.on(event_types.MESSAGE_RECEIVED,async index=>{

        const run=pendingGeneration,context=chatContext();if(!run || context.key!==run.key)return;
        const message=context.messages[Number(index)];
        if(message && !message.is_user)await run.trace.event('rp.response',{index:Number(index),name:message.name,text:message.mes,swipeId:message.swipe_id});
    });
    for(const name of ['GENERATION_ENDED','GENERATION_STOPPED'])if(event_types[name])eventSource.on(event_types[name],async()=>{
        generationInFlight=false;simulationCapture.clear();
        if(pendingGeneration?.simulation)clearPrompts();
        if(name==='GENERATION_STOPPED'){
            injectionRecorder.invalidate();backgroundRecall.cancel();generationStopped=true;generationEpoch++;
            controller.cancel();controller.clearRecall();clearPrompts();
        }else if(!generationStopped){void backgroundRecall.completed().catch(error);}
        const run=pendingGeneration;if(!run)return;pendingGeneration=null;
        const context=chatContext();
        await run.trace.event(name==='GENERATION_STOPPED'?'rp.stopped':'rp.ended',{sameChat:context.key===run.key,messageCount:context.messages.length,latestAssistant:context.key===run.key?context.messages.map((m,index)=>({index,name:m.name,text:m.mes,is_user:m.is_user,is_system:m.is_system})).filter(m=>!m.is_user&&!m.is_system).slice(-1):[]});
        await run.trace.finish(name==='GENERATION_STOPPED'?'stopped':'completed');void ui.refresh().catch(error);
    });
    if(!globalThis.archiveLoreFork)for(const [name,callback,help] of [
        ['al','open','아카이브 로어 열기'],['al-collect','collect','마지막 수집 다음부터 수집. 선택 범위: /al-collect 0-19'],
        ['al-catchup','catchup','지난 대화를 나눠 수집: /al-catchup 0-245 40'],
        ['al-embed','index','남은 기억 임베딩'],['al-recall','recall','기억 검색 미리보기'],['al-stop','cancel','아카이브 로어 작업 중지'],
    ])SlashCommandParser.addCommandObject(SlashCommand.fromProps({name,helpString:help,
        unnamedArgumentList:['al-collect','al-catchup'].includes(name)?[SlashCommandArgument.fromProps({description:'시작-끝 메시지 번호',typeList:[ARGUMENT_TYPE.STRING],isRequired:false})]:[],
        callback:async(_args,value)=>{try{
            if(callback==='open')await ui.open();
            else if(callback==='catchup'){
                const match=String(value||'').trim().match(/^(\d+)\s*-\s*(\d+)\s+(\d+)$/);if(!match)throw Error('/al-catchup 0-245 40처럼 입력해 줘.');
                await controller.collect({start:Number(match[1]),end:Number(match[2]),batchSize:Number(match[3])});
            }
            else if(callback==='collect' && value?.trim()){
                const match=String(value).trim().match(/^(\d+)\s*-\s*(\d+)$/);if(!match)throw new Error('범위는 0-19처럼 입력해 줘.');await controller.collect({start:Number(match[1]),end:Number(match[2])});
            } else await controller[callback]();
            return controller.state().status;
        }catch(e){error(e);throw e;}},
    }));
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
