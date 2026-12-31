// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import { STATE_KEY, blankState, evidenceFor, applyStateResponse, currentStates, isVerifiedState,
    linkStates, pruneState, rebindStateBooks, validEvidence, formatStates } from './lore-state-index.js';
import { createStateManager } from './lore-state-manager.js';
import { createStateSaveStore } from './lore-state-save-store.js';
import { createHash } from 'node:crypto';
import { fitWithStates, stateProjection, projectedText } from './lore-state-recall.js';
import { fitInjection, entryId } from './lore-core.js';
import { prepareNativeInjection } from './lore-native-injection.js';

const messages=['Maren worked at the palace.','Maren left for home.','Maren came back.',
    'Osric injured his knee.','Osric recovered.','A trip was promised.','The trip was canceled.',
    'The case was open.','The case was resolved.','She had the ring.','She returned the ring.',
    'Earlier, Maren had left.','Maren died.'].map((mes,i)=>({mes,send_date:String(i),name:'Narrator'}));
const entries=messages.map((m,i)=>({uid:i,comment:'Memory '+i,content:m.mes,archiveLoreMemory:true,ARCHIVE_LORE_start:i,ARCHIVE_LORE_end:i,ARCHIVE_LORE_chatId:'one'}));
const book='book';
const rows=new Map(entries.map(e=>[entryId(book,e.uid),e]));
const input=i=>({text:messages[i].mes,evidence:evidenceFor(book,entries[i],messages)});
const update=(doc,i,options)=>applyStateResponse(doc,{changes:[{source:0,confirmed:true,temporal:'current',scope:options.type==='event'?'major':'durable',quote:messages[i].mes,...options}]},[input(i)]);
const person={subject:'Maren',facet:'whereabouts',type:'person'};
const latest=(doc,chat=messages,books=rows)=>currentStates(doc,chat,books);
const unit=(i,index=0)=>({entryId:entryId(book,i),index,text:entries[i].content,title:entries[i].comment,source:{start:i,end:i}});

test('person links follow the selected passage, not all people sharing its source or title',()=>{
    const id=entryId(book,99);
    const evidence={anchors:[{id}]};
    const states=[
        {id:'maren',type:'person',subject:'Maren',aliases:['Maren'],facet:'whereabouts',
            history:[{quote:'She left for home.',evidence}]},
        {id:'osric',type:'person',subject:'Osric',aliases:['Osric'],facet:'story role',
            history:[{quote:'Osric works as a guard.',evidence}]},
    ];
    const books=new Map([[id,{content:'Maren brought pie. She left for home. Osric works as a guard.'}]]);
    const select=text=>linkStates(states,[{entryId:id,title:'Maren and Osric',text}],books).map(s=>s.id);
    assert.deepEqual(select('Maren brought pie.'),['maren']);
    assert.deepEqual(select('She left for home.'),['maren']);
    assert.deepEqual(select('The story role and whereabouts were discussed.'),[]);
    assert.deepEqual(select('Osric works as a guard.'),['osric']);
    assert.deepEqual(select('Maren and Osric shared a meal.'),['maren','osric']);
    const merged=entryId(book,100);
    books.set(merged,{archiveLoreSourceEntryUids:[99]});
    assert.deepEqual(linkStates(states,[{entryId:merged,text:'Maren brought pie.'}],books).map(s=>s.id),['maren']);
    assert.deepEqual(linkStates(states,[{entryId:merged,text:'The weather was mild.'}],books),[]);
});

test('always-injected cores only link mentioned people and do not retain prior turn matches',()=>{
    const state={id:'maren',type:'person',subject:'Maren',aliases:['Maren'],facet:'story role',history:[]};
    const view={states:[state],books:new Map()};
    const core={entryId:'core',text:'Maren left the palace.'};
    const projection=stateProjection(view,[],[core]);
    assert.match(projectedText(projection,[core]),/Maren/);
    assert.equal(projectedText(projection,[]),'');
    const unrelated={entryId:'core',text:'The travellers continued alone.'};
    assert.equal(projectedText(stateProjection(view,[],[unrelated]),[unrelated]),'');
});

test('manual analyses stage a draft and apply only selected records without removing existing states',async()=>{
    const old=update(blankState(),0,{...person,status:'Old status',description:'Previously saved'});
    const metadata={[STATE_KEY]:old};
    const manager=createStateManager({context:()=>({key:'one',chatId:'one',messages,metadata,save:async()=>{}}),
        books:()=>[book],bookExists:()=>true,loadBook:async()=>({entries:entries.slice(0,2)}),
        ask:async(_prompt,{sources})=>({changes:sources.map(({text,source})=>({...person,subject:'Candidate '+source,
            status:'Verified',description:'A confirmed fact',scope:'durable',temporal:'current',confirmed:true,source,quote:text}))})});
    await manager.run({rebuild:true,stage:true});
    const task=manager.document().task;
    assert.equal(task.ready,true);
    const preview=await manager.resolve({previewRebuild:true});
    assert.equal(preview.states.length,2);
    assert.deepEqual((await manager.resolve()).states.map(state=>state.subject),['Maren']);
    assert.equal(await manager.applyDraft(task,[]),0);
    await manager.applyDraft(task,[preview.states[1].id]);
    assert.deepEqual((await manager.resolve()).states.map(state=>state.subject),['Maren','Candidate 1']);
    assert.equal(manager.document().task,null);
});

