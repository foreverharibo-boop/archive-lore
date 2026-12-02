// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {normalizeBookNames,resolveSearchBooks} from './lore-book-sources.js';
import {createLoreController} from './lore-controller.js';
import {prepareNativeInjection,installNativeInjection,activateNativeInjection} from './lore-native-injection.js';
import {normalizeSettings} from './lore-core.js';

const source=fs.readFileSync(new URL('./archive-lore.js',import.meta.url),'utf8');
function bindings() {
    const contexts={a:{chatMetadata:{archiveLore:{target:'Chat',nativeFormat:true}}},b:{chatMetadata:{}}};
    let key='a',busy=false,fail=false,route=null,clears=0;
    const scope={normalizeBookNames,resolveSearchBooks,world_names:['Chat','World','Extra','Other'],
        chatSettings:()=>contexts[key].chatMetadata.archiveLore || {},getContext:()=>contexts[key],chatContext:()=>({key}),
        primaryBook:()=>key==='a'?'Chat':'Other',NS:'archiveLore',generationInFlight:false,writing:false,
        archiveLoreFork:true,archiveLoreMemoryBooks:{books:()=>[key==='a'?'Chat':'Other'],route:()=>route,busy:()=>false},
        controller:{state:()=>({busy}),clearRecall:()=>clears++,invalidateEmbeddingCounts:()=>clears++},clearPrompts:()=>clears++,notifySearchViews:()=>{},translate:t=>t};
    for(const context of Object.values(contexts))context.saveMetadata=async()=>{if(fail)throw Error('save failed');};
    vm.createContext(scope);
    vm.runInContext(source.slice(source.indexOf('function target()'),source.indexOf('async function saveChatSettings(')),scope);
    return {scope,contexts,set key(v){key=v},set busy(v){busy=v},set fail(v){fail=v},set route(v){route=v},get clears(){return clears}};
}
test('search books preserve names, deduplicate overlapping bindings and ignore unavailable books',()=>{
    assert.deepEqual(normalizeBookNames(['A','A',null,'',' B ']),['A',' B ']);
    assert.deepEqual(resolveSearchBooks(['Chat','Chat'],['Chat','World','Missing'],['Chat','World']),['Chat','World']);
});
test('actual routing preserves legacy defaults and adds per-chat books without changing the destination',async()=>{
    const f=bindings(),s=f.scope;
    assert.equal(s.target(),'Chat');assert.deepEqual([...s.books()],['Chat']);
    await s.saveAdditionalBooks(['World','Extra','World'],'a');
    assert.deepEqual([...s.books()],['Chat','World','Extra']);assert.equal(s.target(),'Chat');
    assert.deepEqual([...s.baseBooks()],['Chat']);
    f.route={mode:'fixed',name:'Chat'};assert.deepEqual([...s.books()],['Chat','World','Extra']);
    f.route=null;f.key='b';assert.deepEqual([...s.books()],['Other']);assert.equal(s.target(),'Other');
    f.key='a';assert.deepEqual([...s.additionalBooks()],['World','Extra']);
    await s.saveAdditionalBooks([],'a');assert.deepEqual([...s.books()],['Chat']);
});
test('selection rejects a stale dialog, busy job or missing book and rolls back a failed metadata save',async()=>{
    const f=bindings(),s=f.scope;
    await assert.rejects(s.saveAdditionalBooks(['World'],'b'),/채팅/);
    f.busy=true;await assert.rejects(s.saveAdditionalBooks(['World'],'a'),/작업/);f.busy=false;
    s.generationInFlight=true;await assert.rejects(s.saveAdditionalBooks(['World'],'a'),/작업/);s.generationInFlight=false;
    await assert.rejects(s.saveAdditionalBooks(['Missing'],'a'),/찾을 수/);
    const before=JSON.stringify(f.contexts.a.chatMetadata);f.fail=true;
    await assert.rejects(s.saveAdditionalBooks(['World'],'a'),/save failed/);
    assert.equal(JSON.stringify(f.contexts.a.chatMetadata),before);assert.equal(f.clears,0);
});
test('multiple books index and recall under one budget, retaining same-UID entry identity and native positions',async()=>{
    const data={Chat:{entries:{0:{uid:0,comment:'Visit',content:'They visited the hospital together.',position:1}}},World:{entries:{0:{uid:0,comment:'Doctor',content:'The hospital doctor is named Lee.',position:0}}}};
    const before=structuredClone(data),cache=new Map(),config=normalizeSettings({enabled:true,mode:'embedding',injectionTokens:3000});
    let sources=['Chat','World'],documentRequests=0;
    const count=async text=>Math.ceil(text.length/4);
    const c=createLoreController({settings:()=>config,context:()=>({key:'chat',messages:[{mes:'Who helped us at the hospital?',is_user:true}]}),
        books:()=>sources,target:()=>null,loadBook:async name=>structuredClone(data[name]),saveBook:()=>assert.fail('search sources must remain read-only'),
        store:{get:async k=>cache.get(k),put:async(k,v)=>cache.set(k,v),peekMany:async keys=>keys.map(k=>cache.has(k))},
        embed:async(_s,_text,query)=>{if(!query)documentRequests++;return [1,0]},ask:()=>assert.fail('embedding mode needs no selector'),countTokens:count});
    assert.deepEqual(await c.embeddingCounts(),{embedded:0,pending:2});await c.index();assert.equal(documentRequests,2);
    assert.deepEqual(await c.embeddingCounts(),{embedded:2,pending:0});
    const recalled=await c.recall();assert.equal(recalled.selected.size,2);assert(recalled.tokens<=config.injectionTokens);
    const plan=await prepareNativeInjection(recalled,c.state().lastRecall,config,count);
    assert.deepEqual(plan.entries.map(e=>[e.world,e.uid,e.position]).sort(),[['Chat',0,1],['World',0,0]]);
    const lists={chatLore:[{...data.Chat.entries[0],world:'Chat'}],characterLore:[{...data.World.entries[0],world:'World'}]};
    installNativeInjection(lists,plan.entries,{books:sources,defer:true,generation:1});
    const scan={sortedEntries:Object.values(lists).flat(),activated:{entries:new Map()}};
    activateNativeInjection(scan,plan.entries,1);assert.equal(scan.activated.entries.size,2);
    sources=['Chat'];c.clearRecall();c.invalidateEmbeddingCounts();
    const next=await c.recall();assert.equal(next.selected.size,1);assert(!next.text.includes('doctor is named Lee'));
    assert.deepEqual(data,before);
});
