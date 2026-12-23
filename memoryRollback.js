// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

import { getSidePromptHistoryStreamKey } from './sidePromptHistory.js';


const SIDE_PROMPT_SNAPSHOT_KEY = 'ARCHIVE_LORE_sidePromptRegeneration';
const SIDE_PROMPT_HISTORY_KEY = 'ARCHIVE_LORE_sidePromptHistory';

function getEntryUid(entry, entryKey = '') {
    const value = entry?.uid ?? entryKey;
    return value === undefined || value === null ? '' : String(value);
}

function getEntryTier(entry) {
    if (!entry || typeof entry !== 'object') return 0;
    if (entry.archiveLoreCompression === true) return null;
    if (entry.archiveLoreSummary === true) {
        const value = Number(entry.archiveLoreSummaryTier);
        return Number.isFinite(value) && value > 0 ? Math.trunc(value) : 1;
    }
    if (entry.archiveLoreArc === true) return 1;
    const legacy = String(entry.type || '').trim().toLowerCase();
    return ['arc', 'chapter', 'book', 'legend', 'series', 'epic'].indexOf(legacy) + 1;
}

export function isRollbackBaseMemory(entry) {
    return !!entry && entry.archiveLoreMemory === true && getEntryTier(entry) === 0;
}

export function getRollbackEntryRange(entry) {
    const rawStart = entry?.ARCHIVE_LORE_start;
    const rawEnd = entry?.ARCHIVE_LORE_end;
    if (rawStart === null || rawStart === undefined || rawStart === ''
        || rawEnd === null || rawEnd === undefined || rawEnd === '') return null;
    const start = Number(rawStart);
    const end = Number(rawEnd);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start) {
        return null;
    }
    return { start, end };
}



/** Limit removed Memory ranges to messages retained in a branch/checkpoint. */


/** Map removed Memories' original source ranges onto the chat after deletion. */


/** Hash only stable chat content/identity, never visibility or attachment data. */


function clone(value) {
    return structuredClone(value);
}

function stableValue(value) {
    if (Array.isArray(value)) return value.map(stableValue);
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(
        Object.keys(value).sort().map(key => [key, stableValue(value[key])]),
    );
}

export function fingerprintRollbackEntry(entry, { excludeSidePromptSnapshot = false } = {}) {
    if (!entry || typeof entry !== 'object') return '';
    const copy = clone(entry);
    if (excludeSidePromptSnapshot) delete copy[SIDE_PROMPT_SNAPSHOT_KEY];
    return JSON.stringify(stableValue(legacyFingerprintData(copy)));
}

/**
 * SillyTavern's editor can serialize unused native fields differently even when
 * the entry has not been edited. Try only known, semantically inactive defaults.
 * Every candidate must still match the complete original fingerprint exactly.
 */
export function* rollbackEntryVariants(entry) {
    yield entry;
    const position = entry?.position;
    const knownPosition = [0, 1, 2, 3, 4, 5, 6, 7].includes(position);
    if (!knownPosition) return;
    const roles = position !== 4 && (entry.role === 0 || entry.role == null)
        ? [...new Set([entry.role, 0, null, undefined])] : [entry.role];
    const outlets = position !== 7 && (entry.outletName === '' || entry.outletName == null)
        ? [...new Set([entry.outletName, '', null, undefined])] : [entry.outletName];
    const filters = entry.characterFilter === undefined || (Array.isArray(entry.characterFilter) && entry.characterFilter.length === 0)
        ? [...new Set([entry.characterFilter, undefined, []])] : [entry.characterFilter];
    for (const role of roles) for (const outletName of outlets) for (const characterFilter of filters) {
        if (role === entry.role && outletName === entry.outletName && characterFilter === entry.characterFilter) continue;
        yield {...entry, role, outletName, characterFilter};
    }
}

export function sideRollbackFingerprintMatches(entry) {
    const snapshot = entry?.[SIDE_PROMPT_SNAPSHOT_KEY];
    if (snapshot?.version !== 2 || typeof snapshot.writtenFingerprint !== 'string') return false;
    for (const candidate of rollbackEntryVariants(entry)) {
        if (fingerprintRollbackEntry(candidate, { excludeSidePromptSnapshot: true }) === snapshot.writtenFingerprint) return true;
    }
    return false;
}

