// SPDX-License-Identifier: AGPL-3.0-only
// Keep whole messages and story-date labels. Every probe includes the actual
// prompt and previous memories; a later chunk is measured after earlier saves.
export function clipCollectionDates(ranges, start, end) {
    return ranges.filter(r => r.end >= start && r.start <= end)
        .map(r => ({...r, start: Math.max(start, r.start), end: Math.min(end, r.end)}));
}

export async function fitCollectionChunk({messages, end, threshold, prepare, assertCurrent}) {
    const budget = Math.floor(threshold * 0.95);
    // Probe each boundary once. Keep only the best fitting scene instead
    // of retaining every intermediate prompt and transcript on mobile.
    const probe = async count => {
        assertCurrent();
        const chunkEnd = count === messages.length ? end : messages[count - 1].id;
        const prepared = await prepare(chunkEnd);
        assertCurrent();
        if (!Number.isFinite(prepared.tokenEstimate?.total)) throw Error('수집 토큰 수를 확인하지 못했습니다.');
        return {...prepared, end: chunkEnd};
    };
    if (!messages.length || !(budget > 0)) throw Error('수집할 메시지와 토큰 기준을 확인해 주세요.');
    let best = await probe(messages.length);
    if (best.tokenEstimate.total <= budget) return best;
    if (messages.length > 1) best = await probe(1);
    if (best.tokenEstimate.total > budget) {
        const error = Error(`메시지 #${messages[0].id} 하나와 수집 프롬프트·이전 기억만으로 토큰 기준을 넘었습니다. 해당 메시지를 나누거나 일반 모드에서 이전 기억 수와 프롬프트를 줄여 주세요. 저장된 앞 구간은 유지됩니다.`);
        error.name = 'CollectionChunkSizeError';
        throw error;
    }
    let low = 2, high = messages.length - 1;
    while (low <= high) {
        const mid = Math.floor((low + high) / 2), candidate = await probe(mid);
        if (candidate.tokenEstimate.total <= budget) { best = candidate; low = mid + 1; }
        else high = mid - 1;
    }
    return best;
}

export async function runCollectionChunks({start, end, collect, assertCurrent}) {
    let cursor = start, chunks = 0, saved = 0;
    while (cursor <= end) {
        assertCurrent();
        const result = await collect(cursor, end, chunks + 1);
        if (!result || !Number.isInteger(result.end) || result.end < cursor || result.end > end)
            throw Error('나눠 수집이 중단되었습니다. 오류를 확인한 뒤 다시 누르면 저장된 구간 다음부터 이어집니다.');
        cursor = result.end + 1;
        saved += result.saved;
        chunks++;
    }
    return {saved, total: saved, chunks};
}

/** Automatic splitting being enabled does not imply a split actually occurred. */
export function isSplitCollectionChunk(batch, fittedEnd) {
    return batch?.autoSplit === true && (batch.number > 1 || fittedEnd < batch.end);
}
