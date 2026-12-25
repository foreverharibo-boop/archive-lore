import test from 'node:test';
import assert from 'node:assert/strict';
import {collectionResponseMetadata,createCollectionDiagnostics} from './lore-collection-diagnostics.js';

test('collection metadata reads provider usage without guessing missing thinking or totals',()=>{
    assert.deepEqual(collectionResponseMetadata({choices:[{finish_reason:'length'}],usage:{prompt_tokens:12,completion_tokens:30,total_tokens:42,completion_tokens_details:{reasoning_tokens:20}}}),{finishReason:'length',input:12,output:30,thinking:20,total:42});
    assert.deepEqual(collectionResponseMetadata({candidates:[{finishReason:'MAX_TOKENS'}],usageMetadata:{promptTokenCount:12,candidatesTokenCount:3,thoughtsTokenCount:0,totalTokenCount:15}}),{finishReason:'MAX_TOKENS',input:12,output:3,thinking:0,total:15});
    assert.deepEqual(collectionResponseMetadata({stop_reason:'max_tokens',usage:{input_tokens:10,output_tokens:20}}),{finishReason:'max_tokens',input:10,output:20});
    assert.deepEqual(collectionResponseMetadata({text:'lengthy response',usage:{total_tokens:'90000',completion_tokens:NaN}}),{});
});

test('streaming finish and usage from separate chunks survive absent final metadata',()=>{
    const d=createCollectionDiagnostics({enabled:()=>true});const t=d.begin({range:'40-59'});
    t.event('request',{transport:'connection-profile',body:{model:'test',max_tokens:30000}});
    t.event('response-metadata',{choices:[{finish_reason:'length'}]});
    t.event('response-metadata',{usage:{completion_tokens:30000,completion_tokens_details:{reasoning_tokens:29000}}});
    t.event('response',{text:'unfinished',full:{choices:[{finish_reason:null}]}});
    t.finish(Error('truncated'));
    const text=d.preview();assert.match(text,/40-59/);assert.match(text,/max_tokens":30000/);assert.match(text,/종료 사유: length/);assert.match(text,/생각 29000/);assert.match(text,/unfinished/);
});

test('debug off retains nothing; success discards body; failures redact secrets and cap excerpts',()=>{
    const off=createCollectionDiagnostics();assert.equal(off.begin(),null);assert.equal(off.preview(),'');
    const d=createCollectionDiagnostics({enabled:()=>true,secrets:()=>['known-private-key']});
    const t=d.begin({},['manual-key-value']);t.event('request',{body:{model:'test',apiKey:'request-secret',messages:['request-private-text'],max_tokens:9}});
    t.event('response',{text:'successful private text',full:{}});t.finish();
    assert.doesNotMatch(d.preview(),/successful private text|request-secret|request-private-text/);
    const fail=d.begin({},['manual-key-value']);fail.event('response',{text:'manual-key-value known-private-key Bearer secret-value '+ 'x'.repeat(20000),full:{}});fail.finish(Error('known-private-key'));
    const text=d.preview();assert.doesNotMatch(text,/manual-key-value|known-private-key|secret-value/);assert.match(text,/미제공/);assert.match(text,/REDACTED/);assert(text.length<11000);
});

test('bounded independent records keep pending timing and freeze failed timing',()=>{
    let now=1000;const d=createCollectionDiagnostics({enabled:()=>true,now:()=>now});
    const t=d.begin({range:'0-19'});t.event('request',{body:{max_completion_tokens:90000}});now=601000;
    assert.match(d.preview(),/600000ms/);t.finish(Error('network error'));now=701000;assert.doesNotMatch(d.preview(),/700000ms/);
    for(let i=1;i<4;i++)d.begin({range:`range-${i}`})?.finish();
    assert.doesNotMatch(d.preview(),/구간: 0-19/);assert.match(d.preview(),/range-1/);d.clear();assert.equal(d.preview(),'');
});

test('independent concurrent requests cannot mix model, usage or excerpts',()=>{
    const d=createCollectionDiagnostics({enabled:()=>true});const a=d.begin({range:'A'}),b=d.begin({range:'B'});
    a.event('request',{body:{model:'model-A',max_tokens:7}});b.event('request',{body:{model:'model-B',max_tokens:8}});
    b.event('response',{text:'body-B',full:{stop_reason:'max_tokens'}});b.finish(Error('B failure'));
    a.event('response',{text:'body-A',full:{choices:[{finish_reason:'stop'}]}});a.finish();
    const text=d.preview();assert.doesNotMatch(text,/body-A/);assert.match(text,/body-B/);assert.match(text,/model-A/);assert.match(text,/model-B/);
});

test('post-save failure retains original phase and stack without evicting generation usage',()=>{
    const d=createCollectionDiagnostics({enabled:()=>true,secrets:()=>['private-secret']});
    const t=d.begin();t.event('response',{full:{usage:{completion_tokens:123}},text:'success body'});t.finish();
    for(let i=0;i<4;i++)d.failure({phase:'core-'+i,book:'book'},Object.assign(Error('private-secret failure'),{stack:'private-secret at coreUpdate:42'}));
    const text=d.preview();assert.match(text,/출력 123/);assert.match(text,/coreUpdate:42/);assert.doesNotMatch(text,/private-secret|core-0|success body/);assert.match(text,/core-3/);
    d.clear();assert.equal(d.preview(),'');
    const off=createCollectionDiagnostics();off.failure({phase:'core'},Error('ignored'));assert.equal(off.preview(),'');
});
