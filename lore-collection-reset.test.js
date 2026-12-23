// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {collectionResetInventory,planCollectionReset,createCollectionResetForm} from './lore-collection-reset.js';
import {saveCollectionUndo} from './lore-collection-undo.js';
import {buildSidePromptHistoryRequest} from './sidePromptHistory.js';
import {readFileSync} from 'node:fs';

const identity={chatId:'A',chatKey:'char:A'};
const memory=(uid,chatId='A')=>({uid,archiveLoreMemory:true,ARCHIVE_LORE_chatId:chatId,ARCHIVE_LORE_start:0,ARCHIVE_LORE_end:9,comment:`Memory ${uid}`,content:'saved story'});
const side=(uid,chatId='A',chatKey='char:A')=>({uid,comment:`Side ${uid}`,content:'saved relationship',ARCHIVE_LORE_sidePromptHistory:{version:1,templateKey:'relationship',chatId,chatKey,sequence:uid+1}});
const id=(book,key)=>JSON.stringify([book,String(key)]);
const fixture=()=>[{name:'Book',data:{entries:{0:memory(0),1:memory(1,'B'),2:side(2),3:side(3,'B','char:B'),4:{uid:4,comment:'Manual',content:'manual settings'},5:{uid:5,archiveLore:{source:{start:0,end:1}},content:'legacy'}},config:{keep:true}}}];

test('real side-history and job key formats identify current character and group outputs',()=>{
    const source=readFileSync(new URL('./stmbJobs.js',import.meta.url),'utf8');
    const getKey=Function('return '+source.slice(source.indexOf('export function getStmbChatKey(')+7,source.indexOf('\nfunction isSameChatRef(')))();
    for(const ref of [
        {type:'character',avatarUrl:'신:avatar.png',fileName:'대화:A'},
        {type:'group',groupId:'group:one',chatId:'대화:A'},
    ]) {
        const chatId=ref.chatId || ref.fileName,current={chatId,chatKey:getKey(ref)};
        const request=buildSidePromptHistoryRequest({key:'relationship',name:'관계',settings:{}},{},
            {chatRef:ref,chatId,groupId:ref.groupId},'관계',[]);
        const stored={uid:0,comment:'관계',ARCHIVE_LORE_sidePromptHistory:{...request,version:1,sequence:1}};
        const otherOwner=JSON.parse(request.chatKey);otherOwner[1]='other';
        const entries={0:stored,1:{...stored,uid:1,ARCHIVE_LORE_sidePromptHistory:{...stored.ARCHIVE_LORE_sidePromptHistory,chatKey:JSON.stringify(otherOwner)}},
            2:{...stored,uid:2,ARCHIVE_LORE_sidePromptRegeneration:{templateKey:'relationship',chatId:'other-chat'}}};
        for(const [offset,key] of ['invalid','["character",null,"대화:A"]','["character","신:avatar.png","other-chat"]'].entries())
            entries[3+offset]={...stored,uid:3+offset,ARCHIVE_LORE_sidePromptHistory:{...stored.ARCHIVE_LORE_sidePromptHistory,chatKey:key}};
        const books=[{name:'Side book',data:{entries}}],before=structuredClone(books);
        assert.deepEqual(collectionResetInventory(books,current).items.map(item=>item.key),['0']);
        const plan=planCollectionReset(books,current,[id('Side book',0)]);
        assert.equal(plan.rows[0].kind,'side');assert.equal(plan.states[0].data.entries[0],undefined);
        for(const key of ['1','2','3','4','5'])assert.deepEqual(plan.states[0].data.entries[key],entries[key]);
        assert.deepEqual(books,before);
    }
});

