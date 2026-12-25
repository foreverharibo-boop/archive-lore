// SPDX-License-Identifier: AGPL-3.0-only
import { assertSoloChat } from './lore-solo-chat.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {EVENT_FIELD,captureEventSources,bookmarkEvents,recentEventCandidates,withEventSchema,attachEventBookmarks} from './lore-recent-events.js';
import {fitRecentInjection,formatRecentEvents} from './lore-recent-injection.js';
import {normalizeSettings} from './lore-core.js';
import {createLoreController} from './lore-controller.js';

function fixture() {
    const messages=Array.from({length:8},(_,i)=>({mes:`Message ${i}`,name:'Character',is_system:i<6,send_date:`date-${i}`}));
    const content='They argued about lateness.\n\nThe bus had broken down. They apologized and reconciled.\n\nThey chose a weekend destination.';
    const descriptors=[{start:1,end:3,paragraphStart:0,paragraphEnd:1},{start:4,end:5,paragraphStart:2,paragraphEnd:2}];
    const meta=bookmarkEvents(content,descriptors,captureEventSources(messages,'chat',messages.map((_,i)=>i)),0,7);
    const entry={uid:0,comment:'One long memory',content,[EVENT_FIELD]:meta};
    const row={id:'book:0',book:'book',entry},context={key:'chat',messages};
    return {messages,content,descriptors,meta,entry,row,context,candidates:()=>recentEventCandidates([row],context)};
}
test('several paragraphs remain an exact, atomic event; latest source end wins',()=>{
    const f=fixture(),result=f.candidates();
    assert.equal(f.meta.status,'ready');assert.equal(result.units.length,2);
    assert.equal(result.units[0].source.end,5);
    assert.equal(result.units[1].text,'They argued about lateness.\n\nThe bus had broken down. They apologized and reconciled.');
});
test('current room uses hiding flags; the same book in another room carries saved events',()=>{
    const f=fixture();f.messages[4].is_system=false;
    assert.equal(f.candidates().units.length,2);
    f.messages[5].is_system=false;assert.equal(f.candidates().units.length,1);
    f.context.key='other';const inherited=f.candidates().units;
    assert.equal(inherited.length,2);assert(inherited.every(u=>u.inherited && u.sourceKey==='chat'));
});

test('current-room events win the unchanged recent budget and inherited source numbers do not reorder new events',async()=>{
    const old=fixture();old.entry.ARCHIVE_LORE_collectedAt='2026-01-01T00:00:00Z';
    const messages=[{mes:'They arrived at their destination.',name:'Narrator',send_date:'new',is_system:true}];
    const key='new-room',text=messages[0].mes;
    const current={id:'book:1',book:'book',entry:{uid:1,content:text,comment:'Arrival',
        [EVENT_FIELD]:bookmarkEvents(text,[{start:0,end:0,paragraphStart:0,paragraphEnd:0}],captureEventSources(messages,key,[0]),0,0)}};
    const before=JSON.stringify([old.row,current]);
    const candidates=recentEventCandidates([old.row,current],{key,messages}).units;
    assert.equal(candidates[0].entryId,current.id);assert.equal(candidates[0].inherited,false);
    assert(candidates.slice(1).every(u=>u.inherited&&u.sourceKey==='chat'));
    const rendered=formatRecentEvents(candidates);
    assert(rendered.indexOf('They argued')<rendered.indexOf('They chose'));
    assert(rendered.indexOf('They chose')<rendered.indexOf(text));assert.match(rendered,/previous chat source messages/);
    const exact=formatRecentEvents([candidates[0]]).length;
    const result=await fitRecentInjection([],candidates,normalizeSettings({recentEventsEnabled:true,injectionTokens:exact*2,recentEventsPercent:50}),t=>t.length);
    assert.equal(result.units.length,1);assert.equal(result.units[0].entryId,current.id);
    assert.ok(result.recentTokens<=result.recentLimit);assert.ok(result.tokens<=exact*2);
    assert.equal(JSON.stringify([old.row,current]),before);
});

