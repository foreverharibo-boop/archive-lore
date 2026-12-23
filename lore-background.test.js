// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createBackgroundRecall} from './lore-background.js';
import {reserveReplySlots,replaceReplySlots} from './lore-reply-slots.js';
import {normalizeSettings} from './lore-core.js';
import {mapOrdered} from './lore-parallel.js';
import {serverChatSnapshot} from './lore-chat-snapshot.js';
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const tick=()=>new Promise(r=>setImmediate(r));
test('two batches run together but retain input order and every candidate',async()=>{
    const gates=[gate(),gate(),gate()],entered=[];let active=0,max=0;
    const work=mapOrdered([0,1,2],2,async(_,i)=>{entered.push(i);max=Math.max(max,++active);await gates[i].promise;active--;return i;});
    await tick();assert.deepEqual(entered,[0,1]);gates[1].resolve();await tick();assert.deepEqual(entered,[0,1,2]);
    gates[2].resolve();gates[0].resolve();assert.deepEqual(await work,[0,1,2]);assert.equal(max,2);
});
test('failed parallel batch aborts sibling, launches no later batch, and drains before returning',async()=>{
    let sibling=false,later=false;
    await assert.rejects(mapOrdered([0,1,2],2,async(_,i,signal)=>{
        if(i===0){await tick();throw Error('failed');}
        if(i===2)later=true;
        await new Promise(resolve=>signal.addEventListener('abort',()=>{sibling=true;resolve();},{once:true}));
    }),/failed/);assert(sibling);assert(!later);
});
test('public defaults make no server or relay probes and retain sequential selection',async()=>{
    const config=normalizeSettings();assert.equal(config.relayEnabled,false);assert.equal(config.selectionConcurrency,1);
    const background=createBackgroundRecall({settings:()=>config,call:()=>assert.fail(),relay:()=>assert.fail()});
    assert.equal(await background.prepare('normal'),null);
    const disabled=createBackgroundRecall({settings:()=>({...config,relayEnabled:true,serverEnabled:false}),relay:()=>assert.fail()});
    assert.equal(await disabled.prepare('normal'),null);
});
test('slot replacement preserves presets and separates memory/guidance; rejects missing/duplicate slots',async()=>{
    const id='a'.repeat(32),slots=await reserveReplySlots(id,256,t=>t.length);
    const payload={temperature:.8,messages:[{role:'system',content:'Preset\n'+slots.text},{role:'system',content:slots.guidance},{role:'user',content:'Hello'}]};
    const output=replaceReplySlots(payload,id,{memory:'Exact memory',guidance:'Exact guidance'});
    assert.equal(output.messages[0].content,'Preset\nExact memory');assert.equal(output.messages[1].content,'Exact guidance');assert.equal(output.temperature,.8);
    assert.equal(payload.messages[1].content,slots.guidance);
    assert.throws(()=>replaceReplySlots({...payload,messages:payload.messages.slice(1)},id,{}));
    assert.throws(()=>replaceReplySlots({...payload,messages:[...payload.messages,payload.messages[0]]},id,{}));
});
function fixture(){
    const context={key:'chat',messages:[{mes:'Hello',is_user:true}]},calls=[];
    const config=normalizeSettings({serverEnabled:true,relayEnabled:true});
    const host={settings:()=>config,context:()=>context,relay:()=>({supports:async()=>true,enabled:()=>true}),supported:()=>true,
        tokenizer:async()=> 'gemma',countTokens:async t=>t.length,
        input:async(_,options)=>({context:serverChatSnapshot(context),settings:config,books:['Book'],options}),
        call:async(route,data)=>{calls.push({route,data});if(route==='/reply/prepare')return {ticket:data.ticket,core:'Core'};return {};},accept(){}};
    return {host,context,calls,background:createBackgroundRecall(host)};
}
test('only native final message objects receive metadata; changed messages prevent handoff',async()=>{
    const f=fixture(),slots=await f.background.prepare('normal');
    assert.equal(slots.core,'Core');assert(!f.calls.some(c=>c.route==='/jobs'));
    assert.equal(f.calls[0].data.input.context.messages,undefined);
    const prompt=[{role:'system',content:slots.text},{role:'system',content:slots.guidance}];
    f.background.capture({prompt});
    const helper={messages:[{role:'user',content:'Unrelated helper'}]};f.background.attach(helper);assert(!helper.__silly_relay_prepare);
    const cloned={messages:structuredClone(prompt)};
    assert.throws(()=>f.background.attach(cloned),/답장 연결/);
    assert.equal(cloned.__silly_relay_prepare.ticket,'','a swallowed host-event error still leaves a blocked ticket');
    const request={messages:prompt.filter(Boolean)};f.background.attach(request);assert.equal(request.__silly_relay_prepare.provider,'archive-lore');
    f.context.messages.push({mes:'Changed',is_user:true});assert.throws(()=>f.background.attach(request));
});
for(const reviewerFirst of [true,false])test(`native ticket binding precedes reviewer cloning (reviewer registered first: ${reviewerFirst})`,async()=>{
    const f=fixture(),slots=await f.background.prepare('normal');
    const prompt=[{role:'system',content:slots.text},{role:'system',content:slots.guidance},{role:'user',content:'Hello'}];
    f.background.capture({prompt});
    const events=new EventEmitter();events.makeFirst=events.prependListener;
    const reviewer=data=>{
        data.messages=data.messages.map(message=>({...message,content:Array.isArray(message.content)?message.content.map(part=>({...part})):message.content}));
        data.messages.push({role:'system',content:'Reviewer rules'});
    };
    if(reviewerFirst)events.on('settings',reviewer);
    f.background.bindSettings(events,'settings');
    if(!reviewerFirst)events.on('settings',reviewer);
    const request={messages:prompt.filter(Boolean)};
    events.emit('settings',request);
    assert.equal(request.__silly_relay_prepare.ticket,f.calls[0].data.ticket);
    assert.notEqual(request.messages[0],prompt[0]);
    const replaced=replaceReplySlots(request,request.__silly_relay_prepare.ticket,{memory:'Selected memory',guidance:'Recall guidance'});
    assert.equal(replaced.messages[0].content,'Selected memory');
    assert.equal(replaced.messages.at(-1).content,'Reviewer rules');
    assert.equal(prompt.length,3);
    const helper={messages:[{role:'user',content:'Unrelated helper'}]};
    events.emit('settings',helper);assert(!helper.__silly_relay_prepare);
});
test('stop during capability check cannot leave a late ticket or affect a new attempt',async()=>{
    const f=fixture(),hold=gate();f.host.relay=()=>({supports:()=>hold.promise});
    const run=f.background.prepare('normal'),rejected=assert.rejects(run,e=>e.name==='AbortError');
    f.background.cancel();hold.resolve(true);await rejected;
    assert(!f.calls.some(c=>c.route==='/reply/prepare'));
});
test('unsupported generation uses existing recall instead of partial background handling',async()=>{
    const f=fixture();f.host.supported=()=>false;f.host.relay=()=>assert.fail();
    assert.equal(await f.background.prepare('normal'),null);
});