test('inventory includes only identifiable current-chat generated entries and reports ambiguous legacy records',()=>{
    const books=fixture(),before=structuredClone(books);
    const inventory=collectionResetInventory(books,identity);
    assert.deepEqual(inventory.items.map(i=>[i.key,i.kind]),[['0','memory'],['2','side']]);
    assert.equal(inventory.excluded.filter(item=>item.selectable).length,1);assert.deepEqual(books,before);
});
test('selective deletion preserves every unselected entry and the book configuration',()=>{
    for(const keys of [['0'],['2'],['0','2']]) {
        const books=fixture(),before=structuredClone(books),plan=planCollectionReset(books,identity,keys.map(k=>id('Book',k)));
        assert.deepEqual(books,before);assert.equal(plan.rows.length,keys.length);assert.deepEqual(plan.states[0].data.config,{keep:true});
        for(const [key,entry] of Object.entries(before[0].data.entries)) {
            if(keys.includes(key))assert(!plan.states[0].data.entries[key]);else assert.deepEqual(plan.states[0].data.entries[key],entry);
        }
    }
    assert.throws(()=>planCollectionReset(fixture(),identity,[id('Book','1')]),/소속/);
    assert.throws(()=>planCollectionReset(fixture(),identity,[id('Book','4')]),/소속/);
});
test('side templates, other chat keys and conflicting side provenance are never selectable',()=>{
    const books=fixture();books[0].data.entries[6]=side(6,'A','other-character:A');
    books[0].data.entries[7]={...side(7),ARCHIVE_LORE_sidePromptRegeneration:{templateKey:'relationship',chatId:'B'}};
    books[0].data.entries[8]={uid:8,prompt:'Keep this template',name:'relationship'};
    const inventory=collectionResetInventory(books,identity);assert(!inventory.items.some(i=>['6','7','8'].includes(i.key)));
});
test('linked copies must be explicitly selected together, never silently expanded',()=>{
    const books=[{name:'A',data:{entries:{0:{...memory(0),ARCHIVE_LORE_canonicalLorebook:'A',ARCHIVE_LORE_canonicalEntryUid:0,ARCHIVE_LORE_inclusionGroup:'group'}}}},
        {name:'B',data:{entries:{8:{...memory(8),ARCHIVE_LORE_canonicalLorebook:'A',ARCHIVE_LORE_canonicalEntryUid:0,ARCHIVE_LORE_inclusionGroup:'group'}}}}];
    assert.throws(()=>planCollectionReset(books,identity,[id('A',0)]),/함께 선택/);
    assert.equal(planCollectionReset(books,identity,[id('A',0),id('B',8)]).states.length,2);
});
test('current-chat summaries are selectable only with known source ownership, and retained links are protected',()=>{
    const books=fixture();const entries=books[0].data.entries;
    entries[0].disable=true;entries[0].disabledBySummaryId=6;
    entries[6]={uid:6,archiveLoreSummary:true,archiveLoreSummaryTier:1,archiveLoreSourceEntryUids:['0'],comment:'Arc'};
    const inventory=collectionResetInventory(books,identity);assert(inventory.items.some(i=>i.key==='6'&&i.summary));
    assert.throws(()=>planCollectionReset(books,identity,[id('Book',0)]),/함께 선택/);
    assert.throws(()=>planCollectionReset(books,identity,[id('Book',6)]),/함께 선택/);
    assert.equal(planCollectionReset(books,identity,[id('Book',0),id('Book',6)]).rows.length,2);
    entries[6].archiveLoreSourceEntryUids.push('1');
    assert(!collectionResetInventory(books,identity).items.some(i=>i.key==='6'));
    assert.throws(()=>planCollectionReset(books,identity,[id('Book',0)]),/함께 선택/);
});
test('failed multi-book deletion compensates its writes and stale previews cannot overwrite edited entries',async()=>{
    const books=[{name:'A',data:{entries:{0:memory(0)}}},{name:'B',data:{entries:{0:memory(0)}}}];
    const plan=planCollectionReset(books,identity,[id('A',0),id('B',0)]),disk=new Map(books.map(b=>[b.name,structuredClone(b.data)]));
    const host={load:async name=>structuredClone(disk.get(name)),save:async(name,data)=>{if(name==='B')throw Error('disk failed');disk.set(name,structuredClone(data));}};
    await assert.rejects(saveCollectionUndo(plan.states,host),/disk failed/);assert.deepEqual(disk.get('A'),books[0].data);
    disk.get('A').entries[0].content='manual edit';await assert.rejects(saveCollectionUndo(plan.states,host),/변경/);
    assert.equal(disk.get('A').entries[0].content,'manual edit');
});
test('empty selection is read-only and read-only virtual sources are excluded',()=>{
    assert.deepEqual(planCollectionReset(fixture(),identity,[]),{states:[],rows:[]});
    const books=fixture();books[0].name='weave-kit/slot/archive';assert.equal(collectionResetInventory(books,identity).items.length,0);
});

