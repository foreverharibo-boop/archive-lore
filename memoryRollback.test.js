// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

import assert from 'node:assert/strict';
import test from 'node:test';
import { collectConsolidationRollbackPlan, createMessageDeletionTracker, reconcileSidePromptHistoryStates, validateAndExpandLinkedRollbackSelections } from "./memoryRollback.js";







function memory(uid, start, end, extra = {}) {
    return {
        uid,
        comment: `Memory ${uid}`,
        content: `Content ${uid}`,
        archiveLoreMemory: true,
        ARCHIVE_LORE_start: start,
        ARCHIVE_LORE_end: end,
        ARCHIVE_LORE_chatId: 'chat-a',
        ...extra,
    };
}

function summary(uid, tier, sources, extra = {}) {
    return {
        uid,
        comment: `Summary ${uid}`,
        content: `Summary content ${uid}`,
        archiveLoreMemory: true,
        archiveLoreSummary: true,
        archiveLoreSummaryTier: tier,
        archiveLoreSourceEntryUids: sources,
        ...extra,
    };
}

test('message deletion tracker finds tail truncation and exact middle ranges', () => {
    const tracker = createMessageDeletionTracker();
    const messages = Array.from({ length: 7 }, (_, id) => ({ id }));
    tracker.snapshot('chat', messages);
    messages.splice(5, 2);
    assert.deepEqual(tracker.detect('chat', messages), {
        start: 5,
        end: 6,
        count: 2,
        previousLength: 7,
        currentLength: 5,
        isTail: true,
    });

    messages.push({ id: 7 }, { id: 8 }, { id: 9 });
    tracker.snapshot('chat', messages);
    messages.splice(2, 2);
    assert.deepEqual(tracker.detect('chat', messages), {
        start: 2,
        end: 3,
        count: 2,
        previousLength: 8,
        currentLength: 6,
        isTail: false,
    });
});

test('message deletion tracker survives a chat reload that replaces message objects', () => {
    const tracker = createMessageDeletionTracker();
    const before = Array.from({ length: 5 }, (_, id) => ({
        send_date: `date-${id}`,
        name: id % 2 ? 'Assistant' : 'User',
        is_user: id % 2 === 0,
        mes: `Message ${id}`,
    }));
    tracker.snapshot('chat', before);
    const after = structuredClone(before);
    after.splice(1, 2);
    assert.deepEqual(tracker.detect('chat', after), {
        start: 1,
        end: 2,
        count: 2,
        previousLength: 5,
        currentLength: 3,
        isTail: false,
    });
});



test('linked canonical and group copies expand as one rollback unit and missing canonicals abort', () => {
    const canonical = memory(1, 10, 19, {
        ARCHIVE_LORE_canonical: true,
        ARCHIVE_LORE_canonicalLorebook: 'Book A',
        ARCHIVE_LORE_canonicalEntryUid: 1,
        ARCHIVE_LORE_inclusionGroup: 'Chat-Memory-001',
    });
    const copy = memory(8, 10, 19, {
        ARCHIVE_LORE_canonical: false,
        ARCHIVE_LORE_canonicalLorebook: 'Book A',
        ARCHIVE_LORE_canonicalEntryUid: 1,
        ARCHIVE_LORE_inclusionGroup: 'Chat-Memory-001',
    });
    const states = [
        { name: 'Book A', data: { entries: { 1: canonical } } },
        { name: 'Book B', data: { entries: { 8: copy } } },
    ];
    const selections = new Map([
        ['Book A', new Set(['1'])],
        ['Book B', new Set()],
    ]);
    assert.deepEqual(validateAndExpandLinkedRollbackSelections(states, selections, 'chat-a'), []);
    assert.equal(selections.get('Book B').has('8'), true);

    const missingCanonicalSelections = new Map([['Book B', new Set(['8'])]]);
    const issues = validateAndExpandLinkedRollbackSelections([states[1]], missingCanonicalSelections, 'chat-a');
    assert.equal(issues.some(issue => issue.includes('Missing canonical entry')), true);
});

