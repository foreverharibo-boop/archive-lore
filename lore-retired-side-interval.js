// SPDX-License-Identifier: AGPL-3.0-only
// Compatibility only: old settings and queued snapshots must not revive intervals.
export function removeSideIntervalTrigger(template) {
    if (template?.triggers && Object.hasOwn(template.triggers, 'onInterval')) {
        template.triggers = { ...template.triggers };
        delete template.triggers.onInterval;
    }
    if (template?.settings && Object.hasOwn(template.settings, 'intervalVisibleMessages')) {
        template.settings = { ...template.settings };
        delete template.settings.intervalVisibleMessages;
    }
    return template;
}

export function isRetiredSideIntervalRun(trigger, template) {
    if (trigger === 'onInterval') return true;
    // Old after-memory batches also included due interval-only templates.
    return trigger === 'onAfterMemory' && !!template?.triggers?.onInterval
        && !template.triggers?.onAfterMemory?.enabled;
}

export function isRetiredSideIntervalJob(job) {
    if (!['sidePrompt', 'sidePromptBatch'].includes(job?.type)) return false;
    const payload = job.payload || {};
    if (isRetiredSideIntervalRun(payload.trigger, payload.tpl)) return true;
    return job.type === 'sidePromptBatch' && Array.isArray(payload.items) && payload.items.length > 0
        && payload.items.every(item => isRetiredSideIntervalRun(payload.trigger, item?.tpl));
}
