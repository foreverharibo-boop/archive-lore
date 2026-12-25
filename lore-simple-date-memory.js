// SPDX-License-Identifier: AGPL-3.0-only
import { normalizeStoryDate } from './lore-date-collection.js';
import { EVENT_FIELD, contentFingerprint, validBookmarkEvents } from './lore-recent-events.js';
import { isRollbackBaseMemory, getRollbackEntryRange, collectConsolidationRollbackPlan, fingerprintRollbackEntry, rollbackEntryVariants } from './memoryRollback.js';
import { sha256Bytes } from './lore-sha256.js';

export const SIMPLE_DATE_MEMORY = 'ARCHIVE_LORE_simpleDateMemory';

function digest(entry) {
    const value = {...entry};
    delete value[SIMPLE_DATE_MEMORY];
    delete value.displayIndex; // Editor ordering may move independently.
    return sha256Bytes(new TextEncoder().encode(fingerprintRollbackEntry(value)));
}

function matchesDigest(entry) {
    const expected = entry?.[SIMPLE_DATE_MEMORY]?.undo?.afterHash;
    if (typeof expected !== 'string' || !expected) return false;
    for (const candidate of rollbackEntryVariants(entry)) {
        if (digest(candidate) === expected) return true;
    }
    return false;
}

function savedDate(entry) {
    const date = entry?.[SIMPLE_DATE_MEMORY]?.date || String(entry?.comment || '').trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(date) && normalizeStoryDate(date) === date ? date : null;
}

export function simpleDateUndoRange(entry) {
    const state = entry?.[SIMPLE_DATE_MEMORY], batch = state?.undo?.batch;
    return state?.version === 1 && batch?.id && Number.isInteger(batch.start) && batch.start >= 0
        && Number.isInteger(batch.end) && batch.end >= batch.start ? {start:batch.start,end:batch.end} : null;
}

function sourceSegments(entry) {
    const segments = entry[SIMPLE_DATE_MEMORY]?.segments;
    return Array.isArray(segments) ? structuredClone(segments) : [getRollbackEntryRange(entry)].filter(Boolean);
}

function combineBookmarks(entries, offsets, content) {
    const key = entries.map(e=>e[EVENT_FIELD]?.key).find(Boolean) || '';
    const events = [];
    let partial = false;
    entries.forEach((entry,i)=>{
        const meta = entry[EVENT_FIELD];
        if (meta?.version !== 1 || !['ready','invalid'].includes(meta.status) || meta.key !== key
            || meta.contentHash !== contentFingerprint(entry.content) || !Array.isArray(meta.events)) { partial = true; return; }
        const valid=validBookmarkEvents(entry.content,meta.events);
        if(meta.partial || meta.status==='invalid' || valid.length!==meta.events.length)partial=true;
        for (const event of valid) {
            events.push({...structuredClone(event),from:event.from+offsets[i],to:event.to+offsets[i]});
        }
    });
    return {version:1,key,contentHash:contentFingerprint(content),status:events.length?'ready':'missing',events,...(partial?{partial:true}:{})};
}