test('consolidation preflight walks nested parents and rejects missing dependencies', () => {
    const lorebook = {
        entries: {
            1: memory(1, 0, 9, { disable: true, disabledBySummaryId: 10 }),
            2: memory(2, 10, 19, { disable: true, disabledBySummaryId: 10 }),
            10: summary(10, 1, ['1', '2'], { disable: true, disabledBySummaryId: 20 }),
            20: summary(20, 2, ['10']),
        },
    };
    const plan = collectConsolidationRollbackPlan(lorebook, new Set(['1']));
    assert.deepEqual(plan.parents.map(parent => parent.uid), ['20', '10']);
    assert.deepEqual(plan.issues, []);

    lorebook.entries[20].archiveLoreSourceEntryUids.push('missing');
    const invalid = collectConsolidationRollbackPlan(lorebook, new Set(['1']));
    assert.equal(invalid.issues.some(issue => issue.reason === 'missing-source-entries'), true);
});













test('rollback reconciliation enables the newest version and groups renamed name streams together', () => {
    const makeVersion = (sequence, titleSource = 'name', titleBase = 'Prompt') => ({
        comment: `${titleBase}-${sequence}`,
        disable: sequence === 2,
        ARCHIVE_LORE_sidePromptHistory: {
            version: 1, templateKey: 'prompt', chatKey: '["character","avatar","chat"]',
            titleSource, titleBase, sequence,
        },
    });
    const older = makeVersion(1);
    const newest = makeVersion(2, 'name', 'Renamed Prompt');
    const separateOverride = makeVersion(1, 'override', 'Alice');
    const book = { entries: { 1: older, 2: newest, 3: separateOverride } };
    reconcileSidePromptHistoryStates(book);
    assert.equal(older.disable, true);
    assert.equal(newest.disable, false);
    assert.equal(separateOverride.disable, false);

    const duplicate = makeVersion(2);
    const corruptBook = { entries: { 1: older, 2: newest, 4: duplicate } };
    older.disable = false;
    newest.disable = true;
    reconcileSidePromptHistoryStates(corruptBook);
    assert.equal(older.disable, false);
    assert.equal(newest.disable, true);
});

test('rollback follows tierless compression ancestry without inventing tiers',()=>{
    const book={entries:{
        1:{uid:1,archiveLoreMemory:true,comment:'Source',content:'source'},
        2:{uid:2,archiveLoreMemory:true,archiveLoreCompression:true,comment:'Combined',archiveLoreSourceEntryUids:['1']},
        3:{uid:3,archiveLoreMemory:true,archiveLoreCompression:true,comment:'Combined again',archiveLoreSourceEntryUids:['2']},
    }};
    const plan=collectConsolidationRollbackPlan(book,['1']);
    assert.deepEqual([...plan.parentUids],['2','3']);assert.deepEqual(plan.issues,[]);
    for(const parent of plan.parents){assert.equal(parent.manualCompression,true);assert.equal(Object.hasOwn(parent,'tier'),false)}
});

test('side rollback accepts inactive host default normalization but rejects changed content or active settings',async()=>{
 const {fingerprintRollbackEntry,sideRollbackFingerprintMatches,applySidePromptRestoration}=await import('./memoryRollback.js');
 const entry={uid:1,position:1,role:0,content:'current',comment:'Side'};
 entry.ARCHIVE_LORE_sidePromptRegeneration={version:2,priorEntryExisted:true,priorEntryState:{uid:1,content:'prior'},writtenFingerprint:fingerprintRollbackEntry(entry)};
 const written=structuredClone(entry);Object.assign(entry,{role:null,outletName:'',characterFilter:[]});
 assert(sideRollbackFingerprintMatches(entry));
 const data={entries:{1:entry}};assert(applySidePromptRestoration(data,{entryKey:'1'}).changed);assert.equal(data.entries[1].content,'prior');
 for(const change of [e=>e.content='edit',e=>e.position=4,e=>e.role=2,e=>e.characterFilter={names:['A']},e=>e.outletName='named']){
  const altered=structuredClone(written);Object.assign(altered,{role:null,outletName:'',characterFilter:[]});change(altered);assert(!sideRollbackFingerprintMatches(altered));
 }
});
