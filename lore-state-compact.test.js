// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {compactState,compactStateText,stateBody} from './lore-state-compact.js';
import {STATE_KEY,blankState,evidenceFor,applyStateResponse,currentStates,formatStates,pruneState,rebindStateBooks} from './lore-state-index.js';
import {createStateManager} from './lore-state-manager.js';
import {createBookStateManager} from './lore-book-state.js';
import {fitWithStates,projectedText} from './lore-state-recall.js';
import {prepareNativeInjection} from './lore-native-injection.js';
import {entryId,fitInjection} from './lore-core.js';

const profile={type:'person',subject:'Maren',facet:'story role',status:'Retired palace cook',
    description:'Maren trained the kitchen staff and prepared meals for the royal household. She has retired and left the palace to care for her mother in her hometown. Her assistant now runs the kitchen. There is no confirmed return to palace service.',
    ko:{subject:'마렌',status:'은퇴한 궁전 요리사',description:'마렌은 은퇴 후 노모를 돌보려고 고향으로 떠났고 복귀 기록이 없다.'}};
const summary='Retired palace cook; left for her hometown. No confirmed return.';
function fixture(){
    const messages=[{mes:profile.description,name:'Narrator',send_date:'1'}];
    const entry={uid:0,comment:'Maren',content:profile.description,ARCHIVE_LORE_start:0,ARCHIVE_LORE_end:0,ARCHIVE_LORE_chatId:'chat',position:1};
    const inputs=[{text:entry.content,evidence:evidenceFor('Book',entry,messages)}];
    const item={...profile,injection:summary,quote:entry.content.slice(0,44),source:0,confirmed:true,temporal:'current',scope:'durable'};
    const doc=applyStateResponse(blankState(),{changes:[item]},inputs);
    const metadata={[STATE_KEY]:doc};let calls=0,writes=0;
    const host={context:()=>({key:'chat',chatId:'chat',messages,metadata,save:async()=>{writes++;}}),
        books:()=>['Book'],bookExists:()=>true,loadBook:async()=>({entries:{0:entry}}),
        ask:async()=>{calls++;return {changes:[item]};}};
    return {messages,entry,inputs,item,doc,metadata,host,id:doc.changes[0].id,get calls(){return calls;},get writes(){return writes;}};
}

test('collection stores a source-bound compact English cache in the existing AI request, retaining originals',async()=>{
    const f=fixture();f.metadata[STATE_KEY]=blankState();
    const manager=createStateManager(f.host);
    await manager.run({range:{start:0,end:0},book:'Book'});
    const row=(await manager.resolve()).states[0];
    assert.equal(f.calls,1);assert.equal(row.description,profile.description);
    assert.equal(row.ko.description,profile.ko.description);assert.equal(compactStateText(row),summary);
    assert(formatStates([row]).includes(summary));assert(!formatStates([row]).includes('trained the kitchen'));
    await manager.resolve();await manager.resolve();assert.equal(f.calls,1);
});

test('compact caches never survive a mismatched source or invalid translation, and legacy states keep full text',()=>{
    const row={...profile,recall:compactState(profile,summary)};
    assert.equal(compactStateText(row),summary);
    for(const field of ['subject','status','description'])assert.equal(compactStateText({...row,[field]:'Changed'}),'');
    for(const value of [null,'','한글 상태',stateBody(profile),{text:summary}])assert.equal(compactState(profile,value),null);
    for(const recall of [undefined,{...row.recall,version:2},{...row.recall,text:'한글'}]){
        assert(formatStates([{...row,recall}]).includes(profile.description));
    }
});

