// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSettings} from './lore-core.js';
import {embeddingRequest,embed,embeddingKey} from './lore-api.js';
import {embeddingIdentity} from './lore-vector-identity.js';
import {NANOGPT_BASE,NANOGPT_DEFAULT_MODEL} from './lore-nanogpt.js';
import {registerRoutes} from './server/index.js';
const config=(patch={})=>normalizeSettings({embeddingProvider:'nanogpt',embeddingKeys:{nanogpt:'nano-only',gemini:'google-only'},...patch});

test('NanoGPT normalization accepts default and custom models without changing existing provider defaults',()=>{
    assert.equal(config().embeddingProvider,'nanogpt');assert.equal(config().embeddingModel,NANOGPT_DEFAULT_MODEL);
    assert.equal(config({embeddingModel:' Qwen/Qwen3-Embedding-4B '}).embeddingModel,'Qwen/Qwen3-Embedding-4B');
    assert.equal(normalizeSettings({}).embeddingProvider,'gemini');
    assert.equal(normalizeSettings({embeddingProvider:'vertex'}).embeddingModel,'gemini-embedding-001');
    assert.equal(normalizeSettings({embeddingProvider:'openai'}).embeddingModel,'text-embedding-3-small');
});
test('NanoGPT uses the fixed endpoint and its own key, preserving the original text and custom model ID',()=>{
    const s=config({embeddingModel:'qwen/qwen3-embedding-8b',embeddingUrl:'https://custom.example/v1'});
    const req=embeddingRequest(s,'기억 원문\nLine two.',true);
    assert.equal(req.url,NANOGPT_BASE+'/embeddings');assert.equal(req.headers.Authorization,'Bearer nano-only');
    assert.deepEqual(req.body,{model:s.embeddingModel,input:'기억 원문\nLine two.',encoding_format:'float'});
    assert.equal(s.embeddingUrl,'https://custom.example/v1');
    assert.throws(()=>embeddingRequest({...s,embeddingKeys:{gemini:'google-only'},embeddingKey:''},'x'),/키/);
    assert.equal(embeddingRequest(config({embeddingKeys:{},embeddingKey:'legacy-nano'}),'x').headers.Authorization,'Bearer legacy-nano');
});
test('retrieval-specific NanoGPT models distinguish queries from documents',()=>{
    for(const model of ['cohere/embed-5-fast','cohere/embed-5-pro']){
        assert.equal(embeddingRequest(config({embeddingModel:model}),'x',true).body.input_type,'search_query');
        assert.equal(embeddingRequest(config({embeddingModel:model}),'x',false).body.input_type,'search_document');
    }
    for(const model of ['nvidia/Nemotron-3.5-Embed-1B-BF16','nvidia/Nemotron-3.5-Embed-8B-BF16','perplexity/pplx-embed-v2-context-0.6b','perplexity/pplx-embed-v2-context-9b']){
        assert.equal(embeddingRequest(config({embeddingModel:model}),'x',true).body.input_type,'query');
        assert.equal(embeddingRequest(config({embeddingModel:model}),'x',false).body.input_type,'document');
    }
});
test('NanoGPT transport reads float vectors, rejects malformed vectors and redacts provider errors',async()=>{
    let request;
    assert.deepEqual(await embed(config(),'source',false,null,async(url,options)=>{
        request={url,...options};return {ok:true,json:async()=>({data:[{embedding:[0.1,-0.2,0.3]}]})};
    }),[0.1,-0.2,0.3]);
    assert.equal(request.url,NANOGPT_BASE+'/embeddings');assert.equal(request.redirect,'error');assert.equal(request.credentials,'omit');
    for(const embedding of [[],[0,0],['bad'],[Infinity],'base64'])await assert.rejects(embed(config(),'x',false,null,async()=>({ok:true,json:async()=>({data:[{embedding}]})})),/벡터/);
    await assert.rejects(embed(config(),'x',false,null,async()=>({ok:false,status:401,text:async()=>JSON.stringify({error:{message:'invalid nano-only'}})})),e=>e.status===401&&!e.message.includes('nano-only')&&e.message.includes('[REDACTED]'));
});
test('NanoGPT cache isolates provider/model while ignoring unrelated custom endpoint and credential changes',async()=>{
    const s=config(),key=await embeddingKey(s,'id','source'),identity=embeddingIdentity(key);
    assert.notEqual(identity,embeddingIdentity(await embeddingKey({...s,embeddingProvider:'openai',embeddingUrl:NANOGPT_BASE},'id','source')));
    assert.notEqual(identity,embeddingIdentity(await embeddingKey({...s,embeddingProvider:'gemini'},'id','source')));
    assert.notEqual(identity,embeddingIdentity(await embeddingKey({...s,embeddingModel:'other'},'id','source')));
    assert.equal(key,await embeddingKey({...s,embeddingUrl:'https://other.test',embeddingKeys:{nanogpt:'changed'}},'id','source'));
    assert(!key.includes('nano-only'));
});
test('server embedding and connection-test routes retain NanoGPT settings and query types',async()=>{
    const handlers=new Map(),calls=[];
    registerRoutes({post:(url,fn)=>handlers.set(url,fn)},{},async(s,text,query)=>{calls.push(embeddingRequest(s,text,query));return [0.1,0.2];});
    const user={profile:{handle:'test'},directories:{root:'/tmp'}};
    for(const route of ['/embedding','/embedding-test']){
        let output;
        const res={status:()=>res,json:value=>{output=value;}};
        await handlers.get(route)({user,body:{settings:config({embeddingModel:'cohere/embed-5-fast'}),text:'query text',query:true}},res);
        assert(!output.error);assert.equal(calls.at(-1).url,NANOGPT_BASE+'/embeddings');
        assert.equal(calls.at(-1).headers.Authorization,'Bearer nano-only');
        if(route==='/embedding')assert.equal(calls.at(-1).body.input_type,'search_query');
        else assert.equal(output.dimensions,2);
    }
});
