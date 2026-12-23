import { retireStockPromptOverrides } from './lore-retired-prompts.js';

// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

import { getRequestHeaders } from '../../../../script.js';
import {
  CONSOLIDATION_REGENERATION_PRESET_KEY,
  FILE_NAMES,
  GROUP_CHAT_CONSOLIDATION_PRESET_KEY,
  SCHEMA,
} from './constants.js';
import { translate } from '../../../i18n.js';
import { getBuiltInArcPrompts, getDefaultArcPrompt } from './templatesArcPrompts.js';
import {
  buildConsolidationPromptsExportData,
  isGroupChatOnlyPreset,
  isOrdinaryConsolidationPreset,
  isRegenerationOnlyPreset,
  selectConsolidationDefaultPresetKey,
} from './consolidationPromptPolicy.js';

export {
  isGroupChatOnlyPreset,
  isOrdinaryConsolidationPreset,
  isRegenerationOnlyPreset,
};

const MODULE_NAME = 'ArchiveLore-ArcAnalysisPromptManager';
const PROMPTS_FILE = FILE_NAMES.ARC_PROMPTS_FILE;

// Preferred translation keys for built-in consolidation presets.
const BUILTIN_DISPLAY_NAMES = {
  archive_lore_chronological: {
    fallback: 'Archive Lore · Chronological Consolidation',
    key: 'ArchiveLore_Consolidation_Chronological',
  },
  arc_default: {
    fallback: 'Multi-Consolidation Analysis',
    key: 'ArchiveLore_ArcPrompt_DisplayName_Default',
  },
  arc_alternate: {
    fallback: 'Single Consolidation Analysis',
    key: 'ArchiveLore_ArcPrompt_DisplayName_Alternate',
  },
  arc_tiny: {
    fallback: 'Tiny Consolidation Analysis',
    key: 'ArchiveLore_ArcPrompt_DisplayName_Tiny',
  },
  [GROUP_CHAT_CONSOLIDATION_PRESET_KEY]: {
    fallback: 'Group Chat Consolidation Analysis (Automatic)',
    key: 'ArchiveLore_ArcPrompt_DisplayName_GroupChat',
  },
  [CONSOLIDATION_REGENERATION_PRESET_KEY]: {
    fallback: 'Regenerate Consolidation',
    key: 'ArchiveLore_ArcPrompt_DisplayName_Regenerate',
  },
};

/**
 * In-memory cache of loaded overrides
 * @type {Object|null}
 */
let cachedOverrides = null;

/**
 * Generates a safe slug from a string
 * @param {string} str
 * @returns {string}
 */
function safeSlug(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 50);
}

/**
 * Title-case helper
 * @param {string} str
 * @returns {string}
 */
function toTitleCase(str) {
  return String(str || '').replace(/\w\S*/g, (txt) => {
    return txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase();
  });
}

/**
 * Generates a display name from prompt content (fallback)
 * @param {string} prompt
 * @returns {string}
 */
function generateDisplayNameFromContent(prompt) {
  const lines = String(prompt || '').split('\n').filter((l) => l.trim());
  if (lines.length > 0) {
    const first = lines[0].trim();
    const cleaned = first
      .replace(/^(You are|Analyze|Create|Generate|Write)\s+/i, '')
      .replace(/[:.]/g, '')
      .trim();
    return toTitleCase(cleaned.substring(0, 50));
  }
  return 'Consolidation Prompt';
}

function getBuiltInDisplayName(key, prompt = '') {
  const definition = BUILTIN_DISPLAY_NAMES[key];
  const fallback = definition?.fallback
    || toTitleCase(String(key || '').replace(/^arc[_-]?/, '').replace(/[_-]/g, ' '))
    || generateDisplayNameFromContent(prompt);
  return definition?.key ? (translate(fallback, definition.key) || fallback) : fallback;
}

/**
 * Generates a unique key for a preset
 * @param {string} baseName
 * @param {Object} existingOverrides
 * @returns {string}
 */
function generateUniqueKey(baseName, existingOverrides) {
  const builtIns = getBuiltInArcPrompts() || {};
  const existing = existingOverrides || {};
  const baseSlug = safeSlug(baseName || 'arc-prompt') || 'arc-prompt';
  let key = baseSlug;
  let counter = 2;
  while (key in existing || key in builtIns) {
    key = `${baseSlug}-${counter++}`;
  }
  return key;
}

/**
 * Validate prompts file structure (lightweight)
 * @param {Object} data
 * @returns {boolean}
 */
