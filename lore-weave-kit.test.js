// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {normalizeBookNames,resolveSearchBooks} from './lore-book-sources.js';
import {normalizeSettings} from './lore-core.js';
const source=readFileSync(new URL('./archive-lore.js',import.meta.url),'utf8');
const kit=()=>({name:'weave-kit/slot-1/archive',data:{entries:{2:{uid:2,position:7,outletName:'NPC',constant:false,disable:false,key:[],content:'Lee works at the hospital.'}}}});

test('actual browser bindings read active slots without persisting virtual books or changing real-book reads',async()=>{
    let active=kit();const reads=[],metadata={target:'Book',books:['Book']};
    const scope={archiveBook,convertLegacyData,normalizeBookNames,resolveSearchBooks,structuredClone,world_names:['Book'],
        chatSettings:()=>metadata,getContext:()=>({chatMetadata:{archiveLore:metadata}}),
        primaryBook:()=> 'Book',getRequestHeaders:()=>({}),
        fetch:async(_url,request)=>{reads.push(JSON.parse(request.body).name);return {ok:true,json:async()=>({entries:{}})}},
        weaveKitArchiveSource:version=>{assert.equal(version,2);return active;}};
    vm.createContext(scope);
    vm.runInContext(source.slice(source.indexOf('function target()'),source.indexOf('async function saveAdditionalBooks(')),scope);
    vm.runInContext(source.slice(source.indexOf('async function loadBook('),source.indexOf('async function ensureBook(')),scope);
    assert.deepEqual([...scope.books()],['Book',active.name]);assert.equal(scope.target(),'Book');
    const loaded=await scope.loadBook(active.name);loaded.entries[2].content='Changed copy';
    assert.equal(active.data.entries[2].content,'Lee works at the hospital.');
    await assert.rejects(scope.saveBook(active.name,loaded),/Weave Kit 슬롯/);assert.deepEqual(reads,[]);
    await scope.loadBook('Book');assert.deepEqual(reads,['Book']);
    const previous=active.name;active=null;
    assert.deepEqual([...scope.books()],['Book']);assert.equal(Object.keys((await scope.loadBook(previous)).entries).length,0);
    delete scope.weaveKitArchiveSource;assert.deepEqual([...scope.books()],['Book']);
    assert.deepEqual(metadata,{target:'Book',books:['Book']});
});

test('server requests include slots only for recall/index and explain missing server support',async()=>{
    let active=kit(),capabilities=['weaveKitArchiveV2'];const routes=[];
    const scope={Date,normalizeSettings,availableNarrativeNotes:()=>[],lookupStates:async()=>null,
        vectorStore:{ready:async()=>{}},chatContext:()=>({key:'chat',messages:[]}),
        getContext:()=>({saveChat:async()=>{},getCurrentChatId:()=> 'chat',characters:[{avatar:'char.png'}],characterId:0}),
        settings:()=>({mode:'embedding'}),profileTemplate:async()=>({}),proxies:[],
        createWorldInfoEntry:()=>({position:1}),serverChatSnapshot:async c=>c,
        kitSource:()=>active,storedSearchBooks:()=>['Book'],target:()=> 'Book',chatSettings:()=>({}),ensureBook:async()=>{},
        serverCall:async route=>{routes.push(route);return {capabilities};}};
    vm.createContext(scope);
    vm.runInContext(source.slice(source.indexOf('const serverInput='),source.indexOf('const controller=createServerController('))+'\nglobalThis.input=serverInput;',scope);
    for(const kind of ['recall','index']){
        const input=await scope.input(kind,{});
        assert.equal(input.weaveKit.name,active.name);assert.deepEqual([...input.books],['Book',active.name]);assert.equal(input.target,'Book');
    }
    for(const kind of ['collect','prepareMaintenance']){
        const input=await scope.input(kind,{});
        assert.equal(input.weaveKit,null);assert.deepEqual([...input.books],['Book']);
    }
    capabilities=[];await assert.rejects(scope.input('recall',{}),/서버 플러그인을 업데이트/);
    routes.length=0;active=null;assert.deepEqual([...(await scope.input('recall',{})).books],['Book']);assert.deepEqual(routes,[]);
    scope.settings=()=>({mode:'embedding',mentionOnlyMemoryNames:['민수, Minsu']});
    capabilities=['searchPolicyV1','mentionOnlyMemoryV1'];
    await assert.rejects(scope.input('recall',{}),/직접 언급할 때만 검색/);
    capabilities.push('inputMentionMemoryV1');
    assert.deepEqual([...(await scope.input('recall',{})).settings.mentionOnlyMemoryNames],['민수, Minsu']);
    scope.settings=()=>({mode:'embedding',storySubjects:[{id:'chat:person',aliases:['블레이즈','Blaise'],note:'현재는 만나지 않는다.',mentionOnly:false}]});
    await assert.rejects(scope.input('recall',{}),/이름에 연결된 서사 메모/);
    capabilities.push('storySubjectsV1');
    assert.equal((await scope.input('recall',{})).settings.storySubjects[0].note,'현재는 만나지 않는다.');
});
import {convertLegacyData,archiveBook} from './lore-namespace.js';
