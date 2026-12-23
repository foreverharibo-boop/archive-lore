// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {createBookStateManager,bookStateOwner,copyBookState} from './lore-book-state.js';
import {createLegacyStateReader} from './lore-state-legacy.js';
import {STATE_KEY,blankState,evidenceFor,applyStateResponse,currentStates,linkStates} from './lore-state-index.js';
import {EVENT_FIELD,bookmarkEvents,captureEventSources,recentEventCandidates} from './lore-recent-events.js';
import {entryId} from './lore-core.js';

function fixture(){
    const messages=['Maren is the palace cook.','Maren retired from palace service.'].map((mes,i)=>({mes,name:'Narrator',send_date:String(i),is_system:true}));
    const key=JSON.stringify(['char.png','old']);
    const entries=Object.fromEntries(messages.map((m,uid)=>[uid,{uid,content:m.mes,comment:'Memory '+uid,ARCHIVE_LORE_chatId:'old',ARCHIVE_LORE_start:uid,ARCHIVE_LORE_end:uid,
        ARCHIVE_LORE_collectedAt:`2026-01-0${uid+1}T00:00:00Z`,[EVENT_FIELD]:bookmarkEvents(m.mes,[{start:uid,end:uid,paragraphStart:0,paragraphEnd:0}],captureEventSources(messages,key,[0,1]),uid,uid)}]));
    let doc=blankState();
    for(let i=0;i<2;i++)doc=applyStateResponse(doc,{changes:[{id:doc.changes[0]?.id,source:0,type:'person',subject:'Maren',facet:'story role',aliases:['Maren'],
        status:i?'Retired':'Cook',description:messages[i].mes,scope:'durable',temporal:'current',confirmed:true,quote:messages[i].mes}]},
        [{text:messages[i].mes,evidence:evidenceFor('Book',entries[i],messages)}]);
    let book='Book',context={key,chatId:'old',messages,metadata:{[STATE_KEY]:doc}},fail=false;
    const books={Book:{entries},Other:{entries:{}}};
    const host={context:()=>context,target:()=>book,books:()=>[book],bookExists:n=>!!books[n],loadBook:async n=>structuredClone(books[n]),
        saveBook:async(n,data)=>{if(fail)throw Error('disk');books[n]=structuredClone(data);},writeLane:async(_n,fn)=>fn(),
        ask:async(_prompt,payload)=>({changes:payload.sources.map((s,source)=>({source,id:payload.known[0]?.id,type:'person',subject:'Maren',facet:'story role',aliases:['Maren'],
            status:'Returned',description:s.text,scope:'durable',temporal:'current',confirmed:true,quote:s.text}))}),
    };
    return {host,books,doc,messages,key,manager:createBookStateManager(host),set book(v){book=v;},get context(){return context;},set context(v){context=v;},set fail(v){fail=v;}};
}

test('legacy state moves to book metadata, survives another room and reload, and different books stay separate',async()=>{
    const f=fixture(),original=structuredClone(f.context.metadata);
    let view=await f.manager.resolve();assert.equal(view.states[0].status,'Retired');
    assert.equal(f.books.Book[STATE_KEY].bookScope.name,'Book');assert.deepEqual(f.context.metadata,original);
    f.context={key:'new-room',chatId:'new',messages:[],metadata:{}};
    assert.equal((await createBookStateManager(f.host).resolve()).states[0].status,'Retired');
    f.book='Other';assert.equal((await f.manager.resolve()).states.length,0);
    f.book='Book';assert.equal((await f.manager.resolve()).states[0].status,'Retired');
    assert.equal(Object.keys(f.books.Book.entries).length,2);
});

test('new-room collection updates the shared profile; removing its source restores the older confirmed state',async()=>{
    const f=fixture();await f.manager.resolve();
    const message={mes:'Maren returned to palace service.',name:'Narrator',send_date:'new'};
    f.context={key:'new-room',chatId:'new',messages:[message],metadata:{}};
    f.books.Book.entries[2]={uid:2,content:message.mes,comment:'Return',ARCHIVE_LORE_chatId:'new',ARCHIVE_LORE_start:0,ARCHIVE_LORE_end:0,ARCHIVE_LORE_collectedAt:'2026-01-03T00:00:00Z'};
    await f.manager.run({book:'Book',range:{start:0,end:0},ids:new Set(['2'])});
    assert.equal((await f.manager.resolve()).states[0].status,'Returned');
    f.context={key:f.key,chatId:'old',messages:f.messages,metadata:{}};
    assert.equal((await f.manager.resolve()).states[0].status,'Returned');
    delete f.books.Book.entries[2];assert.equal((await f.manager.resolve()).states[0].status,'Retired');
});

test('book reset and toggles remain authoritative instead of resurrecting old chat copies',async()=>{
    const f=fixture();await f.manager.resolve();await f.manager.toggle(false);
    assert.equal((await createBookStateManager(f.host).resolve()).states.length,0);
    await f.manager.toggle(true);await f.manager.reset();
    assert.equal((await createBookStateManager(f.host).resolve()).states.length,0);
    assert.equal(f.context.metadata[STATE_KEY].changes.length,2);
});