test('new confirmed changes, undo, backup and branch rebinding retain the corresponding cache only',()=>{
    const f=fixture();
    const newMessage={mes:'Maren returned to work as the palace cook after caring for her mother.',name:'Narrator',send_date:'2'};
    const messages=[...f.messages,newMessage];
    const entry={...f.entry,uid:1,content:newMessage.mes,ARCHIVE_LORE_start:1,ARCHIVE_LORE_end:1};
    const doc=applyStateResponse(f.doc,{changes:[{...f.item,id:f.id,status:'Reappointed palace cook',description:newMessage.mes,
        quote:newMessage.mes,injection:'Returned; palace cook again.'}]},[{text:newMessage.mes,evidence:evidenceFor('Book',entry,messages)}]);
    assert.equal(compactStateText(currentStates(doc,messages)[0]),'Returned; palace cook again.');
    const olderManualCache={...doc,overrides:{[f.id]:{recall:f.doc.changes[0].recall}}};
    assert.equal(compactStateText(currentStates(olderManualCache,messages)[0]),'Returned; palace cook again.');
    assert.equal(compactStateText(currentStates(pruneState(doc,messages,{start:1,end:1}),messages)[0]),summary);
    const restored=JSON.parse(JSON.stringify(doc));
    const branch=rebindStateBooks(restored,[{sourceName:'Book',copyName:'Branch'}]);
    assert.equal(compactStateText(currentStates(branch,messages)[0]),'Returned; palace cook again.');
    const rawOverride={...doc,overrides:{[f.id]:{status:'Deceased',description:'Death confirmed.',manual:true}}};
    assert.equal(compactStateText(currentStates(rawOverride,messages)[0]),'');
    assert.match(formatStates(currentStates(rawOverride,messages)),/Death confirmed/);
});

test('Korean manual edits translate complete changed fields and regenerate the cache in the same atomic save',async()=>{
    const f=fixture();let calls=0;
    const values={subject:'마렌',status:'복귀한 궁전 요리사',description:'마렌은 노모를 돌본 뒤 궁전 요리사로 복귀했다.'};
    const english={status:'Reappointed palace cook',description:'After caring for her mother in her hometown, Maren returned to palace service and resumed her work as the palace cook.'};
    const manager=createStateManager({...f.host,ask:async(prompt,data)=>{
        calls++;assert.match(prompt,/unchangedEnglish/);assert.match(prompt,/negation, uncertainty/);
        assert.deepEqual(data.unchangedEnglish,{subject:'Maren'});
        assert.equal(data.fields.description,values.description);
        return {...english,injection:'Returned; palace cook again.'};
    }});
    await manager.editKorean(f.id,values);
    const row=(await manager.resolve()).states[0];
    assert.equal(calls,1);assert.equal(f.writes,1);assert.equal(row.description,english.description);
    assert.equal(row.ko.description,values.description);assert.equal(compactStateText(row),'Returned; palace cook again.');
    assert(!formatStates([row]).includes('No confirmed return'));
    assert(row.manual);
});

test('English edits translate the display and replace the English cache together',async()=>{
    const f=fixture();let calls=0;
    const values={subject:'Maren',status:'Deceased',description:'Maren died after returning to her hometown. Her death has been confirmed by the narrator.'};
    const manager=createStateManager({...f.host,ask:async(prompt,data)=>{
        calls++;assert.match(prompt,/Derive injection only from the supplied English original/);assert.deepEqual(data,values);
        return {subject:'마렌',status:'사망',description:'마렌은 고향으로 돌아간 후 사망한 것이 확인되었다.',injection:'Deceased; death confirmed.'};
    }});
    await manager.editEnglish(f.id,values);
    const row=(await manager.resolve()).states[0];
    assert.equal(calls,1);assert.equal(row.description,values.description);assert.equal(compactStateText(row),'Deceased; death confirmed.');
    assert.match(row.ko.description,/사망/);
});

test('failed summary uses the edited current original, never the prior compact state; failed writes roll back both',async()=>{
    for(const failSave of [false,true]){
        const f=fixture();const before=JSON.stringify(f.doc);let calls=0;
        const manager=createStateManager({...f.host,
            context:()=>({...f.host.context(),save:async()=>{if(failSave)throw Error('disk failure');}}),
            ask:async()=>{calls++;return {status:'Returned',description:'Maren has returned to palace service.',injection:null};}});
        const action=manager.editKorean(f.id,{subject:'마렌',status:'복귀',description:'마렌은 궁전 업무에 복귀했다.'});
        if(failSave){await assert.rejects(action,/disk failure/);assert.equal(JSON.stringify(f.metadata[STATE_KEY]),before);}
        else{
            assert.deepEqual(await action,{compressed:false});
            const row=(await manager.resolve()).states[0];
            assert.equal(compactStateText(row),'');assert.match(formatStates([row]),/has returned/);
            assert(!formatStates([row]).includes('No confirmed return'));
        }
        assert.equal(calls,1);
    }
});