test('reviewing only people replaces the selected cast without changing stored events or event overrides',async()=>{
    const old=update(update(blankState(),0,{...person,status:'Brought dinner',description:'A passing detail'}),7,
        {type:'event',subject:'Old case',facet:'case',status:'Resolved',description:'A saved incident'});
    const event=old.changes.at(-1);
    old.overrides[event.id]={description:'Manually edited incident'};
    const metadata={[STATE_KEY]:old};
    const manager=createStateManager({
        context:()=>({key:'one',chatId:'one',messages,metadata,save:async()=>{}}),
        books:()=>[book],bookExists:()=>true,loadBook:async()=>({entries:entries.slice(0,8)}),
        ask:async(prompt,{sources})=>{
            assert.match(prompt,/only individual person profiles/);
            const source=sources.find(({text})=>text===messages[0].mes);
            if(!source)return {changes:[]};
            const cited={source:source.source,quote:source.text,confirmed:true,temporal:'current',scope:'durable'};
            return {changes:[
                {...cited,type:'person',facet:'story role',subject:'Maren',status:'Palace attendant',description:'Works at the palace.'},
                {...cited,type:'relation',facet:'trust',subject:'Maren and the court',status:'Trusted',description:'Close to the court.'},
                {...cited,type:'condition',facet:'identity condition',subject:'Maren',status:'Believes a claim',description:'Unfounded separate condition.'},
                {...cited,type:'event',facet:'case',subject:'New event',status:'Discovered',description:'An unrelated incident.',scope:'major'},
            ]};
        },
    });
    await manager.run({stage:true,rebuild:true,personOnly:true});
    const task=manager.document().task;
    const draft=await manager.resolve({previewRebuild:true});
    assert.deepEqual(draft.states.map(state=>state.status),['Palace attendant']);
    assert.equal((await manager.resolve()).states[0].status,'Brought dinner');
    await manager.applyDraft(task,[draft.states[0].id]);
    assert.deepEqual(manager.document().changes.filter(change=>change.type==='event'),[event]);
    assert.deepEqual(manager.document().processed,old.processed);
    const states=await manager.resolve();
    assert.equal(manager.document().overrides[event.id].description,'Manually edited incident');
    assert.doesNotMatch(formatStates(states.states),/Old case/);
    assert.deepEqual(states.states.filter(state=>state.type==='person').map(state=>state.status),['Palace attendant']);
});

test('a story role keeps the same person and Korean name when a confirmed status changes',()=>{
    const profile={type:'person',subject:'Maren',facet:'story role',scope:'durable'};
    const first=update(blankState(),0,{...profile,status:'Palace attendant',description:'Works at the palace.',ko:{subject:'마렌'}});
    const repeat=update(first,1,{...profile,status:'Palace attendant',description:'Works at the palace.',ko:{subject:'마린'}});
    assert.equal(repeat.changes.length,1);
    const changed=update(repeat,2,{...profile,status:'Palace attendant, returned',description:'Back at the palace.',ko:{subject:'마린'}});
    assert.equal(changed.changes[1].id,first.changes[0].id);
    assert.equal(latest(changed)[0].ko.subject,'마렌');
});

test('post-collection state updates ignore event responses and retain old events in backups',async()=>{
    const old=update(blankState(),1,{type:'event',subject:'Archived case',facet:'investigation',
        status:'Resolved',description:'A previously saved outcome.'});
    const metadata={[STATE_KEY]:old};
    const manager=createStateManager({
        context:()=>({key:'one',chatId:'one',messages,metadata,save:async()=>{}}),
        books:()=>[book],bookExists:()=>true,loadBook:async()=>({entries}),
        ask:async(_prompt,{sources})=>{
            const cited={source:0,quote:sources[0].text,confirmed:true,temporal:'current'};
            return {changes:[
                {...cited,...person,status:'Palace attendant',description:'Works at the palace.',scope:'durable'},
                {...cited,type:'event',subject:'New case',facet:'investigation',status:'Opened',description:'A new incident.',scope:'major'},
            ]};
        },
    });
    assert.equal(await manager.run({book,ids:new Set(['0']),range:{start:0,end:0},messageIds:new Set([0])}),1);
    assert.deepEqual((await manager.resolve()).states.map(state=>state.subject),['Maren']);
    assert.deepEqual(manager.document().changes.filter(change=>change.type==='event'),old.changes);
});

test('the same incident title and facet reuse its ID when a later batch omits the ID',()=>{
    const incident={type:'event',subject:'East Stair Fall Investigation',facet:'discovery of foul play'};
    const first=update(blankState(),0,{...incident,status:'A letter was found',description:'The inquiry began.'});
    const changed=update(first,1,{...incident,status:'A verdict was reached',description:'The inquiry ended.'});
    const fresh=update(changed,2,{...incident,subject:'West Stair Fall Investigation',status:'Reported',description:'A separate incident.'});
    assert.equal(changed.changes[1].id,first.changes[0].id);
    assert.equal(latest(fresh).length,2);
});

test('existing duplicate incident IDs share the latest verified outcome and retain earlier evidence for recall',()=>{
    const incident={type:'event',subject:'East Stair Fall Investigation',facet:'discovery of foul play'};
    const first=update(blankState(),0,{...incident,status:'A letter was found',description:'The inquiry began.'});
    const second=update(blankState(),1,{...incident,status:'A verdict was reached',description:'The inquiry ended.'});
    const legacy={...first,changes:[...first.changes,...second.changes]};
    assert.notEqual(first.changes[0].id,second.changes[0].id);
    const view=latest(legacy);
    assert.equal(view.length,1);
    assert.equal(view[0].status,'A verdict was reached');
    assert.equal(view[0].history.length,2);
    assert.equal(linkStates(view,[unit(0)])[0].id,view[0].id);
    assert.equal(latest(pruneState(legacy,messages,{start:1,end:1}))[0].status,'A letter was found');
});

