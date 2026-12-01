// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {prepareNativeInjection,installNativeInjection,activateNativeInjection} from '../lore-native-injection.js';
import {entryId,normalizeSettings} from '../lore-core.js';
import {fitRecentInjection} from '../lore-recent-injection.js';
// Point these to the upstream sources being checked; never alter either source.
const wi=readFileSync(process.env.WORLD_INFO_SOURCE,'utf8');
const wii=readFileSync(process.env.WORLD_INFO_INFO_SOURCE,'utf8');
const entries=Array.from({length:8},(_,position)=>({uid:position,world:'Memory',position,order:100-position,depth:5,role:1,outletName:'memory-outlet',content:`Fact ${position}. Hidden unrelated ${position}.`,comment:`Memory ${position}`,disable:false,constant:false,key:[]}));
const rows=entries.map(entry=>({id:entryId('Memory',entry.uid),book:'Memory',entry}));
const units=rows.map((r,i)=>({entryId:r.id,id:`u${i}`,index:0,title:r.entry.comment,text:`Fact ${i}.`}));
const config=normalizeSettings({enabled:true,injectionTokens:8000});
const result={...await fitRecentInjection(units,[],config,t=>t.length),core:'',books:['Memory']};
const plan=await prepareNativeInjection(result,{records:rows},config,t=>t.length);
const listeners=new Map();let rendered=[],generation=1,enabled=true;
const normal={world:'Ordinary',uid:1,position:0,order:1,content:'ordinary',constant:true,disable:false,key:[]};
const events={WORLDINFO_ENTRIES_LOADED:'loaded',WORLDINFO_SCAN_DONE:'scan',WORLD_INFO_ACTIVATED:'activated'};
const eventSource={on:(n,fn)=>{if(!listeners.has(n))listeners.set(n,[]);listeners.get(n).push(fn);},emit:async(n,...args)=>{for(const fn of listeners.get(n)||[])await fn(...args);}};
eventSource.on(events.WORLDINFO_ENTRIES_LOADED,lists=>{if(enabled)installNativeInjection(lists,plan.entries,{books:['Memory'],defer:true,generation});});
eventSource.on(events.WORLDINFO_SCAN_DONE,scan=>{if(enabled)activateNativeInjection(scan,plan.entries,generation);});
class Buffer {addInject(){} getExternallyActivated(){} get(){return '';} matchKeys(){return false;} resetExternalEffects(){} }
class Timed {checkTimedEffects(){} isEffectActive(){return false;} setTimedEffects(){} cleanUp(){} }
const context={extensionPrompts:{note:{value:'Author note'}},setExtensionPrompt(){}};
const scope={structuredClone,console:{log(){},debug(){},warn(){},error(){}},eventSource,event_types:events,WorldInfoBuffer:Buffer,WorldInfoTimedEffects:Timed,
    getContext:()=>context,world_info_budget:100,world_info_budget_cap:12,world_info_character_strategy:0,world_info_insertion_strategy:{evenly:0,character_first:1,global_first:2},
    getGlobalLore:async()=>[structuredClone(normal)],getCharacterLore:async()=>[],getChatLore:async()=>[],getPersonaLore:async()=>[],
    sortFn:(a,b)=>b.order-a.order,getStringHash:s=>s.length,KNOWN_DECORATORS:['@@activate','@@dont_activate'],defaultGlobalScanData:{},
    world_info_max_recursion_steps:0,world_info_recursive:false,world_info_min_activations:0,world_info_min_activations_depth_max:0,
    getTokenCountAsync:async s=>s.length,substituteParams:s=>s,filterByInclusionGroups(){},world_info_overflow_alert:false,
    world_info_position:{before:0,after:1,ANTop:2,ANBottom:3,atDepth:4,EMTop:5,EMBottom:6,outlet:7},wi_anchor_position:{before:0,after:1},
    extension_prompt_roles:{SYSTEM:0},DEFAULT_DEPTH:4,getRegexedString:s=>s,regex_placement:{WORLD_INFO:1},shouldWIAddPrompt:true,
    NOTE_MODULE_NAME:'note',chat_metadata:{position:1,depth:1},metadata_keys:{position:'position',depth:'depth',role:'role'},extension_settings:{note:{allowWIScan:false}},
    scan_state:{NONE:0,INITIAL:1,RECURSION:2,MIN_ACTIVATIONS:3},
    panel:{innerHTML:''},updateBadge:async()=>{},SlashCommandParser:{commands:{'wi-get-timed-effect':{callback:async()=>0}}},
    currentEntryList:[],updatePanel:list=>{rendered=list;},};
