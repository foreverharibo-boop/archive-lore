// Archive Lore — AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareReview,reviewSourceTokens} from './lore-review-budget.js';

// Separate chunks in one long entry; no accidental neighboring-window overlap.
const chunk=(id,index,rank,chars=1000,ranks=[rank])=>({id,index:index*4,title:'Shared title',score:1-rank/100,
    questionRanks:ranks,units:[{index:index*10,text:`${id} ${index}: `+'x'.repeat(chars)}]});
const identity=u=>JSON.stringify([u.entryId,u.index]);

test('24 candidates under 5000 tokens offer distinct memories before more chunks of the dominant entry',()=>{
    const rows=[...Array.from({length:20},(_,i)=>chunk('photos',i,i+1)),
        ...['christmas','family','care','reunion'].map((id,i)=>chunk(id,0,21+i))];
    const before=structuredClone(rows),plan=prepareReview(rows,rows,5000);
    assert.deepEqual(plan.reviewOrder.slice(0,5).map(r=>r.entryId),['photos','christmas','family','care','reunion']);
    for(const id of ['photos','christmas','family','care','reunion'])assert(plan.offered.some(u=>u.entryId===id));
    assert(plan.offered.filter(u=>u.entryId==='photos').length>1,'remaining space still admits repeated-entry chunks');
    assert(plan.skippedCandidates>0);assert.equal(plan.reviewedCandidates+plan.skippedCandidates,24);
    assert.equal(plan.reviewOrder.length,24);assert.equal(plan.reviewSourceTokens,reviewSourceTokens(plan.batches));
    assert(plan.reviewSourceTokens<=5000);assert.equal(new Set(plan.offered.map(identity)).size,plan.offered.length);
    for(const unit of plan.offered)assert.equal(unit.text,rows.find(c=>c.id===unit.entryId&&c.units[0].index===unit.index).units[0].text);
    assert.deepEqual(rows,before);
});

test('each question keeps its initial reservation even when different answers share an entry',()=>{
    const rows=[chunk('shared',0,1,900,[1,4,4]),chunk('shared',1,2,900,[4,1,4]),
        chunk('shared',2,3,900,[4,4,1]),chunk('other',0,4,900,[2,2,2])];
    const plan=prepareReview(rows,rows,2000);
    assert.deepEqual(plan.reviewOrder.slice(0,3).map(r=>r.question),[1,2,3]);
    assert.deepEqual(plan.reviewOrder.slice(0,3).map(r=>r.entryId),['shared','shared','shared']);
    assert(plan.offered.some(u=>u.entryId==='other'));assert(plan.reviewSourceTokens<=2000);
});

test('an oversized first chunk does not block a smaller window from the same unrepresented entry',()=>{
    const rows=[chunk('first',0,1,1000),chunk('second',0,2,6000),chunk('second',1,3,600)];
    const plan=prepareReview(rows,rows,1000);
    assert(plan.offered.some(u=>u.entryId==='second'&&u.index===10));
    assert(!plan.offered.some(u=>u.entryId==='second'&&u.index===0));
    assert.equal(plan.reviewOrder.filter(r=>r.entryId==='second'&&r.index===0).length,1);
    assert.equal(plan.skippedCandidates,1);assert.equal(plan.reviewOrder.length,3);
});

test('entry identity uses book and entry IDs, not shared titles or dates',()=>{
    const a=JSON.stringify(['book-a','1']),b=JSON.stringify(['book-b','1']);
    const rows=[chunk(a,0,1,1800),chunk(a,1,2,1800),chunk(b,0,3,1800)];
    const plan=prepareReview(rows,rows,1500);
    assert.deepEqual(plan.reviewOrder.slice(0,2).map(r=>r.entryId),[a,b]);
    assert(plan.offered.some(u=>u.entryId===b));assert.equal(plan.skippedCandidates,1);
});

test('ample budgets and single-entry books keep all candidates without duplicate review records',()=>{
    for(const ids of [['only','only','only'],['a','a','b','b']]){
        const rows=ids.map((id,i)=>chunk(id,i,i+1));
        const plan=prepareReview([...rows,rows[0]],rows,64000);
        assert.equal(plan.reviewedCandidates,rows.length);assert.equal(plan.skippedCandidates,0);
        assert.equal(plan.reviewOrder.length,rows.length);assert.equal(plan.offered.length,rows.length);
    }
});

