import { archiveToast as toastr } from './lore-scoped-toast.js';
import { sideRecordChatTarget } from './lore-side-presets.js';
import { sideSearchControl } from './lore-side-search.js';
import { sideWriteModeControl } from './lore-side-write-mode.js';
import { getArchiveLoreBookRoute } from './utils.js';
// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

import { Popup, POPUP_TYPE, POPUP_RESULT } from './lore-popup.js';
import { DOMPurify } from '../../../../lib.js';
import { escapeHtml } from '../../../utils.js';
import { extension_settings } from '../../../extensions.js';
import { chat_metadata, saveSettingsDebounced } from '../../../../script.js';
import { METADATA_KEY, world_names } from '../../../world-info.js';
import {
    listTemplates,
    getTemplate,
    upsertTemplate,
    duplicateTemplate,
    removeTemplate,
    exportToJSON as exportSidePromptsJSON,
    importFromJSON as importSidePromptsJSON,
    listSets,
    getSet,
    upsertSet,
    duplicateSet,
    removeSet,
} from './sidePromptsManager.js';
import { sidePromptsTableTemplate } from './templatesSidePrompts.js';
import { mountSideAutoToggle } from './lore-native-side-toggle.js';
import { getPopupSort, mountTableSort } from './viewSort.js';
import { translate, applyLocale } from '../../../i18n.js';
import { tr } from './i18nHelpers.js';
import { applySidePromptMacros, collectTemplateRuntimeMacros, extractMacroTokens } from './sidePromptMacros.js';
import { getSceneMarkers, saveMetadataForCurrentContext } from './sceneManager.js';
import { getCurrentMemoryBooksContext, markStmbPopup, withGoBackButton } from "./utils.js";
import { runSidePrompt } from './sidePrompts.js';
import {
    SIDE_PROMPT_AFTER_MEMORY_SET_KEY,
    clearDeletedSidePromptSetReferences,
    getDefaultSidePromptSetKey,
    normalizeSidePromptSetKey,
} from './sidePromptSetDefaults.js';

const SIDE_PROMPT_SET_MODE_INHERIT = 'mode:inherit';
const SIDE_PROMPT_SET_MODE_INDIVIDUAL = 'mode:individual';
const SIDE_PROMPT_SET_VALUE_PREFIX = 'set:';

/**
 * Build a human-readable triggers summary array for display/search
 * @param {any} tpl
 * @returns {string[]}
 */
function getTriggersSummary(tpl) {
    const badges = [];
    const trig = tpl?.triggers || {};
    if (trig.onAfterMemory && !!trig.onAfterMemory.enabled) {
        badges.push(translate('AfterMemory', 'ArchiveLore_AfterMemory'));
    }
    return badges;
}



function getMacroValidationToastOptions() {
    return {
        timeOut: 0,
        extendedTimeOut: 0,
        tapToDismiss: true,
        closeButton: true,
    };
}

function getRuntimeMacroStrippedToastOptions() {
    return {
        timeOut: 0,
        extendedTimeOut: 0,
        tapToDismiss: true,
        closeButton: true,
    };
}

function validateRuntimeMacroTriggerConfig({ name, prompt, responseFormat, titleOverride, afterOn }) {
    const runtimeMacros = collectTemplateRuntimeMacros({
        prompt,
        responseFormat,
        settings: {
            lorebook: {
                entryTitleOverride: String(titleOverride || ''),
            },
        },
    });
    if (runtimeMacros.length === 0) {
        return { ok: true, runtimeMacros, strippedAutoTriggers: [] };
    }

    const strippedAutoTriggers = [];
    if (afterOn) strippedAutoTriggers.push(translate('Run automatically after memory', 'ArchiveLore_RunAutomaticallyAfterMemory'));

    if (strippedAutoTriggers.length === 0) {
        return { ok: true, runtimeMacros, strippedAutoTriggers };
    }

    const displayName = String(name || translate('Untitled Side Prompt', 'ArchiveLore_UntitledSidePrompt'));
    const usage = `/sideprompt "${displayName}" ${runtimeMacros.map(token => `${token}="value"`).join(' ')}`;
    const message = tr(
        'ArchiveLore_RuntimeMacroTriggersStripped',
        'Stripped {{triggers}} from "{{name}}" because it contains custom runtime macros: {{macros}}. Run it manually with {{usage}}.',
        {
            triggers: strippedAutoTriggers.join(', '),
            name: displayName,
            macros: runtimeMacros.join(', '),
            usage,
        },
    );
    toastr.warning(message, translate('ArchiveLore', 'archiveLoreUI.index.toast.title'), getMacroValidationToastOptions());
    return { ok: true, runtimeMacros, strippedAutoTriggers };
}

function formatStrippedTriggerLabel(triggerKey) {
    if (triggerKey === 'onAfterMemory') {
        return translate('Run automatically after memory', 'ArchiveLore_RunAutomaticallyAfterMemory');
    }
    return triggerKey;
}

function showRuntimeMacroImportNormalizationToast(strippedDetails) {
    if (!Array.isArray(strippedDetails) || strippedDetails.length === 0) {
        return;
    }

    const details = strippedDetails
        .map(({ name, triggers }) => {
            const triggerLabels = Array.isArray(triggers) ? triggers.map(formatStrippedTriggerLabel).join(', ') : '';
            return `"${String(name || translate('Untitled Side Prompt', 'ArchiveLore_UntitledSidePrompt'))}" (${triggerLabels})`;
        })
        .join('; ');

    const message = tr(
        'ArchiveLore_RuntimeMacroImportStripped',
        'Stripped automatic triggers from imported side prompts because they contain custom runtime macros: {{details}}.',
        { details },
    );
    toastr.warning(message, translate('ArchiveLore', 'archiveLoreUI.index.toast.title'), getRuntimeMacroStrippedToastOptions());
}

function isStandardKeywordMacro(token) {
    const unresolved = extractMacroTokens(applySidePromptMacros(String(token || '')));
    return !unresolved.includes(token);
}

function validateKeywordsMacroConfig({ prompt, responseFormat, keywordsTemplate }) {
    const normalizedKeywords = String(keywordsTemplate || '').trim();
    if (!normalizedKeywords) {
        return { ok: true };
    }

    const allowedMacros = new Set([
        ...extractMacroTokens(prompt),
        ...extractMacroTokens(responseFormat),
    ]);
    const disallowedMacros = extractMacroTokens(normalizedKeywords).filter(token => !allowedMacros.has(token) && !isStandardKeywordMacro(token));
    if (disallowedMacros.length === 0) {
        return { ok: true };
    }

    toastr.error(
        tr(
            'ArchiveLore_SidePromptKeywordsInvalidMacros',
            'Lorebook Entry Keywords may only use ST standard macros or macros already defined in Prompt or Response Format: {{macros}}.',
            { macros: disallowedMacros.join(', ') },
        ),
        translate('ArchiveLore', 'archiveLoreUI.index.toast.title'),
    );
    return { ok: false, disallowedMacros };
}

function getMemoryLorebookName() {
    const route = getArchiveLoreBookRoute();
    if (route) return route.name || '';
    const settings = extension_settings?.ArchiveLore;
    return chat_metadata?.[METADATA_KEY] || null;
}

function getChatSidePromptLorebookOverrides() {
    const markers = getSceneMarkers() || {};
    return markers.sidePromptLorebookOverrides && typeof markers.sidePromptLorebookOverrides === 'object'
        ? markers.sidePromptLorebookOverrides
        : {};
}

function setChatSidePromptLorebookOverride(key, lorebookName, legacyKeys = []) {
    const normalizedKey = String(key || '').trim();
    if (!normalizedKey) return;

    const markers = getSceneMarkers() || {};
    if (!markers.sidePromptLorebookOverrides || typeof markers.sidePromptLorebookOverrides !== 'object') {
        markers.sidePromptLorebookOverrides = {};
    }
    for (const legacyKey of legacyKeys) delete markers.sidePromptLorebookOverrides[legacyKey];

    const normalizedLorebook = String(lorebookName || '').trim();
    if (normalizedLorebook) {
        markers.sidePromptLorebookOverrides[normalizedKey] = normalizedLorebook;
    } else {
        delete markers.sidePromptLorebookOverrides[normalizedKey];
        if (Object.keys(markers.sidePromptLorebookOverrides).length === 0) {
            delete markers.sidePromptLorebookOverrides;
        }
    }

    saveMetadataForCurrentContext();
}

function getChatAfterMemorySetSelection() {
    const markers = getSceneMarkers() || {};
    const hasOverride = Object.hasOwn(markers, SIDE_PROMPT_AFTER_MEMORY_SET_KEY);
    return {
        hasOverride,
        setKey: hasOverride
            ? normalizeSidePromptSetKey(markers[SIDE_PROMPT_AFTER_MEMORY_SET_KEY])
            : '',
    };
}

function setChatAfterMemorySetMode(mode) {
    const markers = getSceneMarkers() || {};
    if (mode === SIDE_PROMPT_SET_MODE_INHERIT) {
        delete markers[SIDE_PROMPT_AFTER_MEMORY_SET_KEY];
    } else if (mode === SIDE_PROMPT_SET_MODE_INDIVIDUAL) {
        markers[SIDE_PROMPT_AFTER_MEMORY_SET_KEY] = '';
    } else if (mode.startsWith(SIDE_PROMPT_SET_VALUE_PREFIX)) {
        markers[SIDE_PROMPT_AFTER_MEMORY_SET_KEY] = normalizeSidePromptSetKey(
            decodeURIComponent(mode.slice(SIDE_PROMPT_SET_VALUE_PREFIX.length)),
        );
    } else {
        return;
    }
    saveMetadataForCurrentContext();
}

