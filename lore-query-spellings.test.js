// Archive Lore — AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {questionSpellings} from './lore-query-spellings.js';
import {queryVectors} from './lore-query-vectors.js';
import {rankFocusedChunks,chooseCandidates,questionCandidateLists} from './lore-retrieval.js';
import {searchReport} from './lore-search-capture.js';
import {createDiagnostics} from './lore-diagnostics.js';

const sources=[{id:'old',text:'Min-a visited the observatory.'},{id:'new',text:'Mina returned home.'}];
test('only attested hyphen-equivalent spellings are searched in either direction; source stays untouched',()=>{
    const before=structuredClone(sources);
    assert.deepEqual(questionSpellings(['Where did Mina go?','Where did Min-a go?'],sources),[
        ['Where did Mina go?','Where did Min-a go?'],['Where did Min-a go?','Where did Mina go?']]);
    assert.deepEqual(questionSpellings(['Where did Mina go?'],sources.slice(0,1)),[['Where did Mina go?']]);
    assert.deepEqual(questionSpellings(['Where did Minaa go?'],sources),[['Where did Minaa go?']]);
    assert.deepEqual(questionSpellings(['Where did M go?'],sources),[['Where did M go?']]);
    assert.deepEqual(questionSpellings(['Where did Mina go?'],[{id:'x',text:'Mina MINA mina.'}]),[['Where did Mina go?']]);
    assert.deepEqual(sources,before);
});

test('variants use distinct-entry frequency and never create a Cartesian product',()=>{
    const chunks=[...sources,{id:'other',text:'Mi-na and Jo-an arrived.'},{id:'third',text:'Mi-na and Joan left.'},
        ...Array.from({length:30},(_,i)=>({id:'old',text:'Min-a visited '+i}))];
    const variants=questionSpellings(['Mina met Joan. Mina was happy.'],chunks)[0];
    assert.deepEqual(variants,['Mina met Joan. Mina was happy.','Mi-na met Jo-an. Mi-na was happy.']);
    assert.equal(questionSpellings(['Dora met Mina.'],chunks)[0][1],'Dora met Mi-na.');
});

test('alternate queries share the original question and deduplicate embedding calls across lanes',async()=>{
    const questions=['Where did Mina go?','Where did Min-a go?'],spelling=questionSpellings(questions,sources),calls=[];
    const result=await queryVectors({questions,focus:[questions[0]],context:[]},async text=>{calls.push(text);return text.includes('Min-a')?[0,1]:[1,0];},2,undefined,{questionVariants:spelling});
    assert.equal(calls.length,2);assert.equal(new Set(calls).size,2);
    assert.equal(result.groups.questions.length,2);assert.equal(result.variantGroups.length,2);
    assert.deepEqual(result.variantGroups[0],[[[1,0]],[[0,1]]]);
    assert.deepEqual(result.groups.questions[0],[[1,0],[0,1]]);
    const baseline=await queryVectors({questions:['Unrelated query']},async()=>[1,0],1);
    assert.deepEqual(baseline.variantGroups,[[[[1,0]]]]);
});

test('spellings get opportunities inside one question without increasing question count or candidate cap',()=>{
    const chunks=[{id:'original',index:0,text:'Mina',vector:[1,0,0]},
        {id:'alternate',index:0,text:'Min-a',vector:[0,1,0]},
        {id:'wedding',index:0,text:'Wedding',vector:[0,0,1]}];
    const variants=[[[[1,0,0]],[[0,1,0]]],[[[0,0,1]]]],groups=variants.map(v=>v.flat());
    const lanes={questions:groups.flat()},questions=['Where did Mina go?','When was the wedding?'];
    const ranked=rankFocusedChunks(chunks,lanes,questions,{questionGroups:groups,questionVariants:variants});
    assert.equal(questionCandidateLists(ranked).length,2);
    assert.deepEqual(chooseCandidates(ranked,3,'questions').map(c=>c.id),['original','wedding','alternate']);
    assert.equal(chooseCandidates(ranked,2,'questions').length,2);
    const first=ranked.find(c=>c.id==='alternate');assert.equal(first.questionRanks[0],2);assert.equal(first.questionVariantRanks[0][1],1);
    const data=JSON.parse(JSON.stringify(searchReport({config:{mode:'questions',candidateCount:3},questions,lanes,groups:{questions:groups},
        variantGroups:variants,chunks,missing:[],ranked,candidates:chooseCandidates(ranked,3,'questions')})));
    const replay=rankFocusedChunks(data.chunks,data.queryVectors,data.questions,{questionGroups:data.questionGroups,questionVariants:data.questionVariantGroups});
    assert.deepEqual(chooseCandidates(replay,3,'questions').map(c=>({id:c.id,index:c.index})),data.candidates);
});

test('single-spelling ranking remains identical and diagnostics show supplemental queries',async()=>{
    const chunks=[{id:'a',index:0,text:'Mina',vector:[1,0]},{id:'b',index:0,text:'Wedding',vector:[0,1]}];
    const options={questionGroups:[[[1,0]],[[0,1]]]},lanes={questions:[[1,0],[0,1]]};
    assert.deepEqual(rankFocusedChunks(chunks,lanes,[],options),rankFocusedChunks(chunks,lanes,[],{...options,questionVariants:[[[[1,0]]],[[[0,1]]]]}));
    const d=createDiagnostics();const trace=d.begin({chatKey:'chat'});
    await trace.event('search.queries',{queries:['Where did Mina go?'],spellingQueries:[['Where did Mina go?','Where did Min-a go?']]});
    assert.match(await d.preview(),/1번 보조: Where did Min-a go\?/);
});

test('earliest-event supplement only admits dated variant-top hits and preserves the 24-candidate cap',()=>{
    const modern=Array.from({length:35},(_,i)=>({id:'modern-'+i,index:0,title:'2025-06-01',score:1-i/100,
        questionRanks:[i+1,35-i],questionVariantRanks:[[i+1,i+1],[35-i]],earliestQuestions:[true,false]}));
    const early={id:'early',index:0,title:'2020-05-03',score:.01,questionRanks:[60,100],
        questionVariantRanks:[[100,12],[100]],earliestQuestions:[true,false]};
    const unrelated={...early,id:'unrelated',title:'1900-01-01',questionVariantRanks:[[100,40],[100]]};
    const rows=[...modern,early,unrelated],before=structuredClone(rows);
    const result=chooseCandidates(rows,24,'questions');
    assert.equal(result.length,24);assert(result.some(c=>c.id==='early'));assert(!result.some(c=>c.id==='unrelated'));
    const noChronology=rows.map(row=>({...row,earliestQuestions:[false,false]}));
    assert(!chooseCandidates(noChronology,24,'questions').some(c=>c.id==='early'));
    assert.deepEqual(rows,before);
});