vm.createContext(scope);
vm.runInContext(wii.slice(wii.indexOf('const strategy = {'),wii.indexOf('let generationType;'))+'\nglobalThis.strategyIcon=entry=>strategy[getStrategy(entry)];',scope);
const scan=wi.slice(wi.indexOf('export async function getSortedEntries()'),wi.indexOf('function filterGroupsByScoring(')).replaceAll('export async function','async function');
const prompt=wi.slice(wi.indexOf('export async function getWorldInfoPrompt('),wi.indexOf('export function setWorldInfoSettings(')).replace('export async function','async function');
vm.runInContext(scan+'\n'+prompt,scope);
// Run the actual WorldInfoInfo subscription, not a simulated badge consumer.
const start=wii.indexOf('    eventSource.on(event_types.WORLD_INFO_ACTIVATED,');
vm.runInContext(wii.slice(start,wii.indexOf('\n    const updatePanel',start)),scope);
const built=await scope.getWorldInfoPrompt(['hello'],100,false,{});
assert(built.worldInfoBefore.includes('Fact 0.'));assert(built.worldInfoBefore.includes('ordinary'));
assert(built.worldInfoAfter.includes('Fact 1.'));
assert(built.anBefore.join('').includes('Fact 2.'));assert(built.anAfter.join('').includes('Fact 3.'));
assert.equal(built.worldInfoDepth[0].depth,5);assert.equal(built.worldInfoDepth[0].role,1);assert(built.worldInfoDepth[0].entries.join('').includes('Fact 4.'));
assert.equal(built.worldInfoExamples.length,2);assert(built.outletEntries['memory-outlet'].join('').includes('Fact 7.'));
assert.equal(rendered.length,9);assert(rendered.every(e=>!e.disable));
assert(!JSON.stringify(built).includes('Hidden unrelated'));
assert(rendered.filter(e=>e.world==='Memory').every(e=>scope.strategyIcon(e)==='🟢'));
assert.equal(scope.strategyIcon(rendered.find(e=>e.world==='Ordinary')),'🔵');
// Actual ST sorting must put guidance before all recalled After entries, even ties.
const afterRows=rows.map((r,i)=>({...r,entry:{...r.entry,position:1,order:i<4?100:30}}));
const afterPlan=await prepareNativeInjection(result,{records:afterRows},config,t=>t.length);
plan.entries.splice(0,plan.entries.length,...afterPlan.entries);
const after=await scope.getWorldInfoPrompt(['hello'],100,false,{});
assert(after.worldInfoAfter.startsWith('<ARCHIVE_LORE_RESPONSE_GUIDANCE>'));
assert.equal(after.worldInfoAfter.split('<ARCHIVE_LORE_RESPONSE_GUIDANCE>').length-1,1);
assert(after.worldInfoAfter.indexOf('</ARCHIVE_LORE_RESPONSE_GUIDANCE>')<after.worldInfoAfter.indexOf('<ARCHIVE_LORE>'));
assert(!after.worldInfoAfter.includes('[Archive Lore'));
assert.equal(after.worldInfoAfter.split('<ARCHIVE_LORE>').length-1,1);
assert.equal(after.worldInfoAfter.split('</ARCHIVE_LORE>').length-1,1);
assert.equal(rendered.filter(e=>e.world==='Memory').length,8);
assert(rendered.filter(e=>e.world==='Memory').every(e=>scope.strategyIcon(e)==='🟢'));
for(let i=0;i<8;i++)assert.equal(after.worldInfoAfter.split(`Fact ${i}.`).length-1,1);
// An ordinary native record between recalled records must stay outside their tags.
normal.position=1;normal.order=50;
const split=await scope.getWorldInfoPrompt(['hello'],100,false,{});
assert.equal(split.worldInfoAfter.split('<ARCHIVE_LORE>').length-1,2);
assert(split.worldInfoAfter.includes('</ARCHIVE_LORE>\nordinary\n<ARCHIVE_LORE>'));
assert.equal(rendered.filter(e=>e.world==='Memory').length,8);
normal.position=0;normal.order=1;

// A subsequent generation does not keep any recalled entry or change ordinary WI.
enabled=false;generation++;
const next=await scope.getWorldInfoPrompt(['next'],100,false,{});
assert.equal(next.worldInfoBefore,'ordinary');assert.equal(rendered.length,1);
console.log('PASS: actual SillyTavern release WI assembly + actual WorldInfoInfo handler; 8 position modes, shared wrappers, ordinary-entry boundaries, real strategy icons, native budget, exact excerpts, and next-turn clearing.');
