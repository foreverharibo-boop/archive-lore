// SPDX-License-Identifier: AGPL-3.0-only
// Sharing a budget with both side executors keeps the peak at the three
// requests already possible with all built-in sides enabled. Job snapshots
// stay cloneable: they carry the existing receipt id, never a callback.
const pools = new Map();
const LIMIT = 3;

function createPool() {
    let active = 0;
    const waiting = new Set();
    return async (work, signal) => {
        if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
        if (active < LIMIT) active++;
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

export function runCollectionSide(id, signal, work) {
    const pool = pools.get(id);
    return pool ? pool(work, signal) : work();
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
        const results = await Promise.allSettled([pool(state), pool(core), Promise.resolve().then(sides)]);
        const failure = results.find(result => result.status === 'rejected');
        if (failure) throw failure.reason;
    } finally {
        // Queued sides may outlive dispatch. Once state and core have settled
        // the three built-in sides alone cannot exceed the limit.
        pools.delete(id);
    }
}