function getLorebookTargetSelectValue(tpl) {
    const chatOverrides = getChatSidePromptLorebookOverrides();
    const target = sideRecordChatTarget(tpl, chatOverrides);
    if (target.conflict) return '__conflict__';
    const hasChatOverride = target.hasOverride;
    const chatOverride = target.name;
    if (hasChatOverride && chatOverride === '__memory__') {
        return '__memory__';
    }
    if (hasChatOverride && chatOverride && Array.isArray(world_names) && world_names.includes(chatOverride)) {
        return chatOverride;
    }

    const templateOverride = String(tpl?.settings?.lorebook?.targetLorebookName || '').trim();
    if (templateOverride && Array.isArray(world_names) && world_names.includes(templateOverride)) {
        return templateOverride;
    }

    return '__memory__';
}

function buildLorebookTargetBlock({ idPrefix, tpl = null }) {
    const selectedValue = getLorebookTargetSelectValue(tpl);
    const memoryLorebook = getMemoryLorebookName();
    const memoryLabel = memoryLorebook
        ? tr('ArchiveLore_SidePromptLorebookSameAsMemoryNamed', 'Same as memory lorebook ({{name}})', { name: memoryLorebook })
        : translate('Same as memory lorebook (none selected)', 'ArchiveLore_SidePromptLorebookSameAsMemoryNone');
    const options = [
        ...(selectedValue === '__conflict__' ? [`<option value="__conflict__" selected disabled>${escapeHtml(translate('Choose a destination (previous targets differ)', 'ArchiveLore_Side_SelectTarget'))}</option>`] : []),
        `<option value="__memory__" ${selectedValue === '__memory__' ? 'selected' : ''}>${escapeHtml(memoryLabel)}</option>`,
        ...((Array.isArray(world_names) ? world_names : []).map(name =>
            `<option value="${escapeHtml(name)}" ${selectedValue === name ? 'selected' : ''}>${escapeHtml(name)}</option>`
        )),
    ].join('');

    return `
        <div class="world_entry_form_control archive-lore-sp-lorebook-target">
            <label for="${idPrefix}-target-select">
                <h5 style="margin: 8px 0 4px 0;">${escapeHtml(translate('Save side prompt entry to:', 'ArchiveLore_SidePromptLorebookSaveTo'))}</h5>
                <select id="${idPrefix}-target-select" class="text_pole" data-original-value="${escapeHtml(selectedValue)}">
                    ${options}
                </select>
            </label>
            <small class="opacity70p al-optional-help">${escapeHtml(translate('Changing this target will ask whether to save it for this chat only or for this side prompt going forward.', 'ArchiveLore_SidePromptLorebookHelp'))}</small>
        </div>
    `;
}

async function promptLorebookTargetSaveScope() {
    const content = DOMPurify.sanitize(`
        <h3>${escapeHtml(translate('Save Lorebook Target', 'ArchiveLore_SaveLorebookTarget'))}</h3>
        <div class="world_entry_form_control">
            <p>${escapeHtml(translate('Save this side prompt lorebook target for this chat only, or for this side prompt going forward?', 'ArchiveLore_SaveLorebookTargetDesc'))}</p>
        </div>
    `);
    const popup = new Popup(content, POPUP_TYPE.TEXT, '', {
        okButton: false,
        cancelButton: translate('Cancel', 'ArchiveLore_Cancel'),
        customButtons: [
            {
                text: translate('This chat only', 'ArchiveLore_ThisChatOnly'),
                result: POPUP_RESULT.CUSTOM1,
                appendAtEnd: true,
            },
            {
                text: translate('This side prompt going forward', 'ArchiveLore_ThisSidePromptGoingForward'),
                result: POPUP_RESULT.CUSTOM2,
                appendAtEnd: true,
            },
        ],
    });
    markStmbPopup(popup);

    const result = await popup.show();
    if (result === POPUP_RESULT.CUSTOM1) return 'chat';
    if (result === POPUP_RESULT.CUSTOM2) return 'template';
    return null;
}

/**
 * Render the templates table HTML using Handlebars
 * @param {Array} templates
 * @returns {string}
 */
function renderTemplatesTable(templates) {
    const items = (templates || []).map(t => ({
        key: String(t.key || ''),
        name: String(t.name || ''),
        enabled: t.enabled === true,
        badges: getTriggersSummary(t),
    }));
    return sidePromptsTableTemplate({ items });
}


/**
 * Refresh the list in the open popup
 * @param {Popup} popup
 * @param {string|null} preserveKey
 */
async function refreshList(popup, preserveKey = null) {
    const listContainer = popup?.dlg?.querySelector('#archive-lore-sp-list');
    if (!listContainer) return;

    const templates = await listTemplates();
    const scrollTop = listContainer.scrollTop;
    listContainer.innerHTML = DOMPurify.sanitize(renderTemplatesTable(templates));
    try { applyLocale(listContainer); } catch {}
    listContainer.scrollTop = scrollTop;

    // Restore selection
    if (preserveKey) {
        const row = listContainer.querySelector(`tr[data-tpl-key="${CSS.escape(preserveKey)}"]`);
        if (row) {
            row.style.backgroundColor = 'var(--cobalt30a)';
            row.style.border = '';
        }
    }
}

function renderAfterMemorySetMode(sets) {
    const { hasOverride, setKey: selectedKey } = getChatAfterMemorySetSelection();
    const sceneContext = getCurrentMemoryBooksContext();
    const defaultSetKey = getDefaultSidePromptSetKey(
        extension_settings?.ArchiveLore?.moduleSettings,
        sceneContext,
    );
    const defaultSet = (sets || []).find(set => set.key === defaultSetKey);
    const inheritLabel = translate('Inherit solo chat default', 'ArchiveLore_InheritSoloSidePromptDefault');
    const inheritedMissingLabel = !defaultSet && defaultSetKey
        ? ` — ${tr('ArchiveLore_MissingSidePromptSetOption', 'Missing set: {{key}}', { key: defaultSetKey })}`
        : '';
    const hasSelected = selectedKey && (sets || []).some(set => set.key === selectedKey);
    const options = [
        `<option value="${SIDE_PROMPT_SET_MODE_INHERIT}" ${!hasOverride ? 'selected' : ''}>${escapeHtml(inheritLabel + inheritedMissingLabel)}</option>`,
        `<option value="${SIDE_PROMPT_SET_MODE_INDIVIDUAL}" ${hasOverride && !selectedKey ? 'selected' : ''}>${escapeHtml(translate('Use individually-enabled side prompts', 'ArchiveLore_UseIndividuallyEnabledSidePrompts'))}</option>`,
        ...(hasSelected ? [] : selectedKey ? [`<option value="${SIDE_PROMPT_SET_VALUE_PREFIX}${encodeURIComponent(selectedKey)}" selected>${escapeHtml(tr('ArchiveLore_MissingSidePromptSetOption', 'Missing set: {{key}}', { key: selectedKey }))}</option>`] : []),
        ...(sets || []).map(set => `<option value="${SIDE_PROMPT_SET_VALUE_PREFIX}${encodeURIComponent(set.key)}" ${hasOverride && selectedKey === set.key ? 'selected' : ''}>${escapeHtml(set.name)}</option>`),
    ].join('');

    return `
        <div class="world_entry_form_control">
            <label for="archive-lore-sp-after-memory-set-mode">
                <h4>${escapeHtml(translate('After-memory side prompt mode for this chat', 'ArchiveLore_AfterMemorySidePromptMode'))}</h4>
                <select id="archive-lore-sp-after-memory-set-mode" class="text_pole">
                    ${options}
                </select>
            </label>
            <small class="opacity70p al-optional-help">기본 설정을 따르거나, 이 채팅에서 사용할 사이드 항목·세트를 직접 선택할 수 있습니다.</small>
        </div>
    `;
}

function renderSetsList(sets) {
    const rows = (sets || []).map(set => `
        <tr data-set-key="${escapeHtml(set.key)}" style="border-bottom: 1px solid var(--SmartThemeBorderColor);">
            <td style="padding: 8px;">${escapeHtml(set.name)}</td>
            <td style="padding: 8px;">${Number(set.items?.length || 0)}</td>
            <td style="padding: 8px; text-align:right;">
                <span class="archive-lore-sp-inline-actions" style="display: inline-flex; gap: 10px;">
                    <button class="archive-lore-sp-set-action archive-lore-sp-set-action-edit" title="${escapeHtml(translate('Edit', 'ArchiveLore_Edit'))}" aria-label="${escapeHtml(translate('Edit', 'ArchiveLore_Edit'))}" style="background:none;border:none;cursor:pointer;"><i class="fa-solid fa-pen"></i></button>
                    <button class="archive-lore-sp-set-action archive-lore-sp-set-action-duplicate" title="${escapeHtml(translate('Duplicate', 'ArchiveLore_Duplicate'))}" aria-label="${escapeHtml(translate('Duplicate', 'ArchiveLore_Duplicate'))}" style="background:none;border:none;cursor:pointer;"><i class="fa-solid fa-copy"></i></button>
                    <button class="archive-lore-sp-set-action archive-lore-sp-set-action-delete" title="${escapeHtml(translate('Delete', 'ArchiveLore_Delete'))}" aria-label="${escapeHtml(translate('Delete', 'ArchiveLore_Delete'))}" style="background:none;border:none;cursor:pointer;color:var(--redColor);"><i class="fa-solid fa-trash"></i></button>
                </span>
            </td>
        </tr>
    `).join('');

    return `
        <div class="world_entry_form_control al-side-sets">
            <div class="al-side-heading"><h4>${escapeHtml(translate('Side Prompt Sets', 'ArchiveLore_SidePromptSets'))}</h4><button id="archive-lore-sp-new-set" class="menu_button al-side-icon" title="${escapeHtml(translate('New Set', 'ArchiveLore_NewSidePromptSet'))}" aria-label="${escapeHtml(translate('New Set', 'ArchiveLore_NewSidePromptSet'))}"><i class="fa-solid fa-plus" aria-hidden="true"></i></button></div>
            <small class="opacity70p al-optional-help">${escapeHtml(translate('Sets define which side prompts run instead of individually-enabled after-memory side prompts when a chat selects that set.', 'ArchiveLore_SidePromptSetsHelp'))}</small>
            <div style="max-height: 220px; overflow-y: auto; margin-top: 8px;">
                <table style="width: 100%; border-collapse: collapse;">
                    <thead>
                        <tr>
                            <th style="text-align:left;">${escapeHtml(translate('Name', 'ArchiveLore_Name'))}</th>
                            <th style="width: 80px; text-align:left;">${escapeHtml(translate('Items', 'ArchiveLore_Items'))}</th>
                            <th style="width: 120px; text-align:right;">${escapeHtml(translate('Actions', 'ArchiveLore_Actions'))}</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows || `<tr><td colspan="3"><div class="opacity50p">${escapeHtml(translate('No side prompt sets available', 'ArchiveLore_NoSidePromptSetsAvailable'))}</div></td></tr>`}
                    </tbody>
                </table>
            </div>

        </div>
    `;
}

