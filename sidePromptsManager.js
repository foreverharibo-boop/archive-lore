import { isRetiredMemoryAssistanceTemplate, retireMemoryAssistanceTemplates } from './retiredMemoryAssistance.js';
import { excludedSidePromptKeys } from './lore-side-search.js';
import { archiveSideTemplates } from './lore-side-presets.js';
import { migrateSideDefaults } from './lore-side-default-migration.js';
// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

import { getRequestHeaders } from '../../../../script.js';
import { sha256 } from '../../../../lib.js';
import { FILE_NAMES, SCHEMA } from './constants.js';
import { t as __st_t_tag, translate } from '../../../i18n.js';
import { applySidePromptMacros, collectTemplateRuntimeMacros, hasTemplateRuntimeMacros } from './sidePromptMacros.js';

const MODULE_NAME = 'STMemoryBooks-SidePromptsManager';
const SIDE_PROMPTS_FILE = FILE_NAMES.SIDE_PROMPTS_FILE;


/**
 * In-memory cache of loaded side prompts
 * @type {Object|null}
 */
let cachedDoc = null;
let loadingDoc = null;
let searchExclusions = [];
export const getSideSearchExclusions = () => [...searchExclusions];
function updateSearchExclusions(doc) {
    const next = excludedSidePromptKeys(Object.values(doc?.prompts || {}));
    const changed = JSON.stringify(next) !== JSON.stringify(searchExclusions);
    searchExclusions = next;
    if (changed && globalThis.archiveLoreFork) {
        globalThis.archiveLoreSearch?.clearPrompts();
        globalThis.archiveLoreSearch?.controller.clearRecall();
    }
}

/**
 * Generate ISO timestamp
 */
function nowIso() {
    return new Date().toISOString();
}

/**
 * Safe slug from name
 */
