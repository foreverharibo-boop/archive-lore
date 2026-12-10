// SPDX-License-Identifier: AGPL-3.0-only

// Compatibility guards only. Retired snapshots must never start a new AI request.
export function isRetiredMemoryAssistanceTemplate(template, key = template?.key) {
    return key === 'clip-review' || template?.key === 'clip-review' || template?.specialKind === 'clipReview';
}

export function isRetiredMemoryAssistanceJob(job) {
    if (job?.type === 'memoryAssistance') return true;
    if (job?.type === 'sidePrompt') return isRetiredMemoryAssistanceTemplate(job.payload?.tpl);
    if (job?.type === 'sidePromptBatch') {
        const items = job.payload?.items;
        return Array.isArray(items) && items.length > 0
            && items.every(item => isRetiredMemoryAssistanceTemplate(item?.tpl));
    }
    return false;
}

// This document contains prompt configuration, never lorebook entries or reports.
export function retireMemoryAssistanceTemplates(data) {
    const retiredKeys = new Set(['clip-review']);
    for (const [key, template] of Object.entries(data.prompts || {})) {
        if (!isRetiredMemoryAssistanceTemplate(template, key)) continue;
        retiredKeys.add(key);
        if (template?.key) retiredKeys.add(template.key);
        delete data.prompts[key];
    }
    for (const set of Object.values(data.sets || {})) {
        if (Array.isArray(set?.items)) set.items = set.items.filter(item => !retiredKeys.has(item?.promptKey));
    }
    return data;
}