function validatePromptsFile(data) {
  if (!data || typeof data !== 'object') return false;
  if (typeof data.version !== 'number') return false;
  if (!data.overrides || typeof data.overrides !== 'object') return false;
  if (data.defaultPresetKey !== undefined && typeof data.defaultPresetKey !== 'string') return false;
  for (const [key, ov] of Object.entries(data.overrides)) {
    if (!ov || typeof ov !== 'object') return false;
    if (typeof ov.prompt !== 'string' || !ov.prompt.trim()) return false;
    if (ov.displayName !== undefined && typeof ov.displayName !== 'string') return false;
  }
  return true;
}

function getFallbackDefaultPresetKey(data = null) {
  const builtIns = getBuiltInArcPrompts() || {};
  return selectConsolidationDefaultPresetKey(data, builtIns);
}

/**
 * Loads overrides from server or creates defaults with built-ins
 * @param {Object|null} settings
 * @returns {Promise<Object>}
 */
async function loadOverrides(settings = null) {
  if (cachedOverrides) return cachedOverrides;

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
    // Built-ins are resolved separately; only user edits are persisted here.
    data = {
      version: SCHEMA.CURRENT_VERSION,
      defaultPresetKey: '',
      overrides,
    };
    await saveOverrides(data);
  }


  const retired=await retireStockPromptOverrides(data, getBuiltInArcPrompts());
  if(retired){await saveOverrides(retired);data=retired;}
  cachedOverrides = data;
  return cachedOverrides;
}

/**
 * Saves overrides
 * @param {Object} doc
 * @returns {Promise<void>}
 */
async function saveOverrides(doc) {
    doc=await retireStockPromptOverrides(doc, getBuiltInArcPrompts()) || doc;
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
    const msg = translate("Failed to save consolidation prompts", "ArchiveLore_ArcPromptManager_SaveFailed");
    throw new Error(`${msg}: ${response.statusText}`);
  }
  cachedOverrides = doc;
  globalThis.window?.dispatchEvent(new CustomEvent("archive-lore-presets-updated"));
  console.log(`${MODULE_NAME}: Consolidation prompts saved`);
}

/**
 * Public API
 */

/**
 * First-run init to ensure file exists with built-ins
 * @param {Object} settings
 * @returns {Promise<boolean>}
 */
export async function firstRunInitIfMissing(settings) {
  await loadOverrides(settings);
  return true;
}

/**
 * List presets
 * @returns {Promise<Array<{
 *   key:string,
 *   displayName:string,
 *   createdAt:string|null,
 *   groupChatOnly:boolean,
 *   regenerationOnly:boolean
 * }>>}
 */
export async function listPresets(settings = null) {
  const data = await loadOverrides(settings);
  const presets = [];

  // Overrides
  for (const [key, preset] of Object.entries(data.overrides)) {
    presets.push({
      key,
      displayName: preset.displayName || toTitleCase(key),
      createdAt: preset.createdAt || null,
      groupChatOnly: isGroupChatOnlyPreset(key),
      regenerationOnly: isRegenerationOnlyPreset(key),
    });
  }

  // Include any built-ins not overridden
  const builtIns = getBuiltInArcPrompts() || {};
  for (const [key, prompt] of Object.entries(builtIns)) {
    if (data.overrides[key]) continue;
    presets.push({
      key,
      displayName: getBuiltInDisplayName(key, prompt),
      createdAt: null,
      groupChatOnly: isGroupChatOnlyPreset(key),
      regenerationOnly: isRegenerationOnlyPreset(key),
    });
  }
  // Newest first
  presets.sort((a, b) => {
    if (!a.createdAt) return 1;
    if (!b.createdAt) return -1;
    return new Date(b.createdAt) - new Date(a.createdAt);
  });

  return presets.filter(preset => !preset.groupChatOnly);
}

/**
 * Get prompt text for a preset key
 * @param {string} key
 * @returns {Promise<string>}
 */
export async function getPrompt(key, settings = null) {
  const data = await loadOverrides(settings);
  if (data.overrides[key] && typeof data.overrides[key].prompt === 'string' && data.overrides[key].prompt.trim()) {
    return data.overrides[key].prompt;
  }
  const builtIns = getBuiltInArcPrompts();
  return builtIns[key] || getDefaultArcPrompt();
}

/**
 * Get the selected default consolidation preset key
 * @returns {Promise<string>}
 */
export async function getDefaultPresetKey(settings = null) {
  const data = await loadOverrides(settings);
  return getFallbackDefaultPresetKey(data);
}

/**
 * Set the default consolidation preset key
 * @param {string} key
 * @returns {Promise<string>}
 */
export async function setDefaultPresetKey(key) {
  const data = structuredClone(await loadOverrides());
  const normalizedKey = String(key || '').trim();
  const builtIns = getBuiltInArcPrompts() || {};
  if (!isOrdinaryConsolidationPreset(normalizedKey)) {
    throw new Error('Reserved consolidation presets cannot be set as the default.');
  }
  if (!normalizedKey || !(data.overrides[normalizedKey] || builtIns[normalizedKey])) {
    throw new Error(`Arc preset "${normalizedKey}" not found`);
  }
  data.defaultPresetKey = normalizedKey;
  await saveOverrides(data);
  return normalizedKey;
}

