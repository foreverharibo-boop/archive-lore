// Archive Lore — AGPL-3.0-only. Runtime overlays never rewrite advanced settings.
import { ARCHIVE_COLLECTION_PROMPT } from './lore-collection-preset.js';
import { ARCHIVE_SIDE_PRESETS, archiveSideTemplates } from './lore-side-presets.js';

export const SIMPLE_ENTRY_SETTINGS = Object.freeze({position: 1, preventRecursion: true, orderMode: 'manual', orderValue: 100});
export const SIMPLE_CONSOLIDATION_ENTRY_SETTINGS = Object.freeze({...SIMPLE_ENTRY_SETTINGS, constVectMode: 'blue'});

export function simpleMode(settings) {
    const saved = settings?.moduleSettings?.archiveLoreSimple || {};
    return { enabled: saved.enabled === true, connectionId: String(saved.connectionId || ''),
        sides: Object.fromEntries(ARCHIVE_SIDE_PRESETS.map(({id}) => [id, saved.sides?.[id] !== false])) };
}

export const SIMPLE_COLLECTION_PROMPT = `${ARCHIVE_COLLECTION_PROMPT}

SIMPLE-MODE APPEND-ONLY MEMORY
Previous memories are reference context only. Record only new events, actions, dialogue, decisions and state changes supported by the current assigned message range. Do not recap, copy, paraphrase or re-summarize facts already recorded in previous memories merely to introduce this scene. A new consequence, correction, resolution or changed state is new information: preserve it with the minimum context needed to understand it. Do not omit new details simply because the same people or topic appeared earlier. For date-grouped output, apply this rule separately to each assigned range; never repeat another group's events. The application appends this new content to the existing entry for that story date. Do not rewrite the earlier entry or output the combined old and new text.`;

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
    return {...search, enabled: true, autoEmbed: true, mode: 'questions', keywordActivation: false, recentCount: 2,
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
        tpl.settings.sideWriteMode = 'refresh';
        Object.assign(tpl.settings.lorebook, SIMPLE_ENTRY_SETTINGS, {constVectMode: 'green'});
        return {tpl, baseTpl: tpl, name: tpl.name, runtimeMacros: {}, set: null, item: null};
    });
}