test('background state analysis offers its draft in another chat and only applies it to the source chat',async()=>{
    const origin={key:'one',chatId:'original',name:'Original',messages,metadata:{}};
    const other={key:'two',chatId:'other',messages:[],metadata:{}};
    const writes=[];
    let current=origin;
    let profile='original-profile';
    let resumeRequest;
    let requestStarted;
    const started=new Promise(resolve=>{requestStarted=resolve;});
    const paused=new Promise(resolve=>{resumeRequest=resolve;});
    const stored=new Map();
    const stateSaves=createStateSaveStore({headers:()=>({}),hash:value=>createHash('sha256').update(value).digest('hex'),
        request:async(url,{body})=>{
            if(url==='/api/files/upload'){
                const {name,data}=JSON.parse(body);
                const path='user/files/'+name;
                stored.set('/'+path,Buffer.from(data,'base64').toString('utf8'));
                return Response.json({path:'/'+path});
            }
            if(url==='/api/files/delete'){
                stored.delete('/'+JSON.parse(body).path);
                return new Response();
            }
            return new Response(stored.get(url),{status:stored.has(url)?200:404});
        }});
    const host={
        stateSaves,onSaveError:error=>assert.fail(error),
        context:()=>{
            const captured=current;
            return {...captured,save:async()=>{writes.push(captured.key);}};
        },
        books:()=>[book],bookExists:()=>true,loadBook:async()=>({entries:entries.slice(0,2)}),
        ask:()=>assert.fail('Expected the captured request'),
        snapshotAsk:()=>{
            const captured=profile;
            return async(_prompt,{sources},signal)=>{
                requestStarted();
                await paused;
                assert.equal(captured,'original-profile');
                assert.equal(signal.aborted,false);
                return {changes:sources.map(({text,source})=>({...person,subject:'Candidate '+source,
                    status:'Verified',description:'A confirmed fact',scope:'durable',temporal:'current',confirmed:true,source,quote:text}))};
            };
        },
    };
    const manager=createStateManager(host);
    const offered=new Promise(resolve=>manager.subscribeReady(resolve));
    const run=manager.run({rebuild:true,stage:true});
    await started;
    current=other;
    profile='other-profile';
    manager.cancelForeground();
    await manager.flushBackground();
    resumeRequest();
    await run;
    const ready=await offered;
    assert.equal(ready.name,'Original');
    assert.equal(ready.states.length,2);
    assert.ok(manager.wasOffered(ready.task));
    manager.finishReview(ready.task);
    assert.equal(manager.wasOffered(ready.task),false);
    assert.equal(await manager.selectBackground(ready,[ready.states[1].id]),true);
    assert.deepEqual(other.metadata,{});
    assert.deepEqual(writes,[]);
    assert.equal(stored.size,1);
    assert.deepEqual(JSON.parse([...stored.values()][0]).doc.changes.map(state=>state.id),[ready.states[1].id]);
    const restarted=createStateManager(host);
    await restarted.restoreSaved();
    assert.deepEqual(other.metadata,{});
    current=origin;
    await restarted.restoreSaved();
    assert.equal(restarted.document().task,null);
    assert.deepEqual((await restarted.resolve()).states.map(state=>state.id),[ready.states[1].id]);
    assert.deepEqual(writes,['one']);
    assert.equal(stored.size,0);
});

test('state analysis retries malformed JSON in a smaller batch without losing source coverage',async()=>{
    const metadata={};
    const calls=[];
    const manager=createStateManager({context:()=>({key:'one',chatId:'one',messages,metadata,save:async()=>{}}),
        books:()=>[book],bookExists:()=>true,loadBook:async()=>({entries:entries.slice(0,2)}),
        ask:async(_prompt,{sources})=>{
            calls.push(sources.map(source=>source.text));
            if(calls.length===1)return 'The analysis is completed.';
            return 'State changes follow.\n'+JSON.stringify({changes:sources.map(({text,source})=>({...person,source,quote:text,
                subject:text===messages[0].mes?'Maren':'Supporting NPC',status:'Confirmed',description:'A verified change.',
                confirmed:true,temporal:'current',scope:'durable'}))});
        }});
    assert.equal(await manager.run({stage:true}),2);
    assert.deepEqual(calls,[[messages[0].mes,messages[1].mes],[messages[0].mes],[messages[1].mes]]);
    assert.equal((await manager.resolve({previewRebuild:true})).states.length,2);
});

test('a repeatedly malformed response leaves earlier source analysis available to resume',async()=>{
    const metadata={};
    let failing=true;
    const manager=createStateManager({context:()=>({key:'one',chatId:'one',messages,metadata,save:async()=>{}}),
        books:()=>[book],bookExists:()=>true,loadBook:async()=>({entries:entries.slice(0,5)}),
        ask:async(_prompt,{sources})=>failing && sources.some(source=>source.text===messages[4].mes) ? 'bad answer' : {changes:[]}});
    await assert.rejects(manager.run({stage:true}),/중단된 작업 이어하기/);
    assert.equal(manager.document().task.draft.processed.length,4);
    failing=false;
    assert.equal(await manager.run({resume:true,stage:true}),1);
    assert.equal(manager.document().processed.length,5);
});

