import test from 'node:test';import assert from 'node:assert/strict';
import {buildConsolidationWorkItemOptions} from './consolidationWorkItemPolicy.js';
test('all narrator copies use the selected prompt, including stale group routing flags',()=>{
 const options={presetKey:'custom',targetTier:2,maxPasses:4};
 for(const role of ['group','character'])assert.deepEqual(buildConsolidationWorkItemOptions({role},options,{selectedPromptText:'mine',useGroupChatPrompt:true,groupChatPromptText:'retired'}),{...options,promptText:'mine'});
});
