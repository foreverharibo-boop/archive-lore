import { resolveCollectionPresetKey } from './lore-collection-preset.js';
import { retireStockPromptOverrides } from './lore-retired-prompts.js';

// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

import { getRequestHeaders } from '../../../../script.js';
import { getBuiltInPresetPrompts } from './utils.js';
import { FILE_NAMES, SCHEMA, DISPLAY_NAME_DEFAULTS, DISPLAY_NAME_I18N_KEYS } from './constants.js';
import { translate } from '../../../i18n.js';

const MODULE_NAME = 'ArchiveLore-SummaryPromptManager';
const PROMPTS_FILE = FILE_NAMES.PROMPTS_FILE;

/**
 * In-memory cache of loaded overrides
 * @type {Object|null}
 */
let cachedOverrides = null;

/**
 * Flag to track if first-run initialization has been attempted
 * @type {boolean}
 */
let hasInitialized = false;

/**
 * Promise to track ongoing initialization
 * @type {Promise|null}
 */
let initializationPromise = null;

/**
 * Default display names for built-in presets (localized via i18n)
 */
const DEFAULT_DISPLAY_NAMES = Object.fromEntries(
    Object.keys(DISPLAY_NAME_DEFAULTS).map(k => [
        k,
        translate(DISPLAY_NAME_DEFAULTS[k], DISPLAY_NAME_I18N_KEYS[k]),
    ])
);

/**
 * Converts a string to title case
 * @param {string} str - String to convert
 * @returns {string} Title-cased string
 */
function toTitleCase(str) {
    return str.replace(/\w\S*/g, (txt) => {
        return txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase();
    });
}

/**
 * Generates a safe slug from a string
 * @param {string} str - String to slugify
 * @returns {string} Safe slug
 */
function safeSlug(str) {
    return str
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '')
        .substring(0, 50);
}

/**
 * Generates a display name from prompt content
 * @param {string} prompt - Prompt text
 * @returns {string} Generated display name
 */
function generateDisplayNameFromContent(prompt) {
    // Try to extract first line or sentence
    const lines = prompt.split('\n').filter(l => l.trim());
    if (lines.length > 0) {
        const firstLine = lines[0].trim();
        // Remove common prefixes
        const cleaned = firstLine
            .replace(/^(You are|Analyze|Create|Generate|Write)\s+/i, '')
            .replace(/[:.]/g, '')
            .trim();
        return toTitleCase(cleaned.substring(0, 50));
    }
    return 'Custom Prompt';
}

/**
 * Generates a unique key for a preset
 * @param {string} baseName - Base name for the key
 * @param {Object} existingOverrides - Existing overrides to check against
 * @returns {string} Unique key
 */
function generateUniqueKey(baseName, existingOverrides) {
    const baseSlug = safeSlug(baseName) || 'prompt';
    let key = baseSlug;
    let counter = 2;

    const builtIns = getBuiltInPresetPrompts();
    while (key in existingOverrides || key in builtIns) {
        key = `${baseSlug}-${counter}`;
        counter++;
    }

    return key;
}

/**
 * Loads overrides from the server
 * @returns {Promise<Object>} Overrides document
 */
async function loadOverrides(settings = null) {
    if (cachedOverrides) {
        return cachedOverrides;
    }
    let mustWrite = false;
    let data = null;

    const response = await fetch(`/user/files/${PROMPTS_FILE}`, { method: 'GET', credentials: 'include', headers: getRequestHeaders() });
    if (response.status === 404) mustWrite = true;
    else {
      if (!response.ok) throw new Error('프롬프트 파일을 불러오지 못했습니다: ' + response.status);
      data = JSON.parse(await response.text());
      if (!validatePromptsFile(data)) throw new Error('프롬프트 파일 형식이 올바르지 않습니다. 기존 파일은 변경하지 않았습니다.');
    }

    if (mustWrite) {
        const overrides = {};
        const now = new Date().toISOString();
        // Built-ins are resolved separately; only user edits are persisted.

        // Scan profiles for custom prompts (legacy migration, optional)
        if (settings && settings.profiles && Array.isArray(settings.profiles)) {
            for (const profile of settings.profiles) {
                if (profile.prompt && profile.prompt.trim()) {
                    const displayName = `Custom: ${profile.name || 'Unnamed Profile'}`;
                    const key = generateUniqueKey(displayName, overrides);
                    overrides[key] = {
                        displayName: displayName,
                        prompt: profile.prompt,
                        createdAt: now,
                    };
                    console.log(`${MODULE_NAME}: Migrated custom prompt from profile "${profile.name}" as "${key}"`);
                }
            }
        }
        data = {
            version: SCHEMA.CURRENT_VERSION,
            overrides: overrides,
        };
        await saveOverrides(data);
    }


    const retired=await retireStockPromptOverrides(data, getBuiltInPresetPrompts());
    if(retired){await saveOverrides(retired);data=retired;}
    cachedOverrides = data;
    return cachedOverrides;
}