test('branch copies prune parent future states and recent bookmarks and rebind state evidence to the copied book',async()=>{
    const f=fixture();await f.manager.resolve();
    await f.manager.edit(f.doc.changes[0].id,{status:'Retired manually',manual:true});
    const copy=copyBookState(f.books.Book,{sourceName:'Book',copyName:'Copy',parentChatId:'old',messages:f.messages.slice(0,1)});
    assert.equal(copy[STATE_KEY].changes.length,1);
    assert.equal(copy.entries[1][EVENT_FIELD].events.length,0);
    const rows=new Map(Object.values(copy.entries).map(e=>[entryId('Copy',e.uid),e]));
    assert.equal(currentStates(copy[STATE_KEY],[],rows,bookStateOwner('Copy'))[0].status,'Cook');
    assert.equal(f.books.Book[STATE_KEY].changes.length,2);
    f.books.Copy=copy;f.book='Copy';await f.manager.reset();
    f.book='Book';assert.equal((await f.manager.resolve()).states[0].status,'Retired manually');
});

test('renaming a book retains profiles, and backup restore validates against its own saved evidence',async()=>{
    const f=fixture();await f.manager.resolve();const backup=f.manager.backup();
    f.books.Renamed=f.books.Book;delete f.books.Book;f.book='Renamed';
    assert.equal((await f.manager.resolve()).states[0].status,'Retired');
    await f.manager.reset();await f.manager.restore(backup);
    assert.equal((await f.manager.resolve()).states[0].status,'Retired');
    f.book='Other';await assert.rejects(f.manager.restore(backup),/근거/);
    assert.equal((await f.manager.resolve()).states.length,0);
});

test('another device changing the book during an edit is not overwritten',async()=>{
    const f=fixture();await f.manager.resolve();
    const manager=createBookStateManager({...f.host,ask:async()=>{
        f.books.Book[STATE_KEY].error='Other device saved';
        return {subject:'마렌',status:'요리사',description:'궁전의 요리사.'};
    }});
    await manager.resolve();
    await assert.rejects(manager.editEnglish(f.doc.changes[0].id,{status:'Chef',description:'Palace chef.'}),/다른 작업/);
    assert.equal(f.books.Book[STATE_KEY].error,'Other device saved');
});

test('Korean translation repair saves both languages to the linked book and survives a fresh manager',async()=>{
    const f=fixture();await f.manager.resolve();let calls=0;
    const manager=createBookStateManager({...f.host,ask:async(_prompt,payload)=>{
        calls++;assert.equal(payload.fields.description,'마렌은 은퇴한 궁전 요리사다.');
        return calls===1?{subject:'Maren',status:'Retired',description:'마렌은 은퇴했다.'}:
            {fields:{subject:'Maren',status:'Retired',description:'Maren is a retired palace cook.'}};
    }});
    const state=(await manager.resolve()).states[0];
    const before=structuredClone(f.books.Book.entries);
    await manager.editKorean(state.id,{subject:'마렌',status:'은퇴',description:'마렌은 은퇴한 궁전 요리사다.'});
    assert.equal(calls,2);assert.deepEqual(f.books.Book.entries,before);
    f.context={key:'new-room',chatId:'new',messages:[],metadata:{}};
    const reloaded=(await createBookStateManager(f.host).resolve()).states[0];
    assert.equal(reloaded.description,'Maren is a retired palace cook.');
    assert.equal(reloaded.ko.description,'마렌은 은퇴한 궁전 요리사다.');
});

test('failed save protects canonical data and manual overrides, and copied-book links cannot inject another book profile',async()=>{
    const f=fixture();await f.manager.resolve();const id=f.doc.changes[0].id;
    await f.manager.edit(id,{subject:'Maren',status:'Manual',description:'User correction.',manual:true});
    const before=structuredClone(f.books.Book);f.fail=true;
    await assert.rejects(f.manager.reset(),/disk/);assert.deepEqual(f.books.Book,before);f.fail=false;
    const view=await f.manager.lookup();assert.equal(view.states[0].status,'Manual');
    assert.equal(linkStates(view.states,[{entryId:entryId('Other',0),text:'Maren is here.'}]).length,0);
    assert.equal(linkStates(view.states,[{entryId:entryId('Book',0),text:'Maren is here.'}]).length,1);
});

test('background analysis can be applied to the origin book after switching to another book',async()=>{
    const f=fixture();await f.manager.resolve();let draft;
    const host={...f.host,snapshotAsk:()=>async(_p,payload)=>({changes:payload.sources.map((s,source)=>({source,type:'person',subject:'Cook',facet:'story role',aliases:['Cook'],
        status:'Staff',description:'Palace employee.',scope:'durable',temporal:'current',confirmed:true,quote:s.text}))})};
    const manager=createBookStateManager(host);manager.subscribeReady(value=>{draft=value;});
    await manager.run({stage:true,rebuild:true,personOnly:true});assert(draft);
    f.book='Other';f.context={key:'different',chatId:'other',messages:[],metadata:{}};
    await manager.selectBackground(draft,draft.states.map(s=>s.id));
    assert.equal(f.books.Other[STATE_KEY],undefined);
    f.book='Book';assert.equal((await manager.resolve()).states[0].subject,'Cook');
});

