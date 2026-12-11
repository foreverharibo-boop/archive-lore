import { simpleMode, simpleSettings, simpleSearchSettings, simpleSideItems } from './lore-simple-mode.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { getSelectedConnectionProfile, prepareConnectionProfileRequest } from './connectionProfileRequest.js';
import { applyOpenRouterRoutingSettings } from './openRouterRouting.js';
import { attachChatCompletionServiceError } from './chatCompletionServiceError.js';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
function extract(source, name) {
    const marker = new RegExp(`(?:export )?(?:async )?function ${name}\\(`);
    const start = source.search(marker);
    assert(start >= 0, name);
    return source.slice(start, source.indexOf('\n}\n', start) + 2).replace(/^export /, '');
}
const clipSource = read('./clipManager.js');
const senderSource = read('./stmemory.js');
const template = 'Title: {{ENTRY_TITLE}}\nType: {{ENTRY_KIND}}\n{{ENTRY_CONTENT}}';

function harness(profile, { response = { choices: [{ message: { content: 'Compacted facts' } }] }, missing = false } = {}) {
    const calls = [], direct = [];
    const context = {
        extensionSettings: { connectionManager: { selectedProfile: 'rp' } },
        ConnectionManagerRequestService: {
            getProfile(id) { if (missing) throw new Error('Saved connection missing'); return { id, model: 'collector-model' }; },
            validateProfile: () => ({ selected: 'openai', source: 'openai' }),
            async sendRequest(...args) { calls.push(args); return response; },
        },
    };
    const settings = { defaultProfile: 0, profiles: [{ name: 'Other profile', connection: { api: 'openai', model: 'other-model' } }, profile], moduleSettings: { maxTokens: 1800 } };
    const scope={simpleMode, simpleSettings, simpleSearchSettings, simpleSideItems,
        console: { error() {}, warn() {} }, Error, MODULE_NAME: 'test',
        extension_settings: { STMemoryBooks: settings }, oai_settings: { stream_openai: false, openai_max_tokens: 900 },
        getContext: () => context, getSelectedConnectionProfile, prepareConnectionProfileRequest,
        applyOpenRouterRoutingSettings, attachChatCompletionServiceError,
        getCurrentCompletionEndpoint: () => '/generate', getRequestHeaders: () => ({}),
        getCurrentApiInfo: () => ({ api: 'openai' }), getUIModelSettings: () => ({ model: 'rp-model', temperature: .4 }),
        normalizeCompletionSource: value => value,
        resolveEffectiveConnectionFromProfile: value => ({ ...value.connection }),
        getChatCompletionServiceOrNull: () => { throw new Error('Unexpected RP service'); },
        shouldForwardReverseProxy: () => false,
        parseCompletionResponse: async () => response,
        fetch: async (url, options) => { direct.push({ url, body: JSON.parse(options.body), headers: options.headers }); return { ok: true }; },
        tr: (key, fallback) => key === 'STMemoryBooks_Compaction_Empty' ? '압축 결과가 빈 내용입니다.' : fallback,
        getCompactionPromptTemplate: () => template,
        getDefaultCompactionPromptTemplate: () => template,
        getCompactionEntryKindLabel: kind => kind,
    };
    vm.createContext(scope);
    for (const name of ['extractStructuredToolInput', 'extractChatMessageText', 'extractCompletionText', 'sendViaChatCompletionService', 'sendRawCompletionRequest', 'requestCompletion']) {
        vm.runInContext(extract(senderSource, name), scope);
    }
    for (const name of ['getCompactionProfileIndex', 'resolveCompactionProfileConnection', 'validateCompactionPromptTemplate', 'buildCompactionPrompt', 'requestCompaction']) {
        vm.runInContext(extract(clipSource, name), scope);
    }
    return { scope, calls, direct, settings, context, run: () => scope.requestCompaction({ comment: 'Original title', content: 'Original facts' }, 'memory', template, 1) };
}

for (const dynamic of [false, true]) test(`individual compression uses the selected saved AI connection (${dynamic ? 'dynamic' : 'fixed'} profile)`, async () => {
    const profile = { archiveLoreConnectionProfileId: 'collector', useDynamicSTSettings: dynamic,
        connection: { api: dynamic ? 'current_st' : 'openai', model: 'stale-model', temperature: .3 } };
    const h = harness(profile);
    const before = structuredClone(h.settings);
    assert.equal(await h.run(), 'Compacted facts');
    assert.equal(h.direct.length, 0);
    assert.equal(h.calls.length, 1);
    const [id, messages, limit, options, overrides] = h.calls[0];
    assert.equal(id, 'collector');
    assert.equal(overrides.model, 'collector-model');
    assert.equal(limit, 1800);
    assert.equal(options.includePreset, true);
    assert.equal(messages[0].content, 'Title: Original title\nType: memory\nOriginal facts');
    assert.equal(h.context.extensionSettings.connectionManager.selectedProfile, 'rp');
    assert.deepEqual(h.settings, before);
});

test('unbound full-manual compression retains its explicit endpoint, key and model', async () => {
    const h = harness({ connection: { api: 'full-manual', endpoint: 'https://example.test/completions', apiKey: 'test-only', model: 'manual-model' } });
    assert.equal(await h.run(), 'Compacted facts');
    assert.equal(h.calls.length, 0);
    assert.equal(h.direct.length, 1);
    assert.equal(h.direct[0].url, 'https://example.test/completions');
    assert.equal(h.direct[0].headers.Authorization, 'Bearer test-only');
    assert.equal(h.direct[0].body.model, 'manual-model');
});

test('missing explicit binding fails without falling back to the active RP connection', async () => {
    const h = harness({ archiveLoreConnectionProfileId: 'deleted', connection: { api: 'current_st' } }, { missing: true });
    await assert.rejects(h.run(), /Saved connection missing/);
    assert.equal(h.direct.length, 0);
    assert.equal(h.calls.length, 0);
});

for (const response of [
    { choices: [{ message: { content: ' ' } }] },
    { error: { message: 'Gemini Candidate text empty' } },
    { error: 'Provider quota exhausted' },
]) test(`empty compression preserves original content and provider explanation: ${JSON.stringify(response)}`, async () => {
    const h = harness({ connection: { api: 'openai', model: 'model' } }, { response });
    const messages = [];
    let settled = 0;
    Object.assign(h.scope, {
        getCompactionEntryKind: () => 'memory',
        notifyCompactionRequestSettled: () => settled++,
        toastr: { error: message => messages.push(message) },
        Popup: class { constructor() { assert.fail('Empty draft must not open replacement dialog'); } },
        saveLorebook: () => assert.fail('Empty draft must never replace original entry'),
    });
    vm.runInContext(extract(clipSource, 'showCompactReviewPopup'), h.scope);
    const entry = { uid: 1, comment: 'Original title', content: 'Original facts' };
    const book = { entries: { 1: entry } };
    assert.equal(await h.scope.showCompactReviewPopup('book', book, entry, { skipPromptStep: true, profileIndex: 1 }), false);
    assert.equal(entry.content, 'Original facts');
    assert.equal(settled, 1);
    assert.equal(messages.length, 1);
    assert.match(messages[0], /압축 결과가 빈 내용입니다/);
    const detail = typeof response.error === 'string' ? response.error : response.error?.message;
    if (detail) assert(messages[0].includes(detail));
    assert.equal(h.direct.length, 1);
});
