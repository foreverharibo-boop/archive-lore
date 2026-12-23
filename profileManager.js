import { ARCHIVE_COLLECTION_PRESET_KEY, resolveCollectionPresetKey } from './lore-collection-preset.js';
import { archiveToast as toastr } from './lore-scoped-toast.js';
import { titleFormatLabel } from './lore-native-title.js';
import { bindSavedConnection, savedConnectionOptions } from './lore-native-connection.js';
// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

import { saveSettingsDebounced } from '../../../../script.js';
import { Popup, POPUP_TYPE, POPUP_RESULT } from './lore-popup.js';
import { Handlebars, DOMPurify } from "../../../../lib.js";
import { extension_settings, getContext } from '../../../extensions.js';
import { validateProfile, generateSafeProfileName, createProfileObject, clampInt, readIntInput, parseBooleanFlag, generateProfileKey } from "./utils.js";
import { getDefaultTitleFormats } from './addlore.js';
import * as SummaryPromptManager from './summaryPromptManager.js';
import { translate } from "../../../i18n.js";


const MODULE_NAME = 'ArchiveLore-ProfileManager';
const BUILTIN_CURRENT_ST_NAME = 'Current SillyTavern Settings';
const DEFAULT_REVERSE_START = 9999;

/**
 * Profile edit template
 */