/**
 * Get display name for a preset key
 * @param {string} key
 * @returns {Promise<string>}
 */
export async function getDisplayName(key, settings = null) {
  const data = await loadOverrides(settings);
  if (data.overrides[key] && data.overrides[key].displayName) {
    return data.overrides[key].displayName;
  }
  return getBuiltInDisplayName(key);
}

/**
 * Check if preset exists
 * @param {string} key
 * @returns {Promise<boolean>}
 */
export async function isValid(key, settings = null) {
  const data = await loadOverrides(settings);
  const builtIns = getBuiltInArcPrompts() || {};
  return !!(data.overrides[key] || builtIns[key]);
}

/**
 * Create or update a preset
 * @param {string|null} key
 * @param {string} prompt
 * @param {string} displayName
 * @returns {Promise<string>} key used
 */
export async function upsertPreset(key, prompt, displayName) {
  const data = structuredClone(await loadOverrides());
  const now = new Date().toISOString();

  let actualKey = key;
  if (actualKey == null) {
    actualKey = generateUniqueKey(displayName || generateDisplayNameFromContent(prompt), data.overrides);
  }

  if (data.overrides[actualKey]) {
    data.overrides[actualKey].prompt = prompt;
    data.overrides[actualKey].displayName = displayName || data.overrides[actualKey].displayName;
    data.overrides[actualKey].updatedAt = now;
  } else {
    data.overrides[actualKey] = {
      displayName: displayName || generateDisplayNameFromContent(prompt),
      prompt,
      createdAt: now,
    };
  }

  await saveOverrides(data);
  return actualKey;
}

/**
 * Duplicate a preset
 * @param {string} sourceKey
 * @returns {Promise<string>}
 */
export async function duplicatePreset(sourceKey) {
  if (isRegenerationOnlyPreset(sourceKey)) {
    throw new Error('The consolidation regeneration preset cannot be duplicated.');
  }
  const data = structuredClone(await loadOverrides());
  const builtIns = getBuiltInArcPrompts() || {};
  const builtInPrompt = builtIns[sourceKey];
  const src = data.overrides[sourceKey] || (
    typeof builtInPrompt === 'string' && builtInPrompt.trim()
      ? {
          displayName: getBuiltInDisplayName(sourceKey, builtInPrompt),
          prompt: builtInPrompt,
        }
      : null
  );
  if (!src) throw new Error(`Arc preset "${sourceKey}" not found`);
  const newDisplayName = `${src.displayName || toTitleCase(sourceKey)} (Copy)`;
  const newKey = generateUniqueKey(newDisplayName, data.overrides);
  const now = new Date().toISOString();
  data.overrides[newKey] = {
    displayName: newDisplayName,
    prompt: src.prompt,
    createdAt: now,
  };
  await saveOverrides(data);
  return newKey;
}

/**
 * Remove a preset
 * @param {string} key
 * @returns {Promise<void>}
 */
export async function removePreset(key) {
  const data = structuredClone(await loadOverrides());
  const builtIns = getBuiltInArcPrompts() || {};
  if (!data.overrides[key]) {
    if (builtIns[key]) return;
    throw new Error(`Arc preset "${key}" not found`);
  }
  delete data.overrides[key];
  if (data.defaultPresetKey === key && !builtIns[key]) {
    data.defaultPresetKey = getFallbackDefaultPresetKey(data);
  }
  await saveOverrides(data);
}

/**
 * Export prompts JSON
 * @returns {Promise<string>}
 */
export async function exportToJSON() {
  const data = await loadOverrides();
  const exportData = buildConsolidationPromptsExportData(
    data,
    getBuiltInArcPrompts(),
    getBuiltInDisplayName,
  );
  return JSON.stringify(exportData, null, 2);
}

/**
 * Import prompts JSON
 * @param {string} jsonString
 * @returns {Promise<void>}
 */
export async function importFromJSON(jsonString) {
  const obj = convertLegacyMacros(convertLegacyData(JSON.parse(jsonString)));
  if (!validatePromptsFile(obj)) {
    throw new Error('Invalid consolidation prompts file structure.');
  }
  obj.defaultPresetKey = getFallbackDefaultPresetKey(obj);
  await saveOverrides(obj);
}

/**
 * Clear in-memory cache (for testing)
 */
export function clearCache() {
  cachedOverrides = null;
}
import {convertLegacyData,convertLegacyMacros} from './lore-namespace.js';
