// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {clipCollectionDates,fitCollectionChunk,runCollectionChunks,isSplitCollectionChunk} from './lore-collection-chunks.js';

const messages = Array.from({length:7},(_,id)=>({id}));
test('packs the largest measured prefix including overhead and safety margin',async()=>{
    const calls=[];
    const result=await fitCollectionChunk({messages,end:6,threshold:100000,assertCurrent(){},
        prepare:async end=>{calls.push(end);return {tokenEstimate:{total:(end+1)*20000+15000},promptString:`through ${end}`};}});
    assert.equal(result.end,3);assert.equal(result.tokenEstimate.total,95000);
    assert.equal(result.promptString,'through 3');assert.equal(calls.length,new Set(calls).size);
});
test('small inputs stay one request; sparse visible IDs and trailing hidden messages retain actual ranges',async()=>{
    const visible=[{id:3},{id:6},{id:9}];
    for(const threshold of [100000,60]){
        const result=await fitCollectionChunk({messages:visible,end:11,threshold,assertCurrent(){},prepare:async end=>({tokenEstimate:{total:end*10}})});
        assert.equal(result.end,threshold===60?3:11);
    }
    assert.deepEqual(clipCollectionDates([{start:0,end:4,date:'2028-11-12'},{start:5,end:10,date:null}],3,7),
        [{start:3,end:4,date:'2028-11-12'},{start:5,end:7,date:null}]);
});
test('one oversized message fails without truncation, generation or an infinite loop',async()=>{
    await assert.rejects(fitCollectionChunk({messages,end:6,threshold:100000,assertCurrent(){},prepare:async()=>({tokenEstimate:{total:110000}})}),
        e=>e.name==='CollectionChunkSizeError' && /메시지 #0/.test(e.message));
});
test('cancellation and invalid estimates stop the planner',async()=>{
    let cancelled=false;
    await assert.rejects(fitCollectionChunk({messages,end:6,threshold:100000,
        assertCurrent(){if(cancelled)throw Error('stopped');},prepare:async()=>{cancelled=true;return {tokenEstimate:{total:1}};}}),/stopped/);
    await assert.rejects(fitCollectionChunk({messages,end:6,threshold:100000,assertCurrent(){},prepare:async()=>({tokenEstimate:{total:NaN}})}),/확인하지 못/);
});
test('runs as many sequential chunks as needed; remeasures with newly saved context',async()=>{
    const ranges=[];let overhead=0;
    const result=await runCollectionChunks({start:0,end:6,assertCurrent(){},collect:async(start,end)=>{
        const chunk=await fitCollectionChunk({messages:messages.slice(start),end,threshold:100000,assertCurrent(){},
            prepare:async finish=>({tokenEstimate:{total:(finish-start+1)*30000+overhead}})});
        ranges.push([start,chunk.end]);overhead=35000;
        return {end:chunk.end,saved:1};
    }});
    assert.deepEqual(ranges,[[0,2],[3,4],[5,6]]);assert.equal(result.chunks,3);
});
test('failed or non-advancing writes stop without running later chunks',async()=>{
    for(const failed of [false,{end:0,saved:1}]){
        const calls=[];
        await assert.rejects(runCollectionChunks({start:0,end:4,assertCurrent(){},collect:async(start)=>{
            calls.push(start);return start===0?{end:1,saved:1}:failed;
        }}),/중단/);
        assert.deepEqual(calls,[0,2]);
    }
});

test('split notice appears only when fitting truly shortens the first range or a later split is running',async()=>{
 const batch={autoSplit:true,number:1,start:0,end:6};
 for(const [threshold,expected] of [[100000,false],[60000,true]]){
  const fitted=await fitCollectionChunk({messages,end:6,threshold,assertCurrent(){},
   prepare:async end=>({tokenEstimate:{total:(end+1)*10000}})});
  assert.equal(isSplitCollectionChunk(batch,fitted.end),expected);
 }
 assert.equal(isSplitCollectionChunk({...batch,number:2},6),true);
 assert.equal(isSplitCollectionChunk({...batch,autoSplit:false},3),false);
 assert.equal(isSplitCollectionChunk(undefined,6),false);
});
