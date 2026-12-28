// SPDX-License-Identifier: AGPL-3.0-only
import { compactSelectionData } from './lore-selection-request.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { selectionOutputSchema, requestSelectionOutput } from './lore-selection-output.js';
import { ask } from './lore-api.js';
import { selectedUnits } from './lore-core.js';
import { createRecallAudit } from './lore-recall-diagnostics.js';

const data = (selectionFormat='ranked') => ({selectionFormat,batch:3,memories:[{id:'u158',text:'A recorded event.'}],selectionFocus:['meaning','unknown']});
const error = (message,status=400) => Object.assign(Error(message),{status});
const vertexEnumError = "Invalid value at 'generation_config.response_schema.properties[0].value.items.properties[1].value.enum[0]' (TYPE_STRING), \nInvalid value at 'generation_config.response_schema.properties[0].value.items.properties[1].value.enum[1]' (TYPE_STRING), ";
const wrapped = cause => new Error('API request failed',{cause});

test('schema source IDs exactly match compact wire tuple IDs, including links and nonzero batch offsets',()=>{
    const input={...data(),memories:[
        {id:'u158',entryId:'e0',index:0,text:'Original A'},
        {id:'u200',entryId:'e0',index:1,text:'Original B'},
        {id:'u201',entryId:'e1',index:0,text:'Original C'},
    ]};
    const before=structuredClone(input),schema=selectionOutputSchema(input);
    const sent=compactSelectionData(input).memories.flatMap(entry=>entry.units.map(tuple=>tuple[0])).sort();
    const fields=schema.value.properties.selections.items.properties;
    assert.deepEqual(fields.id.enum,sent);
    assert.deepEqual(fields.contextIds.items.enum,sent);assert.deepEqual(fields.outcomeIds.items.enum,sent);
    for(const wrong of ['e0','u0','e0:u158',0])assert(!fields.id.enum.includes(wrong));
    assert.deepEqual(input,before);
    const empty=selectionOutputSchema({...input,memories:[]}).value.properties.selections;
    assert.equal(empty.maxItems,0);assert(!empty.items.properties.id.enum);
    const large=selectionOutputSchema({...input,memories:Array.from({length:257},(_,i)=>({id:'u'+i}))});
    assert(!large.value.properties.selections.items.properties.id.enum);
    assert(!large.value.properties.selections.items.properties.contextIds.items.enum);
});
for (const mode of ['ranked','generous']) test(`first ${mode} request carries strict limits with the correct response fields`,async()=>{
    const input=data(mode),before=structuredClone(input),calls=[];
    const reply=await requestSelectionOutput({data:input,request:async schema=>{calls.push(schema);return '{"selections":[]}';}});
    assert.equal(reply,'{"selections":[]}');assert.equal(calls.length,1);assert.deepEqual(input,before);
    const schema=calls[0];assert.equal(schema.strict,true);assert.equal(schema.value.additionalProperties,false);
    const selections=schema.value.properties.selections,row=selections.items;
    assert.equal(selections.maxItems,48);assert.equal(row.properties.contextIds.maxItems,32);assert.equal(row.properties.outcomeIds.maxItems,8);
    assert.deepEqual(row.properties.priority,{type:'integer',minimum:2,maximum:3});assert.equal(row.additionalProperties,false);
    assert.deepEqual(new Set(row.required),new Set(Object.keys(row.properties)));
    assert.equal(Object.hasOwn(row.properties,'reason'),false);assert.deepEqual(row.properties.focusMatches.items.enum,['meaning']);
});
for (const mode of ['ranked','generous']) test(`${mode} schema uses Google-compatible enums and accepts only numeric priorities 2/3`,()=>{
    const schema=selectionOutputSchema(data(mode));
    const checkEnums=value=>{
        if(!value||typeof value!=='object')return;
        if(Array.isArray(value.enum))assert(value.enum.every(item=>typeof item==='string'),'response_schema enum values must be strings');
        for(const child of Object.values(value))checkEnums(child);
    };
    checkEnums(schema.value);
    const priority=schema.value.properties.selections.items.properties.priority;
    const accepts=value=>Number.isInteger(value)&&value>=priority.minimum&&value<=priority.maximum;
    for(const value of [2,3])assert(accepts(value));
    for(const value of [1,4,2.5,'2','3',null,true])assert(!accepts(value));
    for(const value of [2,3]){
        const selected=selectedUnits(JSON.stringify({selections:[{id:'u158',priority:value,reason:'Recorded event',contextIds:[],outcomeIds:[]}]}),data(mode).memories);
        assert.equal(selected.length,1);assert.equal(selected[0].priority,value);
    }
});
test('planner, collection and probe requests have no selection schema',async()=>{
    for(const input of [{questions:['Where?']},{entries:[]},{memories:[]},{selectionFormat:'ranked'},{ok:true}]){
        assert.equal(selectionOutputSchema(input),undefined);
        let calls=0;await requestSelectionOutput({data:input,request:async schema=>{calls++;assert.equal(schema,undefined);return 'unchanged';}});assert.equal(calls,1);
    }
});
test('explicit schema incompatibility retries once, caches only that route, and records the loss of enforcement',async()=>{
    const unsupported=new Set(),calls=[],events=[];
    const options={data:data(),unsupported,route:'profile-a',log:async(stage,event)=>events.push({stage,...event}),request:async schema=>{
        calls.push(schema);if(schema)throw error('response_format json_schema is not supported');return 'legacy';
    }};
    assert.equal(await requestSelectionOutput(options),'legacy');assert.equal(calls.length,2);assert.equal(calls[1],undefined);
    await requestSelectionOutput(options);assert.equal(calls.length,3);assert.equal(calls[2],undefined);
    assert(events.some(e=>e.status==='unsupported'&&e.message.includes('보장되지')));
    let other;await requestSelectionOutput({...options,route:'profile-b',request:async schema=>{other=schema;return 'ok';}});assert.equal(other.strict,true);
});
for (const failure of [error('quota json_schema unsupported',429),error('response_format unauthorized',401),error('provider timeout',504),error('bad request',400),error('invalid json_schema definition',400),Object.assign(error('json_schema unsupported'),{code:'OUTPUT_TRUNCATED'}),Object.assign(error('json_schema unsupported'),{category:'timeout'})]) {
    test(`does not retry unrelated errors: ${failure.message} ${failure.status} ${failure.code||failure.category||''}`,async()=>{
        let calls=0;await assert.rejects(requestSelectionOutput({data:data(),request:async()=>{calls++;throw failure;}}),e=>e===failure);assert.equal(calls,1);
    });
}
test('abort and a failing fallback do not trigger more requests',async()=>{
    const stop=new AbortController();let calls=0;
    await assert.rejects(requestSelectionOutput({data:data(),signal:stop.signal,request:async()=>{calls++;stop.abort(Error('stopped'));throw error('maxItems not supported');}}),/stopped/);assert.equal(calls,1);
    calls=0;await assert.rejects(requestSelectionOutput({data:data(),request:async()=>{calls++;throw error('maxItems not supported');}}),/maxItems/);assert.equal(calls,2);
});
test('browser connection overrides a saved schema on the first request and preserves source/model/preset',async()=>{
    const calls=[],profile={id:'p',model:'chosen-model',preset:'chosen-preset'};
    const context={extensionSettings:{connectionManager:{selectedProfile:'p'}},ConnectionManagerRequestService:{
        getProfile:()=>profile,validateProfile:()=>({selected:'openai',source:'custom'}),sendRequest:async(...args)=>{calls.push(args);return {choices:[{message:{content:'{"selections":[]}'},finish_reason:'stop'}]};},
    }};
    assert.equal(await ask(context,'p','select',data(),undefined,6000),'{"selections":[]}');
    assert.equal(calls.length,1);assert.equal(calls[0][0],'p');assert.equal(calls[0][2],6000);assert.equal(calls[0][3].includePreset,true);
    assert.deepEqual(calls[0][4].stop,[]);assert.equal(calls[0][4].model,'chosen-model');assert.equal(calls[0][4].json_schema.value.properties.selections.items.properties.contextIds.maxItems,32);
    assert.deepEqual(profile,{id:'p',model:'chosen-model',preset:'chosen-preset'});
    await ask(context,'p','questions',{questions:[]},undefined,1200);assert.equal(calls[1][4].json_schema,null);assert.deepEqual(calls[1][4].stop,[]);
});
test('a provider ignoring the schema still cannot inject 33 references or silently truncate them',async()=>{
    const offered=Array.from({length:34},(_,i)=>({id:`u${i}`,entryId:'event',index:i,text:`Fact ${i}.`}));
    const response=JSON.stringify({selections:[{id:'u0',priority:2,reason:'event',contextIds:offered.slice(1).map(u=>u.id)}]});
    const returned=await requestSelectionOutput({data:data(),request:async()=>response});
    assert.equal(returned,response);assert.throws(()=>selectedUnits(returned,offered),/too-many-references/);
});
test('schema support status survives the ten-stage diagnostic ring in recall evidence',()=>{
    const audit=createRecallAudit();audit.capture('selection.output-schema',{batch:3,status:'requested',message:'Limits requested.'});
    audit.capture('selection.output-schema',{batch:3,status:'unsupported',message:'API unsupported; enforcement not guaranteed.'});
    assert.match(audit.text(),/unsupported/);assert.match(audit.details(),/unsupported/);assert.doesNotMatch(audit.details(),/Limits requested/);
});