test('legacy reader finds the old chat from source metadata even after the user has moved to a fresh room',async()=>{
    const f=fixture(),calls=[];
    const read=createLegacyStateReader({headers:()=>({}),request:async(url,options)=>{calls.push(JSON.parse(options.body));return {ok:true,json:async()=>[{chat_metadata:{[STATE_KEY]:f.doc}}]};}});
    f.context={key:JSON.stringify(['char.png','new']),chatId:'new',messages:[],metadata:{}};
    const manager=createBookStateManager({...f.host,legacyStates:read});
    assert.equal((await manager.resolve()).states[0].status,'Retired');
    assert.equal(calls.length,1);assert.equal(calls[0].file_name,'old');
    await manager.resolve();assert.equal(calls.length,1);
});

test('reopening an unapplied saved draft keeps its identity and applies to the same book',async()=>{
    const f=fixture();await f.manager.resolve();
    await f.manager.run({stage:true,rebuild:true,personOnly:true});
    const reloaded=createBookStateManager(f.host);
    const first=await reloaded.resolve({includeDisabled:true});
    const preview=await reloaded.resolve({includeDisabled:true,previewRebuild:true});
    assert.equal(first.doc.task,preview.doc.task);
    await reloaded.applyDraft(first.doc.task,preview.states.map(s=>s.id));
    assert.equal(f.books.Book[STATE_KEY].task,null);
});

test('undo of a new room range does not remove equal-numbered source ranges from another room',async()=>{
    const f=fixture();await f.manager.resolve();
    f.context={key:'new-room',chatId:'new',messages:[{mes:'Maren returned.',name:'Narrator'}],metadata:{}};
    f.books.Book.entries[2]={uid:2,content:'Maren returned.',ARCHIVE_LORE_chatId:'new',ARCHIVE_LORE_start:0,ARCHIVE_LORE_end:0,ARCHIVE_LORE_collectedAt:'2026-01-03T00:00:00Z'};
    await f.manager.run({range:{start:0,end:0},ids:new Set(['2'])});
    await f.manager.prune({start:0,end:0});
    assert.equal((await f.manager.resolve()).states[0].status,'Retired');
    assert.equal(f.books.Book[STATE_KEY].changes.length,2);
});

test('historical analysis retains source-room provenance and disabled shared books skip automatic analysis',async()=>{
    const f=fixture();await f.manager.resolve();
    f.context={key:'new-room',chatId:'new',messages:[],metadata:{}};
    await f.manager.run({rebuild:true});
    assert(f.books.Book[STATE_KEY].changes.every(c=>c.evidence.originKey===f.key));
    f.books.Book[STATE_KEY].enabled=false;
    f.host.ask=async()=>{throw Error('Must not request analysis');};
    assert.equal(await createBookStateManager(f.host).run({range:{start:0,end:0}}),0);
});

test('viewing an untouched book does not persist empty state; an explicit toggle still saves',async()=>{
    const f=fixture();f.context={key:'fresh',chatId:'fresh',messages:[],metadata:{}};f.book='Other';
    const before=structuredClone(f.books.Other);
    await f.manager.restoreSaved();assert.deepEqual(f.books.Other,before);
    assert.equal((await f.manager.resolve()).states.length,0);assert.deepEqual(f.books.Other,before);
    await f.manager.toggle(false);assert.equal(f.books.Other[STATE_KEY].enabled,false);
    assert.equal((await createBookStateManager(f.host).resolve()).doc.enabled,false);
});

test('first state analysis from an unsaved empty index can stage and apply after switching books',async()=>{
    const f=fixture();f.context={...f.context,metadata:{}};let draft;
    const host={...f.host,snapshotAsk:()=>async(_p,payload)=>({changes:payload.sources.map((s,source)=>({source,type:'person',subject:'Cook',facet:'story role',aliases:['Cook'],status:'Staff',description:'Palace employee.',scope:'durable',temporal:'current',confirmed:true,quote:s.text}))})};
    const manager=createBookStateManager(host);manager.subscribeReady(value=>{draft=value;});
    await manager.resolve();assert.equal(f.books.Book[STATE_KEY],undefined);
    await manager.run({stage:true,rebuild:true,personOnly:true});assert(draft?.states.length);
    f.book='Other';f.context={key:'other',chatId:'other',messages:[],metadata:{}};
    await manager.selectBackground(draft,draft.states.map(s=>s.id));
    assert.equal(f.books.Other[STATE_KEY],undefined);
    f.book='Book';assert.equal((await manager.resolve()).states[0].subject,'Cook');
});