async function refreshSetControls(popup) {
    const container = popup?.dlg?.querySelector('#archive-lore-sp-set-controls');
    if (!container) return;
    const sets = await listSets();
    container.innerHTML = DOMPurify.sanitize(renderAfterMemorySetMode(sets) + renderSetsList(sets));
    try { applyLocale(container); } catch (e) { /* no-op */ }
    mountTableSort(container.querySelector('table'), getPopupSort(popup, 'sets'),
        ['name', 'items', null], {
            name: row => row.cells[0]?.textContent.trim(),
            items: row => Number(row.cells[1]?.textContent.trim()) || 0,
        });

    container.querySelector('#archive-lore-sp-after-memory-set-mode')?.addEventListener('change', (e) => {
        setChatAfterMemorySetMode(e.target.value);
        toastr.success(translate('After-memory side prompt mode saved for this chat.', 'ArchiveLore_SidePromptSetModeSaved'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
    });
    container.querySelector('#archive-lore-sp-new-set')?.addEventListener('click', async () => {
        await openEditSet(popup, null);
    });
}

function makeSetItemId() {
    return `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function getTemplateOptions(templates, selectedKey) {
    return (templates || []).map(tpl =>
        `<option value="${escapeHtml(tpl.key)}" ${selectedKey === tpl.key ? 'selected' : ''}>${escapeHtml(tpl.name)}</option>`
    ).join('');
}

function buildSetItemMacroFields(tpl, item) {
    const macros = tpl ? collectTemplateRuntimeMacros(tpl) : [];
    if (macros.length === 0) {
        return `<small class="opacity50p">${escapeHtml(translate('No runtime macros for this side prompt.', 'ArchiveLore_NoRuntimeMacrosForSidePrompt'))}</small>`;
    }
    return macros.map(token => `
        <label style="display:block; margin-top: 6px;">
            <small>${escapeHtml(token)}</small>
            <input type="text" class="text_pole archive-lore-sp-set-item-macro" data-token="${escapeHtml(token)}" value="${escapeHtml(item?.runtimeMacros?.[token] || '')}" placeholder="${escapeHtml(translate('Literal value or set macro, e.g. {{npc_1}}', 'ArchiveLore_SetMacroValuePlaceholder'))}">
        </label>
    `).join('');
}

function renderSetItemRow(item, templates) {
    const tpl = (templates || []).find(t => t.key === item.promptKey) || templates?.[0] || null;
    const promptKey = item.promptKey || tpl?.key || '';
    return `
        <div class="archive-lore-sp-set-item" data-item-id="${escapeHtml(item.id || makeSetItemId())}" style="border:1px solid var(--SmartThemeBorderColor); padding:8px; margin-bottom:8px;">
            <div class="flex-container" style="gap:8px; align-items:end; flex-wrap:wrap;">
                <label style="flex: 1 1 220px;">
                    <h5 style="margin:0 0 4px 0;">${escapeHtml(translate('Side Prompt', 'ArchiveLore_SidePrompt'))}</h5>
                    <select class="text_pole archive-lore-sp-set-item-prompt">
                        ${getTemplateOptions(templates, promptKey)}
                    </select>
                </label>
                <label style="flex: 1 1 220px;">
                    <h5 style="margin:0 0 4px 0;">${escapeHtml(translate('Row Label / Title', 'ArchiveLore_SetItemLabel'))}</h5>
                    <input type="text" class="text_pole archive-lore-sp-set-item-label" value="${escapeHtml(item.label || '')}" placeholder="${escapeHtml(translate('Optional title for this row', 'ArchiveLore_SetItemLabelPlaceholder'))}">
                </label>
                <button class="menu_button archive-lore-sp-set-item-up" type="button" title="${escapeHtml(translate('Move up', 'ArchiveLore_MoveUp'))}"><i class="fa-solid fa-arrow-up"></i></button>
                <button class="menu_button archive-lore-sp-set-item-down" type="button" title="${escapeHtml(translate('Move down', 'ArchiveLore_MoveDown'))}"><i class="fa-solid fa-arrow-down"></i></button>
                <button class="menu_button archive-lore-sp-set-item-copy" type="button" title="${escapeHtml(translate('Duplicate', 'ArchiveLore_Duplicate'))}"><i class="fa-solid fa-copy"></i></button>
                <button class="menu_button archive-lore-sp-set-item-delete" type="button" title="${escapeHtml(translate('Delete', 'ArchiveLore_Delete'))}"><i class="fa-solid fa-trash"></i></button>
            </div>
            <div class="archive-lore-sp-set-item-macros" style="margin-top:8px;">
                <h5 style="margin:0 0 4px 0;">${escapeHtml(translate('Macro Values', 'ArchiveLore_MacroValues'))}</h5>
                ${buildSetItemMacroFields(tpl, item)}
            </div>
        </div>
    `;
}

function collectSetItemFromRow(row) {
    const runtimeMacros = {};
    row.querySelectorAll('.archive-lore-sp-set-item-macro').forEach(input => {
        const token = input.dataset.token;
        if (token) runtimeMacros[token] = input.value || '';
    });
    return {
        id: row.dataset.itemId || makeSetItemId(),
        promptKey: row.querySelector('.archive-lore-sp-set-item-prompt')?.value || '',
        label: row.querySelector('.archive-lore-sp-set-item-label')?.value?.trim() || '',
        runtimeMacros,
    };
}

function collectSetItemsFromDialog(dlg) {
    return Array.from(dlg.querySelectorAll('.archive-lore-sp-set-item'))
        .map(collectSetItemFromRow)
        .filter(item => item.promptKey);
}

async function openEditSet(parentPopup, key = null) {
    const templates = await listTemplates();
    if (!templates.length) {
        toastr.error(translate('Create a side prompt before creating a set.', 'ArchiveLore_CreateSidePromptBeforeSet'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
        return;
    }
    const existing = key ? await getSet(key) : null;
    const initialItems = existing?.items?.length
        ? existing.items
        : [{ id: makeSetItemId(), promptKey: templates[0].key, label: '', runtimeMacros: {} }];
    const rows = initialItems.map(item => renderSetItemRow(item, templates)).join('');
    const content = `
        <h3>${escapeHtml(existing ? translate('Edit Side Prompt Set', 'ArchiveLore_EditSidePromptSet') : translate('New Side Prompt Set', 'ArchiveLore_NewSidePromptSet'))}</h3>
        <div class="world_entry_form_control">
            <label for="archive-lore-sp-set-name">
                <h4>${escapeHtml(translate('Set Name', 'ArchiveLore_SetName'))}</h4>
                <input id="archive-lore-sp-set-name" class="text_pole" type="text" value="${escapeHtml(existing?.name || '')}">
            </label>
        </div>
        <div class="world_entry_form_control">
            <small class="opacity70p al-optional-help">${escapeHtml(translate('Each row runs one side prompt. You can use literal macro values or set-level macros like {{npc_1}} for /sideprompt-macroset.', 'ArchiveLore_SetEditorHelp'))}</small>
        </div>
        <div id="archive-lore-sp-set-items">${rows}</div>
        <div class="buttons_block justifyCenter gap10px whitespacenowrap">
            <button id="archive-lore-sp-set-add-item" class="menu_button whitespacenowrap" type="button">${escapeHtml(translate('Add Row', 'ArchiveLore_AddSetItem'))}</button>
        </div>
    `;

    const setPopup = new Popup(DOMPurify.sanitize(content), POPUP_TYPE.TEXT, '', withGoBackButton({
        wide: true,
        large: true,
        allowVerticalScrolling: true,
        okButton: translate('Save', 'ArchiveLore_Save'),
        cancelButton: translate('Cancel', 'ArchiveLore_Cancel'),
    }));

    const attachHandlers = () => {
        const dlg = setPopup.dlg;
        if (!dlg) return;
        const rowsContainer = dlg.querySelector('#archive-lore-sp-set-items');
        const refreshRowMacros = (row) => {
            const item = collectSetItemFromRow(row);
            const tpl = templates.find(t => t.key === item.promptKey) || templates[0];
            const macroContainer = row.querySelector('.archive-lore-sp-set-item-macros');
            if (macroContainer) {
                macroContainer.innerHTML = DOMPurify.sanitize(`<h5 style="margin:0 0 4px 0;">${escapeHtml(translate('Macro Values', 'ArchiveLore_MacroValues'))}</h5>${buildSetItemMacroFields(tpl, item)}`);
            }
        };
        dlg.querySelector('#archive-lore-sp-set-add-item')?.addEventListener('click', () => {
            rowsContainer.insertAdjacentHTML('beforeend', DOMPurify.sanitize(renderSetItemRow({ id: makeSetItemId(), promptKey: templates[0].key, label: '', runtimeMacros: {} }, templates)));
        });
        dlg.addEventListener('change', (e) => {
            const row = e.target.closest('.archive-lore-sp-set-item');
            if (row && e.target.classList.contains('archive-lore-sp-set-item-prompt')) {
                refreshRowMacros(row);
            }
        });
        dlg.addEventListener('click', (e) => {
            const row = e.target.closest('.archive-lore-sp-set-item');
            if (!row) return;
            if (e.target.closest('.archive-lore-sp-set-item-delete')) {
                row.remove();
            } else if (e.target.closest('.archive-lore-sp-set-item-copy')) {
                const item = collectSetItemFromRow(row);
                item.id = makeSetItemId();
                row.insertAdjacentHTML('afterend', DOMPurify.sanitize(renderSetItemRow(item, templates)));
            } else if (e.target.closest('.archive-lore-sp-set-item-up')) {
                const prev = row.previousElementSibling;
                if (prev) row.parentElement.insertBefore(row, prev);
            } else if (e.target.closest('.archive-lore-sp-set-item-down')) {
                const next = row.nextElementSibling;
                if (next) row.parentElement.insertBefore(next, row);
            }
        });
    };

    const showPromise = setPopup.show();
    attachHandlers();
    const result = await showPromise;
    if (result !== POPUP_RESULT.AFFIRMATIVE) return;

    const dlg = setPopup.dlg;
    const name = dlg.querySelector('#archive-lore-sp-set-name')?.value?.trim() || '';
    const items = collectSetItemsFromDialog(dlg);
    if (!items.length) {
        toastr.error(translate('Add at least one side prompt to the set.', 'ArchiveLore_SetNeedsItem'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
        return;
    }

    try {
        await upsertSet({ key: existing?.key || null, name, items });
        toastr.success(translate('Side prompt set saved.', 'ArchiveLore_SidePromptSetSaved'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
        window.dispatchEvent(new CustomEvent('archive-lore-sideprompts-updated'));
        await refreshSetControls(parentPopup);
    } catch (err) {
        console.error('ArchiveLore: Error saving side prompt set:', err);
        toastr.error(translate('Failed to save side prompt set.', 'ArchiveLore_FailedToSaveSidePromptSet'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
    }
}

/**
 * Open editor for an existing template (triggers-based)
 * @param {Popup} parentPopup
 * @param {string} key
 */
async function openEditTemplate(parentPopup, key) {
    try {
        const tpl = await getTemplate(key);
        if (!tpl) {
            toastr.error(tr('ArchiveLore_TemplateNotFound', 'Template "{{key}}" not found', { key }), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
            return;
        }

        const s = tpl.settings || {};
        const trig = tpl.triggers || {};

        const afterEnabled = !!(trig.onAfterMemory && trig.onAfterMemory.enabled);


        // Lorebook entry settings (defaults with safe fallbacks)
        const lb = (s && s.lorebook) || {};
        const lbMode = lb.constVectMode || 'link';
        const lbPosition = Number.isFinite(lb.position) ? Number(lb.position) : 0;
        const lbOrderManual = lb.orderMode === 'manual';
        const lbOrderValue = Number.isFinite(lb.orderValue) ? Number(lb.orderValue) : 100;
        const lbPrevent = lb.preventRecursion !== false;
        const lbDelay = !!lb.delayUntilRecursion;
        const lbIgnoreBudget = !!lb.ignoreBudget;
        const lbEntryKeywords = String(lb.entryKeywords || '');

        const content = `
            <h3>${escapeHtml(translate('Edit Side Prompt', 'ArchiveLore_EditSidePrompt'))}</h3>

            <div class="world_entry_form_control">
                <label for="archive-lore-sp-edit-name">
                    <input type="text" id="archive-lore-sp-edit-name" aria-label="${escapeHtml(translate('Name', 'ArchiveLore_Name'))}" class="text_pole" value="${escapeHtml(tpl.name)}" />
                </label>
            </div>
            ${sideSearchControl('archive-lore-sp-edit', s)}
            <div class="world_entry_form_control">
                <h4>${escapeHtml(translate('Triggers:', 'ArchiveLore_Triggers'))}</h4>
                <label class="checkbox_label">
                    <input type="checkbox" id="archive-lore-sp-edit-trg-aftermem" ${afterEnabled ? 'checked' : ''}>
                    <span>${escapeHtml(translate('Run automatically after memory', 'ArchiveLore_RunAutomaticallyAfterMemory'))}</span>
                </label>
            </div>

            ${sideWriteModeControl('archive-lore-sp-edit', s)}


            ${buildLorebookTargetBlock({ idPrefix: 'archive-lore-sp-edit-lb', tpl })}

            <div class="world_entry_form_control">
                <label for="archive-lore-sp-edit-prompt">
                <div class="al-side-heading"><h4>${escapeHtml(translate('Prompt:', 'ArchiveLore_PromptTitle'))}</h4><button type="button" class="editor_maximize menu_button al-side-icon" data-for="archive-lore-sp-edit-prompt" title="${escapeHtml(translate('Expand the editor', 'ArchiveLore_ExpandEditor'))}" aria-label="${escapeHtml(translate('Expand the editor', 'ArchiveLore_ExpandEditor'))}"><i class="fa-solid fa-expand" aria-hidden="true"></i></button></div>
                    <textarea id="archive-lore-sp-edit-prompt" class="text_pole textarea_compact" rows="10">${escapeHtml(tpl.prompt || '')}</textarea>
                </label>
            </div>
            <div class="world_entry_form_control">
                <label for="archive-lore-sp-edit-response-format">
                <div class="al-side-heading"><h4>${escapeHtml(translate('Response Format (optional):', 'ArchiveLore_ResponseFormatOptional'))}</h4><button type="button" class="editor_maximize menu_button al-side-icon" data-for="archive-lore-sp-edit-response-format" title="${escapeHtml(translate('Expand the editor', 'ArchiveLore_ExpandEditor'))}" aria-label="${escapeHtml(translate('Expand the editor', 'ArchiveLore_ExpandEditor'))}"><i class="fa-solid fa-expand" aria-hidden="true"></i></button></div>
                    <textarea id="archive-lore-sp-edit-response-format" class="text_pole textarea_compact" rows="6">${escapeHtml(tpl.responseFormat || '')}</textarea>
                </label>
            </div>
            <div class="world_entry_form_control">
                <h4 class="archive-lore-section-title">${escapeHtml(translate('Lorebook Entry Settings', 'ArchiveLore_LorebookEntrySettings'))}</h4>
                <label for="archive-lore-sp-edit-lb-entry-keywords">
                    <h5 style="margin: 8px 0 4px 0;">${escapeHtml(translate('Lorebook Entry Keywords', 'ArchiveLore_LorebookEntryKeywords'))}</h5>
                    <small class="opacity70p al-optional-help">${escapeHtml(translate('Optional. If filled in, these keywords are applied to the upserted lorebook entry. You may only use macros already present in Prompt or Response Format.', 'ArchiveLore_LorebookEntryKeywordsHelp'))}</small>
                    <input type="text" id="archive-lore-sp-edit-lb-entry-keywords" class="text_pole" value="${escapeHtml(lbEntryKeywords)}" placeholder="${escapeHtml(translate('Optional comma-separated keywords', 'ArchiveLore_LorebookEntryKeywordsPlaceholder'))}" title="${escapeHtml(translate('You can only use ST standard macros or macros already defined in Prompt or Response Format.', 'ArchiveLore_LorebookEntryKeywordsTooltip'))}">
                </label>
            </div>
            <div class="world_entry_form_control">
                <div class="al-side-fields">
                    <label>
                        <h5 style="margin: 0 0 4px 0;">${escapeHtml(translate('Activation Mode', 'ArchiveLore_ActivationMode'))}</h5>
                        <select id="archive-lore-sp-edit-lb-mode" class="text_pole">
                            <option value="link" ${lbMode === 'link' ? 'selected' : ''}>${escapeHtml(translate('🔗 Vectorized (Default)', 'ArchiveLore_Vectorized'))}</option>
                            <option value="green" ${lbMode === 'green' ? 'selected' : ''}>${escapeHtml(translate('🟢 Normal', 'ArchiveLore_Normal'))}</option>
                            <option value="blue" ${lbMode === 'blue' ? 'selected' : ''}>${escapeHtml(translate('🔵 Constant', 'ArchiveLore_Constant'))}</option>
                        </select>
                    </label>
                </div>
            </div>
            <div class="world_entry_form_control">
                <div class="al-side-fields">
                    <label>
                        <h5 style="margin: 12px 0 4px 0;">${escapeHtml(translate('Insertion Position:', 'ArchiveLore_InsertionPosition'))}</h5>
                        <select id="archive-lore-sp-edit-lb-position" class="text_pole">
                            <option value="0" ${lbPosition === 0 ? 'selected' : ''}>${escapeHtml(translate('↑Char', 'ArchiveLore_CharUp'))}</option>
                            <option value="1" ${lbPosition === 1 ? 'selected' : ''}>${escapeHtml(translate('↓Char', 'ArchiveLore_CharDown'))}</option>
                            <option value="5" ${lbPosition === 5 ? 'selected' : ''}>${escapeHtml(translate('↑EM', 'ArchiveLore_EMUp'))}</option>
                            <option value="6" ${lbPosition === 6 ? 'selected' : ''}>${escapeHtml(translate('↓EM', 'ArchiveLore_EMDown'))}</option>
                            <option value="2" ${lbPosition === 2 ? 'selected' : ''}>${escapeHtml(translate('↑AN', 'ArchiveLore_ANUp'))}</option>
                            <option value="3" ${lbPosition === 3 ? 'selected' : ''}>${escapeHtml(translate('↓AN', 'ArchiveLore_ANDown'))}</option>
                            <option value="7" ${lbPosition === 7 ? 'selected' : ''}>${escapeHtml(translate('Outlet', 'ArchiveLore_Outlet'))}</option>
                        </select>
                        <div id="archive-lore-sp-edit-lb-outlet-name-container" style="display:${lbPosition === 7 ? 'block' : 'none'}; margin-top: 8px;">
                            <label>
                                <h5 style="margin: 0 0 4px 0;">${escapeHtml(translate('Outlet Name:', 'ArchiveLore_OutletName'))}</h5>
                                <input type="text" id="archive-lore-sp-edit-lb-outlet-name" class="text_pole" placeholder="${escapeHtml(translate('Outlet name', 'ArchiveLore_OutletNamePlaceholder'))}" value="${escapeHtml(lb.outletName || '')}">
                            </label>
                        </div>
                    </label>
                </div>
                <div class="world_entry_form_control" style="margin-top: 8px;">
                    <h5>${escapeHtml(translate('Insertion Order:', 'ArchiveLore_InsertionOrder'))}</h5>
                    <label class="radio_label">
                        <input type="radio" name="archive-lore-sp-edit-lb-order-mode" id="archive-lore-sp-edit-lb-order-auto" value="auto" ${lbOrderManual ? '' : 'checked'}>
                        <span>${escapeHtml(translate('Auto (uses memory #)', 'ArchiveLore_AutoOrder'))}</span>
                    </label>
                    <label class="radio_label"">
                        <input type="radio" name="archive-lore-sp-edit-lb-order-mode" id="archive-lore-sp-edit-lb-order-manual" value="manual" ${lbOrderManual ? 'checked' : ''}>
                        <span>${escapeHtml(translate('Manual', 'ArchiveLore_ManualOrder'))}</span>
                    </label>
                </div>
                <div class="world_entry_form_control" style="margin-top: 8px;">
                    <div id="archive-lore-sp-edit-lb-order-value-container" style="display:${lbOrderManual ? 'block' : 'none'}; margin-top: 8px;">
                        <label>
                            <h5>${escapeHtml(translate('Order Value:', 'ArchiveLore_OrderValue'))}</h5>
                            <input type="number" id="archive-lore-sp-edit-lb-order-value" class="text_pole" step="1" value="${lbOrderValue}">
                        </label>
                    </div>
                </div>
                <div class="world_entry_form_control" style="margin-top: 8px;">
                    <label class="checkbox_label">
                        <input type="checkbox" id="archive-lore-sp-edit-lb-prevent" ${lbPrevent ? 'checked' : ''}>
                        <span>${escapeHtml(translate('Prevent Recursion', 'ArchiveLore_PreventRecursion'))}</span>
                    </label>
                    <label class="checkbox_label"">
                        <input type="checkbox" id="archive-lore-sp-edit-lb-delay" ${lbDelay ? 'checked' : ''}>
                        <span>${escapeHtml(translate('Delay Until Recursion', 'ArchiveLore_DelayUntilRecursion'))}</span>
                    </label>
                    <label class="checkbox_label">
                        <input type="checkbox" id="archive-lore-sp-edit-lb-ignore-budget" ${lbIgnoreBudget ? 'checked' : ''}>
                        <span>${escapeHtml(translate('Ignore Budget', 'ArchiveLore_IgnoreBudget'))}</span>
                    </label>
                </div>
            </div>
        `;

        const editPopup = new Popup(DOMPurify.sanitize(content), POPUP_TYPE.TEXT, '', withGoBackButton({
            wide: true,
            large: true,
            allowVerticalScrolling: true,
            okButton: translate('Save', 'ArchiveLore_Save'),
            cancelButton: translate('Cancel', 'ArchiveLore_Cancel')
        }));

        // Attach dynamic handlers before show
        const attachHandlers = () => {
            const dlg = editPopup.dlg;
            if (!dlg) return;


            // Lorebook order mode visibility
            const orderAuto = dlg.querySelector('#archive-lore-sp-edit-lb-order-auto');
            const orderManual = dlg.querySelector('#archive-lore-sp-edit-lb-order-manual');
            const orderValCont = dlg.querySelector('#archive-lore-sp-edit-lb-order-value-container');
            const syncOrderVisibility = () => {
                if (orderValCont) orderValCont.style.display = orderManual?.checked ? 'block' : 'none';
            };
            orderAuto?.addEventListener('change', syncOrderVisibility);
            orderManual?.addEventListener('change', syncOrderVisibility);

            // Toggle Outlet Name based on position
            const posSel = dlg.querySelector('#archive-lore-sp-edit-lb-position');
            const outletCont = dlg.querySelector('#archive-lore-sp-edit-lb-outlet-name-container');
            posSel?.addEventListener('change', () => {
                if (outletCont) outletCont.style.display = posSel.value === '7' ? 'block' : 'none';
            });
        };

        const showPromise = editPopup.show();
        attachHandlers();
        const result = await showPromise;
        if (result === POPUP_RESULT.AFFIRMATIVE) {
            const dlg = editPopup.dlg;
            const newName = dlg.querySelector('#archive-lore-sp-edit-name')?.value.trim() || '';
            const newPrompt = dlg.querySelector('#archive-lore-sp-edit-prompt')?.value.trim() || '';
            const newResponseFormat = dlg.querySelector('#archive-lore-sp-edit-response-format')?.value.trim() || '';
            const lorebookEntryTitleOverride = String(lb.entryTitleOverride || ''); // Preserve existing history identity.
            const lorebookEntryKeywords = dlg.querySelector('#archive-lore-sp-edit-lb-entry-keywords')?.value.trim() || '';
            const lorebookTargetSelect = dlg.querySelector('#archive-lore-sp-edit-lb-target-select');
            const selectedLorebookTarget = lorebookTargetSelect?.value || '__memory__';
            const originalLorebookTarget = lorebookTargetSelect?.dataset?.originalValue || '__memory__';
            const newEnabled = tpl.enabled === true;

            if (!newPrompt) {
                toastr.error(translate('Prompt cannot be empty', 'ArchiveLore_PromptCannotBeEmpty'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
                return;
            }
            if (!newName) {
                toastr.info(translate('Name was empty. Keeping previous name.', 'ArchiveLore_NameEmptyKeepPrevious'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
            }
            if (!validateKeywordsMacroConfig({ prompt: newPrompt, responseFormat: newResponseFormat, keywordsTemplate: lorebookEntryKeywords }).ok) {
                return;
            }

            const effectiveName = newName || tpl.name;

            // Triggers
            const triggers = {};
            const afterOn = !!dlg.querySelector('#archive-lore-sp-edit-trg-aftermem')?.checked;

            const validation = validateRuntimeMacroTriggerConfig({
                name: effectiveName,
                prompt: newPrompt,
                responseFormat: newResponseFormat,
                titleOverride: lorebookEntryTitleOverride,
                afterOn,
            });
            const allowAutoTriggers = validation.runtimeMacros.length === 0;

            if (afterOn && allowAutoTriggers) {
                triggers.onAfterMemory = { enabled: true };
            }
            triggers.commands = ['sideprompt'];

            // Keep unrelated settings; retired controls must not remain active.
            const settings = { ...(tpl.settings || {}) };
            if (globalThis.archiveLoreFork) settings.archiveLoreSearchEnabled = dlg.querySelector('#archive-lore-sp-edit-archive-search')?.checked !== false;
            delete settings.saveAllVersions;
            delete settings.overrideProfileEnabled;
            delete settings.overrideProfileIndex;
            delete settings.additionalContext;
            delete settings.previousMemoriesCount;

            // Lorebook settings
            const lbModeSel = dlg.querySelector('#archive-lore-sp-edit-lb-mode')?.value || 'link';
            const lbPosRaw = parseInt(dlg.querySelector('#archive-lore-sp-edit-lb-position')?.value ?? '0', 10);
            const lbOrderManual2 = !!dlg.querySelector('#archive-lore-sp-edit-lb-order-manual')?.checked;
            const lbOrderValRaw = parseInt(dlg.querySelector('#archive-lore-sp-edit-lb-order-value')?.value ?? '100', 10);
            const lbPrevent2 = !!dlg.querySelector('#archive-lore-sp-edit-lb-prevent')?.checked;
            const lbDelay2 = !!dlg.querySelector('#archive-lore-sp-edit-lb-delay')?.checked;
            const lbIgnoreBudget2 = !!dlg.querySelector('#archive-lore-sp-edit-lb-ignore-budget')?.checked;
            const outletNameVal = lbPosRaw === 7 ? (dlg.querySelector('#archive-lore-sp-edit-lb-outlet-name')?.value?.trim() || '') : '';

            settings.sideWriteMode = dlg.querySelector('#archive-lore-sp-edit-write-mode')?.value === 'refresh' ? 'refresh' : 'continue';

            let targetLorebookName = String(lb.targetLorebookName || '');
            if (selectedLorebookTarget !== originalLorebookTarget) {
                const targetScope = await promptLorebookTargetSaveScope();
                if (!targetScope) return;

                const targetName = selectedLorebookTarget === '__memory__' ? '' : selectedLorebookTarget;
                if (targetScope === 'chat') {
                    setChatSidePromptLorebookOverride(tpl.key, selectedLorebookTarget, tpl.archiveLoreReplaces);
                } else {
                    targetLorebookName = targetName;
                    setChatSidePromptLorebookOverride(tpl.key, '', tpl.archiveLoreReplaces);
                }
            }

            settings.lorebook = {
                constVectMode: ['link', 'green', 'blue'].includes(lbModeSel) ? lbModeSel : 'link',
                position: Number.isFinite(lbPosRaw) ? lbPosRaw : 0,
                orderMode: lbOrderManual2 ? 'manual' : 'auto',
                orderValue: Number.isFinite(lbOrderValRaw) ? lbOrderValRaw : 100,
                preventRecursion: lbPrevent2,
                delayUntilRecursion: lbDelay2,
                ignoreBudget: lbIgnoreBudget2,
                ...(lbPosRaw === 7 && outletNameVal ? { outletName: outletNameVal } : {}),
                ...(lorebookEntryTitleOverride ? { entryTitleOverride: lorebookEntryTitleOverride } : {}),
                ...(lorebookEntryKeywords ? { entryKeywords: lorebookEntryKeywords } : {}),
                ...(targetLorebookName ? { targetLorebookName } : {}),
            };

            await upsertTemplate({
                key: tpl.key,
                name: newName,
                enabled: newEnabled,
                prompt: newPrompt,
                responseFormat: newResponseFormat,
                settings,
                triggers,
            });
            toastr.success(tr('ArchiveLore_Toast_SidePromptUpdated', 'SidePrompt "{{name}}" updated.', { name: newName || tpl.name }), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
            window.dispatchEvent(new CustomEvent('archive-lore-sideprompts-updated'));
            await refreshList(parentPopup, tpl.key);
        }
    } catch (err) {
        console.error('ArchiveLore: Error editing side prompt:', err);
        toastr.error(translate('Failed to edit SidePrompt', 'ArchiveLore_FailedToEditSidePrompt'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
    }
}

/**
 * Open create-new template dialog (triggers-based)
 * @param {Popup} parentPopup
 */
async function openNewTemplate(parentPopup) {
    const content = `
        <h3>${escapeHtml(translate('New Side Prompt', 'ArchiveLore_NewSidePrompt'))}</h3>
        <div class="world_entry_form_control">
            <label for="archive-lore-sp-new-name">
                <input type="text" id="archive-lore-sp-new-name" aria-label="${escapeHtml(translate('Name', 'ArchiveLore_Name'))}" class="text_pole" placeholder="${escapeHtml(translate('My Side Prompt', 'ArchiveLore_MySidePromptPlaceholder'))}" />
            </label>
        </div>
        ${sideSearchControl('archive-lore-sp-new', {})}
        <div class="world_entry_form_control">
            <h4>${escapeHtml(translate('Triggers:', 'ArchiveLore_Triggers'))}</h4>
            <label class="checkbox_label">
                <input type="checkbox" id="archive-lore-sp-new-trg-aftermem">
                <span>${escapeHtml(translate('Run automatically after memory', 'ArchiveLore_RunAutomaticallyAfterMemory'))}</span>
            </label>
        </div>
        <div class="world_entry_form_control">
            <label for="archive-lore-sp-new-prompt">
                <div class="al-side-heading"><h4>${escapeHtml(translate('Prompt:', 'ArchiveLore_PromptTitle'))}</h4><button type="button" class="editor_maximize menu_button al-side-icon" data-for="archive-lore-sp-new-prompt" title="${escapeHtml(translate('Expand the editor', 'ArchiveLore_ExpandEditor'))}" aria-label="${escapeHtml(translate('Expand the editor', 'ArchiveLore_ExpandEditor'))}"><i class="fa-solid fa-expand" aria-hidden="true"></i></button></div>
                <textarea id="archive-lore-sp-new-prompt" class="text_pole textarea_compact" rows="8" placeholder="${escapeHtml(translate('Enter your prompt here...', 'ArchiveLore_EnterPromptPlaceholder'))}"></textarea>
            </label>
        </div>
        <div class="world_entry_form_control">
            <label for="archive-lore-sp-new-response-format">
                <div class="al-side-heading"><h4>${escapeHtml(translate('Response Format (optional):', 'ArchiveLore_ResponseFormatOptional'))}</h4><button type="button" class="editor_maximize menu_button al-side-icon" data-for="archive-lore-sp-new-response-format" title="${escapeHtml(translate('Expand the editor', 'ArchiveLore_ExpandEditor'))}" aria-label="${escapeHtml(translate('Expand the editor', 'ArchiveLore_ExpandEditor'))}"><i class="fa-solid fa-expand" aria-hidden="true"></i></button></div>
                <textarea id="archive-lore-sp-new-response-format" class="text_pole textarea_compact" rows="6" placeholder="${escapeHtml(translate('Optional response format', 'ArchiveLore_ResponseFormatPlaceholder'))}"></textarea>
            </label>
        </div>
        ${buildLorebookTargetBlock({ idPrefix: 'archive-lore-sp-new-lb' })}
        <div class="world_entry_form_control">
            <h4>${escapeHtml(translate('Lorebook Entry Settings', 'ArchiveLore_LorebookEntrySettings'))}:</h4>
            <label for="archive-lore-sp-new-lb-entry-keywords">
                <h4 style="margin: 8px 0 4px 0;">${escapeHtml(translate('Lorebook Entry Keywords', 'ArchiveLore_LorebookEntryKeywords'))}</h4>
                <input type="text" id="archive-lore-sp-new-lb-entry-keywords" class="text_pole" placeholder="${escapeHtml(translate('Optional comma-separated keywords', 'ArchiveLore_LorebookEntryKeywordsPlaceholder'))}" title="${escapeHtml(translate('You can only use ST standard macros or macros already defined in Prompt or Response Format.', 'ArchiveLore_LorebookEntryKeywordsTooltip'))}">
            </label>
            <small class="opacity70p al-optional-help">${escapeHtml(translate('Optional. If filled in, these keywords are applied to the upserted lorebook entry. You may only use macros already present in Prompt or Response Format.', 'ArchiveLore_LorebookEntryKeywordsHelp'))}</small>
            <div class="al-side-fields">
                <label>
                    <h4 style="margin: 0 0 4px 0;">${escapeHtml(translate('Activation Mode', 'ArchiveLore_ActivationMode'))}:</h4>
                    <select id="archive-lore-sp-new-lb-mode" class="text_pole">
                        <option value="link" selected>${escapeHtml(translate('🔗 Vectorized (Default)', 'ArchiveLore_Vectorized'))}</option>
                        <option value="green">${escapeHtml(translate('🟢 Normal', 'ArchiveLore_Normal'))}</option>
                        <option value="blue">${escapeHtml(translate('🔵 Constant', 'ArchiveLore_Constant'))}</option>
                    </select>
                </label>
                <label>
                    <h4 style="margin: 0 0 4px 0;">${escapeHtml(translate('Insertion Position:', 'ArchiveLore_InsertionPosition'))}</h4>
                    <select id="archive-lore-sp-new-lb-position" class="text_pole">
                        <option value="0" selected>${escapeHtml(translate('↑Char', 'ArchiveLore_CharUp'))}</option>
                        <option value="1">${escapeHtml(translate('↓Char', 'ArchiveLore_CharDown'))}</option>
                        <option value="2">${escapeHtml(translate('↑AN', 'ArchiveLore_ANUp'))}</option>
                        <option value="3">${escapeHtml(translate('↓AN', 'ArchiveLore_ANDown'))}</option>
                        <option value="4">${escapeHtml(translate('↑EM', 'ArchiveLore_EMUp'))}</option>
                        <option value="5">${escapeHtml(translate('↓EM', 'ArchiveLore_EMDown'))}</option>
                        <option value="7">${escapeHtml(translate('Outlet', 'ArchiveLore_Outlet'))}</option>
                    </select>
                    <div id="archive-lore-sp-new-lb-outlet-name-container" class="displayNone" style="margin-top: 8px;">
                        <label>
                            <h4 style="margin: 0 0 4px 0;">${escapeHtml(translate('Outlet Name:', 'ArchiveLore_OutletName'))}</h4>
                            <input type="text" id="archive-lore-sp-new-lb-outlet-name" class="text_pole" placeholder="${escapeHtml(translate('Outlet name (e.g., ENDING)', 'ArchiveLore_OutletNamePlaceholder'))}">
                        </label>
                    </div>
                </label>
            </div>
            <div class="world_entry_form_control" style="margin-top: 8px;">
                <h4>${escapeHtml(translate('Insertion Order:', 'ArchiveLore_InsertionOrder'))}</h4>
                <label class="radio_label">
                    <input type="radio" name="archive-lore-sp-new-lb-order-mode" id="archive-lore-sp-new-lb-order-auto" value="auto" checked>
                    <span>${escapeHtml(translate('Auto (uses memory #)', 'ArchiveLore_AutoOrder'))}</span>
                </label>
                <label class="radio_label">
                    <input type="radio" name="archive-lore-sp-new-lb-order-mode" id="archive-lore-sp-new-lb-order-manual" value="manual">
                    <span>${escapeHtml(translate('Manual', 'ArchiveLore_ManualOrder'))}</span>
                </label>
                <div id="archive-lore-sp-new-lb-order-value-container" style="display:none; margin-top: 8px;">
                    <label>
                        <h4>${escapeHtml(translate('Order Value:', 'ArchiveLore_OrderValue'))}</h4>
                        <input type="number" id="archive-lore-sp-new-lb-order-value" class="text_pole" step="1" value="100">
                    </label>
                </div>
            </div>
            <div class="world_entry_form_control" style="margin-top: 8px;">
                <label class="checkbox_label">
                    <input type="checkbox" id="archive-lore-sp-new-lb-prevent" checked>
                    <span>${escapeHtml(translate('Prevent Recursion', 'ArchiveLore_PreventRecursion'))}</span>
                </label>
                <label class="checkbox_label">
                    <input type="checkbox" id="archive-lore-sp-new-lb-delay">
                    <span>${escapeHtml(translate('Delay Until Recursion', 'ArchiveLore_DelayUntilRecursion'))}</span>
                </label>
                <label class="checkbox_label">
                    <input type="checkbox" id="archive-lore-sp-new-lb-ignore-budget">
                    <span>${escapeHtml(translate('Ignore Budget', 'ArchiveLore_IgnoreBudget'))}</span>
                </label>
            </div>
        </div>

        ${sideWriteModeControl('archive-lore-sp-new')}
    `;

    const newPopup = new Popup(DOMPurify.sanitize(content), POPUP_TYPE.TEXT, '', withGoBackButton({
        wide: true,
        large: true,
        allowVerticalScrolling: true,
        okButton: translate('Create', 'ArchiveLore_Create'),
        cancelButton: translate('Cancel', 'ArchiveLore_Cancel')
    }));

    const attachHandlers = () => {
        const dlg = newPopup.dlg;


        // Lorebook order mode visibility
        const orderAuto = dlg.querySelector('#archive-lore-sp-new-lb-order-auto');
        const orderManual = dlg.querySelector('#archive-lore-sp-new-lb-order-manual');
        const orderValCont = dlg.querySelector('#archive-lore-sp-new-lb-order-value-container');
        const syncOrderVisibility = () => {
            if (orderValCont) orderValCont.style.display = orderManual?.checked ? 'block' : 'none';
        };
        orderAuto?.addEventListener('change', syncOrderVisibility);
        orderManual?.addEventListener('change', syncOrderVisibility);

        // Toggle Outlet Name based on position
        const posSelNew = dlg.querySelector('#archive-lore-sp-new-lb-position');
        const outletContNew = dlg.querySelector('#archive-lore-sp-new-lb-outlet-name-container');
        posSelNew?.addEventListener('change', () => {
            if (outletContNew) outletContNew.classList.toggle('displayNone', posSelNew.value !== '7');
        });
    };

    const showPromise = newPopup.show();
    attachHandlers();
    const result = await showPromise;
    if (result === POPUP_RESULT.AFFIRMATIVE) {
        const dlg = newPopup.dlg;
        const name = dlg.querySelector('#archive-lore-sp-new-name')?.value.trim() || '';
        const enabled = false;
        const prompt = dlg.querySelector('#archive-lore-sp-new-prompt')?.value.trim() || '';
        const responseFormat = dlg.querySelector('#archive-lore-sp-new-response-format')?.value.trim() || '';
        const lorebookEntryTitleOverride = '';
        const lorebookEntryKeywords = dlg.querySelector('#archive-lore-sp-new-lb-entry-keywords')?.value.trim() || '';
        const lorebookTargetSelect = dlg.querySelector('#archive-lore-sp-new-lb-target-select');
        const selectedLorebookTarget = lorebookTargetSelect?.value || '__memory__';
        const originalLorebookTarget = lorebookTargetSelect?.dataset?.originalValue || '__memory__';

        if (!prompt) {
            toastr.error(translate('Prompt cannot be empty', 'ArchiveLore_PromptCannotBeEmpty'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
            return;
        }
        if (!name) {
            toastr.info(tr('ArchiveLore_SidePrompts_NoNameProvidedUsingUntitled', 'No name provided. Using "{{name}}".', { name: translate('Untitled Side Prompt', 'ArchiveLore_UntitledSidePrompt') }), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
        }
        if (!validateKeywordsMacroConfig({ prompt, responseFormat, keywordsTemplate: lorebookEntryKeywords }).ok) {
            return;
        }

        const effectiveName = name || translate('Untitled Side Prompt', 'ArchiveLore_UntitledSidePrompt');

        // Build triggers
        const triggers = {};
        const afterOn = !!dlg.querySelector('#archive-lore-sp-new-trg-aftermem')?.checked;

        const validation = validateRuntimeMacroTriggerConfig({
            name: effectiveName,
            prompt,
            responseFormat,
            titleOverride: lorebookEntryTitleOverride,
            afterOn,
        });
        const allowAutoTriggers = validation.runtimeMacros.length === 0;

        if (afterOn && allowAutoTriggers) {
            triggers.onAfterMemory = { enabled: true };
        }
        triggers.commands = ['sideprompt'];

        // Side prompt settings
        const settings = {};
        if (globalThis.archiveLoreFork) settings.archiveLoreSearchEnabled = dlg.querySelector('#archive-lore-sp-new-archive-search')?.checked !== false;

        // Settings - lorebook
        const lbModeSel = dlg.querySelector('#archive-lore-sp-new-lb-mode')?.value || 'link';
        const lbPosRaw = parseInt(dlg.querySelector('#archive-lore-sp-new-lb-position')?.value ?? '0', 10);
        const lbOrderManual2 = !!dlg.querySelector('#archive-lore-sp-new-lb-order-manual')?.checked;
        const lbOrderValRaw = parseInt(dlg.querySelector('#archive-lore-sp-new-lb-order-value')?.value ?? '100', 10);
        const lbPrevent2 = !!dlg.querySelector('#archive-lore-sp-new-lb-prevent')?.checked;
        const lbDelay2 = !!dlg.querySelector('#archive-lore-sp-new-lb-delay')?.checked;
        const lbIgnoreBudget2 = !!dlg.querySelector('#archive-lore-sp-new-lb-ignore-budget')?.checked;
        const outletNameVal = lbPosRaw === 7 ? (dlg.querySelector('#archive-lore-sp-new-lb-outlet-name')?.value?.trim() || '') : '';

        settings.sideWriteMode = dlg.querySelector('#archive-lore-sp-new-write-mode')?.value === 'refresh' ? 'refresh' : 'continue';


        let targetScope = null;
        const targetName = selectedLorebookTarget === '__memory__' ? '' : selectedLorebookTarget;
        if (selectedLorebookTarget !== originalLorebookTarget) {
            targetScope = await promptLorebookTargetSaveScope();
            if (!targetScope) return;
        }

        settings.lorebook = {
            constVectMode: ['link', 'green', 'blue'].includes(lbModeSel) ? lbModeSel : 'link',
            position: Number.isFinite(lbPosRaw) ? lbPosRaw : 0,
            orderMode: lbOrderManual2 ? 'manual' : 'auto',
            orderValue: Number.isFinite(lbOrderValRaw) ? lbOrderValRaw : 100,
            preventRecursion: lbPrevent2,
            delayUntilRecursion: lbDelay2,
            ignoreBudget: lbIgnoreBudget2,
            ...(lbPosRaw === 7 && outletNameVal ? { outletName: outletNameVal } : {}),
            ...(lorebookEntryTitleOverride ? { entryTitleOverride: lorebookEntryTitleOverride } : {}),
            ...(lorebookEntryKeywords ? { entryKeywords: lorebookEntryKeywords } : {}),
            ...(targetScope === 'template' && targetName ? { targetLorebookName: targetName } : {}),
        };

        try {
            const key = await upsertTemplate({ name, enabled, prompt, responseFormat, settings, triggers });
            if (targetScope === 'chat') {
                setChatSidePromptLorebookOverride(key, selectedLorebookTarget);
            }
            toastr.success(translate('SidePrompt created', 'ArchiveLore_SidePromptCreated'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
            await refreshList(parentPopup, key);
        } catch (err) {
            console.error('ArchiveLore: Error creating side prompt:', err);
            toastr.error(translate('Failed to create SidePrompt', 'ArchiveLore_FailedToCreateSidePrompt'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
        }
    }
}

/**
 * Export templates to JSON and download
 */
async function exportTemplates() {
    try {
        const json = await exportSidePromptsJSON();
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'archive-lore-side-prompts.json';
        a.click();
        URL.revokeObjectURL(url);
        toastr.success(translate('Side prompts exported successfully', 'ArchiveLore_SidePromptsExported'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
    } catch (err) {
        console.error('ArchiveLore: Error exporting side prompts:', err);
        toastr.error(translate('Failed to export side prompts', 'ArchiveLore_FailedToExportSidePrompts'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
    }
}

/**
 * Import templates from JSON text
 * @param {Event} event
 * @param {Popup} parentPopup
 */
async function importTemplates(event, parentPopup) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
        const text = await file.text();
        const res = await importSidePromptsJSON(text);
        if (res && typeof res === 'object') {
            const { added = 0, renamed = 0, setsAdded = 0, setsRenamed = 0, strippedDetails = [] } = res;
            const detail = renamed > 0 ? tr('ArchiveLore_ImportedSidePromptsRenamedDetail', ' ({{count}} renamed due to key conflicts)', { count: renamed }) : '';
            const setDetail = setsAdded > 0
                ? tr('ArchiveLore_ImportedSidePromptSetsDetail', '; sets: {{setsAdded}} added{{setsDetail}}', {
                    setsAdded,
                    setsDetail: setsRenamed > 0 ? tr('ArchiveLore_ImportedSidePromptsRenamedDetail', ' ({{count}} renamed due to key conflicts)', { count: setsRenamed }) : '',
                })
                : '';
            toastr.success(tr('ArchiveLore_ImportedSidePromptsDetail', 'Imported side prompts: {{added}} added{{detail}}{{setDetail}}', { added, detail, setDetail }), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
            showRuntimeMacroImportNormalizationToast(strippedDetails);
        } else {
            toastr.success(translate('Imported side prompts', 'ArchiveLore_ImportedSidePrompts'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
        }
        await refreshList(parentPopup);
        await refreshSetControls(parentPopup);
    } catch (err) {
        console.error('ArchiveLore: Error importing side prompts:', err);
        toastr.error(tr('ArchiveLore_FailedToImportSidePrompts', 'Failed to import: {{message}}', { message: err?.message || 'Unknown error' }), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
    }
}

/**
 * Show the Side Prompts popup (list view with Edit/Copy/Trash and New/Export/Import)
 */
export async function showSidePromptsPopup() {
    try {
        let content = '<h3 class="al-side-manager-title" data-i18n="ArchiveLore_SidePrompts_Title">Side Prompts</h3>';

        content += '<div id="archive-lore-sp-run-controls">';

        content += `<div class="al-side-auto-toggle"><label class="checkbox_label"><input type="checkbox" id="archive-lore-sp-versioning-enabled" ${extension_settings?.ArchiveLore?.moduleSettings?.sidePromptVersioningEnabled === true ? 'checked' : ''}> <span>${escapeHtml(translate('When generating side prompts, create a new entry and disable previous entries', 'ArchiveLore_EnableSidePromptVersioning'))}</span></label><small class="opacity70p al-optional-help">${escapeHtml(translate('Create a new entry for each run and disable previous versions. When off, update the latest entry without deleting saved history.', 'ArchiveLore_SidePromptVersioningHelp'))}</small></div>`;

        content += '</div><div id="archive-lore-sp-set-controls"></div>';

        // List container
        content += `<h4 class="al-side-list-title">${escapeHtml(translate('Side Prompt List', 'ArchiveLore_SidePromptList'))}</h4>`;
        content += '<div id="archive-lore-sp-list" class="padding10 marginBot10" style="max-height: 400px; overflow-y: auto;"></div>';

        // Action buttons
        content += '<div class="buttons_block justifyCenter gap10px whitespacenowrap">';
        content += `<button id="archive-lore-sp-new" class="menu_button al-side-icon" title="${escapeHtml(translate('New', 'ArchiveLore_SidePrompts_New'))}" aria-label="${escapeHtml(translate('New', 'ArchiveLore_SidePrompts_New'))}"><i class="fa-solid fa-plus" aria-hidden="true"></i></button>`;
        content += `<button id="archive-lore-sp-export" class="menu_button al-side-icon" title="${escapeHtml(translate('Export JSON', 'ArchiveLore_SidePrompts_ExportJSON'))}" aria-label="${escapeHtml(translate('Export JSON', 'ArchiveLore_SidePrompts_ExportJSON'))}"><i class="fa-solid fa-file-export" aria-hidden="true"></i></button>`;
        content += `<button id="archive-lore-sp-import" class="menu_button al-side-icon" title="${escapeHtml(translate('Import JSON', 'ArchiveLore_SidePrompts_ImportJSON'))}" aria-label="${escapeHtml(translate('Import JSON', 'ArchiveLore_SidePrompts_ImportJSON'))}"><i class="fa-solid fa-file-import" aria-hidden="true"></i></button>`;
        content += '</div>';

        // Hidden file input for import
        content += '<input type="file" id="archive-lore-sp-import-file" accept=".json" style="display: none;" />';

        const popup = new Popup(DOMPurify.sanitize(content), POPUP_TYPE.TEXT, '', withGoBackButton({
            wide: true,
            large: true,
            allowVerticalScrolling: true,
            okButton: false,
            cancelButton: translate('Close', 'ArchiveLore_Close')
        }));

        markStmbPopup(popup);

        // Attach handlers before show
        const attachHandlers = () => {
            const dlg = popup.dlg;
            if (!dlg) return;

            if (globalThis.archiveLoreFork) {
                mountSideAutoToggle(dlg.querySelector('#archive-lore-sp-run-controls'), { markers: getSceneMarkers(), save: saveMetadataForCurrentContext });
            }
            dlg.querySelector('#archive-lore-sp-versioning-enabled')?.addEventListener('change', (event) => {
                if (!extension_settings.ArchiveLore) extension_settings.ArchiveLore = { moduleSettings: {} };
                if (!extension_settings.ArchiveLore.moduleSettings) extension_settings.ArchiveLore.moduleSettings = {};
                extension_settings.ArchiveLore.moduleSettings.sidePromptVersioningEnabled = event.target.checked;
                saveSettingsDebounced();
            });
            refreshSetControls(popup);

            // Buttons
            dlg.querySelector('#archive-lore-sp-new')?.addEventListener('click', async () => {
                await openNewTemplate(popup);
            });
            dlg.querySelector('#archive-lore-sp-export')?.addEventListener('click', async () => {
                await exportTemplates();
            });
            dlg.querySelector('#archive-lore-sp-import')?.addEventListener('click', () => {
                dlg.querySelector('#archive-lore-sp-import-file')?.click();
            });
            dlg.querySelector('#archive-lore-sp-import-file')?.addEventListener('change', async (e) => {
                await importTemplates(e, popup);
            });


            // Row selection and inline actions
            dlg.addEventListener('click', async (e) => {
                const setActionBtn = e.target.closest('.archive-lore-sp-set-action');
                const setRow = e.target.closest('tr[data-set-key]');
                if (setActionBtn && setRow) {
                    e.preventDefault();
                    e.stopPropagation();
                    const setKey = setRow.dataset.setKey;
                    if (setActionBtn.classList.contains('archive-lore-sp-set-action-edit')) {
                        await openEditSet(popup, setKey);
                    } else if (setActionBtn.classList.contains('archive-lore-sp-set-action-duplicate')) {
                        try {
                            await duplicateSet(setKey);
                            toastr.success(translate('Side prompt set duplicated.', 'ArchiveLore_SidePromptSetDuplicated'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
                            window.dispatchEvent(new CustomEvent('archive-lore-sideprompts-updated'));
                            await refreshSetControls(popup);
                        } catch (err) {
                            console.error('ArchiveLore: Error duplicating side prompt set:', err);
                            toastr.error(translate('Failed to duplicate side prompt set.', 'ArchiveLore_FailedToDuplicateSidePromptSet'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
                        }
                    } else if (setActionBtn.classList.contains('archive-lore-sp-set-action-delete')) {
                        const set = await getSet(setKey);
                        const confirmPopup = new Popup(
                            `<h3>${escapeHtml(tr('ArchiveLore_DeleteSidePromptSetTitle', 'Delete Side Prompt Set', { name: set?.name || setKey }))}</h3><p>${escapeHtml(tr('ArchiveLore_DeleteSidePromptSetConfirm', 'Delete "{{name}}"? Chats inheriting a matching default, and this chat if it explicitly uses the set, will reset to individually-enabled after-memory side prompts. Other chats with an explicit override to this set will keep a missing selection until another mode is chosen.', { name: set?.name || setKey }))}</p>`,
                            POPUP_TYPE.CONFIRM,
                            '',
                            { okButton: translate('Delete', 'ArchiveLore_Delete'), cancelButton: translate('Cancel', 'ArchiveLore_Cancel') }
                        );
                        const res = await confirmPopup.show();
                        if (res === POPUP_RESULT.AFFIRMATIVE) {
                            try {
                                await removeSet(setKey);
                                const cleanup = clearDeletedSidePromptSetReferences(
                                    extension_settings?.ArchiveLore?.moduleSettings,
                                    getSceneMarkers() || {},
                                    setKey,
                                );
                                if (cleanup.settingsChanged) saveSettingsDebounced();
                                if (cleanup.chatChanged) saveMetadataForCurrentContext();
                                toastr.success(translate('Side prompt set deleted.', 'ArchiveLore_SidePromptSetDeleted'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
                                window.dispatchEvent(new CustomEvent('archive-lore-sideprompts-updated'));
                                await refreshSetControls(popup);
                            } catch (err) {
                                console.error('ArchiveLore: Error deleting side prompt set:', err);
                                toastr.error(translate('Failed to delete side prompt set.', 'ArchiveLore_FailedToDeleteSidePromptSet'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
                            }
                        }
                    }
                    return;
                }

                const actionBtn = e.target.closest('.archive-lore-sp-action');
                const row = e.target.closest('tr[data-tpl-key]');
                if (!row) return;
                const tplKey = row.dataset.tplKey;

                // Highlight selected row
                dlg.querySelectorAll('tr[data-tpl-key]').forEach(r => {
                    r.classList.remove('ui-state-active');
                    r.style.backgroundColor = '';
                    r.style.border = '';
                });
                row.style.backgroundColor = 'var(--cobalt30a)';
                row.style.border = '';

                if (actionBtn) {
                    e.preventDefault();
                    e.stopPropagation();

                    if (actionBtn.classList.contains('archive-lore-sp-action-toggle')) {
                        if (actionBtn.dataset.pending === 'true') return;
                        actionBtn.dataset.pending = 'true';
                        actionBtn.disabled = true;
                        try {
                            const tpl = await getTemplate(tplKey);
                            if (!tpl) throw new Error(`Template "${tplKey}" not found`);
                            await upsertTemplate({ key: tpl.key, enabled: !tpl.enabled });
                            window.dispatchEvent(new CustomEvent('archive-lore-sideprompts-updated'));
                            await refreshList(popup, tplKey);
                        } catch (err) {
                            actionBtn.disabled = false;
                            delete actionBtn.dataset.pending;
                            console.error('ArchiveLore: Error toggling side prompt:', err);
                            toastr.error(translate('Failed to change Side Prompt enabled state.', 'ArchiveLore_FailedToToggleSidePrompt'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
                        }
                    } else if (actionBtn.classList.contains('archive-lore-sp-action-run')) {
                        if (actionBtn.disabled) return;
                        actionBtn.disabled = true;
                        try {
                            await runSidePrompt('', { templateKey: tplKey });
                        } catch (error) {
                            console.error('ArchiveLore: Side prompt run failed:', error);
                            toastr.error(String(error?.message || error), 'ArchiveLore');
                        } finally {
                            if (actionBtn.isConnected) actionBtn.disabled = false;
                        }
                    } else if (actionBtn.classList.contains('archive-lore-sp-action-edit')) {
                        await openEditTemplate(popup, tplKey);
                    } else if (actionBtn.classList.contains('archive-lore-sp-action-duplicate')) {
                        try {
                            const newKey = await duplicateTemplate(tplKey);
                            toastr.success(translate('SidePrompt duplicated', 'ArchiveLore_SidePromptDuplicated'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
                            await refreshList(popup, newKey);
                        } catch (err) {
                            console.error('ArchiveLore: Error duplicating side prompt:', err);
                            toastr.error(translate('Failed to duplicate SidePrompt', 'ArchiveLore_FailedToDuplicateSidePrompt'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
                        }
                    } else if (actionBtn.classList.contains('archive-lore-sp-action-delete')) {
                        const confirmPopup = new Popup(
                            `<h3>${escapeHtml(tr('ArchiveLore_DeleteSidePromptTitle', 'Delete Side Prompt', { name: tplKey }))}</h3><p>${escapeHtml(tr('ArchiveLore_DeleteSidePromptConfirm', 'Are you sure you want to delete this template?', { name: tplKey }))}</p>`,
                            POPUP_TYPE.CONFIRM,
                            '',
                            { okButton: translate('Delete', 'ArchiveLore_Delete'), cancelButton: translate('Cancel', 'ArchiveLore_Cancel') }
                        );
                        const res = await confirmPopup.show();
                        if (res === POPUP_RESULT.AFFIRMATIVE) {
                            try {
                                await removeTemplate(tplKey);
                                toastr.success(translate('SidePrompt deleted', 'ArchiveLore_SidePromptDeleted'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
                                await refreshList(popup);
                            } catch (err) {
                                console.error('ArchiveLore: Error deleting side prompt:', err);
                                toastr.error(translate('Failed to delete SidePrompt', 'ArchiveLore_FailedToDeleteSidePrompt'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
                            }
                        }
                    }
                    return;
                }
            });
        };

        // Prepare and show popup
        attachHandlers();
        // Initial render BEFORE show so the table appears immediately
        await refreshList(popup);
        await popup.show();
        try { applyLocale(popup); } catch (e) { /* no-op */ }
    } catch (error) {
        console.error('ArchiveLore: Error showing Side Prompts:', error);
        toastr.error(translate('Failed to open Side Prompts', 'ArchiveLore_FailedToOpenSidePrompts'), translate('ArchiveLore', 'archiveLoreUI.index.toast.title'));
    }
}