const profileEditTemplate = Handlebars.compile(`
<div class="popup-content al-profile-editor">
    <div class="world_entry_form_control marginTop5">
        <label for="al-native-connection">
            <h4>AI 연결 프로필</h4>
            <select id="al-native-connection" class="text_pole">
                <option value="">{{connectionFallbackLabel}}</option>
                {{#each archiveLoreConnections}}<option value="{{id}}" {{#if selected}}selected{{/if}}>{{name}}</option>{{/each}}
            </select>
        </label>
    </div>
    <div class="world_entry_form_control marginTop5">
        <label for="archive-lore-profile-name">
            <h4 data-i18n="ArchiveLore_ProfileName">Profile Name:</h4>
            <input type="text" id="archive-lore-profile-name" value="{{name}}" class="text_pole" data-i18n="[placeholder]ArchiveLore_ProfileNamePlaceholder" placeholder="Profile name">
        </label>
    </div>


    <div class="world_entry_form_control marginTop5">
        <label for="archive-lore-profile-preset">
            <h4 data-i18n="ArchiveLore_Profile_MemoryMethod">Memory Creation Method:</h4>
            <small data-i18n="ArchiveLore_Profile_PresetSelectDesc">Choose a summary prompt. Edit or create custom prompts in the Summary Prompt Manager to see them in this list.</small>
            <select id="archive-lore-profile-preset" class="text_pole">
                {{#each presetOptions}}
                <option value="{{value}}" {{#if selected}}selected{{/if}}>{{displayName}}</option>
                {{/each}}
            </select>
        </label>
        {{#if hasLegacyCustomPrompt}}
        <div id="archive-lore-legacy-custom-prompt" class="displayNone">{{prompt}}</div>
        {{/if}}
    </div>

    {{#if hasLegacyCustomPrompt}}
    <div class="world_entry_form_control marginTop5">
        <div class="buttons_block justifyCenter gap10px whitespacenowrap">
            <div id="archive-lore-move-to-preset" class="menu_button interactable" data-i18n="ArchiveLore_MoveToPreset">📌 Move Current Custom Prompt to Preset</div>
        </div>
    </div>
    {{/if}}

    <div class="world_entry_form_control marginTop5">
        <h4 data-i18n="ArchiveLore_TitleFormat">Memory Title Format:</h4>
        <select id="archive-lore-profile-title-format-select" class="text_pole">
            {{#each titleFormats}}
            <option value="{{value}}" {{#if isSelected}}selected{{/if}}>{{#if label}}{{label}}{{else}}{{value}}{{/if}}</option>
            {{/each}}
            <option value="custom" {{#if isCustomTitleFormat}}selected{{/if}} data-i18n="ArchiveLore_CustomTitleFormat">Custom Title Format...</option>
        </select>
        <input type="text" id="archive-lore-profile-custom-title-format" class="text_pole marginTop5 {{#unless showCustomTitleInput}}displayNone{{/unless}}"
            data-i18n="[placeholder]ArchiveLore_EnterCustomFormat" placeholder="Enter custom format" value="{{titleFormat}}">
    </div>

    <hr>
    <h4 data-i18n="ArchiveLore_LorebookEntrySettings">Lorebook Entry Settings</h4>
    <div class="info-block hint marginBot10" data-i18n="ArchiveLore_LorebookEntrySettingsDesc">
        These settings control how the generated memory is saved into the lorebook.
    </div>

    <div class="world_entry_form_control marginTop5">
        <label for="archive-lore-profile-const-vect">
            <h4 data-i18n="ArchiveLore_ActivationMode">Activation Mode:</h4>
            <small data-i18n="ArchiveLore_ActivationModeDesc">🔗 Vectorized is recommended for memories.</small>
            <select id="archive-lore-profile-const-vect" class="text_pole">
                <option value="link" {{#if (eq constVectMode "link")}}selected{{/if}} data-i18n="ArchiveLore_Vectorized">🔗 Vectorized (Default)</option>
                <option value="blue" {{#if (eq constVectMode "blue")}}selected{{/if}} data-i18n="ArchiveLore_Constant">🔵 Constant</option>
                <option value="green" {{#if (eq constVectMode "green")}}selected{{/if}} data-i18n="ArchiveLore_Normal">🟢 Normal</option>
            </select>
        </label>
    </div>

    <div class="world_entry_form_control marginTop5">
        <label for="archive-lore-profile-position">
            <h4 data-i18n="ArchiveLore_InsertionPosition">Insertion Position:</h4>
            <small data-i18n="ArchiveLore_InsertionPositionDesc">Default: ↓Char (World Info after). You can choose another position.</small>
            <select id="archive-lore-profile-position" class="text_pole">
                <option value="0" {{#if (eq position 0)}}selected{{/if}} data-i18n="ArchiveLore_CharUp">↑Char</option>
                <option value="1" {{#if (eq position 1)}}selected{{/if}} data-i18n="ArchiveLore_CharDown">↓Char</option>
                <option value="5" {{#if (eq position 5)}}selected{{/if}} data-i18n="ArchiveLore_EMUp">↑EM</option>
                <option value="6" {{#if (eq position 6)}}selected{{/if}} data-i18n="ArchiveLore_EMDown">↓EM</option>
                <option value="2" {{#if (eq position 2)}}selected{{/if}} data-i18n="ArchiveLore_ANUp">↑AN</option>
                <option value="3" {{#if (eq position 3)}}selected{{/if}} data-i18n="ArchiveLore_ANDown">↓AN</option>
                <option value="7" {{#if (eq position 7)}}selected{{/if}} data-i18n="ArchiveLore_Outlet">Outlet</option>
            </select>
        </label>
    </div>

    <div id="archive-lore-profile-outlet-name-container" class="world_entry_form_control marginTop5 {{#unless (eq position 7)}}displayNone{{/unless}}">
        <label for="archive-lore-profile-outlet-name">
            <h4 data-i18n="ArchiveLore_OutletName">Outlet Name:</h4>
            <input type="text" id="archive-lore-profile-outlet-name" class="text_pole" data-i18n="[placeholder]ArchiveLore_OutletNamePlaceholder" placeholder="Outlet name" value="{{outletName}}">
        </label>
    </div>

    <div class="world_entry_form_control marginTop5">
        <h4 data-i18n="ArchiveLore_InsertionOrder">Insertion Order:</h4>
        <div class="buttons_block justifyCenter gap10px">
            <label class="checkbox_label"><input type="radio" name="order-mode" value="auto" {{#if (eq orderMode 'auto')}}checked{{/if}}> <span data-i18n="ArchiveLore_AutoOrder">Auto (uses memory #)</span></label>
            <label class="checkbox_label"><input type="radio" name="order-mode" value="reverse" {{#if (eq orderMode 'reverse')}}checked{{/if}}> <span data-i18n="ArchiveLore_ReverseOrder">Reverse (only use with Outlets)</span>
                <input type="number" id="archive-lore-profile-reverse-start" value="{{reverseStart}}" class="text_pole {{#unless (eq orderMode 'reverse')}}displayNone{{/unless}} width100px" min="100" max="9999" step="1" style="margin-left: auto;"></label>
            <label class="checkbox_label"><input type="radio" name="order-mode" value="manual" {{#if (eq orderMode 'manual')}}checked{{/if}}> <span data-i18n="ArchiveLore_ManualOrder">Manual</span>
                <input type="number" id="archive-lore-profile-order-value" value="{{orderValue}}" class="text_pole {{#unless (eq orderMode 'manual')}}displayNone{{/unless}} width100px" min="1" max="9999" step="1" style="margin-left: auto;"></label>
        </div>
    </div>

    <div class="world_entry_form_control marginTop5">
        <h4 data-i18n="ArchiveLore_RecursionSettings">Recursion Settings:</h4>
        <div class="buttons_block justifyCenter">
            <label class="checkbox_label">
                <input type="checkbox" id="archive-lore-profile-prevent-recursion" {{#if preventRecursion}}checked{{/if}}>
                <span data-i18n="ArchiveLore_PreventRecursion">Prevent Recursion</span>
            </label>
            <label class="checkbox_label">
                <input type="checkbox" id="archive-lore-profile-delay-recursion" {{#if delayUntilRecursion}}checked{{/if}}>
                <span data-i18n="ArchiveLore_DelayUntilRecursion">Delay Until Recursion</span>
            </label>
        </div>
    </div>
</div>
`);

/**
 * Edit an existing profile
 */