/**
 * Saves overrides to the server
 * @param {Object} doc - Document to save
 * @returns {Promise<void>}
 */
async function saveOverrides(doc) {
    doc=await retireStockPromptOverrides(doc, getBuiltInPresetPrompts()) || doc;
    try {
        const json = JSON.stringify(doc, null, 2);
        const base64 = btoa(unescape(encodeURIComponent(json)));

        const response = await fetch('/api/files/upload', {
            method: 'POST',
            credentials: 'include',
            headers: getRequestHeaders(),
            body: JSON.stringify({
                name: PROMPTS_FILE,
                data: base64,
            }),
        });

        if (!response.ok) {
            throw new Error(`Failed to save prompts: ${response.statusText}`);
        }

        cachedOverrides = doc;
        // Publish after the cache is committed, including imports and programmatic saves.
        globalThis.window?.dispatchEvent(new CustomEvent('archive-lore-presets-updated'));
        console.log(`${MODULE_NAME}: Prompts saved successfully`);
    } catch (error) {
        console.error(`${MODULE_NAME}: Error saving overrides:`, error);
        throw error;
    }
}

/**
 * Validates the structure of a prompts file
 * @param {Object} data - Data to validate
 * @returns {boolean} True if valid
 */
function validatePromptsFile(data) {
    if (!data || typeof data !== 'object') {
        console.error(`${MODULE_NAME}: Invalid data type`);
        return false;
    }

    if (typeof data.version !== 'number') {
        console.error(`${MODULE_NAME}: Invalid schema version type: ${data.version}`);
        return false;
    }

    if (data.version !== SCHEMA.CURRENT_VERSION) {
        console.warn(`${MODULE_NAME}: Unexpected schema version: ${data.version} (expected ${SCHEMA.CURRENT_VERSION})`);
    }

    if (!data.overrides || typeof data.overrides !== 'object') {
        console.error(`${MODULE_NAME}: Missing or invalid overrides object`);
        return false;
    }

    // Validate each override entry
    for (const [key, override] of Object.entries(data.overrides)) {
        if (!override || typeof override !== 'object') {
            console.error(`${MODULE_NAME}: Invalid override entry for key: ${key}`);
            return false;
        }

        if (typeof override.prompt !== 'string' || !override.prompt.trim()) {
            console.error(`${MODULE_NAME}: Invalid or empty prompt for key: ${key}`);
            return false;
        }

        if (override.displayName !== undefined && typeof override.displayName !== 'string') {
            console.error(`${MODULE_NAME}: Invalid displayName for key: ${key}`);
            return false;
        }
    }

    return true;
}

/**
 * Performs first-run initialization if needed
 * Uses promise-based locking to prevent race conditions
 * @param {Object} settings - Extension settings
 * @returns {Promise<boolean>} True if initialization was performed
 */
export async function firstRunInitIfMissing(settings) {
    // Always call loadOverrides to guarantee file existence and built-ins
    await loadOverrides(settings);
    hasInitialized = true;
    initializationPromise = null;
    return true;
}

/**
 * Lists all available presets
 * @returns {Promise<Array>} Array of preset objects with key, displayName, createdAt
 */
export async function listPresets(settings = null) {
    const data = await loadOverrides(settings);
    const presets = [];

    // Add overrides first (user-defined and any built-ins that are overridden)
    for (const [key, preset] of Object.entries(data.overrides)) {
        presets.push({
            key: key,
            displayName: preset.displayName || toTitleCase(key),
            createdAt: preset.createdAt || null,
        });
    }

    // Include any built-in presets that are not overridden (virtual entries; i18n-backed at runtime)
    const builtIns = getBuiltInPresetPrompts() || {};
    for (const key of Object.keys(builtIns)) {
        if (data.overrides[key]) continue;
        presets.push({ key, displayName: DEFAULT_DISPLAY_NAMES[key] || toTitleCase(key), createdAt: null });
    }

    // Sort by creation date (newest first)
    presets.sort((a, b) => {
        if (!a.createdAt) return 1;
        if (!b.createdAt) return -1;
        return new Date(b.createdAt) - new Date(a.createdAt);
    });

    return presets.filter(preset => preset.key !== 'group');
}

/**
 * Gets the prompt text for a preset
 * @param {string} key - Preset key
 * @returns {Promise<string>} Prompt text
 */
