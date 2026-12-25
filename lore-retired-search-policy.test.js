// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSettings,formatInjection,applyNativePolicy} from './lore-core.js';
import {formatRecentEvents,fitRecentInjection} from './lore-recent-injection.js';
import {selectionTask,selectionRequestPrompt} from './lore-selection-request.js';
import {selectionOutputSchema} from './lore-selection-output.js';
import {prepareNativeInjection} from './lore-native-injection.js';

test('legacy policies are ignored at runtime without mutating saved settings or other preferences',()=>{
    const retired={narrativeNotes:[{id:'old',text:'OLD NOTE'}],storySubjects:[{id:'old'}],mentionOnlyMemoryNames:['Maren'],excludedMemoryWords:['Maren'],characterSearchPolicies:{c:{}},searchPolicy:{version:2,subjects:[]}};
    const saved={...retired,injectionTokens:3456,recentEventsEnabled:true},before=structuredClone(saved);
    const config=normalizeSettings(saved);
    for(const key of Object.keys(retired))assert.equal(Object.hasOwn(config,key),false);
    assert.equal(config.injectionTokens,3456);assert.equal(config.recentEventsEnabled,true);assert.deepEqual(saved,before);
    assert.deepEqual(normalizeSettings(JSON.parse(JSON.stringify(saved))),config);
});

test('selection requests and structured outputs never ask for retired note linkage',()=>{
    const config={...normalizeSettings({mode:'questions'}),narrativeNotes:[{id:'old',text:'OLD NOTE'}],storySubjects:[{id:'old',aliases:['Maren'],note:'OLD NOTE'}]};
    assert.deepEqual(selectionTask(config,'Current dialogue','Context',['Where?']),{questions:['Where?']});
    for(const repair of [false,true])assert.doesNotMatch(selectionRequestPrompt(config,repair),/noteIds|CURRENT STORY NOTES|CURRENT NAMED STORY CONTEXT/);
    const schema=selectionOutputSchema({selectionFormat:'ranked',memories:[{id:'u0',text:'Source'}],narrativeNotes:config.narrativeNotes});
    assert.doesNotMatch(JSON.stringify(schema),/noteIds|OLD NOTE/);
});

test('old server/cached notes cannot reach search, recent or native injection slots',async()=>{
    const note={id:'old',text:'OLD NOTE'},row={id:'Book:1',book:'Book',entry:{uid:1,comment:'Memory',content:'Maren baked a pie.',position:1,order:100}};
    const unit={entryId:row.id,index:0,title:'Memory',text:row.entry.content,narrativeNotes:[note]};
    const recent={...unit,lane:'recent',source:{start:0,end:1}};
    assert.doesNotMatch(formatInjection([unit]),/OLD NOTE|current_story/);
    assert.doesNotMatch(formatRecentEvents([recent]),/OLD NOTE|current_story/);
    const config=normalizeSettings({recentEventsEnabled:true,recentEventsPercent:50,injectionTokens:3000});
    const fitted=await fitRecentInjection([unit],[recent],config,t=>t.length);
    assert.equal(fitted.text.split('Maren baked a pie.').length,2);
    const result={...fitted,core:'',books:['Book'],selected:new Set([row.id])};
    const plan=await prepareNativeInjection(result,{...result,records:[row]},config,t=>t.length);
    for(const entry of plan.entries)assert.doesNotMatch(entry.content,/OLD NOTE|current_story/);
    const lists={entries:[{world:'Book',uid:1,constant:true,content:row.entry.content}]};
    applyNativePolicy(lists,{enabled:true,keywordActivation:true,books:['Book'],messages:[],mentionOnlyMemoryNames:['Maren'],excludedMemoryWords:['Maren']});
    assert.equal(lists.entries[0].content,row.entry.content);assert.notEqual(lists.entries[0].disable,true);
});