test('a partially verified rebuild has a separate preview and resumes only the unresolved source',async()=>{
    const old=update(blankState(),0,{...person,status:'Old status',description:'Previously saved'});
    const metadata={[STATE_KEY]:old};
    let attempts=0;
    const manager=createStateManager({context:()=>({key:'one',chatId:'one',messages,metadata,save:async()=>{}}),
        books:()=>[book],bookExists:()=>true,loadBook:async()=>({entries:entries.slice(0,2)}),
        ask:async(_prompt,{sources})=>{
            attempts++;
            if(attempts===2)assert.deepEqual(sources.map(source=>source.text),[messages[1].mes]);
            return {changes:sources.map(({text,source})=>({...person,
                subject:text===messages[0].mes?'Maren':'A supporting person',
                status:'New verified status',description:'New details',scope:'durable',temporal:'current',confirmed:true,
                source,quote:attempts===1 && source===1?'Unverifiable citation':text}))};
        }});
    await assert.rejects(manager.run({rebuild:true}),/구간 1개/);
    assert.equal((await manager.resolve()).states[0].status,'Old status');
    const draft=await manager.resolve({previewRebuild:true});
    assert.ok(draft.preview);
    assert.equal(draft.states[0].status,'New verified status');
    assert.equal(draft.states.length,1);
    await manager.run({resume:true});
    assert.equal((await manager.resolve()).states.length,2);
    assert.equal(manager.document().task,null);
});

test('missing-state review revisits analyzed text and protects existing current states',async()=>{
    const first=input(0),second=input(1);
    first.evidence.key+=':0';
    second.evidence.key+=':0';
    const present=applyStateResponse(blankState(),{changes:[{...person,source:0,status:'Employed',
        description:'Lives at the palace',quote:first.text,confirmed:true,temporal:'current',scope:'durable'}]},[first,second]);
    present.overrides[present.changes[0].id]={description:'Manual note',manual:true};
    const metadata={[STATE_KEY]:present};
    let looked=0;
    const manager=createStateManager({context:()=>({key:'one',chatId:'one',messages,metadata,save:async()=>{}}),
        books:()=>[book],bookExists:()=>true,loadBook:async()=>({entries:entries.slice(0,2)}),
        ask:async(_system,{sources})=>{
            looked+=sources.length;
            assert.ok(sources.every(source=>source.missingOnly));
            return {changes:[
                {...person,id:present.changes[0].id,source:0,status:'Rewritten',description:'Do not replace current state.',
                    quote:first.text,confirmed:true,temporal:'current',scope:'durable'},
                {...person,source:0,status:'Duplicate',description:'Do not add a second Maren.',
                    quote:first.text,confirmed:true,temporal:'current',scope:'durable'},
                {type:'person',subject:'Supporting child',facet:'story role',source:1,status:'Family member',description:'A confirmed relationship.',
                    quote:second.text,confirmed:true,temporal:'current',scope:'durable'},
            ]};
        }});
    await manager.run({findMissing:true});
    assert.equal(looked,2);
    assert.deepEqual(metadata[STATE_KEY].changes[0],present.changes[0]);
    assert.deepEqual(metadata[STATE_KEY].overrides,present.overrides);
    assert.equal(metadata[STATE_KEY].processed.length,2);
    assert.equal(metadata[STATE_KEY].changes[1].subject,'Supporting child');
    assert.equal(metadata[STATE_KEY].changes.length,2);
});

test('a completed incident remains visible even if it was previously saved with ended scope',()=>{
    const incident={type:'event',subject:'Case',facet:'Outcome'};
    let doc=update(blankState(),7,{...incident,status:'Open',description:'The case was open.'});
    const id=latest(doc)[0].id;
    doc=update(doc,8,{...incident,id,scope:'ended',status:'Resolved',description:'The case was resolved.'});
    assert.equal(latest(doc)[0].scope,'major');
    assert.equal(latest(doc)[0].status,'Resolved');
    doc.changes.at(-1).scope='ended';
    assert.equal(latest(doc)[0].scope,'major');
    assert.equal(latest(doc)[0].status,'Resolved');
});

test('a supporting person can keep an independent story role and a verified nickname',()=>{
    const fields={type:'person',facet:'story role',status:'Daughter',description:'A member of the family.'};
    let doc=update(blankState(),0,{...fields,subject:'Named child',aliases:['Nickname']});
    const id=latest(doc)[0].id;
    doc=update(doc,1,{...fields,id,subject:'Nickname'});
    doc=update(doc,2,{type:'person',subject:'Family representative',facet:'story role',
        status:'Representative',description:'Handles ongoing family affairs.'});
    assert.deepEqual(latest(doc).map(state=>state.subject),['Named child','Family representative']);
});

test('historical major events are recalled but recollected person states and older event versions do not replace current facts',()=>{
    const incident={type:'event',subject:'Incident',facet:'Outcome'};
    let doc=update(blankState(),0,{...incident,temporal:'past',status:'Resolved',description:'The incident had ended.'});
    doc=update(doc,1,{...person,temporal:'past',status:'Away',description:'A past absence.'});
    const [event]=latest(doc);
    assert.equal(latest(doc).length,1);
    assert.equal(event.scope,'major');
    assert.equal(linkStates(latest(doc),[unit(0)],rows).length,1);
    doc=update(doc,2,{...incident,id:event.id,status:'Appeal rejected',description:'The outcome stands.'});
    doc=update(doc,3,{...incident,id:event.id,temporal:'past',status:'Appeal filed',description:'Earlier filing.'});
    assert.equal(latest(doc)[0].status,'Appeal rejected');
});