function fakeDocument() {
    const nodes=[];
    return {nodes,createTextNode:text=>({textContent:text}),createElement:tag=>{
        const node={tag,dataset:{},children:[],events:{},append(...children){this.children.push(...children);},addEventListener(type,callback){this.events[type]=callback;}};
        nodes.push(node);return node;
    }};
}
test('form defaults preserve records, category checkboxes select explicitly, and individual exclusions are honored',()=>{
    const document=fakeDocument(),inventory=collectionResetInventory(fixture(),identity);
    const form=createCollectionResetForm({document,inventory,previous:9,length:10,suggestedStart:3});
    assert.deepEqual(form.read(),{start:'3',resetProgress:true,clearPending:true,unhide:true,allowUnverified:false,selectedIds:[]});
    assert(!document.nodes.some(n=>n.tag==='button'));
    for(const kind of ['memory','side']){const group=document.nodes.find(n=>n.dataset?.resetOption===kind);group.checked=true;group.events.change();}
    assert.equal(form.read().start,'3');assert.equal(form.read().selectedIds.length,2);
    const sideInput=document.nodes.find(n=>n.dataset?.resetOption===id('Book','2'));sideInput.checked=false;sideInput.events.change();
    assert.deepEqual(form.read().selectedIds,[id('Book','0')]);
    const group=document.nodes.find(n=>n.dataset?.resetOption==='memory');group.checked=false;group.events.change();assert.deepEqual(form.read().selectedIds,[]);
});

test('legacy deletion requires opt-in, keeps foreign ownership protected and preserves an empty book',()=>{
    const books=fixture();
    assert.throws(()=>planCollectionReset(books,identity,[id('Book',5)]),/소속/);
    const plan=planCollectionReset(books,identity,[id('Book',5)],{allowUnverified:true});
    assert.equal(plan.rows[0].unverified,true);assert(!plan.states[0].data.entries[5]);
    assert.deepEqual(plan.states[0].data.entries[4],books[0].data.entries[4]);
    books[0].data.entries[6]={...side(6,'B','char:B'),archiveLoreMemory:true};
    books[0].data.entries[7]={...memory(7),ARCHIVE_LORE_chatKey:'other:A'};
    for(const key of [1,3,4,6,7])assert.throws(()=>planCollectionReset(books,identity,[id('Book',key)],{allowUnverified:true}),/소속/);
    const onlyLegacy=[{name:'Connected book',data:{entries:{5:books[0].data.entries[5]},config:{keep:true},name:'Connected book'}}];
    const empty=planCollectionReset(onlyLegacy,identity,[id('Connected book',5)],{allowUnverified:true});
    assert.deepEqual(empty.states[0].data,{entries:{},config:{keep:true},name:'Connected book'});
});
test('category selections exclude unverified records, disabling opt-in clears legacy selection',()=>{
    const document=fakeDocument(),form=createCollectionResetForm({document,inventory:collectionResetInventory(fixture(),identity),previous:9,length:10});
    const opt=document.nodes.find(n=>n.dataset?.resetOption==='allowUnverified');
    const entry=document.nodes.find(n=>n.dataset?.resetOption===id('Book',5));
    assert.equal(entry.disabled,true);
    for(const kind of ['memory','side']){const group=document.nodes.find(n=>n.dataset?.resetOption===kind);group.checked=true;group.events.change();}
    assert(!form.read().selectedIds.includes(id('Book',5)));assert.equal(form.read().allowUnverified,false);
    opt.checked=true;opt.events.change();entry.checked=true;
    assert(form.read().selectedIds.includes(id('Book',5)));
    opt.checked=false;opt.events.change();assert.equal(entry.disabled,true);
    assert.equal(entry.checked,false);assert(!form.read().selectedIds.includes(id('Book',5)));
});
test('unverified linked summaries still require explicit selection of dependent records',()=>{
    const books=[{name:'Book',data:{entries:{0:{uid:0,archiveLoreMemory:true,disabledBySummaryId:1},1:{uid:1,archiveLoreSummary:true,archiveLoreSourceEntryUids:[0]}}}}];
    assert.throws(()=>planCollectionReset(books,identity,[id('Book',0)],{allowUnverified:true}),/함께 선택/);
    assert.deepEqual(planCollectionReset(books,identity,[id('Book',0),id('Book',1)],{allowUnverified:true}).states[0].data.entries,{});
});

test('foreign side identities are absent even from excluded rows, and discovery-only books cannot expose legacy records',()=>{
    const books=fixture();
    books[0].data.entries[6]={...side(6),ARCHIVE_LORE_sidePromptRegeneration:{templateKey:'relationship',chatId:'B'}};
    const inventory=collectionResetInventory(books,identity);
    assert(![...inventory.items,...inventory.excluded].some(item=>['1','3','6'].includes(item.key)));
    books[0].allowUnverified=false;
    assert.deepEqual(collectionResetInventory(books,identity).items.map(item=>item.key),['0','2']);
    assert.deepEqual(collectionResetInventory(books,identity).excluded,[]);
    assert.throws(()=>planCollectionReset(books,identity,[id('Book',5)],{allowUnverified:true}),/소속/);
    books[0].allowUnverified=true;
    assert(collectionResetInventory(books,identity).excluded.some(item=>item.key==='5'));
});