for(const source of ['makersuite'])test(`browser ${source} recovers the reported nested schema rejection once without changing profile or evidence`,async()=>{
    const profile={id:'p',model:'gemini-test',preset:'saved-preset'},calls=[],events=[];
    const reply=JSON.stringify({selections:[{id:'u158',priority:3,reason:'Recorded event',contextIds:[],outcomeIds:[]}]});
    const context={extensionSettings:{connectionManager:{selectedProfile:'p'}},ConnectionManagerRequestService:{
        getProfile:()=>profile,validateProfile:()=>({selected:'openai',source}),
        sendRequest:async(...args)=>{
            calls.push(args);
            if(args[4].json_schema)throw wrapped(new Error(vertexEnumError));
            return {choices:[{message:{content:reply},finish_reason:'stop'}]};
        },
    }};
    const result=await ask(context,'p','select',data(),undefined,6000,async(stage,event)=>events.push({stage,...event}));
    assert.equal(result,reply);assert.equal(calls.length,2);
    assert.deepEqual(calls[0][4].json_schema.value.properties.selections.items.properties.priority,{type:'integer',minimum:2,maximum:3});
    assert.equal(Object.hasOwn(calls[1][4],'json_schema'),true);assert.equal(calls[1][4].json_schema,null);assert.deepEqual(calls[1][4].stop,[]);
    for(const call of calls){assert.equal(call[4].responseSchema,null);assert.equal(call[4].responseMimeType,null);}
    for(const call of calls){assert.equal(call[0],'p');assert.equal(call[2],6000);assert.equal(call[3].includePreset,true);assert.equal(call[4].model,profile.model);}
    assert.deepEqual(calls[1][1],calls[0][1]);assert.equal(calls[1][3].signal,calls[0][3].signal);
    assert.equal(selectedUnits(result,data().memories)[0].text,'A recorded event.');
    assert(events.some(e=>e.stage==='selection.output-schema'&&e.status==='unsupported'));
    const accounting=events.find(e=>e.stage==='selection.request-size')?.selectionInput;
    assert.equal(accounting.units,1);assert(accounting.total.estimatedTokens>0);
    await ask(context,'p','select',data(),undefined,6000);
    assert.equal(calls.length,3);assert.equal(calls[2][4].json_schema,null);
    assert.deepEqual(profile,{id:'p',model:'gemini-test',preset:'saved-preset'});
});
test('wrapped explicit unsupported output also reaches the existing fallback',async()=>{
    let calls=0;
    const result=await requestSelectionOutput({data:data(),request:async schema=>{
        calls++;if(schema)throw wrapped(wrapped(error('response_schema is not supported')));return 'ok';
    }});
    assert.equal(result,'ok');assert.equal(calls,2);
});
for(const cause of [
    error(vertexEnumError,401),error(vertexEnumError,403),error(vertexEnumError,429),error(vertexEnumError,503),
    Object.assign(new Error(vertexEnumError),{category:'timeout'}),
    Object.assign(new Error(vertexEnumError),{name:'AbortError'}),
    new Error("Invalid value at 'generation_config.temperature' (TYPE_STRING)"),
    new Error('invalid json_schema definition'),
])test(`nested non-schema/blocked failure is not retried: ${cause.status||cause.category||cause.name} ${cause.message}`,async()=>{
    const failure=wrapped(cause);let calls=0;
    await assert.rejects(requestSelectionOutput({data:data(),request:async()=>{calls++;throw failure;}}),e=>e===failure);
    assert.equal(calls,1);
});
test('a nested schema rejection still stops after one failed fallback',async()=>{
    const failure=wrapped(new Error(vertexEnumError));let calls=0;
    await assert.rejects(requestSelectionOutput({data:data(),request:async()=>{calls++;throw failure;}}),e=>e===failure);
    assert.equal(calls,2);
});
test('schema compatibility fallback still rejects 33 source references',async()=>{
    const offered=Array.from({length:34},(_,i)=>({id:`u${i}`,entryId:'event',index:i,text:`Fact ${i}.`}));
    const reply=JSON.stringify({selections:[{id:'u0',priority:2,reason:'event',contextIds:offered.slice(1).map(u=>u.id)}]});
    const result=await requestSelectionOutput({data:data(),request:async schema=>{
        if(schema)throw wrapped(new Error(vertexEnumError));return reply;
    }});
    assert.equal(result,reply);assert.throws(()=>selectedUnits(result,offered),/too-many-references/);
});
test('cyclic error causes terminate without a retry',async()=>{
    const failure=new Error('connection failed');failure.cause=failure;
    let calls=0;await assert.rejects(requestSelectionOutput({data:data(),request:async()=>{calls++;throw failure;}}),e=>e===failure);
    assert.equal(calls,1);
});

