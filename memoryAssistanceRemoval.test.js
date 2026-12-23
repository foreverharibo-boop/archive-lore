import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as retired from './retiredMemoryAssistance.js';
import { isRetiredSideIntervalRun } from './lore-retired-side-interval.js';
import { buildJobRetryPlan } from './stmbJobRetryPolicy.js';
import { stableHashString } from './stableHash.js';

const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8');
function install(scope, file, names) {
    const source = read(file);
    for (const name of names) {
        const match = source.match(new RegExp(`^(?:export )?((?:async )?function ${name}\\([^]*?^}\\r?$)`, 'm'));
        assert.ok(match, name);
        vm.runInContext(match[1], scope);
    }
}

test('old prompt documents remove assistance configuration and set references only', () => {
    const ordinary = { key: 'notes', name: 'Notes', enabled: true, prompt: 'Track facts' };
    const records = { entries: { 1: { content: 'Saved memory' }, 2: { content: 'Saved report', ARCHIVE_LORE_clipReview: { candidates: [] } } } };
    const before = structuredClone(records);
    const doc = { prompts: {
        notes: ordinary,
        'clip-review': { name: 'Old assistance' },
        alias: { key: 'clip-review', name: 'Imported assistance' },
        renamed: { key: 'renamed', specialKind: 'clipReview', prompt: 'Old instructions' },
    }, sets: { set: { items: [{ promptKey: 'notes' }, { promptKey: 'clip-review' }, { promptKey: 'renamed' }] } }, records };
    const scope = vm.createContext({ ...retired, normalizeSet: raw => raw, nowIso: () => 'today' });
    install(scope, 'sidePromptsManager.js', ['normalizeDoc']);
    scope.normalizeDoc(doc);
    assert.deepEqual(Object.keys(doc.prompts), ['notes']);
    assert.equal(doc.prompts.notes, ordinary);
    assert.deepEqual(doc.sets.set.items, [{ promptKey: 'notes' }]);
    assert.deepEqual(records, before);
    scope.normalizeDoc(doc);
    assert.deepEqual(Object.keys(doc.prompts), ['notes']);
});

test('retired jobs cannot enqueue or execute even if an old executor exists', () => {
    const scope = vm.createContext({ convertLegacyData,convertLegacyMacros,...retired,
        areStmbJobsEnabled: () => assert.fail('retired work reached enqueue'),
        getRunningJobs: store => store.running,
        touchStore: () => {},
        finishJob: (store, job, state) => { store.finished = state; },
        jobExecutors: { get: () => assert.fail('retired work looked up an executor') },
    });
    install(scope, 'stmbJobs.js', ['enqueueStmbJob', 'startQueuedJob']);
    const snapshots = [
        { type: 'memoryAssistance' },
        { type: 'sidePrompt', payload: { tpl: { key: 'clip-review' } } },
        { type: 'sidePromptBatch', payload: { items: [{ tpl: { specialKind: 'clipReview' } }] } },
    ];
    for (const job of snapshots) {
        assert.equal(scope.enqueueStmbJob(job), null);
        const store = { queue: [structuredClone(job)], running: [] };
        scope.startQueuedJob('chat', store);
        assert.equal(store.finished, 'skipped');
        assert.equal(store.queue.length, 0);
    }
});

test('mixed legacy batches call AI only for remaining ordinary sides', async () => {
    const calls = [];
    const stop = new Error('stop after request inspection');
    const scope = vm.createContext({ ...retired, isRetiredSideIntervalRun, runLLM: async prompt => { calls.push(prompt); throw stop; } });
    install(scope, 'sidePrompts.js', ['executeQueuedSidePromptJob', 'executeQueuedSidePromptBatchJob', 'prepareSidePromptRun', 'generateSidePromptFromSnapshot']);
    await scope.executeQueuedSidePromptJob({ payload: { tpl: { key: 'clip-review' } } }, {});
    await scope.executeQueuedSidePromptBatchJob({ payload: { items: [{ tpl: { key: 'clip-review' } }] } }, {});
    await assert.rejects(scope.prepareSidePromptRun({ tpl: { key: 'clip-review' } }), /no longer exists/);
    await assert.rejects(scope.generateSidePromptFromSnapshot({ snapshot: { templateKey: 'clip-review' }, preparedRun: { finalPrompt: 'Old instructions', conn: {} } }), /no longer exists/);
    assert.deepEqual(calls, []);
    const item = tpl => ({ tpl, finalPrompt: tpl.key, conn: {}, unifiedTitle: 'Side', lorebookName: 'Book' });
    await assert.rejects(scope.executeQueuedSidePromptBatchJob({ payload: { compiledScene: {}, items: [
        item({ key: 'clip-review' }), item({ key: 'notes' }),
    ] } }, { setState() {}, isCancelled: () => true }), error => error === stop);
    assert.deepEqual(calls, ['notes']);
});