/** Remap copied Side Prompt history and rollback snapshots to the child chat. */
export function remapSidePromptChatIdentity(entry, parentChatId, childChatId, options = {}) {
    const parent = String(parentChatId || '').trim();
    const child = String(childChatId || '').trim();
    if (!entry || !parent || !child || parent === child) return entry;
    const snapshotKey = SIDE_PROMPT_SNAPSHOT_KEY;
    const historyKey = SIDE_PROMPT_HISTORY_KEY;
    const snapshotWasCurrent = options.snapshotWasCurrent ?? sideRollbackFingerprintMatches(entry);
    const remapHistory = history => {
        if (!history || typeof history !== 'object') return;
        if (String(history.chatId || '') === parent) history.chatId = child;
        if (typeof history.chatKey === 'string') {
            try {
                const identity = JSON.parse(history.chatKey);
                if (Array.isArray(identity) && identity.length === 3 && String(identity[2]) === parent) {
                    identity[2] = child;
                    history.chatKey = JSON.stringify(identity);
                }
            } catch { /* Preserve malformed legacy identity for normal validation. */ }
        }
        const compactParent = parent.replace(/\s/g, '').replace(/,/g, '-');
        const compactChild = child.replace(/\s/g, '').replace(/,/g, '-');
        if (typeof history.group === 'string' && history.group.endsWith(`-${compactParent}`)) {
            history.group = `${history.group.slice(0, -compactParent.length)}${compactChild}`;
        }
    };
    const remapNested = candidate => {
        if (!candidate || typeof candidate !== 'object') return;
        const snapshot = candidate[snapshotKey];
        if (snapshot && typeof snapshot === 'object') {
            if (String(snapshot.chatId || '') === parent) snapshot.chatId = child;
            remapNested(snapshot.priorEntryState);
        }
        remapHistory(candidate[historyKey]);
    };
    remapNested(entry);
    const snapshot = entry[snapshotKey];
    if (snapshotWasCurrent && snapshot?.version === 2) {
        snapshot.writtenFingerprint = fingerprintRollbackEntry(entry, { excludeSidePromptSnapshot: true });
    }
    return entry;
}

/**
 * Keep an identity snapshot of the active chat so MESSAGE_DELETED can be decoded.
 * SillyTavern currently emits the resulting chat length, not the actual deleted ID.
 */
export function createMessageDeletionTracker() {
    const objectIds = new WeakMap();
    const snapshots = new Map();
    let nextObjectId = 1;

    const identifyObject = message => {
        if (message && typeof message === 'object') {
            if (!objectIds.has(message)) objectIds.set(message, `object:${nextObjectId++}`);
            return objectIds.get(message);
        }
        return `primitive:${typeof message}:${String(message)}`;
    };
    const identifyStable = message => {
        if (!message || typeof message !== 'object') return `primitive:${typeof message}:${String(message)}`;
        return JSON.stringify([
            message.send_date ?? null,
            message.name ?? null,
            message.is_user ?? null,
            message.is_system ?? null,
            message.original_avatar ?? null,
            message.mes ?? null,
        ]);
    };
    const capture = messages => Array.from(messages || [], message => ({
        objectId: identifyObject(message),
        stableId: identifyStable(message),
    }));
    const findDeletion = (before, after, field) => {
        const removedCount = before.length - after.length;
        let start = 0;
        while (start < after.length && before[start][field] === after[start][field]) start++;
        for (let index = start; index < after.length; index++) {
            if (before[index + removedCount][field] !== after[index][field]) return null;
        }
        return start;
    };

    return {
        snapshot(chatKey, messages) {
            const key = String(chatKey || '').trim();
            if (!key) return;
            snapshots.set(key, capture(messages));
        },
        clear(chatKey = null) {
            const key = String(chatKey || '').trim();
            if (key) snapshots.delete(key);
            else snapshots.clear();
        },
        detect(chatKey, messages) {
            const key = String(chatKey || '').trim();
            if (!key) return null;
            const before = snapshots.get(key);
            const after = capture(messages);
            snapshots.set(key, after);
            if (!before || before.length <= after.length) return null;

            const removedCount = before.length - after.length;
            const start = findDeletion(before, after, 'objectId')
                ?? findDeletion(before, after, 'stableId');
            if (start === null) return null;

            return {
                start,
                end: start + removedCount - 1,
                count: removedCount,
                previousLength: before.length,
                currentLength: after.length,
                isTail: start + removedCount === before.length,
            };
        },
    };
}



