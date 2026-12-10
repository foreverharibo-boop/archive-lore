import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as policy from './clipReviewPolicy.js';

const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8');
const manager = read('clipManager.js');
const review = read('clipReview.js');
function install(scope, source, names) {
    for (const name of names) {
        const match = source.match(new RegExp(`^(?:export )?((?:async )?function ${name}\\([^]*?^})`, 'm'));
        assert.ok(match, name);
        vm.runInContext(match[1], scope);
    }
}
const legacy = () => ({ uid: 2, comment: 'Old topic [STMB Clip]', key: ['topic'], content: 'Existing facts',
    data: { extensions: { aikobots: { topical_clip: { topic: 'Old topic' } } } } });

test('retired discovery settings cannot create jobs or read lorebooks', async () => {
    const scope = vm.createContext({ ...policy,
        extension_settings: { STMemoryBooks: { moduleSettings: { memoryAssistanceMode: 'suggest' } } },
        loadWorldInfo: () => assert.fail('retired mode read a lorebook'),
        getTemplate: () => assert.fail('retired mode requested a template'),
        tr: (_key, fallback) => fallback,
    });
    install(scope, review, ['runClipReviewAfterMemory', 'buildQueuedMemoryAssistanceJobs']);
    assert.equal((await scope.runClipReviewAfterMemory({}, null, { lorebookName: 'Book', mode: 'suggest' })).length, 0);
    assert.equal(scope.buildQueuedMemoryAssistanceJobs({ lorebookNames: ['Book'] }).length, 0);
    const jobs = scope.buildQueuedMemoryAssistanceJobs({ lorebookNames: ['Book'], settings: { moduleSettings: { memoryAssistanceMode: 'update_and_suggest' } } });
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].payload.mode, 'update');
});

test('automatic assistance reviews only ordinary clips and preserves saved topical entries', async () => {
    const book = { entries: {
        1: { uid: 1, comment: 'Quote [STMB Clip]', key: ['quote'], content: 'Original' },
        2: legacy(),
    } };
    const before = structuredClone(book);
    const requests = [], applied = [];
    const scope = vm.createContext({ ...policy,
        extension_settings: { STMemoryBooks: { moduleSettings: { showNotifications: false } } },
        getTemplate: async () => ({ prompt: 'Review quotes' }),
        loadWorldInfo: async () => book,
        isClipEntryTitle: title => title.endsWith(' [STMB Clip]'),
        toReadableText: () => 'Alice arrived.',
        buildClipReviewPrompt: () => 'Review quotes',
        requestClipReviewBatch: async (_template, _scene, records) => {
            requests.push(records);
            return [{ uid: '1', type: 'ordinary', additions: [{ text: 'Alice arrived.' }] }];
        },
        applyClipReviewSuggestion: async (_name, candidate) => { applied.push(candidate.uid); return true; },
        saveClipReviewReport: async () => {},
    });
    install(scope, review, ['getClipEntries', 'runClipReviewAfterMemory']);
    const result = await scope.runClipReviewAfterMemory({ messages: [{ id: 1, mes: 'Alice arrived.' }], metadata: {} }, null,
        { lorebookName: 'Book', mode: 'automatic' });
    assert.equal(requests.length, 1);
    assert.deepEqual(Array.from(requests[0], record => record.uid), ['1']);
    assert.deepEqual(applied, ['1']);
    assert.equal(result[0].appliedCount, 1);
    assert.deepEqual(book, before);
});

test('old pending topical replacements cannot write, while ordinary additions still save', async () => {
    const book = { entries: { 2: legacy(), 1: { uid: 1, comment: 'Quote [STMB Clip]', content: 'Original' } } };
    const before = structuredClone(book.entries[2]);
    let saves = 0;
    const scope = vm.createContext({ ...policy,
        withStmbWriteLane: async (_lane, action) => action(),
        loadWorldInfo: async () => book,
        isClipEntryTitle: title => title.endsWith(' [STMB Clip]'),
        tr: (_key, fallback) => fallback,
        getClipHeadlineFromTitle: title => title,
        hasDuplicateBullet: () => false,
        buildUpdatedExistingContent: (entry, text) => `${entry.content}\n${text}`,
        saveLorebook: async () => { saves++; },
    });
    install(scope, manager, ['getEntryStableId', 'findEntryByStableId', 'applyClipReviewSuggestion']);
    for (const type of ['topical', 'ordinary']) {
        await assert.rejects(scope.applyClipReviewSuggestion('Book', { uid: '2', type, proposedContent: 'Overwrite', additions: [{ text: 'Overwrite' }] }), /type changed/);
    }
    assert.equal(saves, 0);
    assert.deepEqual(book.entries[2], before);
    assert.equal(await scope.applyClipReviewSuggestion('Book', { uid: '1', type: 'ordinary', additions: [{ text: 'New excerpt' }] }, { skipLongEntryWarning: true }), true);
    assert.equal(saves, 1);
    assert.equal(book.entries[1].content, 'Original\nNew excerpt');
});

test('topical authoring and discovery have no UI or request entry points', () => {
    assert.doesNotMatch(manager, /showTopicalClipPopup|showCombineClipsPopup|requestTopicalClipDraft|openChatMessageExtractor/);
    assert.doesNotMatch(review, /requestClipSuggestions|showClipTopicSuggestionsPopup|stmb-clip-topics-review/);
    for (const file of ['index.js', 'lore-fork-layout.js', 'templates.js']) assert.doesNotMatch(read(file), /stmb-topical-clip/);
    for (const file of ['sidePromptsPopup.js', 'templatesSidePrompts.js']) assert.doesNotMatch(read(file), /value="(?:suggest|update_and_suggest)"|stmb-clip-suggestions-prompt/);
    assert.match(manager, /function openClipModalFromSelection/);
    assert.match(manager, /function showCompactReviewPopup/);
});
