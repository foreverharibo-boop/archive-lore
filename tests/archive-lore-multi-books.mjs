// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createNativePreferences,resolveBookPreference,nativePreferences} from '../lore-native-preferences.js';
import {resolveSearchBooks} from '../lore-book-sources.js';
import {createHomeContext} from '../lore-native-home.js';
const {JSDOM}=await import(process.env.DOM_MODULE || 'jsdom');
const dom=new JSDOM('<main></main>');globalThis.document=dom.window.document;globalThis.Option=dom.window.Option;
const settings={moduleSettings:{archiveLoreBookMode:'fixed',archiveLoreBook:'Chat'}};
let additional=[],saved;
const books=['Chat','World','Extra','<img src=x onerror=alert(1)>'];
function mount(){
    const panel=createNativePreferences({settings,books,activeBook:settings.moduleSettings.archiveLoreBook,
        searchSources:{selected:additional,baseBooks:patch=>[resolveBookPreference({moduleSettings:patch},{chatBook:'Chat',characterBook:'World'}).name]},
        save:async(patch,extra)=>{saved=patch;additional=extra;Object.assign(settings.moduleSettings,patch);}});
    document.querySelector('main').replaceChildren(panel);return panel;
}
let panel=mount();
const input=name=>[...panel.querySelectorAll('[data-search-book]')].find(e=>e.dataset.searchBook===name);
assert(input('Chat').checked&&input('Chat').disabled);assert(!input('World').checked);
input('World').click();input('Extra').click();assert(!panel.querySelector('img'));
const apply=()=>panel.querySelector('#al-preferences-apply').onclick();await apply();
assert.deepEqual(additional,['World','Extra']);assert.equal(saved.archiveLoreBook,'Chat');assert(!('additionalBooks' in saved));
additional=JSON.parse(JSON.stringify(additional));panel=mount();assert(input('World').checked&&input('Extra').checked);
// Changing storage updates mandatory books without silently adding an old target.
const selector=panel.querySelector('#al-fixed-book');selector.value='World';selector.dispatchEvent(new dom.window.Event('change'));
assert(input('World').checked&&input('World').disabled);assert(!input('Chat').checked&&!input('Chat').disabled);
await apply();assert.equal(saved.archiveLoreBook,'World');
panel=mount();input('Extra').click();await apply();assert.deepEqual(additional,['World']);
// Exercise the actual parent dialog callback, including per-chat persistence.
const source=fs.readFileSync(new URL('../index.js',import.meta.url),'utf8');
const functionText=source.slice(source.indexOf('async function showArchiveLorePreferences()'),source.indexOf('\nasync function showSettingsPopup()'));
let key='chat-a',busy=false,failSave=false,changes=0,latestPanel;
additional=[];settings.moduleSettings={archiveLoreBookMode:'fixed',archiveLoreBook:'Chat'};
globalThis.archiveLoreSearch={context:()=>({key}),additionalBooks:()=>additional,
    saveAdditionalBooks:async(names,expected)=>{assert.equal(expected,key);if(failSave)throw Error('metadata failed');additional=names;},
    sourcesChanged:()=>changes++,clearPrompts(){},controller:{state:()=>({busy}),clearRecall(){},invalidateEmbeddingCounts(){}}};
const deps={initializeSettings:()=>settings,createNativePreferences,nativePreferences,resolveBookPreference,resolveSearchBooks,
    chat_metadata:{world_info:'Chat'},METADATA_KEY:'world_info',characters:[{data:{extensions:{world:'World'}}}],this_chid:0,getContext:()=>({groupId:null}),
    getCurrentChatLorebookNames:(_s,route)=>[route?.name || 'Chat'],getCurrentCanonicalLorebookName:()=>settings.moduleSettings.archiveLoreBook,
    world_names:books,translate:t=>t,saveSettingsDebounced(){},refreshMemoryTierMacroCache(){},isMemoryProcessing:()=>false,
    streamingProcessor:null,getCharacterMemoryBookLock:()=>null,markStmbPopup:p=>p,POPUP_TYPE:{TEXT:1},POPUP_RESULT:{CANCELLED:0},
    Popup:class{constructor(node){latestPanel=node;document.querySelector('main').replaceChildren(node);}async show(){}async complete(){}},showSettingsPopup(){}};