function safeSlug(str) {
    return String(str || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .substring(0, 50) || 'sideprompt';
}

function makeSetItemId() {
    return `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeSetItem(item) {
    const promptKey = String(item?.promptKey || '').trim();
    const runtimeMacros = {};
    if (item?.runtimeMacros && typeof item.runtimeMacros === 'object') {
        for (const [token, value] of Object.entries(item.runtimeMacros)) {
            if (typeof token === 'string' && token.startsWith('{{') && token.endsWith('}}')) {
                runtimeMacros[token] = String(value ?? '');
            }
        }
    }

    return {
        id: String(item?.id || '').trim() || makeSetItemId(),
        promptKey,
        label: String(item?.label || '').trim(),
        runtimeMacros,
    };
}

function normalizeSet(raw, key, ts = nowIso()) {
    const name = String(raw?.name || '').trim() || translate('Untitled Side Prompt Set', 'STMemoryBooks_UntitledSidePromptSet');
    return {
        key,
        name,
        items: Array.isArray(raw?.items)
            ? raw.items.map(normalizeSetItem).filter(item => item.promptKey)
            : [],
        createdAt: raw?.createdAt || ts,
        updatedAt: raw?.updatedAt || ts,
    };
}

function normalizeDoc(data) {
    if (!data || typeof data !== 'object') return data;
    if (!data.sets || typeof data.sets !== 'object' || Array.isArray(data.sets)) {
        data.sets = {};
    }

    const normalizedSets = {};
    for (const [key, set] of Object.entries(data.sets || {})) {
        const finalKey = String(set?.key || key || '').trim();
        if (!finalKey) continue;
        normalizedSets[finalKey] = normalizeSet(set, finalKey, set?.updatedAt || nowIso());
    }
    data.sets = normalizedSets;
    retireMemoryAssistanceTemplates(data);
    return data;
}

function normalizeTemplateTriggers(next) {
    const hadExplicitTriggers = next.triggers && typeof next.triggers === 'object';
    next.triggers = hadExplicitTriggers
        ? { ...next.triggers }
        : { commands: ['sideprompt'] };

    if (next.triggers.onInterval) {
        const vis = Math.max(1, Number(next.triggers.onInterval.visibleMessages ?? 50));
        next.triggers.onInterval = { visibleMessages: vis };
    }
    if (next.triggers.onAfterMemory) {
        next.triggers.onAfterMemory = { enabled: !!next.triggers.onAfterMemory.enabled };
    }
    if ('commands' in next.triggers) {
        if (Array.isArray(next.triggers.commands)) {
            next.triggers.commands = next.triggers.commands.filter(x => typeof x === 'string' && x.trim());
        } else {
            next.triggers.commands = [];
        }
    } else if (!hadExplicitTriggers) {
        next.triggers.commands = ['sideprompt'];
    }

    const strippedAutoTriggers = [];
    if (hasTemplateRuntimeMacros(next)) {
        if (next.triggers.onInterval) {
            delete next.triggers.onInterval;
            strippedAutoTriggers.push('onInterval');
        }
        if (next.triggers.onAfterMemory) {
            delete next.triggers.onAfterMemory;
            strippedAutoTriggers.push('onAfterMemory');
        }
        if (!next.triggers.commands.some(c => String(c).toLowerCase() === 'sideprompt')) {
            next.triggers.commands.push('sideprompt');
        }
    }

    return { strippedAutoTriggers };
}

/**
 * Validate V2 document structure (triggers-based)
 */
function validateSidePromptsFileV2(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
    if (typeof data.version !== 'number') return false;
    if (!data.prompts || typeof data.prompts !== 'object' || Array.isArray(data.prompts)) return false;

    for (const [key, p] of Object.entries(data.prompts)) {
        if (!p || typeof p !== 'object' || Array.isArray(p)) return false;
        if (p.key !== key) return false;
        if (typeof p.name !== 'string' || !p.name.trim()) return false;
        if (typeof p.enabled !== 'boolean') return false;
        if (typeof p.prompt !== 'string') return false;
        if (!p.settings || typeof p.settings !== 'object' || Array.isArray(p.settings)) return false;
        if (p.specialKind != null && typeof p.specialKind !== 'string') return false;

        // triggers must exist in v2
        if (!p.triggers || typeof p.triggers !== 'object' || Array.isArray(p.triggers)) return false;

        // onInterval validation (optional)
        if (p.triggers.onInterval != null) {
            const oi = p.triggers.onInterval;
            if (typeof oi !== 'object') return false;
            const vis = Number(oi.visibleMessages);
            if (!Number.isFinite(vis) || vis < 1) return false;
        }

        // onAfterMemory validation (optional)
        if (p.triggers.onAfterMemory != null) {
            const oam = p.triggers.onAfterMemory;
            if (typeof oam !== 'object') return false;
            if (typeof oam.enabled !== 'boolean') return false;
        }

        // commands validation (optional)
        if (p.triggers.commands != null) {
            if (!Array.isArray(p.triggers.commands)) return false;
            for (const c of p.triggers.commands) {
                if (typeof c !== 'string' || !c.trim()) return false;
            }
        }
    }

    if (data.sets != null) {
        if (typeof data.sets !== 'object' || Array.isArray(data.sets)) return false;
        for (const [key, set] of Object.entries(data.sets)) {
            if (!set || typeof set !== 'object') return false;
            if (set.key !== key) return false;
            if (typeof set.name !== 'string' || !set.name.trim()) return false;
            if (!Array.isArray(set.items)) return false;
            for (const item of set.items) {
                if (!item || typeof item !== 'object') return false;
                if (typeof item.id !== 'string' || !item.id.trim()) return false;
                if (typeof item.promptKey !== 'string' || !item.promptKey.trim()) return false;
                if (item.label != null && typeof item.label !== 'string') return false;
                if (item.runtimeMacros != null) {
                    if (typeof item.runtimeMacros !== 'object' || Array.isArray(item.runtimeMacros)) return false;
                    for (const [token, value] of Object.entries(item.runtimeMacros)) {
                        if (typeof token !== 'string' || !token.startsWith('{{') || !token.endsWith('}}')) return false;
                        if (typeof value !== 'string') return false;
                    }
                }
            }
        }
    }

    return true;
}

/**
 * Quick check if data looks like V1 (type-based) structure
 */
function looksLikeV1(data) {
    if (!data || typeof data !== 'object') return false;
    if (!data.prompts || typeof data.prompts !== 'object' || Array.isArray(data.prompts)) return false;
    // Do not reinterpret a damaged V2 or a mixed document as legacy data.
    if (!Object.entries(data.prompts).every(([key, p]) => p && typeof p === 'object'
        && p.key === key && typeof p.name === 'string' && p.name.trim()
        && typeof p.prompt === 'string' && typeof p.enabled === 'boolean'
        && p.settings && typeof p.settings === 'object' && !Array.isArray(p.settings)
        && typeof p.type === 'string' && !('triggers' in p))) return false;

    // If any prompt has "type" and no "triggers", treat as V1
    return Object.values(data.prompts).some((p) => p && typeof p === 'object' && 'type' in p && !('triggers' in p));
}

/**
 * Migrate V1 (type-based) document to V2 (triggers-based)
 */
function migrateV1toV2(v1) {
    const createdAt = nowIso();
    const v2 = {
        ...v1,
        version: Math.max(2, Number(v1.version || 1) + 1),
        prompts: {},
        sets: v1.sets || {},
    };

    for (const [key, p] of Object.entries(v1.prompts || {})) {
        const next = {
            ...p,
            key,
            name: String(p.name || 'Side Prompt'),
            enabled: !!p.enabled,
            prompt: String(p.prompt != null
                ? p.prompt
                : translate('This is a placeholder prompt.', 'STMemoryBooks_SidePrompt_PlaceholderPrompt')),
            responseFormat: String(p.responseFormat || ''),
            settings: { ...(p.settings || {}) },
            createdAt: p.createdAt || createdAt,
            updatedAt: createdAt,
            triggers: {
                onInterval: undefined,
                onAfterMemory: undefined,
                commands: ['sideprompt'],
            },
        };

        // Map types to triggers
        const type = String(p.type || '').toLowerCase();
        if (type === 'tracker') {
            const intervalVisibleMessages = Math.max(1, Number(p.settings?.intervalVisibleMessages ?? 50));
            next.triggers.onInterval = { visibleMessages: intervalVisibleMessages };
            // trackers don't need after-memory by default
        } else if (type === 'plotpoints') {
            const withMemories = !!(p.settings?.withMemories ?? true);
            next.triggers.onAfterMemory = { enabled: !!withMemories };
        } else if (type === 'scoreboard') {
            const withMemories = !!(p.settings?.withMemories ?? false);
            if (withMemories) {
                next.triggers.onAfterMemory = { enabled: true };
            }
            // scoreboard is primarily manual; commands already filled
        } else {
            // Unknown type: leave only manual command trigger
        }

        v2.prompts[key] = next;
    }

    return v2;
}

/**
 * Default built-in templates
 */
function getBuiltinTemplates() {
    return archiveSideTemplates(translate, nowIso());
}

/**
 * Create a new base document (V2)
 */
function createBaseDoc() {
    return {
        version: Math.max(2, SCHEMA.CURRENT_VERSION ?? 2),
        prompts: {},
        sets: {},
    };
}

/**
 * Save document to server
 */
async function saveDoc(doc) {
    const json = JSON.stringify(doc, null, 2);
    const base64 = btoa(unescape(encodeURIComponent(json)));

    const res = await fetch('/api/files/upload', {
        method: 'POST',
        credentials: 'include',
        headers: getRequestHeaders(),
        body: JSON.stringify({
            name: SIDE_PROMPTS_FILE,
            data: base64,
        }),
    });

    if (!res.ok) {
        throw new Error(__st_t_tag`Failed to save side prompts: ${res.status} ${res.statusText}`);
    }

    cachedDoc = doc;
    updateSearchExclusions(doc);
    console.log(`${MODULE_NAME}: ${translate('Side prompts saved successfully', 'STMemoryBooks_SidePromptsSaved')}`);
}

/**
 * Load document; initialize only on 404 and reject invalid files without writing.
 */
export async function loadSidePrompts() {
    if (cachedDoc) return cachedDoc;
    if (!loadingDoc) loadingDoc = loadSidePromptsDocument().finally(() => { loadingDoc = null; });
    return loadingDoc;
}

async function loadSidePromptsDocument() {
    const res = await fetch(`/user/files/${SIDE_PROMPTS_FILE}`, {
        method: 'GET', credentials: 'include', headers: getRequestHeaders(),
    });
    let data, before;
    if (res.status === 404) {
        data = createBaseDoc();
    } else {
        if (!res.ok) throw new Error(translate('Could not load side prompts. Existing data was not changed.', 'ArchiveLore_Side_LoadFailed') + ' (' + res.status + ')');
        // Parse/validation failures must never fall back to uploading default content.
        const parsed = JSON.parse(await res.text());
        before = JSON.stringify(parsed);
        if (validateSidePromptsFileV2(parsed)) data = parsed;
        else if (looksLikeV1(parsed)) {
            data = migrateV1toV2(parsed);
            if (!validateSidePromptsFileV2(data)) throw new Error(translate('Invalid side prompt file. Existing data was not changed.', 'ArchiveLore_Side_InvalidFile'));
        } else throw new Error(translate('Invalid side prompt file. Existing data was not changed.', 'ArchiveLore_Side_InvalidFile'));
    }
    data = normalizeDoc(data);
    data = await migrateSideDefaults(data, { translate, now: nowIso(), hash: sha256 }) || data;
    if (JSON.stringify(data) !== before) await saveDoc(data);
    cachedDoc = data;
    updateSearchExclusions(data);
    return cachedDoc;
}

/**
 * First-run init to ensure file exists
 */
export async function firstRunInitIfMissing() {
    await loadSidePrompts();
    return true;
}

/**
 * List templates in stable creation order (updates never move a row).
 */
export async function listTemplates() {
    const data = await loadSidePrompts();
    return Object.values(data.prompts).sort((a, b) =>
        String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
}

/**
 * Get template by key
 */
export async function getTemplate(key) {
    const data = await loadSidePrompts();
    return data.prompts[key] || null;
}

/**
 * List all side prompt sets (sorted by updatedAt desc)
 */
export async function listSets() {
    const data = await loadSidePrompts();
    const list = Object.values(data.sets || {});
    list.sort((a, b) => {
        const at = a.updatedAt || a.createdAt || '';
        const bt = b.updatedAt || b.createdAt || '';
        return bt.localeCompare(at);
    });
    return list;
}

/**
 * Get a side prompt set by key
 */
export async function getSet(key) {
    const data = await loadSidePrompts();
    return data.sets?.[key] || null;
}

/**
 * Find a side prompt set by display name/key/slug
 */
export async function findSetByName(name) {
    const data = await loadSidePrompts();
    const raw = String(name || '').trim();
    if (!raw) return null;

    const targetLower = raw.toLowerCase();
    const targetSlug = safeSlug(raw);
    const sets = Object.values(data.sets || {});

    for (const set of sets) {
        const nameLower = String(set.name || '').toLowerCase();
        const keyLower = String(set.key || '').toLowerCase();
        const nameSlug = safeSlug(set.name || '');
        if (nameLower === targetLower || keyLower === targetLower || nameSlug === targetSlug) {
            return set;
        }
    }

    for (const set of sets) {
        const nameLower = String(set.name || '').toLowerCase();
        const keyLower = String(set.key || '').toLowerCase();
        const nameSlug = safeSlug(set.name || '');
        if (nameLower.startsWith(targetLower) || nameSlug.startsWith(targetSlug) || keyLower.startsWith(targetLower)) {
            return set;
        }
    }

    return null;
}

/**
 * Find template by display name (case-insensitive), preferring exact match
 */
export async function findTemplateByName(name) {
    const data = await loadSidePrompts();
    const raw = String(name || '').trim();
    if (!raw) return null;

    const targetLower = raw.toLowerCase();
    const targetSlug = safeSlug(raw);
    const targetNorm = targetLower.replace(/[^a-z0-9]+/g, ' ').trim();

    const templates = Object.values(data.prompts);

    // 1) Exact matches: name, key, or slug
    for (const p of templates) {
        const nameLower = String(p.name || '').toLowerCase();
        const keyLower = String(p.key || '').toLowerCase();
        const nameSlug = safeSlug(p.name || '');
        if (nameLower === targetLower || keyLower === targetLower || nameSlug === targetSlug) {
            return p;
        }
    }

    // 2) Starts-with matches: name, slug, or key
    for (const p of templates) {
        const nameLower = String(p.name || '').toLowerCase();
        const keyLower = String(p.key || '').toLowerCase();
        const nameSlug = safeSlug(p.name || '');
        if (nameLower.startsWith(targetLower) || nameSlug.startsWith(targetSlug) || keyLower.startsWith(targetLower)) {
            return p;
        }
    }

    // 3) Contains matches with normalization tolerance
    for (const p of templates) {
        const nameLower = String(p.name || '').toLowerCase();
        const nameSlug = safeSlug(p.name || '');
        const nameNorm = nameLower.replace(/[^a-z0-9]+/g, ' ').trim();
        if (
            nameLower.includes(targetLower) ||
            nameSlug.includes(targetSlug) ||
            (targetNorm && nameNorm.includes(targetNorm))
        ) {
            return p;
        }
    }

    return null;
}

/**
 * Create or update a template (v2)
 */
export async function upsertTemplate(input) {
    if (isRetiredMemoryAssistanceTemplate(input)) {
        throw new Error(__st_t_tag`Template "${input.key}" not found`);
    }
    const data = await loadSidePrompts();
    const isNew = !input.key;
    const ts = nowIso();

    // Determine final display name with safe default
    const requestedName = String(input.name ?? '').trim();
    const cur = isNew ? null : data.prompts[input.key];
    const finalName = requestedName || (isNew ? translate('Untitled Side Prompt', 'STMemoryBooks_UntitledSidePrompt') : (cur?.name || translate('Untitled Side Prompt', 'STMemoryBooks_UntitledSidePrompt')));

    // Determine key (preserve existing on edit; generate unique on create)
    let key;
    if (input.key) {
        key = input.key;
    } else {
        const base = safeSlug(finalName || translate('Untitled Side Prompt', 'STMemoryBooks_UntitledSidePrompt'));
        let candidate = base;
        let suffix = 2;
        while (data.prompts[candidate]) {
            candidate = safeSlug(`${finalName} ${suffix}`);
            suffix++;
        }
        key = candidate;
    }

    if (isRetiredMemoryAssistanceTemplate(input, key)) {
        throw new Error(__st_t_tag`Template "${key}" not found`);
    }
    const prev = data.prompts[key];
    const isEnabledOnlyUpdate = !!prev
        && typeof input.enabled === 'boolean'
        && Object.keys(input).every(field => field === 'key' || field === 'enabled');
    const next = isEnabledOnlyUpdate
        ? { ...prev, enabled: input.enabled, updatedAt: ts }
        : {
            ...prev,
            ...(prev?.archiveLoreBuiltin ? { archiveLoreBuiltin: prev.archiveLoreBuiltin } : {}),
            archiveLoreUserOwned: true,
            key,
            name: finalName,
            enabled: typeof input.enabled === 'boolean' ? input.enabled : (prev?.enabled ?? false),
            prompt: String(input.prompt != null
                ? input.prompt
                : (prev?.prompt || translate('This is a placeholder prompt.', 'STMemoryBooks_SidePrompt_PlaceholderPrompt'))),
            responseFormat: String(input.responseFormat != null ? input.responseFormat : (prev?.responseFormat || '')),
            ...(input.specialKind || prev?.specialKind ? { specialKind: String(input.specialKind || prev.specialKind) } : {}),
            settings: { ...(prev?.settings || {}), ...(input.settings || {}) },
            triggers: input.triggers ? input.triggers : (prev?.triggers || { commands: ['sideprompt'] }),
            createdAt: prev?.createdAt || ts,
            updatedAt: ts,
        };

    if (!isEnabledOnlyUpdate) normalizeTemplateTriggers(next);

    data.prompts[key] = next;
    try {
        await saveDoc(data);
    } catch (error) {
        if (prev) data.prompts[key] = prev;
        else delete data.prompts[key];
        throw error;
    }
    return key;
}

/**
 * Create or update a side prompt set
 */
export async function upsertSet(input) {
    const data = await loadSidePrompts();
    if (!data.sets || typeof data.sets !== 'object') data.sets = {};
    const isNew = !input.key;
    const ts = nowIso();
    const requestedName = String(input.name ?? '').trim();
    const cur = isNew ? null : data.sets[input.key];
    const finalName = requestedName || (isNew ? translate('Untitled Side Prompt Set', 'STMemoryBooks_UntitledSidePromptSet') : (cur?.name || translate('Untitled Side Prompt Set', 'STMemoryBooks_UntitledSidePromptSet')));

    let key;
    if (input.key) {
        key = input.key;
    } else {
        const base = safeSlug(finalName || translate('Untitled Side Prompt Set', 'STMemoryBooks_UntitledSidePromptSet'));
        let candidate = base;
        let suffix = 2;
        while (data.sets[candidate]) {
            candidate = safeSlug(`${finalName} ${suffix}`);
            suffix++;
        }
        key = candidate;
    }

    const prev = data.sets[key];
    const next = normalizeSet({
        key,
        name: finalName,
        items: Array.isArray(input.items) ? input.items : (prev?.items || []),
        createdAt: prev?.createdAt || ts,
        updatedAt: ts,
    }, key, ts);

    data.sets[key] = next;
    await saveDoc(data);
    return key;
}

/**
 * Duplicate a side prompt set
 */
export async function duplicateSet(sourceKey) {
    const data = await loadSidePrompts();
    const src = data.sets?.[sourceKey];
    if (!src) throw new Error(__st_t_tag`Set "${sourceKey}" not found`);

    const base = __st_t_tag`${src.name} (Copy)`;
    let key = safeSlug(base);
    let suffix = 2;
    while (data.sets[key]) {
        key = safeSlug(`${base} ${suffix}`);
        suffix++;
    }

    const ts = nowIso();
    data.sets[key] = normalizeSet({
        ...src,
        key,
        name: base,
        items: (src.items || []).map(item => ({ ...item, id: makeSetItemId() })),
        createdAt: ts,
        updatedAt: ts,
    }, key, ts);
    await saveDoc(data);
    return key;
}

/**
 * Remove a side prompt set
 */
export async function removeSet(key) {
    const data = await loadSidePrompts();
    if (!data.sets?.[key]) throw new Error(__st_t_tag`Set "${key}" not found`);
    delete data.sets[key];
    await saveDoc(data);
}

/**
 * Duplicate a template
 */
export async function duplicateTemplate(sourceKey) {
    const data = await loadSidePrompts();
    const src = data.prompts[sourceKey];
    if (!src) throw new Error(__st_t_tag`Template "${sourceKey}" not found`);

    let base = __st_t_tag`${src.name} (Copy)`;
    let key = safeSlug(base);
    let suffix = 2;
    while (data.prompts[key]) {
        key = safeSlug(`${base} ${suffix}`);
        suffix++;
    }

    const ts = nowIso();
    data.prompts[key] = {
        ...src,
        archiveLoreUserOwned: true,
        key,
        name: base,
        createdAt: ts,
        updatedAt: ts,
    };
    await saveDoc(data);
    return key;
}

/**
 * Remove a template
 */
export async function removeTemplate(key) {
    const data = await loadSidePrompts();
    if (!data.prompts[key]) throw new Error(__st_t_tag`Template "${key}" not found`);
    delete data.prompts[key];
    await saveDoc(data);
}

function resolveSetItemRuntimeMacros(item, commandRuntimeMacros = {}) {
    const resolved = {};
    for (const [token, value] of Object.entries(item?.runtimeMacros || {})) {
        resolved[token] = applySidePromptMacros(String(value ?? ''), commandRuntimeMacros);
    }
    return resolved;
}

function uniqueTokens(values = []) {
    const seen = new Set();
    const out = [];
    for (const value of values) {
        if (seen.has(value)) continue;
        seen.add(value);
        out.push(value);
    }
    return out;
}

/**
 * Collect required runtime macros for a set after applying stored per-item macros.
 */
export async function collectSetRuntimeMacros(setKeyOrSet, commandRuntimeMacros = {}) {
    const data = await loadSidePrompts();
    const set = typeof setKeyOrSet === 'string'
        ? data.sets?.[setKeyOrSet]
        : setKeyOrSet;
    if (!set) return [];

    const required = [];
    for (const item of set.items || []) {
        const tpl = data.prompts?.[item.promptKey];
        if (!tpl) continue;
        const itemRuntimeMacros = {
            ...commandRuntimeMacros,
            ...resolveSetItemRuntimeMacros(item, commandRuntimeMacros),
        };
        required.push(...collectTemplateRuntimeMacros(tpl, itemRuntimeMacros));
    }
    return uniqueTokens(required);
}

/**
 * Resolve a set to runnable side prompt items.
 */
export async function resolveSetItemsForRun(setKey, commandRuntimeMacros = {}, options = {}) {
    const data = await loadSidePrompts();
    const set = data.sets?.[setKey] || null;
    const allowUnresolved = !!options.allowUnresolved;
    const runnable = [];
    const skipped = [];

    if (!set) {
        return { set: null, runnable, skipped: [{ reason: 'missing-set', setKey }] };
    }

    for (const item of set.items || []) {
        const tpl = data.prompts?.[item.promptKey];
        if (!tpl) {
            skipped.push({ reason: 'missing-template', item });
            continue;
        }

        if (!tpl.enabled) continue;

        const runtimeMacros = {
            ...commandRuntimeMacros,
            ...resolveSetItemRuntimeMacros(item, commandRuntimeMacros),
        };
        const missingRuntimeMacros = collectTemplateRuntimeMacros(tpl, runtimeMacros);
        if (missingRuntimeMacros.length > 0 && !allowUnresolved) {
            skipped.push({ reason: 'missing-macros', item, tpl, missingRuntimeMacros });
            continue;
        }

        const effectiveTpl = { ...tpl };
        const label = String(item.label || '').trim();
        if (label && !String(effectiveTpl?.settings?.lorebook?.entryTitleOverride || '').trim()) {
            effectiveTpl.settings = { ...(effectiveTpl.settings || {}) };
            effectiveTpl.settings.lorebook = { ...(effectiveTpl.settings.lorebook || {}), entryTitleOverride: label };
        }

        runnable.push({
            set,
            item,
            tpl: effectiveTpl,
            baseTpl: tpl,
            runtimeMacros,
            missingRuntimeMacros,
            name: label ? `${set.name}: ${label}` : `${set.name}: ${tpl.name}`,
        });
    }

    return { set, runnable, skipped };
}

/**
 * Export current doc JSON
 */
export async function exportToJSON() {
    const data = await loadSidePrompts();
    return JSON.stringify(data, null, 2);
}

/**
 * Import JSON (additively merges into existing prompts; does not overwrite)
 */
export async function importFromJSON(jsonString) {
    const parsed = JSON.parse(jsonString);

    // Accept either strict V2 or migrate V1 on import
    let incoming = null;
    if (validateSidePromptsFileV2(parsed)) {
        incoming = parsed;
    } else if (looksLikeV1(parsed)) {
        incoming = migrateV1toV2(parsed);
    } else {
        throw new Error(translate('Invalid side prompts file structure', 'STMemoryBooks_InvalidSidePromptsJSON'));
    }

    incoming = normalizeDoc(incoming);

    // Load existing and merge additively
    const existing = await loadSidePrompts();
    const merged = {
        ...existing,
        version: Math.max(2, Number(existing.version ?? 2), Number(incoming.version ?? 2)),
        prompts: { ...existing.prompts },
        sets: { ...(existing.sets || {}) },
    };

    // Utility to ensure a unique key in merged.prompts without overwriting existing entries
    const ensureUniqueKey = (desiredKey, name) => {
        const baseName = String(name || '').trim() || desiredKey || 'sideprompt';
        const base = safeSlug(baseName);
        let candidate = desiredKey && !merged.prompts[desiredKey] ? desiredKey : base;
        if (!candidate) candidate = 'sideprompt';
        let suffix = 2;
        while (merged.prompts[candidate]) {
            candidate = safeSlug(`${baseName} ${suffix}`);
            suffix++;
        }
        return candidate;
    };
    const ensureUniqueSetKey = (desiredKey, name) => {
        const baseName = String(name || '').trim() || desiredKey || 'sideprompt-set';
        const base = safeSlug(baseName);
        let candidate = desiredKey && !merged.sets[desiredKey] ? desiredKey : base;
        if (!candidate) candidate = 'sideprompt-set';
        let suffix = 2;
        while (merged.sets[candidate]) {
            candidate = safeSlug(`${baseName} ${suffix}`);
            suffix++;
        }
        return candidate;
    };

    let added = 0;
    let renamed = 0;
    let setsAdded = 0;
    let setsRenamed = 0;
    const strippedDetails = [];
    const promptKeyMap = new Map();

    for (const [key, p] of Object.entries(incoming.prompts || {})) {
        // If an entry with the same key already exists, do not overwrite; add with a new unique key
        const finalKey = merged.prompts[key] ? ensureUniqueKey(null, p?.name || key) : key;
        if (finalKey !== key) {
            renamed++;
        }
        promptKeyMap.set(key, finalKey);

        const ts = nowIso();
        const next = {
            key: finalKey,
            archiveLoreUserOwned: true,
            name: String(p.name || 'Side Prompt'),
            enabled: !!p.enabled,
            prompt: String(p.prompt != null
                ? p.prompt
                : translate('This is a placeholder prompt.', 'STMemoryBooks_SidePrompt_PlaceholderPrompt')),
            responseFormat: String(p.responseFormat || ''),
            settings: { ...(p.settings || {}) },
            triggers: p.triggers ? { ...p.triggers } : { commands: ['sideprompt'] },
            createdAt: p.createdAt || ts,
            updatedAt: ts,
        };

        const { strippedAutoTriggers } = normalizeTemplateTriggers(next);
        if (strippedAutoTriggers.length > 0) {
            strippedDetails.push({
                name: next.name,
                triggers: strippedAutoTriggers,
            });
        }

        merged.prompts[finalKey] = next;
        added++;
    }

    for (const [key, set] of Object.entries(incoming.sets || {})) {
        const finalKey = merged.sets[key] ? ensureUniqueSetKey(null, set?.name || key) : key;
        if (finalKey !== key) {
            setsRenamed++;
        }

        const ts = nowIso();
        const next = normalizeSet({
            ...set,
            key: finalKey,
            items: (set.items || []).map(item => ({
                ...item,
                id: makeSetItemId(),
                promptKey: promptKeyMap.get(item.promptKey) || item.promptKey,
            })),
            createdAt: set.createdAt || ts,
            updatedAt: ts,
        }, finalKey, ts);
        merged.sets[finalKey] = next;
        setsAdded++;
    }

    await saveDoc(merged);
    return { added, renamed, setsAdded, setsRenamed, strippedDetails };
}

/**
 * Recreate built-in Side Prompts by overwriting only the built-in keys with
 * the current-locale versions from getBuiltinTemplates().
 * Destructive for built-ins: resets their content, triggers, and settings to defaults.
 * User-created prompts (non built-in keys) are untouched.
 * @param {'overwrite'} mode - Only 'overwrite' is supported.
 * @returns {Promise<{ replaced: number }>} Count of built-in entries overwritten.
 */
export async function recreateBuiltInSidePrompts(mode = 'overwrite') {
    if (mode !== 'overwrite') {
        console.warn(`${MODULE_NAME}: Unsupported mode for recreateBuiltInSidePrompts: ${mode}; defaulting to 'overwrite'`);
    }

    const doc = await loadSidePrompts();
    const builtins = getBuiltinTemplates();
    const builtinKeys = Object.keys(builtins || {});
    let replaced = 0;

    if (!doc || !doc.prompts || typeof doc.prompts !== 'object') {
        throw new Error(translate('Invalid side prompts document', 'STMemoryBooks_InvalidSidePromptsJSON'));
    }

    for (const key of builtinKeys) {
        doc.prompts[key] = builtins[key];
        replaced++;
    }

    await saveDoc(doc);
    cachedDoc = doc;
    console.log(`${MODULE_NAME}: Recreated built-in side prompts (overwrote ${replaced} entries)`);
    return { replaced };
}

/**
 * Recreate one built-in Side Prompt without changing any other template.
 * @param {string} key Built-in template key to replace.
 * @returns {Promise<{ replaced: number }>}
 */
export async function recreateBuiltInSidePrompt(key) {
    const normalizedKey = String(key || '').trim();
    const builtin = getBuiltinTemplates()[normalizedKey];
    if (!builtin) {
        throw new Error(__st_t_tag`Template "${normalizedKey}" not found`);
    }

    const doc = await loadSidePrompts();
    if (!doc?.prompts || typeof doc.prompts !== 'object') {
        throw new Error(translate('Invalid side prompts document', 'STMemoryBooks_InvalidSidePromptsJSON'));
    }

    doc.prompts[normalizedKey] = builtin;
    await saveDoc(doc);
    return { replaced: 1 };
}

/**
 * Back-compat: List enabled templates by legacy type
 * - tracker => has onInterval trigger
 * - plotpoints => has onAfterMemory enabled
 * - scoreboard => has commands (manual), also onAfterMemory if originally withMemories
 */
export async function listEnabledByType(type) {
    const t = String(type || '').toLowerCase();
    const all = await listTemplates();

    if (t === 'tracker') {
        return all.filter(p => p.enabled && p.triggers?.onInterval && Number(p.triggers.onInterval.visibleMessages) >= 1);
    }
    if (t === 'plotpoints') {
        return all.filter(p => !p.settings?.archiveLoreSetOnly && p.enabled && p.triggers?.onAfterMemory?.enabled);
    }
    if (t === 'scoreboard') {
        // enabled scoreboard historically was either manual or auto-with-memories
        return all.filter(p => p.enabled && (Array.isArray(p.triggers?.commands) || p.triggers?.onAfterMemory?.enabled));
    }
    return [];
}

/**
 * New: List templates by trigger kind
 * - 'onInterval' => interval-enabled and template.enabled === true
 * - 'onAfterMemory' => after-memory enabled and template.enabled === true
 * - 'command:<name>' => has commands including <name> (enabled flag not required for manual run)
 */
export async function listByTrigger(kind) {
    const all = await listTemplates();

    if (kind === 'onInterval') {
        return all.filter(p => p.enabled && p.triggers?.onInterval && Number(p.triggers.onInterval.visibleMessages) >= 1 && !hasTemplateRuntimeMacros(p));
    }
    if (kind === 'onAfterMemory') {
        return all.filter(p => !p.settings?.archiveLoreSetOnly && p.enabled && p.triggers?.onAfterMemory?.enabled && !hasTemplateRuntimeMacros(p));
    }
    if (kind && kind.startsWith('command:')) {
        const cmd = kind.slice('command:'.length).trim();
        return all.filter(p => Array.isArray(p.triggers?.commands) && p.triggers.commands.some(c => c.toLowerCase() === cmd.toLowerCase()));
    }
    return [];
}

/**
 * Clear cache
 */
export function clearCache() {
    cachedDoc = null;
}