export function validateAndExpandLinkedRollbackSelections(states, selectionsByBook, chatId) {
    const exactChatId = String(chatId || '').trim();
    const records = [];
    for (const state of states || []) {
        for (const [entryKey, entry] of Object.entries(state?.data?.entries || {})) {
            if (!entry?.ARCHIVE_LORE_canonicalLorebook && !entry?.ARCHIVE_LORE_canonicalEntryUid && !entry?.ARCHIVE_LORE_inclusionGroup) continue;
            records.push({
                state,
                entryKey,
                entry,
                uid: getEntryUid(entry, entryKey),
                range: getRollbackEntryRange(entry),
            });
        }
    }

    const issues = [];
    const selectedRecords = records.filter(record =>
        selectionsByBook.get(String(record.state?.name || ''))?.has(record.uid));
    for (const record of selectedRecords) {
        const canonicalBook = String(record.entry.ARCHIVE_LORE_canonicalLorebook || '').trim();
        const canonicalUid = String(record.entry.ARCHIVE_LORE_canonicalEntryUid ?? '').trim();
        const inclusionGroup = String(record.entry.ARCHIVE_LORE_inclusionGroup || '').trim();
        const linked = records.filter(candidate => {
            if (canonicalBook && canonicalUid) {
                return String(candidate.entry.ARCHIVE_LORE_canonicalLorebook || '').trim() === canonicalBook
                    && String(candidate.entry.ARCHIVE_LORE_canonicalEntryUid ?? candidate.entry.uid ?? candidate.entryKey).trim() === canonicalUid;
            }
            return inclusionGroup && String(candidate.entry.ARCHIVE_LORE_inclusionGroup || '').trim() === inclusionGroup;
        });
        const canonical = records.find(candidate =>
            candidate.state.name === canonicalBook && candidate.uid === canonicalUid);
        if (canonicalBook && canonicalUid && !canonical) {
            issues.push(`Missing canonical entry ${canonicalUid} in ${canonicalBook}`);
            continue;
        }
        const linkedUnit = Array.from(new Set([...linked, ...(canonical ? [canonical] : [])]));
        for (const candidate of linkedUnit) {
            const candidateChatId = String(candidate.entry.ARCHIVE_LORE_chatId || '').trim();
            if (!candidateChatId || candidateChatId !== exactChatId || !candidate.range || !record.range
                || candidate.range.start !== record.range.start || candidate.range.end !== record.range.end) {
                issues.push(`Incomplete linked entry ${candidate.uid} in ${candidate.state.name}`);
                continue;
            }
            if (!selectionsByBook.has(candidate.state.name)) selectionsByBook.set(candidate.state.name, new Set());
            selectionsByBook.get(candidate.state.name).add(candidate.uid);
        }
    }
    return issues;
}

