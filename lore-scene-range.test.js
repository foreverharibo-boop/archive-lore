// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('explicit collection ranges survive button removal without touching message DOM or saved progress', async () => {
    const source = fs.readFileSync(new URL('./sceneManager.js', import.meta.url), 'utf8')
        .replace(/^import .*;\r?\n/gm, '').replace(/^export /gm, '');
    const markers = { sceneStart: null, sceneEnd: null, highestMemoryProcessed: 20 };
    const chat = Array.from({ length: 6 }, (_, i) => ({ mes: `Message ${i}`, name: 'Speaker' }));
    let saves = 0;
    const context = vm.createContext({
        chat, getContext: () => ({ chatMetadata: { STMemoryBooks: markers } }),
        saveMetadataDebounced: () => saves++,
        isGroupChatContext: () => false, translate: value => value,
        toastr: { warning() {}, error() {} }, console,
        createSceneRequest: (start, end) => ({ start, end }),
        compileScene: ({ start, end }) => ({ metadata: { hiddenMessagesSkipped: 0, totalRequestedRange: end - start + 1 } }),
        estimateTokenCount: async () => 42,
        // A removed message button must not be required to select or clear ranges.
        document: new Proxy({}, { get() { throw Error('Unexpected message DOM access'); } }),
    });
    vm.runInContext(source, context);
    context.setSceneRange('2', '4');
    const preview = await context.getSceneData();
    assert.equal(preview.startExcerpt, 'Message 2');
    assert.equal(preview.endExcerpt, 'Message 4');
    assert.equal(preview.messageCount, 3);
    assert.equal(preview.estimatedTokens, 42);
    // Deletion still adjusts the pending explicit selection, not saved memory progress.
    chat.splice(0, 1);
    context.handleMessageDeletion({ start: 0, count: 1 });
    assert.equal(markers.sceneStart, 1);
    assert.equal(markers.sceneEnd, 3);
    assert.equal((await context.getSceneData()).startExcerpt, 'Message 2');
    context.clearScene();
    assert.equal(await context.getSceneData(), null);
    assert.equal(markers.highestMemoryProcessed, 20);
    assert.equal(saves, 3);
});
