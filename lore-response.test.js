// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseResponseJson, completionMetadata } from './lore-response.js';
import { completionText } from './lore-api.js';
import { recallOutput } from './lore-recall-output.js';
import { createDiagnostics } from './lore-diagnostics.js';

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