test('English save still creates a missing Korean display even when source text has not changed',async()=>{
    const f=fixture();f.doc.changes[0].ko={};
    const manager=createStateManager({...f.host,ask:async()=>({...profile.ko,injection:summary})});
    await manager.editEnglish(f.id,profile);
    const row=(await manager.resolve()).states[0];
    assert.deepEqual(row.ko,profile.ko);assert.equal(compactStateText(row),summary);
});

test('saving an unchanged legacy state builds a cache without freezing the original as a manual edit',async()=>{
    const f=fixture();f.doc.changes[0].recall=null;
    const manager=createStateManager({...f.host,ask:async(_prompt,data)=>{
        assert.deepEqual(data.fields,{});assert.equal(data.unchangedEnglish.description,profile.description);
        return {injection:summary};
    }});
    await manager.editKorean(f.id,{subject:'마렌',status:profile.ko.status,description:profile.ko.description});
    const override=f.metadata[STATE_KEY].overrides[f.id];
    assert.equal(override.manual,undefined);assert.equal(override.description,undefined);
    assert.equal(compactStateText((await manager.resolve()).states[0]),summary);
});

test('compact state keeps a linked memory within an unchanged budget and follows native placement',async()=>{
    const f=fixture(),states=currentStates(f.doc,f.messages);
    const units=[{entryId:entryId('Book',0),index:0,title:'Past memory',text:'Maren cooked for the royal household.'}];
    const count=text=>text.length,fit=(items,limit)=>fitInjection(items,limit,count);
    const initial=await fit(units,10000),stateText=formatStates(states);
    const budget=Math.max(initial.tokens+count(stateText),count([initial.text,stateText,initial.guidance].filter(Boolean).join('\n\n')))+16;
    const long=await fitWithStates({units,cores:[],view:{states:states.map(s=>({...s,recall:null})),books:new Map()},budget,fit,count});
    assert.equal(long.units.length,0);
    const short=await fitWithStates({units,cores:[],view:{states,books:new Map()},budget,fit,count});
    assert.equal(short.units.length,1);assert(short.tokens<=budget);
    const projection=JSON.parse(JSON.stringify(short.stateProjection));
    assert(projectedText(projection,units).includes(summary));
    const plan=await prepareNativeInjection({...short,core:''},{records:[{id:units[0].entryId,book:'Book',entry:{...f.entry,content:units[0].text}}]},
        {injectionTokens:budget,mode:'embedding'},count);
    const state=plan.entries.find(e=>e._archiveLoreState);
    assert(state.content.includes(summary));assert.equal(state.position,1);assert(plan.result.tokens<=budget);
});

test('book-scoped caches survive reload, shared chat use and backup restore without altering lore entries',async()=>{
    const f=fixture();let book={entries:{0:structuredClone(f.entry)}};
    let context=f.host.context();
    const host={...f.host,context:()=>context,target:()=> 'Book',writeLane:async(_n,fn)=>fn(),
        loadBook:async()=>structuredClone(book),saveBook:async(_n,value)=>{book=structuredClone(value);}};
    const manager=createBookStateManager(host);await manager.resolve();
    const backup=manager.backup(),before=JSON.stringify(book.entries);
    context={key:'new-chat',chatId:'new',messages:[],metadata:{}};
    const fresh=createBookStateManager(host);
    assert.equal(compactStateText((await fresh.resolve()).states[0]),summary);
    await fresh.reset();await fresh.restore(backup);
    assert.equal(compactStateText((await fresh.resolve()).states[0]),summary);assert.equal(JSON.stringify(book.entries),before);
});
