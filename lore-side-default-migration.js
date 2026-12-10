// Archive Lore — AGPL-3.0-only. Only verified untouched defaults may be replaced.
import legacyFingerprints from './resources/archive-side-legacy-fingerprints.json' with { type: 'json' };
import { ARCHIVE_SIDE_PRESET_VERSION, ARCHIVE_SIDE_PRESETS, ARCHIVE_SIDE_SET_KEY, archiveSideTemplates } from './lore-side-presets.js';

const TARGETS = {
    plotpoints: 'commitments', status: 'feelings', cast: null, assess: null,
    'archive-lore-imported-relationship': 'feelings',
    'archive-lore-imported-preferences': 'preferences',
    'archive-lore-imported-agreements': 'commitments',
    'archive-lore-imported-plans': 'commitments',
    'archive-lore-imported-emotions': 'feelings',
    'archive-lore-imported-turningPoints': 'feelings',
};

function canonical(value) {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort()
        .filter(key => value[key] !== undefined).map(key => [key, canonical(value[key])]));
    return typeof value === 'string' ? value.replace(/\r\n/g, '\n') : value;
}

// Include format, name, routing, triggers and unknown fields. An enabled toggle alone
// is operational state, not authored content; its value is carried to the replacement.
export function sideDefaultFingerprintText(template) {
    const snapshot = { ...template };
    for (const key of ['key', 'enabled', 'createdAt', 'updatedAt']) delete snapshot[key];
    return JSON.stringify(canonical(snapshot));
}

async function fingerprint(text) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function unusedKey(base, values) {
    let key = base, suffix = 2;
    while (Object.hasOwn(values, key)) key = `${base}-${suffix++}`;
    return key;
}

/** Pure document migration: never opens or changes a lorebook, chat, or profile. */
export async function migrateSideDefaults(doc, { translate = text => text, now = new Date().toISOString(), hash = fingerprint } = {}) {
    if (doc.archiveLoreDefaults?.version >= ARCHIVE_SIDE_PRESET_VERSION) return null;
    const next = structuredClone(doc);
    next.sets ||= {};
    const retired = {}, preserved = [], enabled = {};
    for (const [key, template] of Object.entries(next.prompts)) {
        if (!Object.hasOwn(TARGETS, key)) continue;
        if (template.archiveLoreUserOwned || !legacyFingerprints[key]?.includes(await hash(sideDefaultFingerprintText(template)))) {
            preserved.push(key);
            continue;
        }
        retired[key] = TARGETS[key];
        if (TARGETS[key]) enabled[TARGETS[key]] = !!enabled[TARGETS[key]] || template.enabled === true;
        delete next.prompts[key];
    }

    // New versioned keys cannot overwrite a user's own prompt with the same name/key.
    const keys = {}, defaults = archiveSideTemplates(translate, now);
    for (const preset of ARCHIVE_SIDE_PRESETS) {
        const key = unusedKey(preset.key, next.prompts);
        const template = { ...defaults[preset.key], key };
        if (Object.hasOwn(enabled, preset.id)) template.enabled = enabled[preset.id];
        keys[preset.id] = key;
        next.prompts[key] = template;
    }

    const replacements = Object.fromEntries(Object.entries(retired).map(([key, id]) => [key, id ? keys[id] : null]));
    for (const key of Object.values(keys)) {
        next.prompts[key].archiveLoreReplaces = Object.keys(replacements).filter(oldKey => replacements[oldKey] === key);
    }
    for (const set of Object.values(next.sets)) {
        const original = set.items || [];
        const mappedTargets = new Set(original.map(item => replacements[item.promptKey]).filter(Boolean));
        const seen = new Set();
        set.items = original.flatMap(item => {
            const replaced = Object.hasOwn(replacements, item.promptKey);
            const key = replaced ? replacements[item.promptKey] : item.promptKey;
            if (!key) return [];
            const label = replaced && item.label === doc.prompts[item.promptKey]?.name ? next.prompts[key].name : item.label;
            if (mappedTargets.has(key)) {
                // Collapse equivalent runs only; keep intentionally different row
                // labels and runtime values rather than discarding user settings.
                const identity = JSON.stringify(canonical([key, label || '', item.runtimeMacros || {}]));
                if (seen.has(identity)) return [];
                seen.add(identity);
            }
            if (!replaced) return [item];
            return [{ ...item, promptKey: key, ...(label === undefined ? {} : { label }) }];
        });
        if (JSON.stringify(set.items) !== JSON.stringify(original)) set.updatedAt = now;
    }

    const setKey = unusedKey(ARCHIVE_SIDE_SET_KEY, next.sets);
    next.sets[setKey] = {
        key: setKey, name: translate('Archive Lore · Default side records', 'ArchiveLore_Side_DefaultSet'),
        items: ARCHIVE_SIDE_PRESETS.map(preset => ({ id: `archive-${preset.id}`, promptKey: keys[preset.id], label: '', runtimeMacros: {} })),
        createdAt: now, updatedAt: now,
    };
    // Persistent version makes reloads idempotent and honors deliberate later deletions.
    next.archiveLoreDefaults = { version: ARCHIVE_SIDE_PRESET_VERSION, keys, setKey, replacements, preserved, migratedAt: now };
    return next;
}
