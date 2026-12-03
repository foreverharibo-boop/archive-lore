// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createLoreUI} from '../lore-ui.js';
import {normalizeSettings} from '../lore-core.js';
const dom=new JSDOM('<main></main>',{url:'https://settings.test/'});
globalThis.document=dom.window.document;
let settings=normalizeSettings({recentCount:37});const errors=[];
const api={settings:()=>settings,saveSettings:patch=>{
 settings=normalizeSettings({...settings,...patch});dom.window.localStorage.setItem('settings',JSON.stringify(settings));
},profiles:()=>[],context:()=>({key:'test'}),error:e=>errors.push(e),diagnostics:{preview:async()=>''}};
function mount(){const main=document.querySelector('main');main.replaceChildren();createLoreUI(api).mountSettings(main);return main;}
let main=mount(),toggle=main.querySelector('[name="simulationEnabled"]');
assert.equal(toggle.checked,false);
toggle.checked=true;toggle.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await Promise.resolve();
assert.equal(settings.simulationEnabled,true);assert.equal(settings.enabled,false);assert.equal(settings.recentCount,37);
settings=JSON.parse(dom.window.localStorage.getItem('settings'));main=mount();
assert.equal(main.querySelector('[name="simulationEnabled"]').checked,true);
for(const mode of ['questions','dialogue','embedding']){
 const field=main.querySelector('[name="mode"]');field.value=mode;field.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await Promise.resolve();
 assert.equal(main.querySelector('[name="simulationEnabled"]').checked,true);assert.equal(settings.recentCount,37);
}
toggle=main.querySelector('[name="simulationEnabled"]');toggle.checked=false;toggle.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await Promise.resolve();
assert.equal(settings.simulationEnabled,false);assert.equal(settings.recentCount,37);assert.deepEqual(errors,[]);
dom.window.close();console.log('PASS simulation opt-in, persistence, all modes, and unchanged main-chat count');