/** Operates only on a staged book, after the normal writer has prepared a new entry. */
export function appendSimpleDateMemory(data, freshUid, date, batch) {
    if (!date || normalizeStoryDate(date) !== date) return String(freshUid); // Unknown dates are not equal dates.
    const freshPair = Object.entries(data.entries).find(([key,e])=>String(e.uid??key)===String(freshUid));
    if (!freshPair) throw Error('이어 붙일 새 기억을 찾지 못했습니다.');
    const [freshKey,fresh] = freshPair, freshRange = getRollbackEntryRange(fresh);
    if (!fresh.ARCHIVE_LORE_chatId || !freshRange) throw Error('기억의 원본 채팅과 메시지 범위를 확인하지 못했습니다.');
    const matches = Object.entries(data.entries).filter(([key,e])=>key !== freshKey && isRollbackBaseMemory(e)
        && !e.archiveLoreOverallCoreLimit
        && e.ARCHIVE_LORE_chatId === fresh.ARCHIVE_LORE_chatId && savedDate(e) === date
        && !(e[EVENT_FIELD]?.key && fresh[EVENT_FIELD]?.key && e[EVENT_FIELD].key !== fresh[EVENT_FIELD].key))
        .sort((a,b)=>(getRollbackEntryRange(a[1])?.start??Infinity)-(getRollbackEntryRange(b[1])?.start??Infinity));
    for (const [,entry] of matches) {
        if (entry.ARCHIVE_LORE_canonicalLorebook || entry.ARCHIVE_LORE_canonicalEntryUid || entry.ARCHIVE_LORE_inclusionGroup)
            throw Error('다른 로어북과 연결된 기억은 자동으로 이어 붙일 수 없습니다. 기존 기억은 유지됩니다.');
        if (!getRollbackEntryRange(entry) || typeof entry.content !== 'string') throw Error('같은 날짜 기억의 원본 범위를 확인해 주세요.');
        if (sourceSegments(entry).some(r=>r.start<=freshRange.end && r.end>=freshRange.start))
            throw Error('이 메시지 구간은 같은 날짜 기억에 이미 저장되어 있습니다. 수집 완료 위치를 확인해 주세요.');
    }
    const dependencies = collectConsolidationRollbackPlan(data,new Set(matches.map(([key,e])=>String(e.uid??key))));
    if (dependencies.parents.length || dependencies.issues.length)
        throw Error('같은 날짜의 기억이 압축 기록에 사용되어 자동으로 변경하지 않았습니다. 해당 압축 기록을 먼저 정리해 주세요.');

    // Published UIDs may be referenced by other extensions or slash commands.
    // Keep every older entry; append only the unpublished fragment to the last
    // source entry for this date. Never coalesce previously saved split entries.
    const prior = matches.length ? [matches.at(-1)] : [];
    const [targetKey,target] = prior[0] || freshPair;
    const existingState = target[SIMPLE_DATE_MEMORY];
    const continuing = existingState?.undo?.batch.id === batch.id;
    if (continuing && !matchesDigest(target))
        throw Error('수집 도중 같은 날짜의 기억이 변경되어 이어 붙이기를 중단했습니다.');
    const sources = [...prior.map(([,e])=>e),fresh];
    const offsets = []; let content = '';
    for (const source of sources) {
        if (offsets.length) content += '\n\n';
        offsets.push(content.length); content += source.content;
    }
    // Undo stores metadata plus slices into the unchanged prefix, never another
    // full copy of the accumulated day's prose on every collection click.
    const before = continuing ? existingState.undo.before : prior.map(([key,entry],i)=>{
        const state = structuredClone(entry); delete state.content;
        return {key,state,from:offsets[i],to:offsets[i]+entry.content.length};
    });
    const segments = sources.flatMap(sourceSegments);
    const bookmarks = combineBookmarks(sources,offsets,content);
    target.content = content;
    target.ARCHIVE_LORE_start = Math.min(...segments.map(r=>r.start));
    target.ARCHIVE_LORE_end = Math.max(...segments.map(r=>r.end));
    target.ARCHIVE_LORE_collectedAt = fresh.ARCHIVE_LORE_collectedAt;
    target.ARCHIVE_LORE_dateCollection = {...batch};
    target[EVENT_FIELD] = bookmarks;
    target[SIMPLE_DATE_MEMORY] = {version:1,date,segments,lastFragment:{from:offsets.at(-1),to:content.length},undo:{batch:{...batch},before,afterHash:''}};
    if (freshKey !== targetKey) delete data.entries[freshKey];
    target[SIMPLE_DATE_MEMORY].undo.afterHash = digest(target);
    return String(target.uid??targetKey);
}

export function finishSimpleDateBatch(data,batch) {
    for (const entry of Object.values(data.entries)) {
        if (entry[SIMPLE_DATE_MEMORY]?.undo?.batch.id !== batch.id) continue;
        const undo = entry[SIMPLE_DATE_MEMORY].undo;
        if (!matchesDigest(entry)) throw Error('저장 직전에 날짜별 기억이 변경되었습니다.');
        undo.batch = {...batch}; entry.ARCHIVE_LORE_dateCollection = {...batch};
        undo.afterHash = digest(entry);
    }
}

/** Return restoration rows before deleting any selected entries. */
export function simpleDateRestorations(entry) {
    const state = entry?.[SIMPLE_DATE_MEMORY];
    if (!state) return null;
    if (!simpleDateUndoRange(entry) || !Array.isArray(state.undo.before) || !matchesDigest(entry))
        throw Error('이어 붙인 기억이 수집 후 수정되어 자동으로 되돌리지 않았습니다.');
    return state.undo.before.map(row=>{
        if (!row.state || row.state.ARCHIVE_LORE_chatId !== entry.ARCHIVE_LORE_chatId || !Number.isInteger(row.from) || !Number.isInteger(row.to)
            || row.from<0 || row.to<row.from || row.to>entry.content.length)
            throw Error('이어 붙이기 복원 정보가 올바르지 않습니다.');
        return {key:row.key,entry:{...structuredClone(row.state),content:entry.content.slice(row.from,row.to)}};
    });
}

export function simpleDateMessageIndices(entry) {
    const state = entry?.[SIMPLE_DATE_MEMORY];
    if (!state) return null;
    if (!Array.isArray(state.segments) || state.segments.some(r=>!Number.isInteger(r.start)||!Number.isInteger(r.end)||r.start<0||r.end<r.start))
        throw Error('날짜별 기억의 원본 메시지 범위를 확인해 주세요.');
    return [...new Set(state.segments.flatMap(r=>Array.from({length:r.end-r.start+1},(_,i)=>r.start+i)))].sort((a,b)=>a-b);
}

/** Keep reference context at one generated fragment while retaining the full stored day. */
export function simpleDateReferenceContent(entry) {
    const state = entry?.[SIMPLE_DATE_MEMORY], fragment = state?.lastFragment;
    if (fragment && Number.isInteger(fragment.from) && Number.isInteger(fragment.to)
        && fragment.from >= 0 && fragment.to > fragment.from && fragment.to <= entry.content?.length
        && matchesDigest(entry)) return entry.content.slice(fragment.from,fragment.to);
    return entry?.content || '';
}
