// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createNativePreferences,resolveBookPreference,nativePreferences} from '../lore-native-preferences.js';
import {resolveSearchBooks} from '../lore-book-sources.js';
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
const apply=()=>panel.querySelector('button').onclick();await apply();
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
await show();panel=latestPanel;input('World').click();await panel.querySelector('button').onclick();
assert.deepEqual(additional,['World']);assert.equal(settings.moduleSettings.archiveLoreBook,'Chat');assert.equal(changes,1);
await show();panel=latestPanel;input('Extra').click();key='chat-b';await panel.querySelector('button').onclick();
assert.deepEqual(additional,['World']);assert.match(panel.querySelector('[role=status]').textContent,/채팅/);assert.equal(changes,1);
key='chat-a';await show();panel=latestPanel;input('Extra').click();busy=true;await panel.querySelector('button').onclick();
assert.deepEqual(additional,['World']);assert.match(panel.querySelector('[role=status]').textContent,/작업/);
busy=false;failSave=true;const destination=panel.querySelector('#al-fixed-book');destination.value='Extra';destination.onchange();
await panel.querySelector('button').onclick();assert.equal(settings.moduleSettings.archiveLoreBook,'Chat');assert.deepEqual(additional,['World']);
assert.match(panel.querySelector('[role=status]').textContent,/metadata failed/);
delete globalThis.archiveLoreSearch;
dom.window.close();console.log('PASS: real DOM source picker, save/reopen, storage changes, deselection and safe text rendering.');
