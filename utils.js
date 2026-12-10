import { isRetiredStockPrompt } from './lore-retired-prompts.js';
import { archiveToast as toastr } from './lore-scoped-toast.js';
import { resolveBookPreference, applyNativeTheme } from './lore-native-preferences.js';

// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

import { chat_metadata, characters, eventSource, name2, this_chid } from '../../../../script.js';
import { getContext, extension_settings } from '../../../extensions.js';

import { selected_group } from "../../../group-chats.js";
import { METADATA_KEY, world_names } from '../../../world-info.js';
import { Popup, POPUP_TYPE, POPUP_RESULT } from './lore-popup.js';
import { getSceneMarkers, saveMetadataForCurrentContext } from './sceneManager.js';
import { getPrompt as getCustomPresetPrompt } from './summaryPromptManager.js';
import { DISPLAY_NAME_DEFAULTS, DISPLAY_NAME_I18N_KEYS, MEMORY_TIER_CACHE_REFRESH_EVENT } from './constants.js';
import { translate } from '../../../i18n.js';
import { escapeHtml } from '../../../utils.js';
import { tr } from './i18nHelpers.js';
import { isNarratorModeActive } from './narratorMode.js';
import { resolveManualLorebookForCharacter } from "./characterMemoryBookLocks.js";

const MODULE_NAME = 'STMemoryBooks-Utils';
const $ = window.jQuery;

// Prefer the first selector that exists in the DOM
function pick$(...selectors) {
    for (const s of selectors) {
        const $el = $(s);
        if ($el.length) return $el;
    }
    return $(); // empty jQuery
}

// Returns '#group_' if group UI controls are present, otherwise '#'
function groupPrefix() {
    return document.querySelector('#group_chat_completion_source') ? '#group_' : '#';
}