test('an investigation, named culprit and verdict stay one incident with Korean display and English injection',()=>{
    const fields={type:'event',facet:'stair sabotage',subject:'Staircase sabotage case'};
    let doc=update(blankState(),5,{...fields,status:'Culprit unknown',description:'The investigation is open.'});
    const id=latest(doc)[0].id;
    doc=update(doc,6,{...fields,id,subject:'Gawen',status:'Culprit identified',description:'The inquiry identified Gawen.'});
    doc=update(doc,7,{...fields,id,subject:'The Emperor',status:'Resolved',description:'Gawen was convicted.',
        ko:{subject:'계단 함정 사건',facet:'수사',status:'해결',description:'가웬이 유죄 판결을 받았다.'}});
    const states=latest(doc);
    assert.equal(states.length,1);
    assert.equal(states[0].history.length,3);
    assert.equal(states[0].subject,'Staircase sabotage case');
    assert.equal(states[0].ko.status,'해결');
    const recalled=formatStates(linkStates(states,[unit(5)],rows));
    assert.match(recalled,/Gawen was convicted/);
    assert.doesNotMatch(recalled,/가웬|해결/);
});

test('live states link to selected historical sources, distinguish commitments, and recover on undo or branch cutoff',()=>{
    let doc=update(blankState(),0,{...person,status:'At palace',description:'Works at the palace'});
    const id=latest(doc)[0].id;
    doc=update(doc,1,{...person,id,status:'Departed',description:'Last verified at home'});
    assert.equal(linkStates(latest(doc),[unit(0)],rows)[0].status,'Departed');
    doc=update(doc,2,{...person,id,status:'Returned',description:'Back at the palace'});
    doc=update(doc,11,{...person,id,temporal:'past',status:'Departed in flashback',description:'Earlier left'});
    doc=update(doc,12,{...person,id,status:'Deceased',description:'Death confirmed'});
    assert.equal(latest(doc)[0].status,'Deceased');
    assert.equal(linkStates(latest(doc),[unit(0),unit(1),unit(2)],rows).length,1);
    const branch=pruneState(doc,messages.slice(0,3));
    assert.equal(latest(branch,messages.slice(0,3))[0].status,'Returned');
    assert.equal(latest(pruneState(doc,messages,{start:12,end:12}))[0].status,'Returned');
    assert.equal(latest(pruneState(doc,messages,{start:0,end:12})).length,0);
    const copied=rebindStateBooks(branch,[{sourceName:book,copyName:'branch book'}]);
    assert.equal(latest(copied,messages.slice(0,3),new Map(entries.map(e=>[entryId('branch book',e.uid),e])))[0].status,'Returned');
});

test('completed, cancelled, recovered and returned states update only their own episodes',()=>{
    let doc=blankState();
    for(const [start,end,type,subject,facet,prior,status] of [
        [3,4,'condition','Osric','knee injury','Injured','Recovered'],
        [5,6,'event','Trip','summer trip','Promised','Cancelled'],
        [7,8,'event','Case','missing letter','Open','Resolved'],
        [9,10,'object','Ring','ring loan','Possessed','Returned'],
    ]){
        const fields={type,subject,facet};
        doc=update(doc,start,{...fields,status:prior,description:prior});
        const id=latest(doc).find(s=>s.facet===facet).id;
        doc=update(doc,end,{...fields,id,status,description:status});
        assert.deepEqual(linkStates(latest(doc),[unit(start)],rows).map(s=>s.status),[status]);
    }
    const id=latest(doc).find(s=>s.type==='condition').id;
    doc=update(doc,11,{type:'condition',subject:'Osric',facet:'second knee injury',id,status:'Injured',description:'Separate episode'});
    assert.equal(latest(doc).filter(s=>s.type==='condition').length,2);
    const unconfirmed=update(doc,12,{...person,confirmed:false,status:'Dead',description:'Speculation'});
    assert.equal(latest(unconfirmed).length,latest(doc).length);
    const edited=messages.map((message,i)=>i===4?{...message,mes:'Recovery uncertain'}:message);
    assert.equal(linkStates(latest(doc,edited),[unit(3)],rows)[0].status,'Injured');
    const missing=new Map(rows);missing.delete(entryId(book,4));
    assert.equal(linkStates(latest(doc,messages,missing),[unit(3)],missing)[0].status,'Injured');
});

test('state and old memory are budgeted together and native injection keeps deduplicated state',async()=>{
    let doc=update(blankState(),0,{...person,status:'At palace',description:'Works at the palace'});
    doc=update(doc,1,{...person,id:latest(doc)[0].id,status:'Departed',description:'Last verified at home'});
    const view={states:latest(doc),books:rows};
    const count=text=>text.length;
    const units=[unit(0),unit(1)];
    const fit=(u,limit)=>fitInjection(u,limit,count);
    const fitted=await fitWithStates({units,cores:[],view,budget:1500,fit,count});
    assert.match(fitted.text,/Last verified at home/);
    assert.equal(fitted.stateText.match(/Maren/g).length,1);
    const small=await fitWithStates({units,cores:[],view,budget:170,fit,count});
    assert.equal(small.units.length,0);
    const native=await prepareNativeInjection({...fitted,core:''},{records:entries.slice(0,2).map(entry=>({id:entryId(book,entry.uid),entry,book}))},
        {injectionTokens:1500,mode:'embedding'},count);
    assert.match(native.result.stateText,/Departed/);
    assert.ok(native.result.tokens<=1500);
});

