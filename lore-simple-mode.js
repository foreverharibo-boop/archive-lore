// Archive Lore — AGPL-3.0-only. Runtime overlays never rewrite advanced settings.
import { COLLECT_PROMPT } from './lore-prompts.js';
import { ARCHIVE_SIDE_PRESETS, archiveSideTemplates } from './lore-side-presets.js';

export const SIMPLE_ENTRY_SETTINGS = Object.freeze({position: 1, preventRecursion: true, orderMode: 'manual', orderValue: 100});
export const SIMPLE_CONSOLIDATION_ENTRY_SETTINGS = Object.freeze({...SIMPLE_ENTRY_SETTINGS, constVectMode: 'blue'});

export function simpleMode(settings) {
    const saved = settings?.moduleSettings?.archiveLoreSimple || {};
    return { enabled: saved.enabled === true, connectionId: String(saved.connectionId || ''),
        sides: Object.fromEntries(ARCHIVE_SIDE_PRESETS.map(({id}) => [id, saved.sides?.[id] !== false])) };
}

export const SIMPLE_COLLECTION_PROMPT = `${COLLECT_PROMPT}\n\nMEMORY BOOK OUTPUT ADAPTER\nReturn one JSON object with title, content and keywords. Keep supported story time and location in the content when needed for continuity; there are no separate date/time/location fields in this format. Never return entries or side changes. If date-grouped instructions follow, use their output schema and one memory per supplied group instead.`;

export function simpleSettings(settings) {
    const mode = simpleMode(settings);
    if (!mode.enabled) return settings;
    const profiles = (settings.profiles || []).map(profile => ({...profile,
        ...SIMPLE_ENTRY_SETTINGS,
        prompt: SIMPLE_COLLECTION_PROMPT, effectivePrompt: SIMPLE_COLLECTION_PROMPT,
        ...(mode.connectionId ? {archiveLoreConnectionProfileId: mode.connectionId} : {}),
    }));
    return {...settings, profiles, moduleSettings: {...settings.moduleSettings,
        archiveLoreSimple: mode, archiveLoreBookMode: 'chat', autoCreateLorebook: true,
        lorebookNameTemplate: 'Archive Lore - {{char}} - {{chat}}',
        maxTokens: 30000, tokenWarningThreshold: 100000, defaultMemoryCount: 1,
        archiveLoreCollectionNoKeywords: true, showMemoryPreviews: false,
        showConsolidationPreviews: false, autoHideMode: 'all', unhiddenEntriesCount: 5,
        summaryEntrySettings: {...settings.moduleSettings?.summaryEntrySettings, ...SIMPLE_CONSOLIDATION_ENTRY_SETTINGS},
    }};
}

export function simpleSearchSettings(search, native) {
    if (!simpleMode(native).enabled) return search;
    return {...search, enabled: true, autoEmbed: true, mode: 'questions', recentCount: 2,
        reviewTokens: 5000, injectionTokens: 3000, selectionConcurrency: 2,
        candidateCount: 24, recentEventsEnabled: true, recentEventsPercent: 25};
}

export function simpleSideItems(settings, templates = [], translate = text => text) {
    const mode = simpleMode(settings);
    return Object.values(archiveSideTemplates(translate)).filter(tpl => mode.sides[tpl.archiveLoreBuiltin.id]).map(tpl => {
        // Reuse the installed default's identity, while leaving any user-edited prompt intact.
        const installed = templates.find(item => item.archiveLoreBuiltin?.id === tpl.archiveLoreBuiltin.id);
        if (installed) {
            tpl.key = installed.key;
            tpl.archiveLoreReplaces = [...(installed.archiveLoreReplaces || [])];
        }
        else if (templates.some(item => item.key === tpl.key)) tpl.key = `archive-lore-simple-${tpl.archiveLoreBuiltin.id}`;
        tpl.settings.archiveLoreSimple = true;
        Object.assign(tpl.settings.lorebook, SIMPLE_ENTRY_SETTINGS, {constVectMode: 'green'});
        return {tpl, baseTpl: tpl, name: tpl.name, runtimeMacros: {}, set: null, item: null};
    });
}