test('linked states wait for native WI assembly without reserving an in-chat Relay ticket',async()=>{
    const f=fixture(),events=[];
    const input=f.host.input;
    f.host.input=async(...args)=>({...await input(...args),stateView:{states:[{id:'maren'}]}});
    assert.equal(await f.background.prepare('normal',{event:async(stage,data)=>events.push({stage,data})}),null);
    assert.equal(f.calls.length,0);
    assert.equal(events.at(-1).data.reason,'state-index-native-placement');
    f.background.attach({messages:[{role:'user',content:'Hello'}]});
    f.background.cancel();assert.equal(f.calls.length,0);
    f.host.input=async(...args)=>({...await input(...args),stateView:{states:[]}});
    assert.equal((await f.background.prepare('normal')).deferred,true);
});

test('server native-state fallback creates no deferred prompt or later handoff',async()=>{
    const f=fixture();
    f.host.call=async()=>({nativeStatePlacement:true});
    assert.equal(await f.background.prepare('normal'),null);
    const payload={messages:[{role:'user',content:'Hello'}]};
    f.background.attach(payload);assert.equal(payload.__silly_relay_prepare,undefined);
});
for(const type of ['normal','regenerate','swipe'])test(`keyword activation keeps background handoff for ${type}`,async()=>{
    const f=fixture();f.host.settings().keywordActivation=true;
    const slots=await f.background.prepare(type);
    assert(slots.deferred);assert.equal(f.calls[0].data.input.settings.keywordActivation,true);
    const native={role:'system',content:'Native keyword lore remains in its original position.'};
    const prompt=[native,{role:'system',content:slots.text},{role:'system',content:slots.guidance}];
    f.background.capture({prompt});const request={messages:prompt};f.background.attach(request);
    assert.equal(request.__silly_relay_prepare.ticket,f.calls[0].data.ticket);
    assert.equal(request.messages[0],native);
    f.background.detach();assert(!f.calls.some(c=>c.route==='/reply/cancel'));
});
test('changing keyword activation after preparation prevents stale handoff',async()=>{
    const f=fixture();f.host.settings().keywordActivation=true;
    const slots=await f.background.prepare('normal');
    const prompt=[{role:'system',content:slots.text},{role:'system',content:slots.guidance}];
    f.background.capture({prompt});f.host.settings().keywordActivation=false;
    assert.throws(()=>f.background.attach({messages:prompt}),/설정이 바뀌/);
    f.background.cancel();
});
test('relay completion retains its generation identity across a later generation',async()=>{
    const f=fixture(),hold=gate();let generation=1,accepted;
    f.host.generation=()=>generation;
    f.host.accept=(job,epoch)=>{accepted={job,epoch};};
    const original=f.host.call;
    f.host.call=async(route,data)=>route==='/reply/get'?hold.promise:route==='/jobs/get'?{status:'completed',chatKey:'chat',result:{text:'old turn'}}:original(route,data);
    const slots=await f.background.prepare('normal'),prompt=[{role:'system',content:slots.text},{role:'system',content:slots.guidance}];
    f.background.capture({prompt});f.background.attach({messages:prompt});
    const completion=f.background.completed();generation=2;
    hold.resolve({state:'completed',jobId:'job'});await completion;
    assert.equal(accepted.epoch,1);assert.equal(generation,2);
});

