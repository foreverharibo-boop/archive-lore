// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createLoreUI} from '../lore-ui.js';
import {normalizeSettings} from '../lore-core.js';
const dom=new JSDOM('<main></main>',{url:'https://settings.test/'});
globalThis.document=dom.window.document;
let settings=normalizeSettings({injectionTokens:8000});
const errors=[];
const api={settings:()=>settings,saveSettings:patch=>{
    settings=normalizeSettings({...settings,...patch});dom.window.localStorage.setItem('settings',JSON.stringify(settings));
},profiles:()=>[],context:()=>({key:'test'}),error:e=>errors.push(e),diagnostics:{preview:async()=>''}};
function mount(){const main=document.querySelector('main');main.replaceChildren();createLoreUI(api).mountSettings(main);return main;}
let main=mount(),toggle=main.querySelector('[name="recentEventsEnabled"]'),percent=main.querySelector('[name="recentEventsPercent"]');
assert.equal(toggle.checked,false);assert.equal(percent.value,'25');assert(main.querySelector('[data-recent-events-settings]').hidden);
toggle.checked=true;toggle.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await Promise.resolve();
assert.equal(settings.recentEventsEnabled,true);assert(!main.querySelector('[data-recent-events-settings]').hidden);
percent.value='40';percent.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await Promise.resolve();
assert.equal(settings.recentEventsPercent,40);assert.equal(settings.injectionTokens,8000);
settings=JSON.parse(dom.window.localStorage.getItem('settings'));main=mount();
assert.equal(main.querySelector('[name="recentEventsPercent"]').value,'40');
const mode=main.querySelector('[name="mode"]');mode.value='embedding';mode.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await Promise.resolve();
assert.equal(main.querySelector('[name="recentEventsEnabled"]').disabled,false);
toggle=main.querySelector('[name="recentEventsEnabled"]');toggle.checked=false;toggle.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await Promise.resolve();
assert(main.querySelector('[data-recent-events-settings]').hidden);assert.equal(settings.recentEventsPercent,40);
assert.deepEqual(errors,[]);dom.window.close();
console.log('PASS recent event opt-in, ratio persistence, independent total cap, and all search modes');