test('inherited rooms use saved collection chronology, not unrelated message counts, and corrupt metadata stays excluded',()=>{
    const a=fixture(),b=fixture();a.entry.ARCHIVE_LORE_collectedAt='2025-01-01';b.entry.ARCHIVE_LORE_collectedAt='2026-01-01';
    b.meta.key='later-room';b.entry.uid=1;b.row.id='book:1';
    const units=recentEventCandidates([a.row,b.row],{key:'new',messages:[]}).units;
    assert.equal(units[0].sourceKey,'later-room');
    b.meta.events[0].hashes=[];const result=recentEventCandidates([b.row],{key:'new',messages:[]});
    assert.equal(result.units.length,1);assert.equal(result.skipped[0].reason,'invalid-bookmarks');
});

test('already-copied branches do not inherit events past the copied transcript boundary',()=>{
    const f=fixture();
    const result=recentEventCandidates([f.row],{key:'branch',messages:f.messages.slice(0,4),branchCopies:{book:'chat'}});
    assert.equal(result.units.length,1);assert.equal(result.units[0].source.end,3);
    assert.equal(result.skipped[0].reason,'branch-cutoff');
});

test('an already-created new chat retrieves inherited standalone events without AI or re-embedding',async()=>{
    const f=fixture(),{sourceRange}=await import('./lore-core.js');
    f.entry.archiveLore={source:sourceRange(f.messages,0,7),collectedAt:'2026-01-01'};
    const host={settings:()=>normalizeSettings({recentEventsEnabled:true,recentEventsPercent:100,injectionTokens:2000}),
        context:()=>({key:'already-moved',messages:[{mes:'Continue here.',is_user:true}]}),books:()=>['book'],loadBook:async()=>({entries:{0:f.entry}}),
        store:{get:async()=>null},ask:async()=>{throw Error('Unexpected AI');},embed:async()=>{throw Error('Unexpected embedding');},countTokens:t=>t.length};
    const result=await createLoreController(host).recall();assert.equal(result.units.length,2);
    assert(result.units.every(u=>u.inherited));assert.match(result.text,/They chose/);
});
test('source edits invalidate only the affected event, and pure index shifts relocate',()=>{
    const f=fixture();f.messages[4].mes='Changed on reroll';
    assert.equal(f.candidates().units.length,1);assert.equal(f.candidates().units[0].source.end,3);
    f.messages.splice(0,1);const remaining=f.candidates().units;
    assert.equal(remaining.length,1);assert.deepEqual(remaining[0].source,{start:0,end:2});
});
test('source deletion, edited saved body, ambiguous duplicates and legacy never guess bookmarks',()=>{
    const f=fixture();f.messages.splice(2,1);assert.equal(f.candidates().units.length,1);
    f.entry.content+=' New text';assert.equal(f.candidates().units.length,0);
    const duplicate=fixture();duplicate.messages.push(...structuredClone(duplicate.messages));assert.equal(duplicate.candidates().units.length,0);
    delete f.entry[EVENT_FIELD];assert.equal(f.candidates().skipped[0].reason,'legacy');
});
test('invalid AI indices or missing supplied source exclude only affected independent events',()=>{
    const f=fixture(),snapshot=captureEventSources(f.messages,'chat',[0,1,3,4,5,6,7]);
    const partial=bookmarkEvents(f.content,f.descriptors,snapshot,0,7);
    assert.equal(partial.status,'ready');assert.equal(partial.partial,true);
    assert.deepEqual(partial.events.map(e=>e.start),[4]);
    for(const events of [[{start:0,end:99,paragraphStart:0,paragraphEnd:2}],
        [{start:0,end:1,paragraphStart:0,paragraphEnd:2},{start:2,end:3,paragraphStart:2,paragraphEnd:2}]]) {
        assert.equal(bookmarkEvents(f.content,events,captureEventSources(f.messages,'chat',f.messages.map((_,i)=>i)),0,7).status,'invalid');
    }
    assert.equal(f.entry.content,f.content);
});