const genericGoogleError='Request contains an invalid argument.';
for(const mode of ['ranked','generous'])test(`Vertex ${mode} skips schema on the first browser request without changing prompts or profiles`,async()=>{
    const calls=[],events=[],profile={id:'vertex',model:'chosen-model',preset:'saved-preset'};
    let source='vertexai';
    const context={extensionSettings:{connectionManager:{selectedProfile:'vertex'}},ConnectionManagerRequestService:{
        getProfile:()=>profile,validateProfile:()=>({selected:'openai',source}),
        sendRequest:async(...args)=>{calls.push(args);return {choices:[{message:{content:'{"selections":[]}'},finish_reason:'stop'}]};},
    }};
    const input=data(mode),before=structuredClone(input);
    await ask(context,'vertex','Keep selection instructions.',input,undefined,6000,async(_,event)=>events.push(event));
    assert.equal(calls.length,1);
    const [id,messages,tokens,options,overrides]=calls[0];
    assert.equal(id,'vertex');assert.equal(tokens,6000);assert.equal(options.includePreset,true);
    assert.equal(overrides.model,profile.model);
    for(const field of ['json_schema','responseSchema','responseMimeType'])assert.equal(overrides[field],null);
    assert.deepEqual(messages,[{role:'system',content:'Keep selection instructions.'},{role:'user',content:JSON.stringify(compactSelectionData(input))}]);
    assert.deepEqual(input,before);assert.deepEqual(profile,{id:'vertex',model:'chosen-model',preset:'saved-preset'});
    assert(events.some(e=>e.status==='disabled-vertex'));assert(!events.some(e=>e.status==='probe'));
    // Provider changes do not inherit a Vertex-only schema bypass.
    for(const other of ['makersuite','deepseek','custom']){
        source=other;await ask(context,'vertex','Keep selection instructions.',input,undefined,6000);
        assert(calls.at(-1)[4].json_schema);
    }
});
for(const failure of [new Error(genericGoogleError),error('response_schema unsupported'),error('server unavailable',503)])test(`Vertex never adds schema retry for ${failure.message}`,async()=>{
    let calls=0;const unsupported=new Set();
    await assert.rejects(requestSelectionOutput({data:data(),source:'vertexai',unsupported,request:async schema=>{
        calls++;assert.equal(schema,undefined);throw failure;
    }}),e=>e===failure);
    assert.equal(calls,1);assert.equal(unsupported.size,0);
});
test('Vertex without schema still validates linked references against their limits',async()=>{
    const offered=Array.from({length:34},(_,i)=>({id:`u${i}`,entryId:'event',index:i,text:`Fact ${i}.`}));
    const reply=JSON.stringify({selections:[{id:'u0',priority:2,reason:'event',contextIds:offered.slice(1).map(u=>u.id)}]});
    const result=await requestSelectionOutput({data:data(),source:'vertexai',request:async()=>reply});
    assert.throws(()=>selectedUnits(result,offered),/too-many-references/);
});
const serverGoogleError=()=>Object.assign(Error(`수집·검색 AI 오류 (500): ${genericGoogleError}`),{
    status:500,category:'http',details:{error:{code:400,status:'INVALID_ARGUMENT',message:genericGoogleError}},
});
for(const source of ['makersuite'])test(`${source} recognizes Google's 400 inside ST's 500 without mutating the error`,async()=>{
    const failure=serverGoogleError(),before=JSON.stringify(failure),unsupported=new Set();let calls=0;
    const options={data:data(),source,unsupported,route:'server',request:async schema=>{
        calls++;if(schema)throw wrapped(failure);return 'ok';
    }};
    assert.equal(await requestSelectionOutput(options),'ok');assert.equal(calls,2);
    assert.equal(JSON.stringify(failure),before);assert.equal(failure.status,500);
    await requestSelectionOutput(options);assert.equal(calls,3);
});
for(const [name,modify,source='makersuite'] of [
    ['other provider',()=>{},'custom'],
    ['no provider payload',e=>{delete e.details;}],
    ['no provider status',e=>{delete e.details.error.status;}],
    ['provider authentication',e=>{e.details.error.code=401;e.details.error.status='UNAUTHENTICATED';}],
    ['provider rate limit',e=>{e.details.error.code=429;e.details.error.status='RESOURCE_EXHAUSTED';}],
    ['provider outage',e=>{e.details.error.code=503;e.details.error.status='UNAVAILABLE';}],
    ['unrelated provider argument',e=>{e.details.error.message='Invalid temperature';}],
    ['outer outage',e=>{e.status=503;}],
    ['outer authentication',e=>{e.status=401;}],
    ['outer canceled',e=>{e.category='canceled';}],
    ['outer timeout',e=>{e.category='timeout';}],
    ['inner canceled',e=>{e.details.error.category='canceled';}],
    ['inner timeout',e=>{e.details.error.name='TimeoutError';}],
])test(`server envelope does not bypass guard: ${name}`,async()=>{
    const failure=serverGoogleError();modify(failure);let calls=0;
    await assert.rejects(requestSelectionOutput({data:data(),source,request:async()=>{calls++;throw failure;}}),e=>e===failure);
    assert.equal(calls,1);
});
test('a failed server envelope comparison stops after two calls and never caches the route',async()=>{
    const failure=serverGoogleError(),unsupported=new Set();let calls=0;
    const options={data:data(),source:'makersuite',unsupported,route:'server',request:async()=>{calls++;throw failure;}};
    await assert.rejects(requestSelectionOutput(options),e=>e===failure);
    assert.equal(calls,2);assert.equal(unsupported.size,0);
});
for(const source of ['makersuite'])test(`browser ${source} compares the reported generic error once and caches only success`,async()=>{
    const calls=[],events=[],profile={id:'p',model:'gemini-3.8-flash',preset:'saved-preset'};
    const context={extensionSettings:{connectionManager:{selectedProfile:'p'}},ConnectionManagerRequestService:{
        getProfile:()=>profile,validateProfile:()=>({selected:'openai',source}),sendRequest:async(...args)=>{
            calls.push(args);if(args[4].json_schema)throw wrapped(new Error(genericGoogleError));
            return {choices:[{message:{content:'{"selections":[]}'},finish_reason:'stop'}]};
        },
    }};
    assert.equal(await ask(context,'p','select',data('generous'),undefined,6000,async(stage,event)=>events.push({stage,...event})),'{"selections":[]}');
    assert.equal(calls.length,2);
    assert(calls[0][4].json_schema);assert.equal(calls[1][4].json_schema,null);assert.deepEqual(calls[1][4].stop,[]);
    assert.deepEqual(calls[1].slice(0,4),calls[0].slice(0,4));
    assert.deepEqual(calls[1][4],{...calls[0][4],json_schema:null});
    assert.equal(calls[1][4].responseSchema,null);assert.equal(calls[1][4].responseMimeType,null);
    assert.equal(calls[1][4].model,profile.model);assert.equal(calls[1][2],6000);
    assert(events.some(e=>e.status==='probe'&&e.message.includes('원인은 아직 확정되지')));
    assert(events.some(e=>e.status==='unsupported'));
    await ask(context,'p','select',data('generous'),undefined,6000);
    assert.equal(calls.length,3);assert.equal(calls[2][4].json_schema,null);
});
for(const source of [undefined,'custom','openai'])test(`generic invalid argument does not retry outside Google: ${source}`,async()=>{
    const failure=wrapped(error(genericGoogleError));let calls=0;
    await assert.rejects(requestSelectionOutput({data:data(),source,request:async()=>{calls++;throw failure;}}),e=>e===failure);
    assert.equal(calls,1);
});
test('Google generic invalid argument does not retry non-selection requests',async()=>{
    const failure=wrapped(error(genericGoogleError));let calls=0;
    await assert.rejects(requestSelectionOutput({data:{questions:[]},source:'makersuite',request:async()=>{calls++;throw failure;}}),e=>e===failure);
    assert.equal(calls,1);
});
for(const detail of [
    ...[401,403,404,422,429,500,503].map(status=>({status})),
    ...['canceled','timeout','network','rate-limit','authentication'].map(category=>({category})),
    {name:'AbortError'},{name:'TimeoutError'},{code:'OUTPUT_TRUNCATED'},
])test(`Google generic error respects failure guard ${JSON.stringify(detail)}`,async()=>{
    const failure=wrapped(Object.assign(Error(genericGoogleError),detail));let calls=0;
    await assert.rejects(requestSelectionOutput({data:data(),source:'makersuite',request:async()=>{calls++;throw failure;}}),e=>e===failure);
    assert.equal(calls,1);
});
test('failed Google comparison returns its error and leaves the route uncached for the next attempt',async()=>{
    const unsupported=new Set(),calls=[],events=[],fallbackError=wrapped(error('Different invalid argument'));
    const options={data:data(),source:'makersuite',route:'p',unsupported,log:async(_,event)=>events.push(event),request:async schema=>{
        calls.push(schema);throw schema?wrapped(error(genericGoogleError)):fallbackError;
    }};
    for(let attempt=0;attempt<2;attempt++){
        await assert.rejects(requestSelectionOutput(options),e=>e===fallbackError);
        assert.equal(calls.length,2*(attempt+1));assert(calls[2*attempt]);assert.equal(calls[2*attempt+1],undefined);
        assert.equal(unsupported.size,0);
    }
    assert.equal(events.filter(e=>e.status==='probe-failed').length,2);
    assert(!events.some(e=>e.status==='unsupported'));
});
test('Google comparison respects cancellation before a second request',async()=>{
    const stop=new AbortController(),unsupported=new Set();let calls=0;
    await assert.rejects(requestSelectionOutput({data:data(),source:'makersuite',signal:stop.signal,unsupported,
        log:async(_,event)=>{if(event.status==='probe')stop.abort(Error('stopped'));},
        request:async()=>{calls++;throw wrapped(error(genericGoogleError));},
    }),/stopped/);
    assert.equal(calls,1);assert.equal(unsupported.size,0);
});
test('Google comparison preserves validation of reference counts and original source IDs',async()=>{
    const offered=Array.from({length:34},(_,i)=>({id:`u${i}`,entryId:'event',index:i,text:`Fact ${i}.`}));
    const reply=JSON.stringify({selections:[{id:'u0',priority:2,reason:'event',contextIds:offered.slice(1).map(u=>u.id)}]});
    const result=await requestSelectionOutput({data:data(),source:'makersuite',request:async schema=>{
        if(schema)throw wrapped(error(genericGoogleError));return reply;
    }});
    assert.equal(result,reply);assert.throws(()=>selectedUnits(result,offered),/too-many-references/);
    assert.deepEqual(selectedUnits('{"selections":[{"id":"invented","priority":3,"reason":"event"}]}',offered),[]);
});