test('memory retries discard carried assistance snapshots without changing ordinary work', () => {
    const normal = { type: 'sidePrompt', payload: { tpl: { key: 'notes' } } };
    const result = buildJobRetryPlan({ id: 'memory', type: 'memory', payload: { retryAfterMemoryJobs: [
        { type: 'memoryAssistance' }, { type: 'sidePrompt', payload: { tpl: { key: 'clip-review' } } }, normal,
    ] } });
    assert.deepEqual(result.retryInput.payload.retryAfterMemoryJobs, [normal]);
});

test('reimporting the retired template cannot enable a new run', async () => {
    const scope = vm.createContext({ ...retired,
        __st_t_tag: (parts, key) => `${parts[0]}${key}${parts[1]}`,
        loadSidePrompts: () => assert.fail('retired template reached save path'),
    });
    install(scope, 'sidePromptsManager.js', ['upsertTemplate']);
    await assert.rejects(scope.upsertTemplate({ key: 'clip-review', enabled: true }), /not found/);
    await assert.rejects(scope.upsertTemplate({ key: 'renamed', specialKind: 'clipReview' }), /not found/);
});

test('shared hashing stays compatible with saved fingerprints', () => {
    assert.equal(stableHashString(''), '811c9dc5');
    assert.equal(stableHashString('hello'), '4f9f2cab');
});

test('imported backups cannot reintroduce a renamed assistance template', async () => {
    let saved;
    const scope = vm.createContext({ convertLegacyData,convertLegacyMacros,...retired,
        validateSidePromptsFileV2: () => true,
        loadSidePrompts: async () => ({ version: 2, prompts: { notes: { key: 'notes', prompt: 'Keep notes' } }, sets: {} }),
        normalizeSet: raw => raw, nowIso: () => 'today',
        makeSetItemId: () => 'item', saveDoc: async doc => { saved = doc; },
    });
    install(scope, 'sidePromptsManager.js', ['normalizeDoc', 'importFromJSON']);
    const result = await scope.importFromJSON(JSON.stringify({ version: 2,
        prompts: { 'clip-review': { key: 'clip-review' }, old: { key: 'old', specialKind: 'clipReview' } },
        sets: { oldSet: { items: [{ promptKey: 'clip-review' }, { promptKey: 'old' }] } },
    }));
    assert.equal(result.added, 0);
    assert.deepEqual(Object.keys(saved.prompts), ['notes']);
    assert.equal(saved.sets.oldSet.items.length, 0);
});

test('assistance and topical authoring have no UI, command, request or prompt entry points', () => {
    for (const file of ['clipReview.js', 'clipReviewPolicy.js']) assert.equal(fs.existsSync(new URL(file, import.meta.url)), false);
    for (const file of ['index.js', 'lore-fork-layout.js', 'sidePromptsPopup.js', 'templatesSidePrompts.js']) {
        assert.doesNotMatch(read(file), /archive-lore-clip-review|archive-lore-sp-special-mode|runClipReviewAfterMemory|buildQueuedMemoryAssistanceJobs|name: "memory-assist"/);
    }
    assert.doesNotMatch(read('clipPromptDefaults.js'), /DEFAULT_CLIP_REVIEW_PROMPT|DEFAULT_CLIP_SUGGESTIONS_PROMPT/);
    assert.doesNotMatch(read('clipManager.js'), /applyClipReviewSuggestion|showTopicalClipPopup|showCombineClipsPopup/);
    assert.match(read('clipManager.js'), /function openClipModalFromSelection/);
    assert.match(read('clipManager.js'), /function showCompactReviewPopup/);
});
import {convertLegacyData,convertLegacyMacros} from './lore-namespace.js';
