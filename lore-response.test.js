// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseResponseJson, completionMetadata } from './lore-response.js';
import { completionText } from './lore-api.js';
import { recallOutput } from './lore-recall-output.js';
import { createDiagnostics } from './lore-diagnostics.js';
import { selectedUnits, parseCollection } from './lore-core.js';
import { parseGenerousSelections } from './lore-generous-recall.js';

const tolerant = text => parseResponseJson(text,{allowSurroundingText:true});
test('recall can read one complete JSON container surrounded by prose without changing its contents',()=>{
    const value={questions:['정확한 원문: {braces} [brackets], "quotes", backslash \\, newline\n다음 줄']};
    const json=JSON.stringify(value);
    for(const raw of [json,`결과는 다음과 같아:\n${json}`,`${json}\n위 질문으로 검색해.`,
        `Here is the result:\n\`\`\`json\n${json}\n\`\`\`\n완료!`]) {
        assert.deepEqual(tolerant(raw),value);
    }
    assert.deepEqual(tolerant('Result: [{"id":"u0"}]\nDone.'),[{id:'u0'}]);
    assert.throws(()=>parseResponseJson(`Result: ${json}`),e=>e.code==='INVALID_JSON');
    assert.throws(()=>parseCollection('Result: {"entries":[]}'),e=>e.code==='INVALID_JSON');
});

test('surrounding prose never rescues multiple answers, malformed containers or incomplete nested fragments',()=>{
    for(const raw of [
        'Result: {"selections":[]} then {"selections":[{"id":"u0"}]}',
        'Result: {"selections":[]} then {"selections":[',
        'Example: {} Answer: {"questions":["When?"]}',
        'Result: {"questions":["When?",]}',
        'Result: {"questions":["When?"]]',
        'Result: {"questions":["When?"]},',
        '"data": {"questions":["When?"]}',
        '} Result: {"questions":["When?"]}',
        'Result: questions go here',
    ])assert.throws(()=>tolerant(raw),e=>e.code==='INVALID_JSON');
    for(const raw of ['Result: {"questions":["When?',
        'Result: {"outer":{"questions":["When?"]}',
        'Result: [{"questions":["When?"]}',
        'Result: {"selections":[{"id":"u0","priority":3}']) {
        assert.throws(()=>tolerant(raw),e=>e.code==='INCOMPLETE_JSON');
    }
});

test('wrapped selectors still validate source links and use only original source text in both modes',()=>{
    const units=[{id:'u0',entryId:'book',index:0,text:'Original exact memory.'},
        {id:'u1',entryId:'book',index:1,text:'Original linked context.'}];
    for(const parse of [selectedUnits,parseGenerousSelections]){
        const raw='Selected memories:\n'+JSON.stringify({selections:[{id:'u0',priority:3,contextIds:['u1'],text:'invented replacement'}]})+'\nDone.';
        const result=parse(raw,units);
        assert.equal(result[0].text,units[0].text);
        assert.deepEqual(result[0].requiredContext.map(u=>u.text),[units[1].text]);
        assert.throws(()=>parse(raw.replace('"contextIds":["u1"]','"contextIds":["missing"]'),units),/id-not-in-batch/);
        assert.throws(()=>parse('Result: {"questions":["wrong task"]}',units),/형식/);
    }
});

test('unfinished JSON is rejected distinctly without inferring output exhaustion or repairing it', async () => {
    for (const text of ['```json\n{"selections":[{"id":"u2', '{"questions":["Where?', '{"a":[1,2', '{"a":"escaped\\"quote', '{"a":"brace } inside string']) {
        assert.throws(() => parseResponseJson(text), e => e.code === 'INCOMPLETE_JSON' && e.details.responseChars === text.length);
    }
    let calls = 0;
    await assert.rejects(recallOutput(async () => { calls++; return parseResponseJson('{"selections":['); }, 6000, new AbortController().signal), { code: 'INCOMPLETE_JSON' });
    assert.equal(calls, 1, 'missing finish reason must not trigger a larger-budget retry');
    for (const text of ['ordinary prose', '{"a":}', '{"a":1} trailing', '{"a":1}{', '{"a":]']) {
        assert.throws(() => parseResponseJson(text), { code: 'INVALID_JSON' });
    }
    assert.deepEqual(parseResponseJson('<think>private reasoning</think>\n```json\n{"questions":["literal } and \\\"quote\\\""]}\n```'), { questions: ['literal } and "quote"'] });
});

test('Google finish reason and token metadata survive when present, and missing reasons stay unknown', () => {
    const raw = { candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{"selections":[' }] } }], usageMetadata: { thoughtsTokenCount: 5700, candidatesTokenCount: 300 } };
    assert.throws(() => completionText(raw), e => e.code === 'OUTPUT_TRUNCATED' && e.details.thoughtsTokenCount === 5700);
    const wrapped = { choices: [{ message: { content: '{"selections":[' } }], responseContent: raw.candidates[0].content };
    assert.deepEqual(completionMetadata(wrapped), { finishReasonAvailable: false });
    assert.throws(() => parseResponseJson(completionText(wrapped)), { code: 'INCOMPLETE_JSON' });
    assert.deepEqual(completionMetadata({ choices: [{ finish_reason: 'stop' }] }), { finishReasonAvailable: true, finishReason: 'stop' });
});

test('question failures and completion metadata survive the recent-log limit with secrets masked', async () => {
    const diagnostics = createDiagnostics({ secrets: () => ['private-test-key'] });
    const run = diagnostics.begin({ kind: 'generation' });
    await run.event('ai.transport.response', { ...completionMetadata({}), response: 'SUCCESS-BODY-NOT-LOGGED' });
    await run.event('question.invalid', { attempt: 2, code: 'INCOMPLETE_JSON', message: 'Incomplete JSON', response: '{"questions":["private-test-key' });
    for (let i = 0; i < 15; i++) await run.event('progress', { elapsedMs: i });
    await run.finish('error');
    const text = await diagnostics.preview();
    assert.match(text, /검색 질문 형식 오류/);
    assert.match(text, /INCOMPLETE_JSON/);
    assert.match(text, /종료 사유가 전달되지/);
    assert.match(text, /REDACTED/);
    assert(!text.includes('private-test-key'));
    assert(!text.includes('SUCCESS-BODY-NOT-LOGGED'));
});