export function readIntInput(inputEl, fallback) {
  if (!inputEl) return fallback;
  const parsed = parseInt(inputEl.value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function clampInt(n, min, max) {
  return Math.min(Math.max(n, min), max);
}

export function markStmbPopup(popup) {
    popup?.dlg?.classList?.add('stmb-popup');
    if (globalThis.archiveLoreFork) applyNativeTheme(popup?.dlg, extension_settings.STMemoryBooks);
    return popup;
}

export function withGoBackButton(options = {}) {
    return {
        ...options,
        customButtons: [
            ...(Array.isArray(options.customButtons) ? options.customButtons : []),
            {
                text: translate('Go back', 'STMemoryBooks_GoBack'),
                result: POPUP_RESULT.CANCELLED,
                classes: ['menu_button'],
            },
        ],
    };
}

// Centralized DOM selectors - single source of truth
export const SELECTORS = {
    extensionsMenu: '#extensionsMenu .list-group',
    menuItem: '#stmb-menu-item',
    chatContainer: '#chat',
    // API and model selectors for profile settings
    mainApi: '#main_api',
    completionSource: '#chat_completion_source',
    modelOpenai: '#model_openai_select',
    modelClaude: '#model_claude_select',
    modelOpenrouter: '#model_openrouter_select',
    modelAi21: '#model_ai21_select',
    modelGoogle: '#model_google_select',
    modelMistralai: '#model_mistralai_select',
    modelCohere: '#model_cohere_select',
    modelPerplexity: '#model_perplexity_select',
    modelGroq: '#model_groq_select',
    modelNanogpt: '#model_nanogpt_select',
    modelDeepseek: '#model_deepseek_select',
    modelElectronhub: '#model_electronhub_select',
    modelVertexai: '#model_vertexai_select',
    modelAimlapi: '#model_aimlapi_select',
    modelXai: '#model_xai_select',
    modelPollinations: '#model_pollinations_select',
    modelMoonshot: '#model_moonshot_select',
    modelFireworks: '#model_fireworks_select',
    modelCometapi: '#model_cometapi_select',
    modelAzureOpenai: '#model_azure_openai_select',
    modelZai: '#model_zai_select',
    modelChutes: '#model_chutes_select',
    tempOpenai: '#temp_openai',
    tempCounterOpenai: '#temp_counter_openai'
};

// Supported Chat Completion sources - BULLETPROOF
const SUPPORTED_COMPLETION_SOURCES = [
    'openai', 'claude', 'openrouter', 'ai21', 'makersuite', 'vertexai',
    'mistralai', 'custom', 'cohere', 'perplexity', 'groq', 'nanogpt',
    'deepseek', 'electronhub', 'aimlapi', 'xai', 'pollinations',
    'moonshot', 'fireworks', 'cometapi', 'azure_openai', 'zai', 'chutes'
];

/**
 * Normalize completion source names.
 * Note: In ST base code, the provider is represented as 'makersuite'.
 * Keep 'makersuite' as the canonical key and avoid other aliases.
 */
export function normalizeCompletionSource(source) {
    const s = String(source || '').trim().toLowerCase();
    // Canonical provider key is 'makersuite' in ST base code.
    // Accept legacy alias and normalize to 'makersuite' to match ST without changing ST code.
    if (s === 'google') return 'makersuite';
    return s === '' ? 'openai' : s;
}

/**
 * BULLETPROOF: Get current API and completion source information with comprehensive error handling
 */
export function getCurrentApiInfo() {
    try {
        let api = 'unknown';
        let model = 'unknown';
        let completionSource = 'unknown';

        // Try SillyTavern's built-in functions first
        if (typeof window.getGeneratingApi === 'function') {
            api = window.getGeneratingApi();
        } else {
            api = $(SELECTORS.mainApi).val() || 'unknown';
        }

        if (typeof window.getGeneratingModel === 'function') {
            model = window.getGeneratingModel();
        }

        completionSource = $(SELECTORS.completionSource).val() || api;

        // Validate completion source
        if (!SUPPORTED_COMPLETION_SOURCES.includes(completionSource)) {
            console.warn(`${MODULE_NAME}: Unsupported completion source: ${completionSource}, falling back to openai`);
            completionSource = 'openai';
        }

        return { api, model, completionSource };
    } catch (e) {
        console.warn(`${MODULE_NAME}: Error getting API info:`, e);
        return {
            api: $(SELECTORS.mainApi).val() || 'unknown',
            model: 'unknown',
            completionSource: $(SELECTORS.completionSource).val() || 'openai'
        };
    }
}

/**
 * BULLETPROOF: Get the appropriate model and temperature selectors for current completion source
 */
export function getApiSelectors() {
    const prefix = groupPrefix();

    // current completion source from active UI (group or normal)
    const $source = pick$(`${prefix}chat_completion_source`, '#chat_completion_source');
    const completionSource = ($source.val?.() || 'openai');

    // Model selectors per provider/source (group-aware via prefix)
    const modelSelectorMap = {
        openai:        `${prefix}model_openai_select`,
        claude:        `${prefix}model_claude_select`,
        openrouter:    `${prefix}model_openrouter_select`,
        ai21:          `${prefix}model_ai21_select`,
        makersuite:    `${prefix}model_google_select`,
        mistralai:     `${prefix}model_mistralai_select`,
        custom:        `${prefix}model_custom_select`,
        cohere:        `${prefix}model_cohere_select`,
        perplexity:    `${prefix}model_perplexity_select`,
        groq:          `${prefix}model_groq_select`,
        nanogpt:       `${prefix}model_nanogpt_select`,
        deepseek:      `${prefix}model_deepseek_select`,
        electronhub:   `${prefix}model_electronhub_select`,
        vertexai:      `${prefix}model_vertexai_select`,
        aimlapi:       `${prefix}model_aimlapi_select`,
        xai:           `${prefix}model_xai_select`,
        pollinations:  `${prefix}model_pollinations_select`,
        moonshot:      `${prefix}model_moonshot_select`,
        fireworks:     `${prefix}model_fireworks_select`,
        cometapi:      `${prefix}model_cometapi_select`,
        azure_openai:  `${prefix}model_azure_openai_select`,
        zai:           `${prefix}model_zai_select`,
        chutes:        `${prefix}model_chutes_select`,
    };

    const model = modelSelectorMap[completionSource] || modelSelectorMap.openai;

    // Temps share same ids per UI set
    const temp = `${prefix}temp_openai`.replace('##', '#');
    const tempCounter = `${prefix}temp_counter_openai`.replace('##', '#');

    return { model, temp, tempCounter };
}

/**
 * GROUP CHAT SUPPORT: Get current context - detects group vs single character chats
 * @returns {Object} Context information including group/character detection
 */
export function getCurrentMemoryBooksContext() {
    try {
        let characterName = null;
        let chatId = null;
        let chatName = null;

        // Check if we're in a group chat (following group-chats.js pattern)
        const isGroupChat = !!selected_group;
        const isManualMode = extension_settings?.STMemoryBooks?.moduleSettings?.manualModeEnabled === true;
        const isNarratorMode = isNarratorModeActive({
            isGroupChat,
            manualModeEnabled: isManualMode,
            enabled: chat_metadata?.STMemoryBooks?.narratorMode?.enabled === true,
        });
        const groupId = selected_group || null;
        let groupName = null;

        if (isGroupChat) return { isGroupChat: true, chatMode: 'group', groupId: selected_group };
{
            // Single character chat context (following group-chats.js and script.js patterns)

            // Method 1: Use name2 variable (primary character name from script.js)
            if (name2 && name2.trim()) {
                characterName = String(name2).trim();
            }
            // Method 2: Try to get current character from characters array and this_chid
            else if (this_chid !== undefined && characters && characters[this_chid]) {
                characterName = characters[this_chid].name;
            }
            // Method 3: Try chat_metadata.character_name as fallback
            else if (chat_metadata?.character_name) {
                characterName = String(chat_metadata.character_name).trim();
            }

            // Normalize unicode characters for consistency
            if (characterName && characterName.normalize) {
                characterName = characterName.normalize('NFC');
            }

            // Get chat information using SillyTavern's context system
            try {
                const context = getContext();
                if (context?.chatId) {
                    chatId = context.chatId;
                    chatName = chatId;
                } else if (typeof window.getCurrentChatId === 'function') {
                    chatId = window.getCurrentChatId();
                    chatName = chatId;
                }
            } catch (error) {
                console.warn(`${MODULE_NAME}: Could not get context, trying fallback methods`);
                if (typeof window.getCurrentChatId === 'function') {
                    chatId = window.getCurrentChatId();
                    chatName = chatId;
                }
            }
        }

        // Get bound lorebook information
        let lorebookName = null;
        if (chat_metadata && METADATA_KEY in chat_metadata) {
            lorebookName = chat_metadata[METADATA_KEY];
        }

        lorebookName = getArchiveLoreBookRoute()?.name ?? lorebookName;

        // Get current model/temperature settings (following ModelTempLocks approach)
        let modelSettings = null;

        try {
            // Get API info using the same method as ModelTempLocks
            const currentApiInfo = getCurrentApiInfo();

            // Get temperature using the same method as ModelTempLocks
            const apiSelectors = getApiSelectors();
            const rawTemp =
                $(apiSelectors.temp).val() ??
                $(apiSelectors.tempCounter).val();
            const currentTemp = Number.isFinite(parseFloat(rawTemp))
            ? parseFloat(rawTemp)
            : 0.7;

            // Get model using the same method as ModelTempLocks
            let currentModel = $(apiSelectors.model).val() || '';

            modelSettings = {
                api: currentApiInfo.api,
                model: currentModel,
                temperature: currentTemp,
                completionSource: currentApiInfo.completionSource,
                source: 'current_ui'
            };

        } catch (error) {
            console.warn(`${MODULE_NAME}: Could not get current model/temperature settings:`, error);
            modelSettings = null;
        }

        const result = {
            characterName,
            chatId,
            chatName,
            groupId,
            isGroupChat,
            isNarratorMode,
            isMultiCharacter: isGroupChat || isNarratorMode,
            chatMode: isGroupChat ? 'group' : isNarratorMode ? 'narrator' : 'solo',
            supportsNativeCharacterFilters: isGroupChat,
            lorebookName,
            modelSettings
        };


        // Add group-specific properties when in group chat

        return result;

    } catch (error) {
        console.warn(`${MODULE_NAME}: Error getting context:`, error);
        return {
            characterName: null,
            chatId: null,
            chatName: null,
            groupId: null,
            groupName: null,
            isGroupChat: false,
            isNarratorMode: false,
            isMultiCharacter: false,
            chatMode: 'solo',
            supportsNativeCharacterFilters: false,
        };
    }
}

export function getCurrentManualLorebookResolution(options = {}) {
    const settings = options.settings || extension_settings.STMemoryBooks || {};
    const markers = options.markers || getSceneMarkers() || {};
    const context = options.context || getCurrentMemoryBooksContext();
    const character = options.character || characters?.[this_chid] || null;
    return resolveManualLorebookForCharacter({
        manualModeEnabled: !!settings?.moduleSettings?.manualModeEnabled,
        isGroupChat: !!context?.isGroupChat,
        characterKey: character?.avatar,
        manualLorebook: markers.manualLorebook,
        locks: settings.characterMemoryBookLocks,
    });
}

export function getArchiveLoreBookRoute() {
    if (!globalThis.archiveLoreFork) return null;
    const context = getContext();
    return resolveBookPreference(extension_settings.STMemoryBooks, {
        chatBook: chat_metadata?.[METADATA_KEY] || '',
        characterBook: characters?.[this_chid]?.data?.extensions?.world || '',
        isGroup: !!context?.groupId,
    });
}

/**
 * Determines which lorebook to use based on settings and chat metadata.
 * If in manual mode and no lorebook is set, it will trigger a selection popup.
 *
 * Note: This function only shows the selection popup when NO manual lorebook is currently set.
 * If a manual lorebook already exists, it returns that lorebook without prompting.
 * For "change" operations that should always show a selection popup, use showLorebookSelectionPopup() instead.
 *
 * @returns {Promise<string|null>} The name of the effective lorebook, or null if none is available/selected.
 */
export async function getEffectiveLorebookName() {
    const route = getArchiveLoreBookRoute();
    if (route) return route.name && world_names.includes(route.name) ? route.name : null;
    const settings = extension_settings.STMemoryBooks;

    // This helper keeps its legacy behavior on purpose. Passive read paths still
    // use it to resolve a best-effort lorebook without invoking the shared
    // interactive recovery flow, which is reserved for write/generation paths.

    // If manual mode is OFF, use the default chat-bound lorebook
    if (!settings.moduleSettings.manualModeEnabled) {
        return chat_metadata?.[METADATA_KEY] || null;
    }

    // Manual mode is ON. A solo character lock overrides this chat's manual selection.
    const stmbData = getSceneMarkers() || {}; // This function already gets the right metadata object
    const resolution = getCurrentManualLorebookResolution({ settings, markers: stmbData });
    if (resolution.lorebookName) {
        // Ensure the designated lorebook still exists
        if (world_names.includes(resolution.lorebookName)) {
            return resolution.lorebookName;
        } else if (resolution.source === 'character-lock') {
            toastr.error(tr(
                'STMemoryBooks_CharacterMemoryBookLockMissing',
                'The locked Memory Book "{{lorebookName}}" no longer exists. Unlock this character and choose a valid Memory Book.',
                { lorebookName: resolution.lorebookName },
            ));
            return null;
        } else {
            toastr.error(`The designated manual lorebook "${resolution.lorebookName}" no longer exists. Please select a new one.`);
            delete stmbData.manualLorebook; // Clear the invalid entry
        }
    }

    // No manual lorebook is set. We need to ask the user.
    const lorebookOptions = world_names.map(name => `<option value="${name}">${name}</option>`).join('');

    if (lorebookOptions.length === 0) {
        toastr.error('No lorebooks found to select from.', 'STMemoryBooks');
        return null;
    }

    const popupContent = `
        <h4>${globalThis.archiveLoreFork?'저장할 로어북 선택':'Select a Memory Book'}</h4>
        <div class="world_entry_form_control">
            <p>Manual mode is enabled, but no lorebook has been designated for this chat's memories. Please select one.</p>
            <select id="stmb-manual-lorebook-select" class="text_pole">
                ${lorebookOptions}
            </select>
        </div>
    `;

    const popup = new Popup(popupContent, POPUP_TYPE.TEXT, '', { okButton: globalThis.archiveLoreFork?'선택':'Select', cancelButton: globalThis.archiveLoreFork?'취소':'Cancel' });
    const result = await popup.show();

    if (result === POPUP_RESULT.AFFIRMATIVE) {
        const selectedLorebook = popup.dlg.querySelector('#stmb-manual-lorebook-select').value;

        // Save the selection to the chat's metadata
        stmbData.manualLorebook = selectedLorebook;
        saveMetadataForCurrentContext(); // Use the existing function from sceneManager to save correctly for groups/single chats
        void eventSource.emit(MEMORY_TIER_CACHE_REFRESH_EVENT);

        toastr.success(`"${selectedLorebook}" is now the Memory Book for this chat.`, 'STMemoryBooks');
        return selectedLorebook;
    }

    // User cancelled the selection
    return null;
}

/**
 * Always shows a lorebook selection popup, regardless of current manual lorebook state.
 * This function is intended for "change" operations where the user explicitly wants to select a different lorebook.
 *
 * @param {string} currentLorebook - The currently selected lorebook (optional, for display purposes)
 * @param {{excludedLorebookNames?: string[]}} options - Lorebooks unavailable for selection.
 * @returns {Promise<string|null>} The name of the selected lorebook, or null if cancelled/no selection made.
 */
export async function showLorebookSelectionPopup(currentLorebook = null, options = {}) {
    const originMetadata = getContext().chatMetadata;
    const markers = getSceneMarkers() || {};
    const ignoreCharacterBindings = false;
    const currentCharacterLorebooks = markers.manualCharacterLorebooks
        && typeof markers.manualCharacterLorebooks === 'object'
        && !Array.isArray(markers.manualCharacterLorebooks)
        ? Object.values(markers.manualCharacterLorebooks)
        : [];
    const lockedGroupLorebooks = [];
    const excludedLorebooks = new Set([
        ...(ignoreCharacterBindings ? [] : currentCharacterLorebooks),
        ...(ignoreCharacterBindings ? [] : lockedGroupLorebooks),
        ...(Array.isArray(options.excludedLorebookNames) ? options.excludedLorebookNames : []),
    ].map(name => String(name || '').trim()).filter(Boolean));
    const availableLorebooks = world_names.filter(name => !excludedLorebooks.has(name));

    // Check if lorebooks are available
    if (availableLorebooks.length === 0) {
        toastr.error('No lorebooks found to select from.', 'STMemoryBooks');
        return null;
    }

    const lorebookOptions = [
        currentLorebook && excludedLorebooks.has(currentLorebook)
            ? `<option value="${escapeHtml(currentLorebook)}" selected disabled>${translate('Unavailable character Memory Book: {{name}}', 'STMemoryBooks_ManualLorebookUnavailableCharacterBook').replace('{{name}}', escapeHtml(currentLorebook))}</option>`
            : !currentLorebook
            ? `<option value="" selected disabled>${translate('None selected', 'STMemoryBooks_NoneSelected')}</option>`
            : '',
        ...availableLorebooks.map(name => {
        const selected = name === currentLorebook ? ' selected' : '';
        return `<option value="${escapeHtml(name)}"${selected}>${escapeHtml(name)}</option>`;
        }),
    ].join('');

    const popupContent = `
        <h4>${globalThis.archiveLoreFork?'저장할 로어북 선택':'Select a Memory Book'}</h4>
        <div class="world_entry_form_control">
            <p>${globalThis.archiveLoreFork?'이 채팅의 기억을 저장할 로어북을 선택합니다. 기존 로어북 내용은 그대로 유지됩니다.':"Choose which lorebook should be used for this chat’s memories."}</p>
            ${currentLorebook ? `<p><strong>Current:</strong> ${escapeHtml(currentLorebook)}</p>` : ''}
            <select id="stmb-manual-lorebook-select" class="text_pole">
                ${lorebookOptions}
            </select>
        </div>
    `;

    const popup = new Popup(popupContent, POPUP_TYPE.TEXT, '', { okButton: globalThis.archiveLoreFork?'선택':'Select', cancelButton: globalThis.archiveLoreFork?'취소':'Cancel' });
    if (globalThis.archiveLoreFork) markStmbPopup(popup);
    const result = await popup.show();

    if (result === POPUP_RESULT.AFFIRMATIVE) {
        if(globalThis.archiveLoreFork && getContext().chatMetadata !== originMetadata)throw new Error('채팅이 변경되었습니다. 해당 채팅에서 로어북을 다시 선택해 주세요.');
        const selectedLorebook = popup.dlg.querySelector('#stmb-manual-lorebook-select').value;
        if (!selectedLorebook) {
            toastr.error(translate('Please select a lorebook for manual mode', 'STMemoryBooks_PleaseSelectLorebookForManualMode'), 'STMemoryBooks');
            return null;
        }
        if (excludedLorebooks.has(selectedLorebook)) {
            toastr.error(
                translate('A character Memory Book cannot also be the main group Memory Book.', 'STMemoryBooks_ManualLorebookCharacterConflict'),
                'STMemoryBooks',
            );
            return null;
        }

        // Only save and show success if a different lorebook was actually selected
        if (selectedLorebook !== currentLorebook) {
            const stmbData = getSceneMarkers();
            if (options.binding === 'chat') chat_metadata[METADATA_KEY] = selectedLorebook;
            else stmbData.manualLorebook = selectedLorebook;
            saveMetadataForCurrentContext();
            void eventSource.emit(MEMORY_TIER_CACHE_REFRESH_EVENT);

            toastr.success(`Manual lorebook changed to: ${selectedLorebook}`, 'STMemoryBooks');
            return selectedLorebook;
        } else {
            // Same lorebook selected, no need to save or show success
            return selectedLorebook;
        }
    }

    // User cancelled the selection
    return null;
}


/**
 * Get current model and temperature settings with comprehensive validation
 */
export function getCurrentModelSettings(profile) {
    try {
        if (!profile) {
            throw new Error('getCurrentModelSettings requires a profile');
        }
        const conn = profile.effectiveConnection || profile.connection;
        if (!conn) {
            throw new Error('Profile is missing connection');
        }
        const model = (conn.model || '').trim();
        if (!model) {
            throw new Error('Profile is missing required connection.model');
        }
        let temp = parseTemperature(conn.temperature);
        if (temp === null) temp = 0.7;

        return {
            model,
            temperature: temp,
        };
    } catch (error) {
        console.warn(`${MODULE_NAME}: Error getting current model settings:`, error);
        throw error;
    }
}

/**
 * UI-based model/temperature reader (for dynamic ST settings or overrides)
 */
export function getUIModelSettings() {
    try {
        const selectors = getApiSelectors();
        const currentModel = ($(selectors.model).val() || '').trim();
        let currentTemp = 0.7;
        const tempValue = $(selectors.temp).val() || $(selectors.tempCounter).val();
        if (tempValue !== null && tempValue !== undefined && tempValue !== '') {
            const parsedTemp = parseFloat(tempValue);
            if (!isNaN(parsedTemp) && parsedTemp >= 0 && parsedTemp <= 2) {
                currentTemp = parsedTemp;
            }
        }
        return {
            model: currentModel,
            temperature: currentTemp,
        };
    } catch (error) {
        console.warn(`${MODULE_NAME}: Error getting UI model settings:`, error);
        return {
            model: '',
            temperature: 0.7
        };
    }
}

/**
 * Estimate tokens for a text string using the project tokenizer with a safe fallback.
 * Returns input (prompt) tokens, an estimated output token count, and the total.
 *
 * Callers should pass the exact string they intend to send to the model
 * (e.g., system + prompt + scene), to ensure accurate budgeting and warnings.
 *
 * @param {string} text
 * @param {{ estimatedOutput?: number }} [options]
 * @returns {Promise<{ input: number, output: number, total: number }>}
 */
export async function estimateTokens(text, options = {}) {
    const { estimatedOutput = 300 } = options;
    const content = String(text || '');
    const inputTokens = Math.ceil(content.length / 4);
    return {
        input: inputTokens,
        output: estimatedOutput,
        total: inputTokens + estimatedOutput,
    };
}

/**
 * Resolve a profile's effective connection into a normalized shape
 * { api, model, temperature, endpoint, apiKey, connectionProfileId, reverseProxy }.
 * - Applies normalizeCompletionSource to api
 * - Clamps temperature to [0, 2] with default 0.7
 * - Passes through endpoint/apiKey/connectionProfileId/reverseProxy if provided on the profile connection
 *
 * @param {Object} profile
 * @returns {{ api: string, model: string, temperature: number, endpoint?: string, apiKey?: string, connectionProfileId?: string, reverseProxy?: boolean }}
 */
export function resolveEffectiveConnectionFromProfile(profile) {
    const conn = (profile?.effectiveConnection || profile?.connection || {});
    const api = normalizeCompletionSource(conn.api || 'openai');
    const model = (conn.model || '').trim();
    let temperature = 0.7;
    if (typeof conn.temperature === 'number' && !Number.isNaN(conn.temperature)) {
        temperature = Math.max(0, Math.min(2, conn.temperature));
    }
    const endpoint = conn.endpoint ? String(conn.endpoint) : undefined;
    const apiKey = conn.apiKey ? String(conn.apiKey) : undefined;
    const connectionProfileId = conn.connectionProfileId ? String(conn.connectionProfileId) : undefined;
    const reverseProxy = !!conn.reverseProxy;

    return { api, model, temperature, endpoint, apiKey, connectionProfileId, reverseProxy };
}


export function getCharacterFilterNameFromAvatar(avatar) {
    const trimmed = String(avatar || '').trim();
    if (!trimmed) {
        return '';
    }

    return trimmed.replace(/\.[^/.]+$/, '');
}


/**
 * Localized built-in preset prompts via i18n.
 * Keys are stable; values are localized strings from SillyTavern i18n.
 * JSON keys in responses must remain: "title", "content", "keywords".
 */
export function getBuiltInPresetPrompts() {
    return {};
}

/**
 * Localized default prompt
 */
export function getDefaultPrompt() {
    return '';
}

/**
 * Default fallback prompt for JSON output
 */
/* DEFAULT_PROMPT now provided via getDefaultPrompt() */

/**
 * Get preset prompt based on preset name (async, supports custom/user presets)
 * @param {string} presetName - Name of the preset
 * @returns {Promise<string>} The prompt text
 */
export async function getPresetPrompt(presetName) {
    return await getCustomPresetPrompt(presetName);
}

/**
 * Get effective prompt from profile
 * Always uses the preset key: built-in or user-defined prompts must be selected as presets.
 * @param {Object} profile - Profile object
 * @returns {Promise<string>} The effective prompt to use
 */
export async function getEffectivePrompt(profile) {
    const prompt=profile?.prompt?.trim() || (profile?.preset ? await getCustomPresetPrompt(profile.preset) : '');
    if(!prompt?.trim() || await isRetiredStockPrompt(prompt))throw new Error('기억 수집 프롬프트가 없습니다. 프롬프트를 만든 뒤 수집 프로필에서 선택해 주세요.');
    return prompt;
}

/**
 * Validate profile structure
 * @param {Object} profile - Profile to validate
 * @returns {boolean} Whether the profile is valid
 */
export function validateProfile(profile) {
    if (!profile || typeof profile !== 'object') {
        console.warn(`${MODULE_NAME}: Profile validation failed - not an object`);
        return false;
    }

    if (!profile.name || typeof profile.name !== 'string') {
        console.warn(`${MODULE_NAME}: Profile validation failed - invalid name`);
        return false;
    }

    // Connection is optional but if present should be an object
    if (profile.connection && typeof profile.connection !== 'object') {
        console.warn(`${MODULE_NAME}: Profile validation failed - invalid connection`);
        return false;
    }

    return true;
}

/**
 * Normalize ordered additional lorebook-entry references stored on a profile.
 * @param {Array} refs
 * @returns {{lorebookName: string, uid: string}[]}
 */


export function generateProfileKey() {
    return `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Get the user-facing lorebook entry title used by STMB pickers/prompts.
 * @param {Object} entry
 * @param {string|number} uidFallback
 * @returns {string}
 */
export function getLorebookEntryDisplayName(entry, uidFallback = '') {
    const comment = String(entry?.comment ?? '').trim();
    if (comment) return comment;
    const name = String(entry?.name ?? '').trim();
    if (name) return name;
    const uid = String(entry?.uid ?? uidFallback ?? '').trim();
    return uid ? `Entry ${uid}` : 'Untitled entry';
}

/**
 * Find a lorebook entry by UID, accepting either object key or entry.uid.
 * @param {Object} lorebookData
 * @param {string|number} uid
 * @returns {Object|null}
 */
export function getLorebookEntryByUid(lorebookData, uid) {
    const uidString = String(uid ?? '');
    if (!uidString || !lorebookData?.entries) return null;
    return lorebookData.entries[uidString]
        || Object.values(lorebookData.entries).find(entry => String(entry?.uid ?? '') === uidString)
        || null;
}

/**
 * Deep clone an object (simplified lodash.cloneDeep alternative)
 * @param {any} obj - Object to clone
 * @returns {any} Deep cloned object
 */
export function deepClone(obj) {
    if (obj === null || typeof obj !== 'object') {
        return obj;
    }

    if (obj instanceof Date) {
        return new Date(obj.getTime());
    }

    if (Array.isArray(obj)) {
        return obj.map(item => deepClone(item));
    }

    const cloned = {};
    for (const key in obj) {
        if (obj.hasOwnProperty(key)) {
            cloned[key] = deepClone(obj[key]);
        }
    }

    return cloned;
}

/**
 * Get all available preset names
 * @returns {string[]} Array of preset names
 */
export function getPresetNames() {
    return ['summary', 'summarize', 'synopsis', 'sumup', 'minimal', 'northgate', 'aelemar', 'comprehensive'];
}

/**
 * Check if a preset name is valid
 * @param {string} presetName - Preset name to check
 * @returns {boolean} Whether the preset exists
 */
export function isValidPreset(presetName) {
    const builtIns = new Set(['summary', 'summarize', 'synopsis', 'sumup', 'minimal', 'northgate', 'aelemar', 'comprehensive']);
    return builtIns.has(presetName);
}

/**
 * Generate a safe profile name from user input
 * @param {string} input - User input
 * @param {string[]} existingNames - Array of existing profile names
 * @returns {string} Safe, unique profile name
 */
export function generateSafeProfileName(input, existingNames = []) {
    if (!input || typeof input !== 'string') {
        input = 'New Profile';
    }

    // Clean the input
    let safeName = input.trim().replace(/[<>:"/\\|?*]/g, '');
    if (!safeName) {
        safeName = 'New Profile';
    }

    // Ensure uniqueness
    let finalName = safeName;
    let counter = 1;

    while (existingNames.includes(finalName)) {
        finalName = `${safeName} (${counter})`;
        counter++;
    }

    return finalName;
}

/**
 * Parse temperature value from string input
 * @param {string|number} input - Temperature input
 * @returns {number|null} Parsed temperature or null if invalid
 */
export function parseTemperature(input) {
    if (typeof input === 'number') {
        return isNaN(input) ? null : Math.max(0, Math.min(2, input));
    }

    if (typeof input === 'string') {
        const parsed = parseFloat(input);
        return isNaN(parsed) ? null : Math.max(0, Math.min(2, parsed));
    }

    return null;
}

/**
 * Parse persisted boolean-like profile flags without treating non-empty strings as true.
 * @param {boolean|string|number} input - Boolean-like input
 * @param {boolean} fallback - Value to use when input is not boolean-like
 * @returns {boolean} Parsed boolean value
 */
export function parseBooleanFlag(input, fallback = false) {
    if (typeof input === 'boolean') {
        return input;
    }

    if (typeof input === 'string') {
        const normalized = input.trim().toLowerCase();
        if (normalized === 'true' || normalized === '1') return true;
        if (normalized === 'false' || normalized === '0') return false;
    }

    if (typeof input === 'number') {
        if (input === 1) return true;
        if (input === 0) return false;
    }

    return fallback;
}

/**
 * Format preset name for display
 * @param {string} presetName - Internal preset name
 * @returns {string} Display-friendly name
 */
export function formatPresetDisplayName(presetName) {
    const def = DISPLAY_NAME_DEFAULTS[presetName];
    const key = DISPLAY_NAME_I18N_KEYS[presetName];
    return (def && key && translate(def, key)) || presetName;
}

/**
 * Creates a clean, validated profile object from raw data.
 * This centralizes profile creation logic from all parts of the extension.
 * @param {Object} data - Raw data for the profile.
 * @param {string} data.name - The desired profile name.
 * @param {string} [data.api='openai'] - The API provider.
 * @param {string} [data.model=''] - The model identifier.
 * @param {number|string} [data.temperature=0.7] - The temperature setting.
 * @param {string} [data.prompt=''] - The custom prompt.
 * @param {string} [data.preset=''] - The selected preset.
 * @param {string} [data.titleFormat=''] - The title format for lorebook entries.
 * @param {string} [data.constVectMode='link'] - The constant/vectorized mode.
 * @param {number} [data.position=1] - The lorebook entry position (World Info after).
 * @param {string} [data.orderMode='auto'] - The ordering mode.
 * @param {number} [data.orderValue=100] - The manual order value.
 * @param {number} [data.reverseStart=9999] - Reverse ordering start (100-9999).
 * @param {boolean} [data.preventRecursion=true] - The prevent recursion flag.
 * @param {boolean} [data.delayUntilRecursion=false] - The delay until recursion flag.
 * @param {boolean} [data.skipStructuredOutput=false] - Whether to skip provider structured-output requests.
 * @param {boolean} [data.useChatCompletionService=false] - Whether to use SillyTavern's ChatCompletionService for eligible requests.
 * @param {string} [data.chatCompletionPreset=''] - Optional SillyTavern chat completion preset for ChatCompletionService.processRequest.
 * @param {string} [data.connectionProfileId=''] - Optional SillyTavern Custom connection profile ID.
 * @param {boolean} [data.reverseProxy=false] - Whether this profile should use reverse proxy settings.
 * @returns {Object} A structured and validated profile object.
 */
export function createProfileObject(data = {}) {
    const inputConn = (data.connection && typeof data.connection === 'object') ? data.connection : {};

    let temperature = parseTemperature(data.temperature ?? inputConn.temperature);
    if (temperature === null) {
        temperature = 0.7;
    }

    const profile = {
        profileKey: (typeof data.profileKey === 'string' && data.profileKey.trim())
            ? data.profileKey.trim()
            : generateProfileKey(),
        name: (data.name || 'New Profile').trim(),
        connection: {
            api: data.api || inputConn.api || 'openai',
            temperature: temperature,
        },
        prompt: (data.prompt || '').trim(),
        preset: data.preset || '',
        constVectMode: data.constVectMode || 'link',
        position: data.position !== undefined ? Number(data.position) : 1,
        orderMode: data.orderMode || 'auto',
        orderValue: data.orderValue !== undefined ? Number(data.orderValue) : 100,
        reverseStart: (() => {
            const rawInput = data.reverseStart;
            if (rawInput === '' || rawInput === null || rawInput === undefined) return 9999;
            const parsed = Number(rawInput);
            const n = Number.isFinite(parsed) ? Math.trunc(parsed) : 9999;
            return clampInt(n, 100, 9999);
        })(),
        preventRecursion: data.preventRecursion !== undefined ? data.preventRecursion : true,
        delayUntilRecursion: data.delayUntilRecursion !== undefined ? data.delayUntilRecursion : false,
        skipStructuredOutput: parseBooleanFlag(data.skipStructuredOutput, false),
    };

    // Preserve builtin marker for the STMB-required "Current SillyTavern Settings" profile.
    if(data.archiveLoreConnectionProfileId)profile.archiveLoreConnectionProfileId=String(data.archiveLoreConnectionProfileId).trim();
    if (data.isBuiltinCurrentST) {
        profile.isBuiltinCurrentST = true;
    }


    if (profile.connection.api !== 'full-manual') {
        profile.useChatCompletionService = parseBooleanFlag(data.useChatCompletionService, false);
        const chatCompletionPreset = String(data.chatCompletionPreset || '').trim();
        if (profile.useChatCompletionService && chatCompletionPreset) {
            profile.chatCompletionPreset = chatCompletionPreset;
        }
    }

    // Set titleFormat if explicitly provided, or if it's not a dynamic profile
    if (data.titleFormat || !data.isDynamicProfile) {
        profile.titleFormat = data.titleFormat || '[000] - {{title}}';
    }

    const model = (data.model ?? inputConn.model ?? '').trim();
    if (model) {
        profile.connection.model = model;
    }

    const connectionProfileId = String(
        data.connectionProfileId ?? inputConn.connectionProfileId ?? '',
    ).trim();
    if (profile.connection.api === 'custom' && connectionProfileId) {
        profile.connection.connectionProfileId = connectionProfileId;
    }

    // Add endpoint and apiKey for full-manual configuration
    const endpoint = (data.endpoint ?? inputConn.endpoint ?? '').trim();
    if (endpoint) {
        profile.connection.endpoint = endpoint;
    }

    const apiKey = (data.apiKey ?? inputConn.apiKey ?? '').trim();
    if (apiKey) {
        profile.connection.apiKey = apiKey;
    }

    const reverseProxy = data.reverseProxy ?? inputConn.reverseProxy;
    if (reverseProxy) {
        profile.connection.reverseProxy = true;
    }

    // A profile should have a preset OR a custom prompt. The custom prompt takes precedence.
    if (profile.prompt && profile.preset) {
        profile.preset = '';
    }

    // If there's no custom prompt and no preset specified, default to the 'summary' preset.
    if (!profile.prompt && !profile.preset) {
        profile.preset = '';
    }

    // Carry outletName only when using Outlet position (7)
    try {
        if (Number(profile.position) === 7 && typeof data.outletName === 'string') {
            const name = data.outletName.trim();
            if (name) {
                profile.outletName = name;
            }
        }
    } catch {}

    return profile;
}

export class StmbCancelledError extends Error {
    constructor(message = 'STMB generation stopped') {
        super(message);
        this.name = 'StmbCancelledError';
    }
}

let stmbStopEpoch = 0;
let stmbInFlightNextId = 1;
const stmbInFlight = new Map(); // id -> { id, label, controller, epoch, startedAt }

export function getStmbStopEpoch() {
    return stmbStopEpoch;
}

export function getStmbInFlightCount() {
    return stmbInFlight.size;
}

export function isStmbStopError(err) {
    if (!err) return false;
    if (err instanceof StmbCancelledError) return true;
    const name = String(err.name || '');
    if (name === 'AbortError') return true;
    // Some code paths throw a plain Error('Cancelled') or similar.
    const msg = String(err.message || '');
    return msg === 'Cancelled' || msg === 'Canceled' || msg.includes('aborted');
}

export function throwIfStmbStopped(epoch) {
    if (epoch !== stmbStopEpoch) {
        throw new StmbCancelledError();
    }
}

/**
 * Register an in-flight STMB task and return a guard object with an AbortSignal.
 * - Call `finish()` in a finally block.
 * - Call `throwIfStopped()` before applying any results.
 */
export function createStmbInFlightTask(label = 'STMB') {
    if(globalThis.archiveLoreUndoing)throw new StmbCancelledError('직전 수집 되돌리기가 진행 중이야. 완료 후 다시 실행해 줘.');
    const id = stmbInFlightNextId++;
    const epoch = stmbStopEpoch;
    const controller = new AbortController();
    const entry = { id, label: String(label || 'STMB'), controller, epoch, startedAt: Date.now() };
    stmbInFlight.set(id, entry);

    const finish = () => {
        stmbInFlight.delete(id);
    };

    const throwIfStopped = () => {
        if (controller.signal.aborted || epoch !== stmbStopEpoch) {
            throw new StmbCancelledError();
        }
    };

    return {
        id,
        label: entry.label,
        epoch,
        signal: controller.signal,
        abort: (reason = 'stmb-stop') => {
            try {
                controller.abort(reason);
            } catch { /* noop */ }
        },
        throwIfStopped,
        finish,
    };
}

/**
 * Panic-stop: abort all tracked in-flight STMB tasks and advance the stop epoch.
 * Returns how many tasks were in-flight at the moment of stopping.
 */
export function stmbStopAllInFlight(reason = 'stmb-stop') {
    stmbStopEpoch++;
    const entries = Array.from(stmbInFlight.values());
    stmbInFlight.clear();
    for (const e of entries) {
        try {
            e.controller.abort(reason);
        } catch { /* noop */ }
    }
    return { stoppedCount: entries.length, epoch: stmbStopEpoch };
}