test('a bad middle paragraph leaves exact independent paragraphs before and after it usable',()=>{
    const f=fixture(),snapshot=captureEventSources(f.messages,'chat',f.messages.map((_,i)=>i));
    f.entry[EVENT_FIELD]=bookmarkEvents(f.content,[
        {start:4,end:5,paragraphStart:2,paragraphEnd:2},
        {start:2,end:99,paragraphStart:1,paragraphEnd:1},
        {start:0,end:1,paragraphStart:0,paragraphEnd:0}],snapshot,0,7);
    const result=f.candidates();
    assert.deepEqual(result.units.map(u=>u.text),[f.content.split('\n\n')[2],f.content.split('\n\n')[0]]);
    assert.equal(f.entry[EVENT_FIELD].uncoveredParagraphs,1);
    assert(result.skipped.some(s=>s.reason==='partial-bookmarks'));
    assert.equal(f.entry.content,f.content);
});

test('conflicting overlapping bookmarks are isolated, exact duplicates count once, legacy invalid prefixes remain readable',()=>{
    const f=fixture(),snapshot=captureEventSources(f.messages,'chat',f.messages.map((_,i)=>i));
    const valid=f.descriptors[1];
    const meta=bookmarkEvents(f.content,[{...f.descriptors[0]},{start:2,end:3,paragraphStart:1,paragraphEnd:1},valid,valid],snapshot,0,7);
    assert.equal(meta.events.length,1);assert.equal(meta.events[0].start,4);
    f.entry[EVENT_FIELD]={...f.meta,status:'invalid',events:[f.meta.events[0]]};
    const before=JSON.stringify(f.entry);
    assert.equal(f.candidates().units.length,1);assert.equal(JSON.stringify(f.entry),before);
    f.messages[2].mes='Edited';assert.equal(f.candidates().units.length,0);
});

test('whitespace differences deduplicate the same source without losing selected dependencies',async()=>{
    const f=fixture(),recent=f.candidates().units,config=normalizeSettings({recentEventsEnabled:true,recentEventsPercent:50,injectionTokens:3000});
    const root={entryId:f.row.id,index:10,title:'Selected',text:recent[1].text.replace(/\s+/g,' ')};
    let result=await fitRecentInjection([root],recent,config,t=>t.length);
    assert.equal(result.text.split('They argued').length,2);
    const dependency={entryId:'other',index:0,title:'Cause',text:'A previously unresolved promise explained their disagreement.'};
    result=await fitRecentInjection([{...root,requiredContext:[dependency]}],recent,config,t=>t.length);
    assert(result.text.includes(dependency.text));assert(result.text.includes(root.text));
    assert.equal(result.text.split('They argued').length,2);assert(result.tokens<=config.injectionTokens);
});

test('partial overlap preserves both complete events; an unfittable group cannot evict recent facts',async()=>{
    const f=fixture(),recent=[f.candidates().units[1]],config=normalizeSettings({recentEventsEnabled:true,recentEventsPercent:50,injectionTokens:2000});
    const root={entryId:f.row.id,index:10,title:'Selected',text:'They apologized and reconciled. They renewed their promise to write each week.'};
    let result=await fitRecentInjection([root],recent,config,t=>t.length);
    assert.equal(result.text.split('They apologized and reconciled.').length,3);
    assert(result.text.includes(root.text));assert(result.text.includes(recent[0].text));assert(result.recentTokens>0);
    assert(!result.recentSkipped.some(row=>row.reason==='duplicate'));
    result=await fitRecentInjection([{...root,requiredContext:[{entryId:'other',index:0,title:'Long',text:'Required cause. '.repeat(1000)}]}],recent,config,t=>t.length);
    assert(result.text.includes(recent[0].text));assert(result.recentTokens>0);
    assert(result.tokens<=config.injectionTokens);
});

for(const outcome of ['She later cancelled the delivery.','She later completed the delivery.'])
test(`partial overlap retains a distinct recent outcome: ${outcome}`,async()=>{
    const shared='Maren agreed to deliver the medicine to the palace.';
    const recent={entryId:'Book:1',index:0,title:'Delivery',text:shared+' '+outcome,source:{start:0,end:3},lane:'recent'};
    const search={entryId:'Book:1',index:1,title:'Delivery',text:shared+' She packed it in a wooden box.',priority:3};
    const before=structuredClone({recent,search});
    const config=normalizeSettings({recentEventsEnabled:true,recentEventsPercent:50,injectionTokens:10000});
    const result=await fitRecentInjection([search],[recent],config,t=>t.length);
    assert(result.recentText.includes(recent.text));assert(result.searchText.includes(search.text));
    assert(!result.recentSkipped.some(row=>row.reason==='duplicate'));assert(result.tokens<=config.injectionTokens);
    assert.deepEqual({recent,search},before);
});

