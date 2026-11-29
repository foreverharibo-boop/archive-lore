// Archive Lore — AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import { connectedReviewPacket } from './lore-review-windows.js';
import { prepareReview, reviewSourceTokens, BOUNDED_REVIEW_PROMPT } from './lore-review-budget.js';
import { estimateTokens, reviewUnits } from './lore-core.js';

const chunk=(id,index,texts,start=0)=>({id,index,title:'2021-05-03',score:.5,
    units:texts.map((text,i)=>({index:start+i,text}))});

test('continuous packets preserve complete originals and stop at missing indices, sections and entry boundaries',()=>{
    const units=[
        {entryId:'a',index:0,text:'### 2021-05-03'},
        {entryId:'a',index:1,text:'그는 오해를 설명했다.'},
        {entryId:'a',index:2,text:'그녀는 증거를 확인한 뒤 사과했다.'},
        {entryId:'a',index:3,text:'### 2021-05-04'},
        {entryId:'a',index:4,text:'Another scene.'},
        {entryId:'a',index:6,text:'Missing original sentence before this one.'},
        {entryId:'b',index:7,text:'Other source.'},
    ];
    const before=structuredClone(units);
    assert.deepEqual(connectedReviewPacket(units),units.slice(0,3));
    assert.deepEqual(connectedReviewPacket(units,3),units.slice(3,5));
    assert.deepEqual(connectedReviewPacket(units,5),units.slice(5,6));
    assert.deepEqual(connectedReviewPacket(units,1,estimateTokens(units[1].text)),units.slice(1,2));
    assert.deepEqual(connectedReviewPacket(units,1,1),[],'never truncate an oversized sentence');
    assert.deepEqual(units,before);
});

test('connected context has a unit ceiling even for extremely short originals',()=>{
    const units=Array.from({length:1000},(_,index)=>({entryId:'a',index,text:'Yes.'}));
    assert.equal(connectedReviewPacket(units).length,32);
});

for(const hitIndex of [1,2])test(`a retrieved aftermath in chunk ${hitIndex} offers the bounded earlier cause through reconciliation`,()=>{
    const cause=[
        '### 2021-05-03',
        'A week into their relationship, a false report appeared in the newspaper.',
        'Lee felt betrayed and refused to answer the phone.',
        'Morgan went to the apartment to explain.',
        'The door code had been changed.',
        'Lee eventually let Morgan enter.',
        'Morgan denied the report and offered evidence.',
        'They examined the photographs together.',
        'Lee asked about an unfamiliar message.',
        'Morgan explained the message came from a work meeting.',
        'Lee listened to the explanation.',
        'Morgan admitted being afraid of losing the relationship.',
        'Lee checked the dates on the photographs.',
        'The dates confirmed the explanation.',
        'Lee said that the explanation was believable.',
        'They agreed to trust each other and discuss concerns directly.',
        'They embraced and made peace.',
    ];
    const source=[chunk('early',0,cause),chunk('early',1,
        Array.from({length:18},()=> 'They quietly prepared dinner together.'),17),
    chunk('early',2,Array.from({length:18},()=> 'They shared affectionate conversation.'),35)];
    const others=Array.from({length:23},(_,i)=>({...chunk('other-'+i,0,
        Array.from({length:18},(_,j)=>`Original account ${i} detail ${j}. `+'They talked quietly. '.repeat(5))),
        title:'2022-06-10',score:1-i/100,questionRanks:[i+1]}));
    const hit={...source[hitIndex],questionRanks:[24],score:.1};
    const all=[...others,...source],before=structuredClone(all);
    const plan=prepareReview([...others,hit],all,5000,['When was their first argument and how was it resolved?']);
    assert.equal(plan.reviewedCandidates,24);assert.equal(plan.skippedCandidates,0);
    assert.equal(plan.batches.length,1,'connected context must not create another selector call');
    assert(plan.reviewSourceTokens<=5000);assert.equal(plan.reviewSourceTokens,reviewSourceTokens(plan.batches));
    for(let i=0;i<cause.length;i++)assert(plan.offered.some(u=>u.entryId==='early'&&u.index===i&&u.text===cause[i]));
    const originals=new Map(reviewUnits(all).map(u=>[JSON.stringify([u.entryId,u.index]),u.text]));
    for(const unit of plan.offered)assert.equal(unit.text,originals.get(JSON.stringify([unit.entryId,unit.index])));
    assert.deepEqual(all,before);
});

test('ordinary semantic hits receive connected local context without requiring chronology or matching words',()=>{
    const rows=Array.from({length:24},(_,i)=>({...chunk('visit-'+i,0,
        Array.from({length:16},(_,j)=>`기록 ${i}의 원문 ${j}입니다. 함께 이야기를 나누었습니다.`)),questionRanks:[i+1]}));
    const plan=prepareReview(rows,rows,5000,['What happened during the visit?']);
    assert.equal(plan.reviewedCandidates,24);assert.equal(plan.batches.length,1);
    const first=plan.offered.filter(u=>u.entryId==='visit-0').sort((a,b)=>a.index-b.index);
    assert(first.length>5,'remaining space develops the original local narrative');
    for(let i=1;i<first.length;i++)assert.equal(first[i].index,first[i-1].index+1);
    assert(plan.reviewSourceTokens<=5000);
});

test('partial archives cannot manufacture an entry opening',()=>{
    const rows=[{...chunk('partial',7,['An original fragment.','Another original fragment.'],80),questionRanks:[1]}];
    const plan=prepareReview(rows,rows,5000,['What was the first event?']);
    assert.deepEqual(plan.offered.map(u=>u.index),[80,81]);
});

test('bounded selector instructions require chronology evidence rather than keyword or rank assumptions',()=>{
    assert.match(BOUNDED_REVIEW_PROMPT,/compare the actual events AND their recorded dates/);
    assert.match(BOUNDED_REVIEW_PROMPT,/high search rank does not establish event order/);
    assert.match(BOUNDED_REVIEW_PROMPT,/partial evidence/);
    assert.match(BOUNDED_REVIEW_PROMPT,/does not prove no earlier event exists/);
});