export async function editProfile(settings, profileIndex, refreshCallback) {
    const profile = settings.profiles[profileIndex];

    if (!profile) {
        console.error(`${MODULE_NAME}: No profile found at index ${profileIndex}`);
        return;
    }

    try {
        await SummaryPromptManager.firstRunInitIfMissing(settings);
        const presetList = await SummaryPromptManager.listPresets();
        const selectedPresetKey = resolveCollectionPresetKey(profile.preset || '', presetList.map(p => p.key));
        const presetOptions = presetList.map(p => ({
            value: p.key,
            displayName: p.displayName,
            selected: p.key === selectedPresetKey
        }));
        const connection = profile.connection || { temperature: 0.7 };
        const profileTitleFormat = profile.titleFormat || settings.titleFormat || '[000] - {{title}}';
        const allTitleFormats = getDefaultTitleFormats();
        const isCustomTitleFormat = !allTitleFormats.includes(profileTitleFormat);
        const isBuiltinCurrentST = !!profile.isBuiltinCurrentST;
        const templateData = {
            name: profile.name,
            connection: connection,
            prompt: profile.prompt || '',
            preset: profile.preset || '',
            presetOptions: presetOptions,

            connectionFallbackLabel: connection.api && connection.api !== 'current_st' ? '저장된 연결 유지' : '현재 실리태번 연결 사용',
            archiveLoreConnections:savedConnectionOptions(extension_settings.connectionManager?.profiles || [], profile.archiveLoreConnectionProfileId),
            // Pass title format data to the template
            titleFormat: profileTitleFormat,
            titleFormats: allTitleFormats.map(format => ({
                value: format,
                label: titleFormatLabel(format),
                isSelected: format === profileTitleFormat
            })),
            isCustomTitleFormat,
            showCustomTitleInput: isCustomTitleFormat,
            constVectMode: profile.constVectMode,
            position: profile.position,
            orderMode: profile.orderMode,
            orderValue: profile.orderValue,
            reverseStart: Number.isFinite(profile.reverseStart) ? profile.reverseStart : DEFAULT_REVERSE_START,
            preventRecursion: profile.preventRecursion,
            delayUntilRecursion: profile.delayUntilRecursion,
            outletName: profile.outletName || '',
            hasLegacyCustomPrompt: (profile.prompt && profile.prompt.trim()) ? true : false,

        };

        const content = DOMPurify.sanitize(profileEditTemplate(templateData));

        const popupInstance = new Popup(`<h3>${translate('Edit Profile', 'ArchiveLore_ProfileEditTitle')}</h3>${content}`, POPUP_TYPE.TEXT, '', {
            okButton: translate('Save', 'ArchiveLore_Save'),
            cancelButton: translate('Cancel/Close', 'ArchiveLore_CancelClose'),
            wide: true,
            large: true,
            allowVerticalScrolling: true,
        });

        setupProfileEditEventHandlers(popupInstance, settings, {

        });
        mountProfileDeleteButton(popupInstance, settings, profile, refreshCallback);

        const result = await popupInstance.show();

        if (result === POPUP_RESULT.AFFIRMATIVE) {
            const updatedProfile = buildProfileFromForm(popupInstance.dlg, profile.name, profile);

            // Enforce builtin profile invariants even if UI is bypassed.
            if (profile?.isBuiltinCurrentST) {
                updatedProfile.isBuiltinCurrentST = true;

                updatedProfile.connection = updatedProfile.connection || {};
                updatedProfile.connection.api = 'current_st';
            }

            if (!validateProfile(updatedProfile)) {
                toastr.error(translate('Invalid profile data', 'ArchiveLore_InvalidProfileData'), 'ArchiveLore');
                return;
            }

            settings.profiles[profileIndex] = updatedProfile;
            saveSettingsDebounced();

            if (refreshCallback) await refreshCallback();

            toastr.success(translate('Profile updated successfully', 'ArchiveLore_ProfileUpdatedSuccess'), 'ArchiveLore');
        }
    } catch (error) {
        console.error(`${MODULE_NAME}: Error editing profile:`, error);
        toastr.error(translate('Failed to edit profile', 'ArchiveLore_FailedToEditProfile'), 'ArchiveLore');
    }
}

/**
 * Create a new profile
 */