test('a recent event fully contained in fitted search prose is removed without losing the longer event',async()=>{
    const recent={entryId:'Book:1',index:0,title:'Delivery',text:'Maren cancelled the delivery.',source:{start:0,end:3},lane:'recent'};
    const search={entryId:'Book:1',index:1,title:'Delivery',text:'The road flooded. Maren cancelled the delivery.',priority:3};
    const result=await fitRecentInjection([search],[recent],normalizeSettings({recentEventsEnabled:true,recentEventsPercent:50,injectionTokens:3000}),t=>t.length);
    assert.equal(result.text.split(recent.text).length,2);assert(result.searchText.includes(search.text));
    assert.equal(result.recentTokens,0);assert.equal(result.recentSkipped[0].reason,'duplicate');
});

test('freeing recent tokens cannot evict the search event that was supposed to replace it',async()=>{
    const recent={entryId:'Book:1',index:0,title:'Delivery',text:'Maren cancelled the delivery. '+ 'The road was flooded. '.repeat(3),source:{start:0,end:3},lane:'recent'};
    const covering={entryId:'Book:1',index:1,title:'Delivery',text:'She checked the route. '+recent.text,priority:2};
    const earlier={entryId:'Book:2',index:0,title:'Other',text:'Other details. '.repeat(24),priority:3};
    const config=normalizeSettings({mode:'embedding',recentEventsEnabled:true,recentEventsPercent:50,injectionTokens:400});
    const format=units=>units.map(u=>u.text).join('\n');
    const result=await fitRecentInjection([earlier,covering],[recent],config,t=>t.length,{recent:format,search:format});
    assert(result.recentText.includes(recent.text));assert(result.searchText.includes(covering.text));
    assert(!result.text.includes(earlier.text));assert(!result.recentSkipped.some(row=>row.reason==='duplicate'));
    assert(result.tokens<=config.injectionTokens);
});