export async function getPrompt(key, settings = null) {
    const data = await loadOverrides(settings);

    if (data.overrides[key]) {
        const p = data.overrides[key].prompt;
        if (typeof p === 'string' && p.trim()) {
            return p;
        }
    }

    // Fallback to built-in (localized)
    const builtIns = getBuiltInPresetPrompts();
    const resolvedKey = resolveCollectionPresetKey(key, [...Object.keys(data.overrides), ...Object.keys(builtIns)]);
    return builtIns[resolvedKey] || '';
}

/**
 * Gets the display name for a preset
 * @param {string} key - Preset key
 * @returns {Promise<string>} Display name
 */
export async function getDisplayName(key, settings = null) {
    const data = await loadOverrides(settings);

    if (data.overrides[key] && data.overrides[key].displayName) {
        return data.overrides[key].displayName;
    }

    // Fallback to default display names or title-cased key
    return DEFAULT_DISPLAY_NAMES[key] || toTitleCase(key);
}

/**
 * Checks if a preset exists
 * @param {string} key - Preset key
 * @returns {Promise<boolean>} True if preset exists
 */
export async function isValid(key, settings = null) {
    const data = await loadOverrides(settings);
    {
        const builtIns = getBuiltInPresetPrompts();
        return !!(data.overrides[key] || builtIns[key]);
    }
}

/**
 * Creates or updates a preset
 * @param {string} key - Preset key (if null, generates a new one)
 * @param {string} prompt - Prompt text
 * @param {string} displayName - Display name
 * @returns {Promise<string>} The key of the created/updated preset
 */
export async function upsertPreset(key, prompt, displayName) {
    const data = structuredClone(await loadOverrides());
    const now = new Date().toISOString();

    // Generate key if not provided
    if (key == null) {
        key = generateUniqueKey(displayName || generateDisplayNameFromContent(prompt), data.overrides);
    }

    // Update or create
    if (data.overrides[key]) {
        data.overrides[key].prompt = prompt;
        data.overrides[key].displayName = displayName || data.overrides[key].displayName;
        data.overrides[key].updatedAt = now;
    } else {
        data.overrides[key] = {
            displayName: displayName || generateDisplayNameFromContent(prompt),
            prompt: prompt,
            createdAt: now,
        };
    }

    await saveOverrides(data);
    return key;
}

/**
 * Duplicates a preset
 * @param {string} sourceKey - Key of preset to duplicate
 * @returns {Promise<string>} Key of the new preset
 */
export async function duplicatePreset(sourceKey) {
    const data = structuredClone(await loadOverrides());

    const builtInPrompt = getBuiltInPresetPrompts()[sourceKey];
    const source = data.overrides[sourceKey] || (builtInPrompt ? {
        displayName: DEFAULT_DISPLAY_NAMES[sourceKey] || toTitleCase(sourceKey), prompt: builtInPrompt,
    } : null);
    if (!source) {
        throw new Error(`Preset "${sourceKey}" not found`);
    }

    const newDisplayName = `${source.displayName} (Copy)`;
    const newKey = generateUniqueKey(newDisplayName, data.overrides);
    const now = new Date().toISOString();

    data.overrides[newKey] = {
        displayName: newDisplayName,
        prompt: source.prompt,
        createdAt: now,
    };

    await saveOverrides(data);
    return newKey;
}

/**
 * Removes a preset
 * @param {string} key - Preset key to remove
 * @returns {Promise<void>}
 */
export async function removePreset(key) {
    const data = structuredClone(await loadOverrides());

    if (!data.overrides[key]) {
        if (getBuiltInPresetPrompts()[key]) return;
        throw new Error(`Preset "${key}" not found`);
    }

    delete data.overrides[key];
    await saveOverrides(data);
}

/**
 * Exports the current prompts document
 * @returns {Promise<string>} JSON string of the document
 */
export async function exportToJSON() {
    const data = structuredClone(await loadOverrides());
    for (const [key, prompt] of Object.entries(getBuiltInPresetPrompts())) {
        if (!data.overrides[key]) data.overrides[key] = { displayName: DEFAULT_DISPLAY_NAMES[key] || toTitleCase(key), prompt };
    }
    return JSON.stringify(data, null, 2);
}

/**
 * Imports a prompts document
 * @param {string} jsonString - JSON string to import
 * @returns {Promise<void>}
 */
export async function importFromJSON(jsonString) {
    try {
        const data = convertLegacyMacros(convertLegacyData(JSON.parse(jsonString)));

        // Validate structure using the validation function
        if (!validatePromptsFile(data)) {
            throw new Error('Invalid prompts file structure - see console for details');
        }

        await saveOverrides(data);
    } catch (error) {
        console.error(`${MODULE_NAME}: Error importing prompts:`, error);
        throw error;
    }
}

/**
 * Clears the cache (useful for testing or forcing a reload)
 */
export function clearCache() {
    cachedOverrides = null;
    hasInitialized = false;
}
import {convertLegacyData,convertLegacyMacros} from './lore-namespace.js';
