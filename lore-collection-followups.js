// SPDX-License-Identifier: AGPL-3.0-only
// Both side executors share three slots. State and Core can each run one
// independent request after the memory checkpoint. On provider rate limits,
// temporarily share the original three slots across all follow-ups again.
const pools = new Map();
export const COLLECTION_LIMIT = 3;
export const collectionRunning = id => pools.has(id);

let limitedUntil = 0;
export function noteCollectionError(error) {
    for (const cause of [error, error?.cause]) {
        const status = cause?.status ?? cause?.statusCode ?? cause?.response?.status ?? cause?.code;
        if (Number(status) === 429 || cause?.category === 'rate-limit' ||
            /\b429\b|too many requests|rate limit exceeded/i.test(String(cause?.message || ''))) {
            limitedUntil = Date.now() + 5 * 60_000;
            return;
        }
    }
}

function createPool() {
    let active = 0;
    const waiting = new Set();
    return async (work, signal) => {
        if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
        if (active < COLLECTION_LIMIT) active++;
        else {
            await new Promise((resolve, reject) => {
                const cancel = () => {
                    waiting.delete(wake);
                    reject(new DOMException('Cancelled', 'AbortError'));
                };
                const wake = () => {
                    signal?.removeEventListener('abort', cancel);
                    resolve();
                };
                waiting.add(wake);
                signal?.addEventListener('abort', cancel, {once:true});
            });
        }
        try {
            if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
            return await work();
        } finally {
            const next = waiting.values().next().value;
            if (next) {
                waiting.delete(next);
                next(); // Hand off the occupied slot directly.
            } else active--;
        }
    };
}

export async function runCollectionSide(id, signal, work) {
    const pool = pools.get(id);
    try {
        return await (pool ? pool(work, signal) : work());
    } catch (error) {
        if (id) noteCollectionError(error);
        throw error;
    }
}

export async function runCollectionFollowups(id, state, core, sides) {
    if (!id) {
        await state();
        await core();
        await sides();
        return;
    }
    const pool = createPool();
    pools.set(id, pool);
    try {
        // Side dispatch itself holds no slot. Each side request acquires one.
        // A failed sibling must never release the collection while others run.
        const analyze = Date.now() < limitedUntil ? pool : async work => work();
        const results = await Promise.allSettled([analyze(state), analyze(core), Promise.resolve().then(sides)]);
        const failure = results.find(result => result.status === 'rejected');
        if (failure) throw failure.reason;
    } finally {
        // The queue keeps its own per-collection limit after dispatch.
        pools.delete(id);
    }
}