test('durable chat metadata isolates chats, resumes a stopped analysis, and restores a checked backup',async()=>{
    const chats={one:{},two:{}};
    let key='one',calls=0,saves=0,manager;
    const host={context:()=>({key,chatId:key,messages,metadata:chats[key],save:async()=>{saves++;}}),
        books:()=>[book],bookExists:()=>true,loadBook:async()=>({entries}),ask:async(_system,data)=>{
            calls++;
            if(calls===2)manager.cancel();
            return {changes:data.sources.flatMap(({text},source)=>text===messages[0].mes?[{
                source,...person,status:'At palace',description:'Working',quote:text,confirmed:true,temporal:'current',scope:'durable',
            }]:[])};
        }};
    manager=createStateManager(host);
    await manager.toggle(true);
    await assert.rejects(manager.run(),{name:'AbortError'});
    assert.equal(chats.one[STATE_KEY].changes.length,0);
    assert.ok(chats.one[STATE_KEY].task.draft.processed.length);
    await manager.run({resume:true});
    assert.equal((await manager.resolve()).states.length,1);
    assert.equal(await manager.run(),0);
    const backup=manager.backup();
    key='two';
    assert.equal(manager.enabled(),true);
    assert.equal((await manager.resolve()).states.length,0);
    key='one';
    await manager.reset();
    assert.equal((await manager.resolve()).states.length,0);
    await createStateManager(host).restore(backup);
    assert.equal((await manager.resolve()).states.length,1);
    assert.ok(saves>4);
    assert.equal(validEvidence(input(0).evidence,messages,rows),true);
    const broken=createStateManager({...host,context:()=>({...host.context(),save:async()=>{throw Error('disk');}})});
    await assert.rejects(broken.reset(),/disk/);
    assert.equal((await manager.resolve()).states.length,1);
});

test('a malformed citation does not discard a verified state and leaves its source eligible for retry',()=>{
    const a=input(0), b=input(1);
    a.text='Maren\nworked at the palace.';
    const shared={...person,status:'Employed',description:'Works at the palace',confirmed:true,temporal:'current'};
    const result=applyStateResponse(blankState(),{changes:[
        {...shared,source:1,quote:'Maren worked at the palace.'},
        {...shared,source:1,quote:'A line absent from the source.'},
    ]},[a,b]);
    assert.equal(result.changes.length,1);
    assert.equal(result.changes[0].evidence.key,a.evidence.key);
    assert.deepEqual(result.processed.map(e=>e.key),[a.evidence.key]);
});

test('legacy events are retained outside recall and English edits update the person display',async()=>{
    const doc=update(update(blankState(),0,{...person,status:'Available',description:'Works at the palace'}),1,{
        type:'event',subject:'Staircase investigation',facet:'investigation',status:'Resolved',description:'The case concluded',
    });
    const metadata={[STATE_KEY]:doc};
    const manager=createStateManager({
        context:()=>({key:'one',chatId:'one',messages,metadata,save:async()=>{}}),
        books:()=>[book],bookExists:()=>true,loadBook:async()=>({entries}),
        ask:async(_prompt,{subject,status})=>{
            assert.equal(subject,'Maren of the Palace');
            assert.equal(status,'Departed');
            return {subject:'궁정의 마렌',status:'떠남',description:'마지막으로 고향에 있는 것이 확인됐다.'};
        },
    });
    const view=await manager.resolve();
    assert.equal(view.states.length,1);
    assert.equal(metadata[STATE_KEY].changes.length,2);
    await manager.editEnglish(view.states[0].id,{subject:'Maren of the Palace',status:'Departed',description:'Last confirmed at her hometown.'});
    const edited=(await manager.resolve()).states[0];
    assert.equal(edited.ko.status,'떠남');
    assert.equal(edited.subject,'Maren of the Palace');
    assert.equal(edited.ko.subject,'궁정의 마렌');
    assert.match(formatStates([edited]),/Departed/);
    assert.doesNotMatch(formatStates([edited]),/떠남/);
});

test('Korean edits keep the exact display text and translate only changed fields for injection',async()=>{
    const old=update(blankState(),0,{type:'person',facet:'story role',subject:'Vincent',
        status:'Dana’s adopted brother',description:'Vincent is Dana’s adopted brother.',
        ko:{subject:'빈센트',status:'다나의 양형제',description:'빈센트는 다나의 양형제다.'}});
    const metadata={[STATE_KEY]:old};
    const corrected={subject:'빈센트',status:'앤서니의 형',
        description:'빈센트는 그 집안에서 먼저 태어난 아들이다.\n앤서니는 나중에 그 집에 입양된 동생이다.'};
    let reply={status:'Anthony’s older brother',
        description:'Vincent is the family’s elder son. Anthony was adopted into the family and is his younger brother.'};
    let writes=0;
    const manager=createStateManager({
        context:()=>({key:'one',chatId:'one',messages,metadata,save:async()=>{writes++;}}),
        books:()=>[book],bookExists:()=>true,loadBook:async()=>({entries}),
        ask:async(prompt,{fields,nameSpellingReference})=>{
            assert.match(prompt,/relationship direction/);
            assert.equal(nameSpellingReference.subject,'Vincent');
            if(!writes)assert.deepEqual(fields,{status:corrected.status,description:corrected.description});
            return reply;
        },
    });
    const id=old.changes[0].id;
    await manager.editKorean(id,corrected);
    const edited=(await manager.resolve()).states[0];
    assert.equal(edited.ko.subject,corrected.subject);
    assert.equal(edited.ko.status,corrected.status);
    assert.equal(edited.ko.description,corrected.description);
    assert.equal(edited.subject,'Vincent');
    assert.match(formatStates([edited]),/Anthony was adopted into the family/);
    assert.doesNotMatch(formatStates([edited]),/Dana|앤서니/);
    assert.equal(writes,1);
    const saved=manager.document();
    reply={status:'잘못된 응답'};
    await assert.rejects(manager.editKorean(id,{subject:'빈센트',status:'다나의 양형제',description:'빈센트는 다나의 양형제다.'}),/영어 번역을 완성하지 못했어요/);
    assert.equal(manager.document(),saved);
    assert.equal(writes,1);
});