test('similar but distinct statements and unrelated entry identities are not guessed to be duplicates',async()=>{
    const f=fixture(),recent=[f.candidates().units[0]],config=normalizeSettings({recentEventsEnabled:true,recentEventsPercent:50,injectionTokens:3000});
    for(const root of [{entryId:f.row.id,index:10,title:'Other fact',text:'They had not chosen a weekend destination.'},
        {entryId:'different-entry',index:10,title:'Other source',text:recent[0].text}]){
        const result=await fitRecentInjection([root],recent,config,t=>t.length);
        assert(result.units.some(u=>u.lane==='recent'));assert(result.searchText.includes(root.text));
    }
});
test('schema extension does not mutate normal or date schema; date entries use their own ranges',()=>{
    const schema={value:{required:['content'],properties:{content:{type:'string'}}}};
    assert(withEventSchema(schema).value.properties.events);assert.equal(schema.value.properties.events,undefined);
    const f=fixture(),result={dateMemories:[{content:'First event.',metadata:{sceneRange:'0-2'}},{content:'Second event.',metadata:{sceneRange:'3-5'}}]};
    attachEventBookmarks(result,{memories:[{events:[{start:1,end:2,paragraphStart:0,paragraphEnd:0}]},{events:[{start:1,end:2,paragraphStart:0,paragraphEnd:0}]}]},captureEventSources(f.messages,'chat',f.messages.map((_,i)=>i)));
    assert.equal(result.dateMemories[0].metadata[EVENT_FIELD].status,'ready');
    assert.equal(result.dateMemories[1].metadata[EVENT_FIELD].status,'invalid');
});
test('skip an oversized latest bundle, keep smaller ones, order injected events chronologically',async()=>{
    const f=fixture(),units=f.candidates().units;
    const huge={...units[0],text:'Huge '.repeat(500),id:'huge',source:{start:8,end:9}};
    const config=normalizeSettings({recentEventsEnabled:true,recentEventsPercent:70,injectionTokens:1200});
    const result=await fitRecentInjection([], [huge,...units],config,t=>t.length);
    assert(!result.text.includes('Huge'));assert.equal(result.recentSkipped[0].reason,'budget');
    assert(result.text.indexOf('They argued')<result.text.indexOf('They chose'));
    assert.equal(result.units.length,2);assert(result.tokens<=1200);assert(result.recentTokens<=840);
});
test('unused reservation goes to search, duplicate groups are removed whole, combined cap includes wrappers',async()=>{
    const f=fixture(),recent=f.candidates().units;
    const duplicate={id:'u0',entryId:f.row.id,index:0,text:'They argued about lateness.',title:'One long memory',requiredContext:[]};
    const search={id:'u1',entryId:'other',index:0,text:'Other relevant memory. '.repeat(20),title:'Other',requiredContext:[]};
    const config=normalizeSettings({recentEventsEnabled:true,recentEventsPercent:50,injectionTokens:1400});
    const result=await fitRecentInjection([duplicate,search],recent,config,t=>t.length);
    assert.equal(result.text.split('They argued about lateness.').length,2);
    assert(result.text.includes(search.text));assert(result.tokens<=1400);
    assert.equal(result.tokens,result.text.length);
    const empty=await fitRecentInjection([search],[],config,t=>t.length);
    assert(empty.text.includes(search.text));assert.equal(empty.recentTokens,0);
});
test('disabled is the existing path; enabled with too small allowance never cuts a paragraph',async()=>{
    const f=fixture(),units=f.candidates().units;
    const disabled=await fitRecentInjection([],units,normalizeSettings({}),t=>t.length);
    assert.equal(disabled.text,'');
    const small=await fitRecentInjection([],units,normalizeSettings({recentEventsEnabled:true,recentEventsPercent:1,injectionTokens:256}),t=>t.length);
    assert.equal(small.text,'');assert.equal(small.recentSkipped.length,2);
    await assert.rejects(fitRecentInjection([],units,normalizeSettings({recentEventsEnabled:true}),()=>NaN));
});
test('real recall injects unindexed hidden events without calling AI, and unhide takes effect next time',async()=>{
    const f=fixture();let aiCalls=0;
    const host={settings:()=>normalizeSettings({recentEventsEnabled:true,recentEventsPercent:50,injectionTokens:2000}),
        context:()=>f.context,books:()=>['book'],loadBook:async()=>({entries:{0:f.entry}}),
        store:{get:async()=>null},ask:async()=>{aiCalls++;throw Error('Unexpected AI');},
        embed:async()=>{throw Error('Unexpected embedding');},countTokens:async t=>t.length};
    const controller=createLoreController(host),result=await controller.recall();
    assert(result.text.includes('They chose'));assert.equal(aiCalls,0);assert.equal(result.units.length,2);
    f.messages.forEach(m=>m.is_system=false);
    const visible=await controller.recall();assert.equal(visible.text,'');assert.equal(aiCalls,0);
});
test('all-hidden chats still receive recent events and no search call',async()=>{
    const f=fixture();f.messages.forEach(m=>m.is_system=true);
    const host={settings:()=>normalizeSettings({recentEventsEnabled:true,recentEventsPercent:100,injectionTokens:2000}),
        context:()=>f.context,books:()=>['book'],loadBook:async()=>({entries:{0:f.entry}}),countTokens:t=>t.length};
    const result=await createLoreController(host).recall();assert.equal(result.units.length,2);
});