export async function newProfile(settings, refreshCallback) {
    try {
        const existingNames = settings.profiles.map(p => p.name);
        const defaultName = generateSafeProfileName('New Profile', existingNames);

        // Logic to handle title format for the template
        const currentTitleFormat = settings.profiles?.[settings.defaultProfile]?.titleFormat || settings.titleFormat || '[000] - {{title}}';
        const allTitleFormats = getDefaultTitleFormats();
        const isCustomTitleFormat = !allTitleFormats.includes(currentTitleFormat);
        await SummaryPromptManager.firstRunInitIfMissing(settings);
        const presetList = await SummaryPromptManager.listPresets();
        const presetOptions = presetList.map(p => ({
            value: p.key,
            displayName: p.displayName,
            selected: p.key === ARCHIVE_COLLECTION_PRESET_KEY
        }));

        const templateData = {
            name: defaultName,
            connection: { temperature: 0.7, ...(globalThis.archiveLoreFork ? {api:'current_st'} : {}) },
            prompt: '',
            preset: ARCHIVE_COLLECTION_PRESET_KEY,
            presetOptions: presetOptions,

            connectionFallbackLabel: '현재 실리태번 연결 사용',
            archiveLoreConnections: savedConnectionOptions(extension_settings.connectionManager?.profiles || []),
            // Pass title format data to the template
            titleFormat: currentTitleFormat,
            titleFormats: allTitleFormats.map(format => ({
                value: format,
                label: titleFormatLabel(format),
                isSelected: format === currentTitleFormat
            })),
            isCustomTitleFormat,
            showCustomTitleInput: isCustomTitleFormat,
            constVectMode: 'link',
            position: 1,
            orderMode: 'auto',
            orderValue: 100,
            reverseStart: DEFAULT_REVERSE_START,
            preventRecursion: false,
            delayUntilRecursion: false,
            outletName: '',

        };

        const content = DOMPurify.sanitize(profileEditTemplate(templateData));

        const popupInstance = new Popup(`<h3>${translate('New Profile', 'ArchiveLore_NewProfileTitle')}</h3>${content}`, POPUP_TYPE.TEXT, '', {
            okButton: translate('Create', 'ArchiveLore_Create'),
            cancelButton: translate('Cancel/Close', 'ArchiveLore_CancelClose'),
            wide: true,
            large: true,
            allowVerticalScrolling: true,
        });

        setupProfileEditEventHandlers(popupInstance, settings, {

        });

        const result = await popupInstance.show();

        if (result === POPUP_RESULT.AFFIRMATIVE) {
            const newProfileData = buildProfileFromForm(popupInstance.dlg, defaultName);

            const finalName = generateSafeProfileName(newProfileData.name, existingNames);
            newProfileData.name = finalName;

            if (!validateProfile(newProfileData)) {
                toastr.error(translate('Invalid profile data', 'ArchiveLore_InvalidProfileData'), 'ArchiveLore');
                return;
            }

            settings.profiles.push(newProfileData);
            saveSettingsDebounced();

            if (refreshCallback) await refreshCallback();

            toastr.success(translate('Profile created successfully', 'ArchiveLore_ProfileCreatedSuccess'), 'ArchiveLore');
        }
    } catch (error) {
        console.error(`${MODULE_NAME}: Error creating profile:`, error);
        toastr.error(translate('Failed to create profile', 'ArchiveLore_FailedToCreateProfile'), 'ArchiveLore');
    }
}

/**
 * Add profile deletion to the editor footer without submitting the edit form.
 */
function mountProfileDeleteButton(popup, settings, profile, refreshCallback) {
    const controls = popup.dlg.querySelector('.popup-controls');
    if (!controls) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'menu_button al-profile-delete';
    button.textContent = translate('Delete', 'ArchiveLore_Delete');
    button.disabled = !!profile.isBuiltinCurrentST || settings.profiles.length <= 1;
    if (button.disabled) button.title = profile.isBuiltinCurrentST
        ? translate('Cannot delete the "Current SillyTavern Settings" profile - it is required for the extension to work', 'ArchiveLore_CannotDeleteDefaultProfile')
        : translate('Cannot delete the last profile', 'ArchiveLore_CannotDeleteLastProfile');
    button.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();
        button.disabled = true;
        try {
            const index = settings.profiles.indexOf(profile);
            if (index >= 0) await deleteProfile(settings, index, refreshCallback);
            // A cancelled confirmation leaves this editor and its unsaved inputs intact.
            // Successful deletion closes without running the profile-save path.
            if (!settings.profiles.includes(profile)) await popup.completeCancelled();
        } finally {
            button.disabled = !!profile.isBuiltinCurrentST || settings.profiles.length <= 1;
        }
    });
    controls.append(button);
}

/** Delete an existing profile after confirmation, retaining required profiles. */
export async function deleteProfile(settings, profileIndex, refreshCallback) {
    if (settings.profiles.length <= 1) {
        toastr.error(translate('Cannot delete the last profile', 'ArchiveLore_CannotDeleteLastProfile'), 'ArchiveLore');
        return;
    }

    const profile = settings.profiles[profileIndex];
    if (!profile) return;

    // Prevent deletion of the required default profile
    if (profile?.isBuiltinCurrentST) {
        toastr.error(translate('Cannot delete the "Current SillyTavern Settings" profile - it is required for the extension to work', 'ArchiveLore_CannotDeleteDefaultProfile'), 'ArchiveLore');
        return;
    }

    try {
        const confirmText = translate('Delete profile "{{name}}"?', 'ArchiveLore_DeleteProfileConfirm').replace('{{name}}', profile.name);
        const result = await new Popup(confirmText, POPUP_TYPE.CONFIRM, '').show();

        if (result === POPUP_RESULT.AFFIRMATIVE) {
            // Resolve the same profile again in case another operation changed the list.
            profileIndex = settings.profiles.indexOf(profile);
            if (profileIndex < 0 || settings.profiles.length <= 1) return;
            settings.profiles.splice(profileIndex, 1);

            // If we deleted the profile that was the default, reset default to the first profile.
            if (settings.defaultProfile === profileIndex) {
                settings.defaultProfile = 0;
            }
            // If we deleted a profile that came *before* the default one, its index has shifted.
            else if (settings.defaultProfile > profileIndex) {
                settings.defaultProfile--;
            }

            saveSettingsDebounced();

            if (refreshCallback) await refreshCallback();

            toastr.success(translate('Profile deleted successfully', 'ArchiveLore_ProfileDeletedSuccess'), 'ArchiveLore');
        }
    } catch (error) {
        console.error(`${MODULE_NAME}: Error deleting profile:`, error);
        toastr.error(translate('Failed to delete profile', 'ArchiveLore_FailedToDeleteProfile'), 'ArchiveLore');
    }
}