test('Korean edit accepts an unambiguous translation wrapper and repairs invalid JSON once before saving',async()=>{
    for(const first of [{fields:{status:'Retired'}},{translation:{status:'Retired'}},{translations:{status:'Retired'}},'```json\n{"status":',
        {status:'은퇴함'},{unrelated:'Retired'}]){
        const old=update(blankState(),0,{...person,status:'Cook',description:'Works at the palace.',
            ko:{subject:'마렌',status:'요리사',description:'궁전에서 일한다.'}});
        const metadata={[STATE_KEY]:old};let calls=0,writes=0;
        const manager=createStateManager({
            context:()=>({key:'one',chatId:'one',messages,metadata,save:async()=>{writes++;}}),
            books:()=>[book],bookExists:()=>true,loadBook:async()=>({entries}),
            ask:async(prompt,payload)=>{
                calls++;assert.deepEqual(payload.fields,{status:'은퇴함'});
                if(calls===2)assert.match(prompt,/previous response could not be saved/);
                assert.equal(writes,0);
                return calls===1?first:{status:'Retired'};
            },
        });
        await manager.editKorean(old.changes[0].id,{subject:'마렌',status:'은퇴함',description:'궁전에서 일한다.'});
        const row=(await manager.resolve()).states[0];
        assert.equal(calls,first?.fields||first?.translation||first?.translations?1:2);assert.equal(writes,1);
        assert.equal(row.status,'Retired');assert.equal(row.ko.status,'은퇴함');
        assert.equal(row.description,'Works at the palace.');assert.equal(row.ko.description,'궁전에서 일한다.');
    }
});

test('failed translation repair preserves state, exposes the cause, and does not retry transport or storage failures',async()=>{
    for(const mode of ['hangul','missing','transport','storage','cancel']){
        const old=update(blankState(),0,{...person,status:'Cook',description:'Works at the palace.',
            ko:{subject:'마렌',status:'요리사',description:'궁전에서 일한다.'}});
        const metadata={[STATE_KEY]:old};let calls=0,writes=0;
        const manager=createStateManager({
            context:()=>({key:'one',chatId:'one',messages,metadata,save:async()=>{writes++;throw Error('disk failure');}}),
            ask:async()=>{
                calls++;
                if(mode==='transport')throw Error('HTTP 401');
                if(mode==='cancel'){manager.cancel();return {};}
                return mode==='hangul'?{status:'은퇴함'}:mode==='missing'?{}:{status:'Retired'};
            },
        });
        const reason={hangul:/한글이 남아/,missing:/응답 형식/,transport:/HTTP 401/,storage:/disk failure/,cancel:/abort/i}[mode];
        await assert.rejects(manager.editKorean(old.changes[0].id,{subject:'마렌',status:'은퇴함',description:'궁전에서 일한다.'}),reason);
        assert.equal(calls,['transport','storage','cancel'].includes(mode)?1:2);
        assert.equal(writes,mode==='storage'?1:0);assert.equal(metadata[STATE_KEY],old);assert.equal(manager.busy(),false);
    }
});

test('faithful English expansions save and inject in full while state plus memory still fits the existing token budget',async()=>{
    const old=update(blankState(),0,{...person,status:'Cook',description:'Works at the palace.',
        ko:{subject:'마렌',status:'요리사',description:'궁전에서 일한다.'}});
    const metadata={[STATE_KEY]:old};let calls=0;
    const english='Maren is the retired palace cook who trained the kitchen staff and was responsible for the royal household meals. She has returned to her hometown to care for her elderly mother, and she no longer lives or works at the palace. Her former assistant now manages the kitchen. She has not returned to palace service and must not be treated as currently employed there.';
    const korean='마렌은 주방 직원들을 교육하고 왕실 식사를 담당했던 은퇴한 궁전 요리사다. 노모를 돌보려고 고향으로 돌아갔으며 궁전에서 살거나 일하지 않는다. 이전 조수가 지금 주방을 맡고 있다. 궁전 업무에 복귀하지 않았으므로 현직 직원으로 취급하지 않는다.';
    assert(english.length>340);assert(korean.length<340);
    const manager=createStateManager({
        context:()=>({key:'one',chatId:'one',messages,metadata,save:async()=>{}}),
        books:()=>[book],bookExists:()=>true,loadBook:async()=>({entries}),
        ask:async()=>{calls++;return {description:english};},
    });
    await manager.editKorean(old.changes[0].id,{subject:'마렌',status:'요리사',description:korean});
    const view=await manager.resolve(),row=view.states[0];
    assert.equal(calls,1);assert.equal(row.description,english);assert.equal(row.ko.description,korean);
    assert(formatStates(view.states).includes(english));
    const units=[unit(0)],count=text=>text.length;
    const fit=async(items,allowance)=>({units:allowance>=items[0].text.length?items:[],
        text:allowance>=items[0].text.length?items[0].text:'',tokens:allowance>=items[0].text.length?items[0].text.length:0});
    const full=await fitWithStates({units,cores:[],view,budget:2000,fit,count});
    assert(full.text.includes(english));assert(full.tokens<=2000);
    const tight=await fitWithStates({units,cores:[],view,budget:300,fit,count});
    assert.equal(tight.units.length,0);assert.equal(tight.text,'');assert(tight.tokens<=300);
});