test('server client refits recent events with current hiding state and the actual tokenizer',async()=>{
    const {createServerController,serverChatSnapshot}=await import('./lore-server.js');
    for(const unhide of [false,true]){
        const f=fixture(),settings=normalizeSettings({recentEventsEnabled:true,recentEventsPercent:50,injectionTokens:1000});
        const initial=await fitRecentInjection([],f.candidates().units,settings,t=>Math.ceil(t.length/3));
        const controller=createServerController({local:{},enabled:()=>true,settings:()=>settings,context:()=>f.context,
            input:async()=>({settings,context:serverChatSnapshot(f.context)}),sync:async()=>{},countTokens:async t=>t.length,
            call:async route=>{
                if(route==='/jobs/list')return [];
                if(route==='/jobs')return {id:'recent-job',status:'queued'};
                if(unhide)f.messages.forEach(m=>m.is_system=false);
                return {id:'recent-job',kind:'recall',status:'completed',result:{core:'',lastRecall:{...initial,records:[f.row],timings:{}}}};
            }});
        const result=await controller.recall();
        assert(result.tokens<=1000);assert((result.recentTokens||0)<=500);
        if(unhide)assert.equal(result.text,'');else assert.equal(result.units.filter(u=>u.lane==='recent').length,2);
    }
});

test('injection viewer separates recent events from related search in the same entry',async()=>{
    const {injectionSnapshot}=await import('./lore-injection-view.js');
    const f=fixture(),recent=f.candidates().units[0],search={entryId:f.row.id,index:0,text:'They argued about lateness.',title:f.entry.comment};
    const result=await fitRecentInjection([search],[recent],normalizeSettings({recentEventsEnabled:true,recentEventsPercent:50,injectionTokens:2000}),t=>t.length);
    const snapshot=await injectionSnapshot({key:'chat',result,recall:{...result,records:[f.row]},settings:{},countTokens:t=>t.length});
    assert.deepEqual(snapshot.rows.map(r=>r.kind),['최근 사건','검색 기억']);
    assert(snapshot.recentReport.includes('최근 사건 1개'));assert.equal(snapshot.text,result.text);
});

test('actual native compiler captures original fingerprints and entry save retains bookmarks',async()=>{
    const {readFileSync}=await import('node:fs');
    const {recentContextKey}=await import('./lore-recent-events.js');
    const extract=(file,name)=>{
        const src=readFileSync(new URL(file,import.meta.url),'utf8'),a=src.indexOf('function '+name+'(');
        return src.slice(a,src.indexOf('\n}',a)+2);
    };
    const chat=[{name:'User',mes:' first ',is_user:true},{name:'Bot',mes:'hidden',is_system:true},{name:'Bot',mes:'third'}];
    const deps={assertSoloChat,chat,globalThis:{archiveLoreFork:true},extension_settings:{archiveLore:{recentEventsEnabled:true}},
        cleanSpeakerName:n=>n,cleanMessageContent:t=>t.trim(),createGroupParticipantResolver:()=>null,
        translate:t=>t,MODULE_NAME:'test',name1:'User',name2:'Bot',getCurrentMemoryBooksContext:()=>({}),
        getContext:()=>({chatId:'chat',characterId:0,characters:[{avatar:'bot.png'}]}),
        captureEventSources,recentContextKey,EVENT_FIELD};
    const compile=Function(...Object.keys(deps),'return ('+extract('./chatcompile.js','compileScene')+')')(...Object.values(deps));
    const result=compile({sceneStart:0,sceneEnd:2,chatId:'chat'});
    assert.deepEqual(result.metadata[EVENT_FIELD].messages.map(m=>m.index),[0,2]);
    assert.equal(result.metadata[EVENT_FIELD].key,JSON.stringify(['bot.png','chat']));
    assert.equal(result.metadata[EVENT_FIELD].messages[0].hash,captureEventSources(chat,'chat',[0]).messages[0].hash);
    const saveDeps={EVENT_FIELD,structuredClone,extractNumberFromTitle:()=>1,applyLorebookEntrySettings(){},applyMemoryCharacterFilter(){}};
    const populate=Function(...Object.keys(saveDeps),'return ('+extract('./addlore.js','populateLorebookEntry')+')')(...Object.values(saveDeps));
    const f=fixture(),entry={};
    populate(entry,{content:f.content,metadata:{sceneRange:'0-7',chatId:'chat',[EVENT_FIELD]:f.meta}},'Title',{});
    assert.deepEqual(entry[EVENT_FIELD],f.meta);assert.notEqual(entry[EVENT_FIELD],f.meta);
    assert.equal(entry.content,f.content);assert.equal(entry.ARCHIVE_LORE_end,7);
});