/**
 * Export profiles to JSON file
 * @param {Object} settings - Extension settings
 */


/**
 * Import profiles from JSON file
 * @param {Event} event - File input change event
 * @param {Object} settings - Extension settings
 * @param {Function} refreshCallback - Function to refresh UI after changes
 */


/**
 * Setup event handlers for profile edit popup
 */
function setupProfileEditEventHandlers(popupInstance, settings, options = {}) {
    const popupElement = popupInstance.dlg;


    async function refreshSummaryPresetSelects() {
        const selectors = [
            '#archive-lore-profile-preset',
        ];
        const previousValues = new Map();
        for (const selector of selectors) {
            const selectEl = popupElement.querySelector(selector);
            if (selectEl) previousValues.set(selector, selectEl.value);
        }

        const presetList = await SummaryPromptManager.listPresets();
        for (const selector of selectors) {
            const selectEl = popupElement.querySelector(selector);
            if (!selectEl) continue;
            const prev = resolveCollectionPresetKey(previousValues.get(selector) || '', presetList.map(preset => preset.key));
            selectEl.innerHTML = '';
            presetList.forEach(p => {
                const opt = document.createElement('option');
                opt.value = p.key;
                opt.textContent = p.displayName;
                if (p.key === prev) opt.selected = true;
                selectEl.appendChild(opt);
            });
            if (![...selectEl.options].some(o => o.value === prev) && selectEl.options.length > 0) {
                selectEl.selectedIndex = 0;
            }
        }

    }

    // Auto-refresh presets when Prompt Manager updates presets
    const stmbOnPresetsUpdated = async () => {
        try {
            await refreshSummaryPresetSelects();
        } catch (e) {
            console.error(`${MODULE_NAME}: Error auto-refreshing presets on update:`, e);
        }
    };
    window.addEventListener('archive-lore-presets-updated', stmbOnPresetsUpdated);
    popupInstance?.dlg?.addEventListener('close', () => {
        window.removeEventListener('archive-lore-presets-updated', stmbOnPresetsUpdated);
    });

    // Move legacy custom prompt to a new preset and select it
    popupElement.querySelector('#archive-lore-move-to-preset')?.addEventListener('click', async () => {
        try {
            const legacyPromptEl = popupElement.querySelector('#archive-lore-legacy-custom-prompt');
            const legacyPrompt = legacyPromptEl ? legacyPromptEl.textContent : '';
            if (!legacyPrompt || !legacyPrompt.trim()) {
                toastr.error(t('ArchiveLore_NoCustomPromptToMigrate', 'No custom prompt to migrate'), 'ArchiveLore');
                return;
            }
            const profileNameInput = popupElement.querySelector('#archive-lore-profile-name');
            const profileName = profileNameInput?.value?.trim() || 'Profile';
            const displayName = `Custom: ${profileName}`;

            const newKey = await SummaryPromptManager.upsertPreset(null, legacyPrompt, displayName);

            const confirmPopup = new Popup(
                '<h3 data-i18n="ArchiveLore_MoveToPresetConfirmTitle">Move to Preset</h3><p data-i18n="ArchiveLore_MoveToPresetConfirmDesc">Create a preset from this profile\'s custom prompt, set the preset on this profile, and clear the custom prompt?</p>',
                POPUP_TYPE.CONFIRM,
                '',
                { okButton: translate('Apply', 'ArchiveLore_Apply'), cancelButton: translate('Cancel', 'ArchiveLore_Cancel') }
            );
            const res = await confirmPopup.show();
            if (res === POPUP_RESULT.AFFIRMATIVE) {
                const presetSelect = popupElement.querySelector('#archive-lore-profile-preset');
                if (presetSelect) {
                    if (![...presetSelect.options].some(o => o.value === newKey)) {
                        const opt = document.createElement('option');
                        opt.value = newKey;
                        opt.textContent = displayName;
                        presetSelect.appendChild(opt);
                    }
                    presetSelect.value = newKey;
                }
                legacyPromptEl?.remove();
                popupElement.querySelector('#archive-lore-move-to-preset')?.remove();
                toastr.success(translate('Preset created and selected. Remember to Save.', 'ArchiveLore_CustomPromptMigrated'), 'ArchiveLore');
            }
        } catch (error) {
            console.error(`${MODULE_NAME}: Error moving custom prompt to preset:`, error);
            toastr.error(translate('Failed to move custom prompt to preset', 'ArchiveLore_FailedToMigrateCustomPrompt'), 'ArchiveLore');
        }
    });

    // Handler for the new title format dropdown
    popupElement.querySelector('#archive-lore-profile-title-format-select')?.addEventListener('change', (e) => {
        const customInput = popupElement.querySelector('#archive-lore-profile-custom-title-format');
        if (e.target.value === 'custom') {
            customInput.classList.remove('displayNone');
            customInput.focus();
        } else {
            customInput.classList.add('displayNone');
        }
    });

    function syncOrderModeInputs(mode) {
        const orderValueInput = popupElement.querySelector('#archive-lore-profile-order-value');
        const reverseStartInput = popupElement.querySelector('#archive-lore-profile-reverse-start');

        if (orderValueInput) orderValueInput.classList.toggle('displayNone', mode !== 'manual');
        if (reverseStartInput) reverseStartInput.classList.toggle('displayNone', mode !== 'reverse');
    }

    popupElement.querySelectorAll('input[name="order-mode"]').forEach(radio => {
        radio.addEventListener('change', (e) => {
            syncOrderModeInputs(e.target.value);
        });
    });

    // Initial sync on open
    syncOrderModeInputs(popupElement.querySelector('input[name="order-mode"]:checked')?.value);

    // Sanitize reverse start input: integer clamp 100-9999
    const reverseStartInput = popupElement.querySelector('#archive-lore-profile-reverse-start');
    if (reverseStartInput) {
        reverseStartInput.addEventListener('input', () => {
            reverseStartInput.value = String(reverseStartInput.value ?? '').replace(/[^\d]/g, '');
        });
        reverseStartInput.addEventListener('blur', () => {
            const n = readIntInput(reverseStartInput, DEFAULT_REVERSE_START);
            reverseStartInput.value = String(clampInt(Math.trunc(n), 100, 9999));
        });
    }

    // Toggle outlet name visibility based on position
    const positionSelect = popupElement.querySelector('#archive-lore-profile-position');
    positionSelect?.addEventListener('change', () => {
        const cont = popupElement.querySelector('#archive-lore-profile-outlet-name-container');
        if (cont) cont.classList.toggle('displayNone', positionSelect.value !== '7');
    });

    // Initial sync for outlet name visibility on open
    (function() {
        const cont = popupElement.querySelector('#archive-lore-profile-outlet-name-container');
        if (positionSelect && cont) {
            cont.classList.toggle('displayNone', positionSelect.value !== '7');
        }
    })();

    // Inject global "Also convert recursion settings on existing entries" checkbox into Recursion Settings block
    try {
        const recursionHeader = popupElement.querySelector('h4[data-i18n="ArchiveLore_RecursionSettings"]');
        const recursionBlock = recursionHeader ? recursionHeader.parentElement?.querySelector('.buttons_block') : null;
        if (recursionBlock && !popupElement.querySelector('#archive-lore-convert-existing-recursion')) {
            const lbl = document.createElement('label');
            lbl.className = 'checkbox_label';

            const input = document.createElement('input');
            input.type = 'checkbox';
            input.id = 'archive-lore-convert-existing-recursion';
            input.checked = !!(settings && settings.moduleSettings && settings.moduleSettings.convertExistingRecursion);

            const span = document.createElement('span');
            span.textContent = 'Also convert recursion settings on existing entries';
            try { span.setAttribute('data-i18n', 'ArchiveLore_ConvertExistingRecursion'); } catch (e) { /* noop */ }

            lbl.appendChild(input);
            lbl.appendChild(span);
            recursionBlock.appendChild(lbl);

            input.addEventListener('change', () => {
                try {
                    settings.moduleSettings = settings.moduleSettings || {};
                    settings.moduleSettings.convertExistingRecursion = !!input.checked;
                    saveSettingsDebounced();
                } catch (e) {
                    console.error(`${MODULE_NAME}: Failed to save convertExistingRecursion flag`, e);
                }
            });
        }
    } catch (e) {
        console.warn(`${MODULE_NAME}: Failed to inject convertExistingRecursion checkbox`, e);
    }
}