test('distinct-entry admission never separates a setup from its linked later outcome to fit',()=>{
    const first=chunk('first',0,1,1000);
    const setup={...chunk('loan',0,2),units:[{index:0,text:'Morgan borrowed a telescope.'}]};
    const outcome={...chunk('loan',1,3),units:[{index:10,text:'Morgan returned the telescope. '+'Receipt details. '.repeat(300)}]};
    const other=chunk('other',0,4,1000);
    const plan=prepareReview([first,setup,other],[first,setup,outcome,other],1000,['What telescope did Morgan borrow?']);
    assert(!plan.offered.some(u=>u.entryId==='loan'));
    assert(plan.offered.some(u=>u.entryId==='other'));assert.equal(plan.skippedCandidates,1);
});

test('dialogue mode without per-question ranks retains its existing score order',()=>{
    const rows=[chunk('a',0,1,1800),chunk('a',1,2,1800),chunk('b',0,3,1800)]
        .map(({questionRanks,...row})=>row);
    const plan=prepareReview(rows,rows,1500);
    assert.deepEqual(plan.reviewOrder.map(r=>r.entryId),['a','a','b']);
    assert.equal(plan.reviewOrderPolicy,'fused-score-first-v1');assert(!plan.offered.some(u=>u.entryId==='b'));
});

test('compact first pass offers all 24 multi-sentence candidates before full window expansion',()=>{
    const rows=Array.from({length:24},(_,i)=>({...chunk('entry-'+i,0,i+1,0,[i+1]),
        units:Array.from({length:18},(_,j)=>({index:j,text:`Person ${i} described detail ${j}. `+'Additional original context. '.repeat(4)}))}));
    const before=structuredClone(rows),plan=prepareReview(rows,rows,5000,['What happened?']);
    assert.equal(plan.reviewedCandidates,24);assert.equal(plan.skippedCandidates,0);
    assert(plan.reviewOrder.every(row=>row.compact));
    assert(plan.reviewSourceTokens<=5000);assert.equal(plan.reviewSourceTokens,reviewSourceTokens(plan.batches));
    for(const row of rows)assert(plan.offered.some(u=>u.entryId===row.id));
    for(const u of plan.offered)assert.equal(u.text,rows.find(c=>c.id===u.entryId).units[u.index].text);
    assert.deepEqual(rows,before);
});

test('chronological queries give an adjacent event opening a chance after every candidate preview',()=>{
    const filler=Array.from({length:23},(_,i)=>({...chunk('other-'+i,0,i+1,0,[i+1]),
        units:Array.from({length:18},(_,j)=>({index:j,text:`Person ${i} describes item ${j}. `+'They talked quietly. '.repeat(5)}))}));
    const origin={id:'early',index:0,title:'2021-05-03',units:[
        {index:0,text:'### 2021-05-03'},
        {index:1,text:'A false rumor about Morgan appeared in the newspaper.'},
        {index:2,text:'Lee felt betrayed and refused to answer the calls.'},
        {index:3,text:'Morgan arrived to explain what had actually happened.'},
        ...Array.from({length:15},(_,i)=>({index:4+i,text:'They discussed the evidence carefully. '.repeat(12)}))]};
    const aftermath={...chunk('early',0,24,0,[24]),index:1,title:origin.title,
        units:[{index:19,text:'The tension faded after they made peace.'},
            ...Array.from({length:15},(_,i)=>({index:20+i,text:'They prepared dinner together. '.repeat(12)}))]};
    const plan=prepareReview([...filler,aftermath],[...filler,origin,aftermath],5000,['When did they have their first argument?']);
    assert.equal(plan.reviewedCandidates,24);assert(plan.reviewSourceTokens<=5000);
    for(const text of [origin.units[1].text,origin.units[2].text,aftermath.units[0].text])assert(plan.offered.some(u=>u.text===text));
    assert(!plan.offered.some(u=>u.entryId==='early'&&u.index===18),'does not include an entire long neighboring chunk');
});

test('compact review keeps every linked outcome even when another setup enters as adjacent context',()=>{
    const setup={...chunk('loan',0,1,0,[1]),units:[{index:0,text:'Morgan borrowed a telescope.'},{index:1,text:'Lee borrowed a microscope.'}]};
    const outcome={id:'loan',index:3,title:'loan',units:[{index:10,text:'Morgan returned the telescope.'},
        {index:11,text:'Lee returned the microscope. '+'Receipt details. '.repeat(350)}]};
    const p=prepareReview([setup],[setup,outcome],1000,["What happened to Morgan's telescope and Lee's microscope?"]);
    assert.equal(p.reviewedCandidates,0);assert.equal(p.offered.length,0);
});
