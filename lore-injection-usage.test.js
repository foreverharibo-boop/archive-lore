// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {countCoreTokens,formatInjectionUsage} from './lore-injection-usage.js';

test('constant counts cover both separately placed entries and joined tokenization boundaries',async()=>{
    for(const joined of [3,12]){
        const count=text=>text.includes('\n')?joined:4;
        assert.equal(await countCoreTokens(['one','two'],count),Math.max(8,joined));
    }
    assert.equal(await countCoreTokens([],()=>{throw Error('empty must not tokenize');}),0);
    for(const invalid of [NaN,Infinity,-1])await assert.rejects(countCoreTokens(['one'],()=>invalid),/토큰/);
});

test('older diagnostics without constant counts do not claim a zero or whole-request total',()=>{
    assert.match(formatInjectionUsage({tokens:300}),/상시 항목 미집계/);
    assert.doesNotMatch(formatInjectionUsage({tokens:300}),/합계/);
    assert.match(formatInjectionUsage({tokens:300,coreTokens:0}),/합계 300토큰 \(기억 주입분\)/);
});