export function collectConsolidationRollbackPlan(lorebookData, selectedMemoryUids) {
    const entries = Object.entries(lorebookData?.entries || {});
    const byUid = new Map(entries.map(([key, entry]) => [getEntryUid(entry, key), { key, entry }]));
    const backlinks = new Map();
    const parentsBySource = new Map();
    const addParent = (sourceUid, parentUid) => {
        if (!sourceUid || !parentUid) return;
        if (!parentsBySource.has(sourceUid)) parentsBySource.set(sourceUid, new Set());
        parentsBySource.get(sourceUid).add(parentUid);
    };

    for (const [key, entry] of entries) {
        const uid = getEntryUid(entry, key);
        const parentUid = String(entry?.disabledBySummaryId ?? '').trim();
        if (parentUid) {
            if (!backlinks.has(parentUid)) backlinks.set(parentUid, new Set());
            backlinks.get(parentUid).add(uid);
            addParent(uid, parentUid);
        }
        if (entry?.archiveLoreCompression !== true && getEntryTier(entry) <= 0) continue;
        for (const sourceUid of Array.isArray(entry.archiveLoreSourceEntryUids) ? entry.archiveLoreSourceEntryUids : []) {
            addParent(String(sourceUid), uid);
        }
    }

    const parentUids = new Set();
    const queue = Array.from(selectedMemoryUids || [], String);
    for (let index = 0; index < queue.length; index++) {
        const sourceUid = queue[index];
        for (const parentUid of parentsBySource.get(sourceUid) || []) {
            if (parentUids.has(parentUid)) continue;
            parentUids.add(parentUid);
            queue.push(parentUid);
        }
    }

    const issues = [];
    const parents = [];
    for (const parentUid of parentUids) {
        const record = byUid.get(parentUid);
        if (!record || (record.entry.archiveLoreCompression !== true && getEntryTier(record.entry) <= 0)) {
            issues.push({ reason: 'missing-parent', uid: parentUid });
            continue;
        }
        const explicit = Array.isArray(record.entry.archiveLoreSourceEntryUids)
            ? Array.from(new Set(record.entry.archiveLoreSourceEntryUids.map(String).filter(Boolean)))
            : [];
        const sourceUids = Array.from(new Set([
            ...explicit,
            ...(backlinks.get(parentUid) || []),
        ]));
        if (sourceUids.length === 0) {
            issues.push({ reason: 'missing-sources', uid: parentUid, title: String(record.entry.comment || '') });
            continue;
        }
        const missingSources = sourceUids.filter(uid => !byUid.has(uid));
        if (missingSources.length > 0) {
            issues.push({ reason: 'missing-source-entries', uid: parentUid, missingSources });
        }
        parents.push({
            uid: parentUid,
            key: record.key,
            entry: record.entry,
            ...(record.entry.archiveLoreCompression ? { manualCompression: true } : { tier: getEntryTier(record.entry) }),
            sourceUids,
        });
    }
    parents.sort((left, right) => (right.tier ?? 0) - (left.tier ?? 0) || left.uid.localeCompare(right.uid));
    return { parents, parentUids, issues, byUid };
}

function deleteEntryByUid(lorebookData, uid) {
    const wanted = String(uid);
    for (const [key, entry] of Object.entries(lorebookData?.entries || {})) {
        if (getEntryUid(entry, key) === wanted) {
            delete lorebookData.entries[key];
            return true;
        }
    }
    return false;
}











export function applySidePromptRestoration(lorebookData, item) {
    const current = lorebookData?.entries?.[item.entryKey];
    if (!current) return { changed: false, reason: 'missing-entry' };
    const snapshot = current[SIDE_PROMPT_SNAPSHOT_KEY];
    if (!snapshot || snapshot.version !== 2) return { changed: false, reason: 'invalid-snapshot' };
    if (!sideRollbackFingerprintMatches(current)) {
        return { changed: false, reason: 'entry-changed' };
    }
    if (snapshot.priorEntryExisted !== true) {
        delete lorebookData.entries[item.entryKey];
        return { changed: true, deleted: true };
    }
    const priorState = clone(snapshot.priorEntryState || {});
    delete priorState[SIDE_PROMPT_SNAPSHOT_KEY];
    const uid = current.uid;
    lorebookData.entries[item.entryKey] = { ...priorState, uid };
    return { changed: true, deleted: false };
}

/** Restore the active entry for every retained side-prompt history stream. */
export function reconcileSidePromptHistoryStates(lorebookData) {
    const streams = new Map();
    const invalidStreams = new Set();
    for (const entry of Object.values(lorebookData?.entries || {})) {
        const history = entry?.[SIDE_PROMPT_HISTORY_KEY];
        if (!history || history.version !== 1) continue;
        const key = getSidePromptHistoryStreamKey(history);
        if (!key) continue;
        if (!Number.isSafeInteger(history.sequence) || history.sequence < 1) {
            invalidStreams.add(key);
            continue;
        }
        const current = streams.get(key);
        if (current?.sequences.has(history.sequence)) {
            invalidStreams.add(key);
            continue;
        }
        if (!current || history.sequence > current.history.sequence) {
            streams.set(key, {
                entry,
                history,
                sequences: new Set([...(current?.sequences || []), history.sequence]),
            });
        } else {
            current.sequences.add(history.sequence);
        }
    }
    for (const [streamKey, { entry: newest, history: newestHistory }] of streams) {
        if (invalidStreams.has(streamKey)) continue;
        for (const candidate of Object.values(lorebookData.entries || {})) {
            const history = candidate?.[SIDE_PROMPT_HISTORY_KEY];
            if (!history || history.version !== 1) continue;
            if (getSidePromptHistoryStreamKey(history) === getSidePromptHistoryStreamKey(newestHistory)) {
                candidate.disable = candidate !== newest;
            }
        }
    }
}
import {legacyFingerprintData} from './lore-namespace.js';