/**
 * Build profile object from form data
 */
function buildProfileFromForm(popupElement, fallbackName, existingProfile = {}) {
    // Step 1: Gather all the raw data from the form into a single object.
    const data = {

        profileKey: existingProfile?.profileKey,
        name: popupElement.querySelector('#archive-lore-profile-name')?.value.trim() || fallbackName,
        connection: existingProfile.connection || { api: 'current_st', temperature: 0.7 },
        constVectMode: popupElement.querySelector('#archive-lore-profile-const-vect')?.value,
        position: popupElement.querySelector('#archive-lore-profile-position')?.value,
        orderMode: popupElement.querySelector('input[name="order-mode"]:checked')?.value,
        orderValue: popupElement.querySelector('#archive-lore-profile-order-value')?.value,
        reverseStart: popupElement.querySelector('#archive-lore-profile-reverse-start')?.value,
        preventRecursion: popupElement.querySelector('#archive-lore-profile-prevent-recursion')?.checked,
        delayUntilRecursion: popupElement.querySelector('#archive-lore-profile-delay-recursion')?.checked,
        skipStructuredOutput: existingProfile.skipStructuredOutput,
        useChatCompletionService: existingProfile.useChatCompletionService,
        chatCompletionPreset: existingProfile.chatCompletionPreset,
    };


    // Step 2: Intelligently determine whether to use the selected preset or the custom prompt.
    const presetSelect = popupElement.querySelector('#archive-lore-profile-preset');
    data.prompt = '';
    data.preset = presetSelect?.value || '';

    // Handle the title format dropdown logic
    const titleFormatSelect = popupElement.querySelector('#archive-lore-profile-title-format-select');
    if (titleFormatSelect?.value === 'custom') {
        data.titleFormat = popupElement.querySelector('#archive-lore-profile-custom-title-format')?.value;
    } else if (titleFormatSelect) {
        data.titleFormat = titleFormatSelect.value;
    }

    // Step 3: Call the centralized creator function with the gathered and cleaned data.
    if (data.position === '7' || data.position === 7) {
        data.outletName = popupElement.querySelector('#archive-lore-profile-outlet-name')?.value?.trim() || '';
    }
    const result=createProfileObject(data);
    if(globalThis.archiveLoreFork) {
        const id=popupElement.querySelector('#al-native-connection')?.value || '';
        if(id !== (existingProfile.archiveLoreConnectionProfileId || '')) bindSavedConnection(result,id,extension_settings.connectionManager?.profiles || [],getContext().ConnectionManagerRequestService);
        else result.archiveLoreConnectionProfileId=id;
    }
    return result;
}

