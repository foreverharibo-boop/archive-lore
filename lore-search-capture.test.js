// Archive Lore — AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSearchCapture,searchReport} from './lore-search-capture.js';
import {createDiagnostics} from './lore-diagnostics.js';
import {rankFocusedChunks,chooseCandidates} from './lore-retrieval.js';

test('capture is opt-in, chat-scoped, one-shot, independent of ring and excludes credentials',async()=>{
    const diagnostics=createDiagnostics({detailed:()=>false,secrets:()=>['private-provider-key']});
    let builds=0;const report=()=>{builds++;return {text:'private-provider-key',vector:[1,2]};};
    const a=diagnostics.begin({chatKey:'a'}),b=diagnostics.begin({chatKey:'b'});
    a.captureSearch(report);assert.equal(builds,0);
    diagnostics.armSearch('a');b.captureSearch(report);assert.equal(builds,0);
    a.captureSearch(report);a.captureSearch(report);assert.equal(builds,1);
    const saved=JSON.parse(diagnostics.exportSearch('a'));
    assert.equal(saved.text,'[REDACTED]');assert.deepEqual(saved.vector,[1,2]);
    assert.throws(()=>diagnostics.exportSearch('b'));
    for(let i=0;i<20;i++)await a.event('extra',{i});
    assert.equal(JSON.parse(diagnostics.exportSearch('a')).format,'archive-lore-search-v1');
    diagnostics.armSearch('a');assert.throws(()=>diagnostics.exportSearch('a'),/검색을 한 번/);
    diagnostics.clear();assert.throws(()=>diagnostics.exportSearch('a'),/진단이 없어/);
});

test('capture failures cannot fail recall; oversized reports are rejected without truncation',()=>{
    const capture=createSearchCapture({maxBytes:10});capture.arm('a');
    assert.doesNotThrow(()=>capture.capture('a',()=>({text:'long report'})));
    assert.throws(()=>capture.export('a'),/초과/);
    capture.arm('a');assert.doesNotThrow(()=>capture.capture('a',()=>{throw Error('cannot capture');}));
    assert.throws(()=>capture.export('a'),/cannot capture/);
});

test('export contains every ranked and unranked vector and reproduces candidate selection',()=>{
    const chunks=[{id:'may',index:0,title:'May',text:'They argued.',vector:[1,0]},
        {id:'sept',index:0,text:'They married.',vector:[0,1]},
        {id:'unranked',index:0,text:'Other',vector:[-1,-1]}];
    const lanes={questions:[[1,0]],focus:[[0,1]],context:[[1,0]]},groups={questions:[[[1,0]]]},questions=['first argument'];
    const ranked=rankFocusedChunks(chunks,lanes,questions,{questionGroups:groups.questions});
    const candidates=chooseCandidates(ranked,1,'questions');
    const config={mode:'questions',candidateCount:1,embeddingProvider:'gemini',embeddingModel:'example',embeddingKey:'SECRET'};
    const data=searchReport({config,policy:'question-first-balanced-v1',questions,queryTexts:{questions:[['first argument']]},lanes,groups,chunks,
        missing:[{entryId:'missing',chunk:0,text:'missing text',cacheKey:'SECRET'}],ranked,candidates});
    const restored=JSON.parse(JSON.stringify(data));
    assert.equal(restored.chunks.length,3);assert.equal(restored.missing.length,1);
    assert.equal(restored.chunks.find(c=>c.id==='unranked').rank,null);
    assert(!JSON.stringify(restored).includes('SECRET'));
    const reranked=rankFocusedChunks(restored.chunks,restored.queryVectors,restored.questions,{questionGroups:restored.questionGroups});
    assert.deepEqual(chooseCandidates(reranked,1,'questions').map(c=>({id:c.id,index:c.index})),restored.candidates);
    assert.deepEqual(reranked.map(c=>c.score),ranked.map(c=>c.score));
});
