// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createMessageDeletionTracker } from './memoryRollback.js';
import { collectNarratorSourceMetadata } from './legacyMemoryMetadata.js';

const source = fs.readFileSync(new URL('./index.js', import.meta.url), 'utf8');

test('message deletion maintains selection indexes without rolling back saved memories, even with old flags enabled', () => {
    const start = source.indexOf('  eventSource.on(event_types.MESSAGE_DELETED,');
    const end = source.indexOf('\n  });', start) + 6;
    assert(start >= 0 && end > start);
    const chat = [{ mes: 'first' }, { mes: 'second' }];
    const tracker = createMessageDeletionTracker();
    tracker.snapshot('chat', chat);
    chat.pop();
    const book = { entries: { 0: { content: 'Saved memory', ARCHIVE_LORE_start: 0, ARCHIVE_LORE_end: 1 } } };
    const before = structuredClone(book);
    let handler, adjustment;
    const scope = {
        archiveLoreFork: true, eventSource: { on: (_event, callback) => { handler = callback; } },
        event_types: { MESSAGE_DELETED: 'delete' }, isGroupChatContext: () => false, getContext: () => ({}),
        initializeSettings: () => ({ moduleSettings: { autoRollbackEnabled: true, autoRollbackDeleteLastMemory: true } }),
        messageDeletionTracker: tracker, getStmbChatKey: () => 'chat', chat,
        handleMessageDeletion: value => { adjustment = value; },
        saveWorldInfo: () => assert.fail('Message deletion must not write a lorebook'),
        executeSlashCommands: () => assert.fail('Message deletion must not unhide messages'),
    };
    vm.runInNewContext(source.slice(start, end), scope);
    handler(1);
    assert.equal(adjustment.start, 1);
    assert.equal(adjustment.count, 1);
    assert.deepEqual(book, before);
});

test('retired saved switches are discarded while previews, branch copying and stored content survive', () => {
    const start = source.indexOf('  // Discard retired preferences;');
    const end = source.indexOf('  if (settings.moduleSettings.showConsolidationPreviews', start);
    assert(start >= 0 && end > start);
    const retired = ['archiveLoreShowSceneButtons', 'showNotifications', 'refreshEditor', 'showFloatingClipButton', 'memoryBoundaryMode',
        'manualModeEnabled', 'allowSceneOverlap', 'unhideBeforeMemory', 'autoRollbackEnabled'];
    const settings = { moduleSettings: { ...Object.fromEntries(retired.map(key => [key, true])),
        showMemoryPreviews: true, showConsolidationPreviews: true, copyMemoryBooksOnBranch: true },
        profiles: [{ name: 'Renamed profile' }], records: [{ content: 'Keep this memory' }] };
    let saves = 0;
    vm.runInNewContext(source.slice(start, end), { settings, saveSettingsDebounced: () => saves++ });
    for (const key of retired) assert(!Object.hasOwn(settings.moduleSettings, key));
    assert.deepEqual(settings.moduleSettings, { showMemoryPreviews: true, showConsolidationPreviews: true, copyMemoryBooksOnBranch: true });
    assert.equal(settings.records[0].content, 'Keep this memory');
    assert.equal(settings.profiles[0].name, 'Renamed profile');
    assert.equal(saves, 1);
});

test('legacy ownership metadata is preserved during consolidation without narrator routing', () => {
    const entries = [{ uid: 1, ARCHIVE_LORE_narratorOwnerIds: ['a'], ARCHIVE_LORE_narratorParticipantIds: ['a', 'b'] },
        { uid: 2, ARCHIVE_LORE_narratorOwnerIds: ['c'] }];
    const before = structuredClone(entries);
    assert.deepEqual(collectNarratorSourceMetadata(entries, ['1']), {
        ARCHIVE_LORE_narratorOwnerIds: ['a'], ARCHIVE_LORE_narratorParticipantIds: ['a', 'b'],
    });
    assert.deepEqual(entries, before);
});