test('scene-bound and uncertain claims do not become current states in any genre',()=>{
    for (const [facet,status] of [['Location','Waiting at the station'],['Equipment','Using the spare device'],['Duties','Covering the evening shift']]){
        for(const scope of ['scene','uncertain']) {
            const doc=applyStateResponse(blankState(),{changes:[{...person,facet,status,description:status,scope,
                confirmed:true,temporal:'current',source:0,quote:messages[0].mes}]},[input(0)],{indexedOnly:true});
            assert.equal(doc.changes.length,0);
            assert.equal(doc.processed.length,1);
        }
    }
    assert.equal(isVerifiedState({...person}),false);
    assert.equal(isVerifiedState({...person,scope:'durable'}),true);
});
test('explicit ending suppresses a known state and undo restores it',()=>{
    const start=update(blankState(),0,{...person,status:'Employed',description:'Working at the palace',date:'2025-02-01'});
    const id=latest(start)[0].id;
    const earlier=update(start,1,{...person,id,scope:'ended',temporal:'past',status:'Ended',description:'Earlier departure'});
    assert.equal(latest(earlier).length,1);
    const stopped=applyStateResponse(start,{changes:[{...person,id,scope:'ended',confirmed:true,temporal:'current',
        status:'Ended',description:'The position ended',source:0,quote:messages[2].mes}]},[input(2)],{indexedOnly:true});
    assert.equal(latest(stopped).length,0);
    assert.equal(latest(pruneState(stopped,messages,{start:2,end:2}))[0].status,'Employed');
    const stranger=update(start,2,{...person,id,subject:'Other Person',scope:'ended',status:'Ended',description:'Unrelated departure'});
    assert.equal(latest(stranger)[0].status,'Employed');
});

test('full analysis splits all linked lorebook text without a message range and validates book-only evidence',async()=>{
    const long='abc'.repeat(8400);
    const bookEntries=[{uid:71,comment:'1487-01-01',content:long},
        {uid:72,comment:'1487-01-02',content:'Maren was appointed head librarian.',constant:true},
        {uid:73,comment:'1487-01-03',content:'Follow-up',ARCHIVE_LORE_chatId:'older-chat',ARCHIVE_LORE_start:99,ARCHIVE_LORE_end:102,archiveLoreCompression:true}];
    const metadata={};let key='one',requests=0;
    const offered=[];
    const manager=createStateManager({
        context:()=>({key,chatId:key,messages,metadata,save:async()=>{}}),
        books:()=>[book],bookExists:()=>true,loadBook:async()=>({entries:bookEntries}),tokenThreshold:()=>3200,
        ask:async(_system,{sources})=>{
            requests++;
            offered.push(...sources);
            return {changes:sources.flatMap(({text,source})=>text===bookEntries[1].content?[{
                ...person,status:'Head librarian',description:'Appointed to an ongoing role',
                source,confirmed:true,temporal:'current',scope:'durable',quote:text,
            }]:[])};
        },
    });
    const events=[];
    const stop=manager.subscribeProgress(progress=>events.push(progress));
    await manager.run({rebuild:true});
    stop();
    assert.ok(requests>1);
    assert.equal(offered.filter(source=>source.title==='1487-01-01').map(source=>source.text).join(''),long);
    assert.ok(offered.some(source=>source.text==='Follow-up'));
    assert.equal((await manager.resolve()).states.length,1);
    assert.ok(events.some(progress=>progress?.total>4));
    assert.equal(events.at(-1),null);
    key='branch';
    assert.equal((await manager.resolve()).states.length,0);
    key='one';
    bookEntries[1].content+=' Edited.';
    assert.equal((await manager.resolve()).states.length,0);
});

test('simple collection packs 19,000 characters into fewer calls with identical evidence and a smaller retry on truncation',async()=>{
    const chat=[{mes:'Meg is the doctor. '.repeat(1000)}];
    async function collect(simpleBatch,truncate=false,autoCollection=false,threshold=100000){
        const metadata={},calls=[];
        const manager=createStateManager({
            context:()=>({key:'one',chatId:'one',messages:chat,metadata,save:async()=>{}}),
            books:()=>[book],loadBook:async()=>({entries:[entries[0]]}),tokenThreshold:()=>threshold,
            ask:async(_system,{sources})=>{
                calls.push(sources.map(s=>s.text));
                if(truncate && calls.length===1)throw Object.assign(Error('cut'),{code:'OUTPUT_TRUNCATED'});
                return {changes:[]};
            },
        });
        await manager.run({book,ids:new Set(['0']),range:{start:0,end:0},simpleBatch,autoCollection});
        return {calls,processed:metadata[STATE_KEY].processed};
    }
    const old=await collect(false),fast=await collect(true),retry=await collect(true,true);
    assert.deepEqual(old.calls.map(a=>a.length),[2,2,2]);
    assert.deepEqual(fast.calls.map(a=>a.length),[6]);
    assert.deepEqual((await collect(false,false,true)).calls,fast.calls);
    assert.deepEqual((await collect(true,false,false,18000)).calls.map(a=>a.length),[4,2]);
    assert.deepEqual(retry.calls.map(a=>a.length),[6,3,3]);
    assert.deepEqual(fast.calls.flat(),old.calls.flat());
    assert.deepEqual(retry.calls.slice(1).flat(),old.calls.flat());
    assert.deepEqual(fast.processed,old.processed);
    assert.deepEqual(retry.processed,old.processed);
});