const show=new Function(...Object.keys(deps),'let currentPopupInstance=null;return '+functionText)(...Object.values(deps));
await show();panel=latestPanel;input('World').click();await panel.querySelector('#al-preferences-apply').onclick();
assert.deepEqual(additional,['World']);assert.equal(settings.moduleSettings.archiveLoreBook,'Chat');assert.equal(changes,1);
await show();panel=latestPanel;input('Extra').click();key='chat-b';await panel.querySelector('#al-preferences-apply').onclick();
assert.deepEqual(additional,['World']);assert.match(panel.querySelector('[role=status]').textContent,/채팅/);assert.equal(changes,1);
key='chat-a';await show();panel=latestPanel;input('Extra').click();busy=true;await panel.querySelector('#al-preferences-apply').onclick();
assert.deepEqual(additional,['World']);assert.match(panel.querySelector('[role=status]').textContent,/작업/);
busy=false;failSave=true;const destination=panel.querySelector('#al-fixed-book');destination.value='Extra';destination.onchange();
await panel.querySelector('#al-preferences-apply').onclick();assert.equal(settings.moduleSettings.archiveLoreBook,'Chat');assert.deepEqual(additional,['World']);
assert.match(panel.querySelector('[role=status]').textContent,/metadata failed/);
// Legacy storage keeps the same Archive home -> preferences route, including auto-create.
const markers={manualLorebook:'World'};let locked=false,picked=null,pickerCalls=0,lastBinding,refreshed=0;
Object.assign(deps,{
    getCurrentCanonicalLorebookName:()=>settings.moduleSettings.manualModeEnabled?markers.manualLorebook:deps.chat_metadata.world_info,
    getCurrentChatLorebookNames:(_settings,route)=>[route?.name || deps.getCurrentCanonicalLorebookName()],
    getSceneMarkers:()=>markers,getCurrentManualLorebookResolution:()=>({lorebookName:markers.manualLorebook}),
    getCharacterMemoryBookLock:()=>locked?{lorebookName:'World'}:null,
    refreshMemoryTierMacroCache:async()=>{},refreshPopupContent:async()=>refreshed++,
    showLorebookSelectionPopup:async(before,{binding})=>{
        pickerCalls++;lastBinding=binding;
        if(picked){if(binding==='chat')deps.chat_metadata.world_info=picked;else markers.manualLorebook=picked;}
        return picked;
    },
});
const showLegacy=new Function(...Object.keys(deps),'let currentPopupInstance=null;return '+functionText)(...Object.values(deps));
const changeText=source.slice(source.indexOf('      changeBook:',source.indexOf("'al-context-panel'")),source.indexOf('      changeProfile:',source.indexOf("'al-context-panel'"))).trim().replace(/,$/,'');
const changeBook=new Function('showArchiveLorePreferences','return ({'+changeText+'}).changeBook')(showLegacy);
for(const auto of [false,true])for(const manual of [false,true]){
    settings.moduleSettings={archiveLoreBookMode:'legacy',archiveLoreLayout:'archive',autoCreateLorebook:auto,manualModeEnabled:manual};
    key='chat-a';failSave=false;additional=[];deps.chat_metadata.world_info='Chat';markers.manualLorebook='World';picked=null;
    const home=createHomeContext({settings,markers:{},length:0,book:deps.getCurrentCanonicalLorebookName(),changeBook});
    const opens=pickerCalls;await home.querySelector('button').onclick();panel=latestPanel;
    assert.equal(pickerCalls,opens,'home must open preferences, not the old storage picker');
    assert(panel.querySelector('.al-search-book-picker'));assert(!panel.querySelector('#al-legacy-book').hidden);
    input('Extra').click();await apply();assert.deepEqual(additional,['Extra']);
    assert.equal(settings.moduleSettings.autoCreateLorebook,auto);assert.equal(settings.moduleSettings.manualModeEnabled,manual);
    await showLegacy();panel=latestPanel;
    input('World').disabled || input('World').click(); // preserve an unsaved extra selection during storage change
    picked='Extra';await panel.querySelector('#al-legacy-book').onclick();
    assert.equal(lastBinding,manual?'manual':'chat');
    assert.equal(deps.getCurrentCanonicalLorebookName(),'Extra');
    assert(input('Extra').checked&&input('Extra').disabled);
    if(!manual)assert(input('World').checked);assert(panel.textContent.includes('현재 대상 · Extra'));
    assert.equal(manual?deps.chat_metadata.world_info:markers.manualLorebook,manual?'Chat':'World');
    assert.equal(settings.moduleSettings.archiveLoreBookMode,'legacy');
    // Locks and stale chat dialogs still stop the picker before it can mutate bindings.
    if(manual){locked=true;const before=pickerCalls;await panel.querySelector('#al-legacy-book').onclick();assert.equal(pickerCalls,before);assert.match(panel.textContent,/잠금/);locked=false;}
    const before=pickerCalls;key='chat-b';await panel.querySelector('#al-legacy-book').onclick();assert.equal(pickerCalls,before);assert.match(panel.textContent,/채팅이 변경/);key='chat-a';
}
assert.equal(refreshed,4);
delete globalThis.archiveLoreSearch;
dom.window.close();console.log('PASS: real DOM source picker, save/reopen, storage changes, deselection and safe text rendering.');