/**
 * Validate all profiles in settings and fix issues
 */
export function validateAndFixProfiles(settings) {
    const issues = [];
    const fixes = [];
    const legacyTitleFormat = settings.titleFormat || '[000] - {{title}}';

    if (!settings.profiles || !Array.isArray(settings.profiles)) {
        settings.profiles = [];
        fixes.push('Created empty profiles array');
    }

    if (settings.profiles.length === 0) {
        // Create default profile using provider-based "Current SillyTavern Settings"
        const dynamicProfile = createProfileObject({
            name: BUILTIN_CURRENT_ST_NAME,
            api: 'current_st',
            preset: '',
            isBuiltinCurrentST: true,
            titleFormat: legacyTitleFormat,
        });

        settings.profiles.push(dynamicProfile);
        fixes.push('Added default profile using provider "Current SillyTavern Settings".');
    }

    // Migrate legacy dynamic profiles to provider-based current_st
    settings.profiles = settings.profiles.map(p => {
        if (p && p.useDynamicSTSettings) {
            p.connection = p.connection || {};
            p.connection.api = 'current_st';
            p.isBuiltinCurrentST = true;
            delete p.useDynamicSTSettings;
            fixes.push(`Migrated legacy dynamic profile "${p.name}" to provider-based current_st`);
        }
        return p;
    });

    // Ensure exactly one builtin "Current SillyTavern Settings" profile exists.
    try {
        const builtinIndices = [];
        for (let i = 0; i < settings.profiles.length; i++) {
            if (settings.profiles[i]?.isBuiltinCurrentST) builtinIndices.push(i);
        }

        if (builtinIndices.length === 0) {
            // Prefer the legacy default (name + provider) if it exists, otherwise pick a reasonable current_st candidate.
            let candidateIndex = settings.profiles.findIndex(
                (p) => p?.connection?.api === 'current_st' && p?.name === BUILTIN_CURRENT_ST_NAME,
            );
            if (candidateIndex < 0) {
                candidateIndex = settings.profiles.findIndex(
                    (p) => p?.connection?.api === 'current_st' && (p?.preset === 'summary'),
                );
            }
            if (candidateIndex < 0) {
                candidateIndex = settings.profiles.findIndex((p) => p?.connection?.api === 'current_st');
            }

            if (candidateIndex >= 0) {
                settings.profiles[candidateIndex].isBuiltinCurrentST = true;
                fixes.push(`Marked existing profile "${settings.profiles[candidateIndex].name}" as builtin Current ST profile`);
            } else {
                // No current_st profiles exist; add the required builtin profile.
                const dynamicProfile = createProfileObject({
                    name: BUILTIN_CURRENT_ST_NAME,
                    api: 'current_st',
                    preset: '',
                    isBuiltinCurrentST: true,
                    titleFormat: legacyTitleFormat,
                });
                settings.profiles.unshift(dynamicProfile);
                if (typeof settings.defaultProfile === 'number') {
                    settings.defaultProfile += 1;
                }
                fixes.push('Added missing builtin Current ST profile.');
            }
        } else if (builtinIndices.length > 1) {
            // Keep the first builtin profile and clear the rest to avoid locking multiple profiles.
            for (let j = 1; j < builtinIndices.length; j++) {
                delete settings.profiles[builtinIndices[j]].isBuiltinCurrentST;
            }
            fixes.push('Fixed multiple builtin Current ST profiles (kept first, cleared others).');
        }
    } catch (e) {
        console.warn(`${MODULE_NAME}: Failed to enforce builtin Current ST profile invariants`, e);
    }

    const seenProfileKeys = new Set();
    settings.profiles.forEach((profile, index) => {
        if (!validateProfile(profile)) {
            issues.push(`Profile ${index} is invalid`);
            if (!profile.name) {
                profile.name = `Profile ${index + 1}`;
                fixes.push(`Fixed missing name for profile ${index}`);
            }
            if (!profile.connection) {
                profile.connection = {};
                fixes.push(`Fixed missing connection for profile ${index}`);
            }
        }

        const existingProfileKey = String(profile?.profileKey || '').trim();
        if (!existingProfileKey || seenProfileKeys.has(existingProfileKey)) {
            profile.profileKey = generateProfileKey();
            fixes.push(`Assigned stable profile key for profile "${profile.name || index}"`);
        }
        seenProfileKeys.add(profile.profileKey);

        // Enforce builtin profile invariants.
        if (profile?.isBuiltinCurrentST) {

            profile.connection = profile.connection || {};
            profile.connection.api = 'current_st';
            if ('additionalContextEntries' in profile) {
                delete profile.additionalContextEntries;
                fixes.push(`Removed 'additionalContextEntries' from builtin profile "${profile.name}"`);
            }
        }

        const connectionProfileId = String(profile?.connection?.connectionProfileId || '').trim();
        if (profile?.connection?.api === 'custom' && connectionProfileId) {
            if (profile.connection.connectionProfileId !== connectionProfileId) {
                profile.connection.connectionProfileId = connectionProfileId;
                fixes.push(`Normalized Custom connection profile ID for profile "${profile.name}"`);
            }
        } else if (profile?.connection && 'connectionProfileId' in profile.connection) {
            delete profile.connection.connectionProfileId;
            fixes.push(`Removed inactive Custom connection profile ID from profile "${profile.name}"`);
        }

        // For each profile, we check if the new settings exist. If not, we add the defaults.
        if (profile.constVectMode === undefined) {
            profile.constVectMode = 'link';
            fixes.push(`Added default 'constVectMode' to profile "${profile.name}"`);
        }
        if (profile.position === undefined) {
            profile.position = 1;
            fixes.push(`Added default 'position' to profile "${profile.name}"`);
        }
        if (profile.orderMode === undefined) {
            profile.orderMode = 'auto';
            profile.orderValue = 100;
            fixes.push(`Added default 'order' settings to profile "${profile.name}"`);
        }
        if (profile.preventRecursion === undefined) {
            profile.preventRecursion = false;
            fixes.push(`Added default 'preventRecursion' to profile "${profile.name}"`);
        }
        if (profile.delayUntilRecursion === undefined) {
            profile.delayUntilRecursion = false;
            fixes.push(`Added default 'delayUntilRecursion' to profile "${profile.name}"`);
        }
        if (profile.skipStructuredOutput === undefined) {
            profile.skipStructuredOutput = false;
            fixes.push(`Added default 'skipStructuredOutput' to profile "${profile.name}"`);
        } else {
            profile.skipStructuredOutput = parseBooleanFlag(profile.skipStructuredOutput, false);
        }
        if (profile.connection?.api === 'full-manual') {
            if ('useChatCompletionService' in profile) {
                delete profile.useChatCompletionService;
                fixes.push(`Removed 'useChatCompletionService' from Full Manual profile "${profile.name}"`);
            }
            if ('chatCompletionPreset' in profile) {
                delete profile.chatCompletionPreset;
                fixes.push(`Removed 'chatCompletionPreset' from Full Manual profile "${profile.name}"`);
            }
        } else if (profile.useChatCompletionService === undefined) {
            profile.useChatCompletionService = false;
            fixes.push(`Added default 'useChatCompletionService' to profile "${profile.name}"`);
        } else {
            profile.useChatCompletionService = parseBooleanFlag(profile.useChatCompletionService, false);
        }
        if (profile.connection?.api !== 'full-manual') {
            const chatCompletionPreset = String(profile.chatCompletionPreset || '').trim();
            if (profile.useChatCompletionService && chatCompletionPreset) {
                profile.chatCompletionPreset = chatCompletionPreset;
            } else if ('chatCompletionPreset' in profile) {
                delete profile.chatCompletionPreset;
                fixes.push(`Removed inactive 'chatCompletionPreset' from profile "${profile.name}"`);
            }
        }

        // Ensure all existing profiles have a title format
        if (!profile.titleFormat) {
            profile.titleFormat = legacyTitleFormat;
            fixes.push(`Added missing title format to profile "${profile.name}"`);
        }
    });

    if (settings.defaultProfile >= settings.profiles.length) {
        settings.defaultProfile = 0;
        fixes.push('Fixed invalid default profile index');
    }

    const defaultProfile = settings.profiles[settings.defaultProfile];
    if (defaultProfile?.titleFormat && settings.titleFormat !== defaultProfile.titleFormat) {
        settings.titleFormat = defaultProfile.titleFormat;
        fixes.push('Mirrored default profile title format to legacy settings.titleFormat');
    }

    return {
        valid: issues.length === 0,
        issues: issues,
        fixes: fixes,
        profileCount: settings.profiles.length
    };
}
