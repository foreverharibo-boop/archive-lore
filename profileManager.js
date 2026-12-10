import { archiveToast as toastr } from './lore-scoped-toast.js';
import { titleFormatLabel } from './lore-native-title.js';
import { bindSavedConnection, savedConnectionOptions } from './lore-native-connection.js';
// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

import { saveSettingsDebounced } from '../../../../script.js';
import { Popup, POPUP_TYPE, POPUP_RESULT } from './lore-popup.js';
import { moment, Handlebars, DOMPurify } from '../../../../lib.js';
import { extension_settings, getContext } from '../../../extensions.js';
import {
    validateProfile,
    generateSafeProfileName,
    createProfileObject,
    clampInt,
    readIntInput,
    parseBooleanFlag,
    normalizeAdditionalContextEntries,
    getLorebookEntryDisplayName,
    getLorebookEntryByUid,
    generateProfileKey
} from './utils.js';
import { getDefaultTitleFormats } from './addlore.js';
import * as SummaryPromptManager from './summaryPromptManager.js';
import { t as __st_t_tag, translate } from '../../../i18n.js';
import { loadWorldInfo, world_names } from '../../../world-info.js';
import { escapeHtml, getSortableDelay } from '../../../utils.js';

const MODULE_NAME = 'STMemoryBooks-ProfileManager';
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
        <label for="stmb-profile-name">
            <h4 data-i18n="STMemoryBooks_ProfileName">Profile Name:</h4>
            <input type="text" id="stmb-profile-name" value="{{name}}" class="text_pole" data-i18n="[placeholder]STMemoryBooks_ProfileNamePlaceholder" placeholder="Profile name" {{#if isNameLocked}}disabled title="Name locked for this profile"{{/if}}>
        </label>
    </div>


    <div class="world_entry_form_control marginTop5">
        <label for="stmb-profile-preset">
            <h4 data-i18n="STMemoryBooks_Profile_MemoryMethod">Memory Creation Method:</h4>
            <small data-i18n="STMemoryBooks_Profile_PresetSelectDesc">Choose a summary prompt. Edit or create custom prompts in the Summary Prompt Manager to see them in this list.</small>
            <select id="stmb-profile-preset" class="text_pole">
                {{#each presetOptions}}
                <option value="{{value}}" {{#if selected}}selected{{/if}}>{{displayName}}</option>
                {{/each}}
            </select>
        </label>
        {{#if hasLegacyCustomPrompt}}
        <div id="stmb-legacy-custom-prompt" class="displayNone">{{prompt}}</div>
        {{/if}}
    </div>

    {{#if hasLegacyCustomPrompt}}
    <div class="world_entry_form_control marginTop5">
        <div class="buttons_block justifyCenter gap10px whitespacenowrap">
            <div id="stmb-move-to-preset" class="menu_button interactable" data-i18n="STMemoryBooks_MoveToPreset">📌 Move Current Custom Prompt to Preset</div>
        </div>
    </div>
    {{/if}}

    <div class="world_entry_form_control marginTop5">
        <h4 data-i18n="STMemoryBooks_TitleFormat">Memory Title Format:</h4>
        <select id="stmb-profile-title-format-select" class="text_pole">
            {{#each titleFormats}}
            <option value="{{value}}" {{#if isSelected}}selected{{/if}}>{{#if label}}{{label}}{{else}}{{value}}{{/if}}</option>
            {{/each}}
            <option value="custom" {{#if isCustomTitleFormat}}selected{{/if}} data-i18n="STMemoryBooks_CustomTitleFormat">Custom Title Format...</option>
        </select>
        <input type="text" id="stmb-profile-custom-title-format" class="text_pole marginTop5 {{#unless showCustomTitleInput}}displayNone{{/unless}}"
            data-i18n="[placeholder]STMemoryBooks_EnterCustomFormat" placeholder="Enter custom format" value="{{titleFormat}}">
    </div>

    {{#if canUseAdditionalContext}}
    <div class="world_entry_form_control marginTop5" id="stmb-profile-additional-context-section">
        <h4 data-i18n="STMemoryBooks_Profile_AlsoInclude">Also include:</h4>
        <small class="opacity50p" data-i18n="STMemoryBooks_Profile_AlsoIncludeDesc">Include selected lorebook entries as additional reference context when creating memories with this profile. Entries will be included in the order below. Drag and drop to reorder.</small>
        <div class="buttons_block gap10px marginTop5">
            <label for="stmb-profile-additional-lorebook" class="flex1">
                <span data-i18n="STMemoryBooks_Profile_AlsoIncludeLorebook">Lorebook</span>
                <select id="stmb-profile-additional-lorebook" class="text_pole"></select>
            </label>
            <label for="stmb-profile-additional-entry" class="flex1">
                <span data-i18n="STMemoryBooks_Profile_AlsoIncludeEntry">Entry</span>
                <select id="stmb-profile-additional-entry" class="text_pole"></select>
            </label>
            <button id="stmb-profile-additional-add" type="button" class="menu_button whitespacenowrap" data-i18n="STMemoryBooks_Profile_AlsoIncludeAdd">Add</button>
        </div>
        <div id="stmb-profile-additional-context-list" class="marginTop5"></div>
    </div>
    {{/if}}

    <hr>
    <h4 data-i18n="STMemoryBooks_LorebookEntrySettings">Lorebook Entry Settings</h4>
    <div class="info-block hint marginBot10" data-i18n="STMemoryBooks_LorebookEntrySettingsDesc">
        These settings control how the generated memory is saved into the lorebook.
    </div>

    <div class="world_entry_form_control marginTop5">
        <label for="stmb-profile-const-vect">
            <h4 data-i18n="STMemoryBooks_ActivationMode">Activation Mode:</h4>
            <small data-i18n="STMemoryBooks_ActivationModeDesc">🔗 Vectorized is recommended for memories.</small>
            <select id="stmb-profile-const-vect" class="text_pole">
                <option value="link" {{#if (eq constVectMode "link")}}selected{{/if}} data-i18n="STMemoryBooks_Vectorized">🔗 Vectorized (Default)</option>
                <option value="blue" {{#if (eq constVectMode "blue")}}selected{{/if}} data-i18n="STMemoryBooks_Constant">🔵 Constant</option>
                <option value="green" {{#if (eq constVectMode "green")}}selected{{/if}} data-i18n="STMemoryBooks_Normal">🟢 Normal</option>
            </select>
        </label>
    </div>

    <div class="world_entry_form_control marginTop5">
        <label for="stmb-profile-position">
            <h4 data-i18n="STMemoryBooks_InsertionPosition">Insertion Position:</h4>
            <small data-i18n="STMemoryBooks_InsertionPositionDesc">Default: ↓Char (World Info after). You can choose another position.</small>
            <select id="stmb-profile-position" class="text_pole">
                <option value="0" {{#if (eq position 0)}}selected{{/if}} data-i18n="STMemoryBooks_CharUp">↑Char</option>
                <option value="1" {{#if (eq position 1)}}selected{{/if}} data-i18n="STMemoryBooks_CharDown">↓Char</option>
                <option value="5" {{#if (eq position 5)}}selected{{/if}} data-i18n="STMemoryBooks_EMUp">↑EM</option>
                <option value="6" {{#if (eq position 6)}}selected{{/if}} data-i18n="STMemoryBooks_EMDown">↓EM</option>
                <option value="2" {{#if (eq position 2)}}selected{{/if}} data-i18n="STMemoryBooks_ANUp">↑AN</option>
                <option value="3" {{#if (eq position 3)}}selected{{/if}} data-i18n="STMemoryBooks_ANDown">↓AN</option>
                <option value="7" {{#if (eq position 7)}}selected{{/if}} data-i18n="STMemoryBooks_Outlet">Outlet</option>
            </select>
        </label>
    </div>

    <div id="stmb-profile-outlet-name-container" class="world_entry_form_control marginTop5 {{#unless (eq position 7)}}displayNone{{/unless}}">
        <label for="stmb-profile-outlet-name">
            <h4 data-i18n="STMemoryBooks_OutletName">Outlet Name:</h4>
            <input type="text" id="stmb-profile-outlet-name" class="text_pole" data-i18n="[placeholder]STMemoryBooks_OutletNamePlaceholder" placeholder="Outlet name" value="{{outletName}}">
        </label>
    </div>

    <div class="world_entry_form_control marginTop5">
        <h4 data-i18n="STMemoryBooks_InsertionOrder">Insertion Order:</h4>
        <div class="buttons_block justifyCenter gap10px">
            <label class="checkbox_label"><input type="radio" name="order-mode" value="auto" {{#if (eq orderMode 'auto')}}checked{{/if}}> <span data-i18n="STMemoryBooks_AutoOrder">Auto (uses memory #)</span></label>
            <label class="checkbox_label"><input type="radio" name="order-mode" value="reverse" {{#if (eq orderMode 'reverse')}}checked{{/if}}> <span data-i18n="STMemoryBooks_ReverseOrder">Reverse (only use with Outlets)</span> 
                <input type="number" id="stmb-profile-reverse-start" value="{{reverseStart}}" class="text_pole {{#unless (eq orderMode 'reverse')}}displayNone{{/unless}} width100px" min="100" max="9999" step="1" style="margin-left: auto;"></label>
            <label class="checkbox_label"><input type="radio" name="order-mode" value="manual" {{#if (eq orderMode 'manual')}}checked{{/if}}> <span data-i18n="STMemoryBooks_ManualOrder">Manual</span> 
                <input type="number" id="stmb-profile-order-value" value="{{orderValue}}" class="text_pole {{#unless (eq orderMode 'manual')}}displayNone{{/unless}} width100px" min="1" max="9999" step="1" style="margin-left: auto;"></label>
        </div>
    </div>

    <div class="world_entry_form_control marginTop5">
        <h4 data-i18n="STMemoryBooks_RecursionSettings">Recursion Settings:</h4>
        <div class="buttons_block justifyCenter">
            <label class="checkbox_label">
                <input type="checkbox" id="stmb-profile-prevent-recursion" {{#if preventRecursion}}checked{{/if}}>
                <span data-i18n="STMemoryBooks_PreventRecursion">Prevent Recursion</span>
            </label>
            <label class="checkbox_label">
                <input type="checkbox" id="stmb-profile-delay-recursion" {{#if delayUntilRecursion}}checked{{/if}}>
                <span data-i18n="STMemoryBooks_DelayUntilRecursion">Delay Until Recursion</span>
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
        const presetOptions = presetList.map(p => ({
            value: p.key,
            displayName: p.displayName,
            selected: p.key === (profile.preset || '')
        }));
        const connection = profile.connection || { temperature: 0.7 };
        const profileTitleFormat = profile.titleFormat || settings.titleFormat || '[000] - {{title}}';
        const allTitleFormats = getDefaultTitleFormats();
        const isCustomTitleFormat = !allTitleFormats.includes(profileTitleFormat);
        const isBuiltinCurrentST = !!profile.isBuiltinCurrentST;
        const templateData = {
            name: isBuiltinCurrentST
                ? translate(BUILTIN_CURRENT_ST_NAME, 'STMemoryBooks_Profile_CurrentST')
                : profile.name,
            connection: connection,
            prompt: profile.prompt || '',
            preset: profile.preset || '',
            presetOptions: presetOptions,
            isNameLocked: isBuiltinCurrentST,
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
            canUseAdditionalContext: false,
        };

        const content = DOMPurify.sanitize(profileEditTemplate(templateData));

        const popupInstance = new Popup(`<h3>${translate('Edit Profile', 'STMemoryBooks_ProfileEditTitle')}</h3>${content}`, POPUP_TYPE.TEXT, '', {
            okButton: translate('Save', 'STMemoryBooks_Save'),
            cancelButton: translate('Cancel/Close', 'STMemoryBooks_CancelClose'),
            wide: true,
            large: true,
            allowVerticalScrolling: true,
        });

        setupProfileEditEventHandlers(popupInstance, settings, {
            additionalContextEntries: isBuiltinCurrentST ? [] : profile.additionalContextEntries,
        });
        mountProfileDeleteButton(popupInstance, settings, profile, refreshCallback);

        const result = await popupInstance.show();

        if (result === POPUP_RESULT.AFFIRMATIVE) {
            const updatedProfile = buildProfileFromForm(popupInstance.dlg, profile.name, profile);

            // Enforce builtin profile invariants even if UI is bypassed.
            if (profile?.isBuiltinCurrentST) {
                updatedProfile.isBuiltinCurrentST = true;
                updatedProfile.name = BUILTIN_CURRENT_ST_NAME;
                updatedProfile.connection = updatedProfile.connection || {};
                updatedProfile.connection.api = 'current_st';
            }

            if (!validateProfile(updatedProfile)) {
                toastr.error(translate('Invalid profile data', 'STMemoryBooks_InvalidProfileData'), 'STMemoryBooks');
                return;
            }

            settings.profiles[profileIndex] = updatedProfile;
            saveSettingsDebounced();

            if (refreshCallback) await refreshCallback();

            toastr.success(translate('Profile updated successfully', 'STMemoryBooks_ProfileUpdatedSuccess'), 'STMemoryBooks');
        }
    } catch (error) {
        console.error(`${MODULE_NAME}: Error editing profile:`, error);
        toastr.error(translate('Failed to edit profile', 'STMemoryBooks_FailedToEditProfile'), 'STMemoryBooks');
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
            selected: false
        }));

        const templateData = {
            name: defaultName,
            connection: { temperature: 0.7, ...(globalThis.archiveLoreFork ? {api:'current_st'} : {}) },
            prompt: '',
            preset: '',
            presetOptions: presetOptions,
            isNameLocked: false,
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
            canUseAdditionalContext: false,
        };

        const content = DOMPurify.sanitize(profileEditTemplate(templateData));

        const popupInstance = new Popup(`<h3>${translate('New Profile', 'STMemoryBooks_NewProfileTitle')}</h3>${content}`, POPUP_TYPE.TEXT, '', {
            okButton: translate('Create', 'STMemoryBooks_Create'),
            cancelButton: translate('Cancel/Close', 'STMemoryBooks_CancelClose'),
            wide: true,
            large: true,
            allowVerticalScrolling: true,
        });

        setupProfileEditEventHandlers(popupInstance, settings, {
            additionalContextEntries: [],
        });

        const result = await popupInstance.show();

        if (result === POPUP_RESULT.AFFIRMATIVE) {
            const newProfileData = buildProfileFromForm(popupInstance.dlg, defaultName);

            const finalName = generateSafeProfileName(newProfileData.name, existingNames);
            newProfileData.name = finalName;

            if (!validateProfile(newProfileData)) {
                toastr.error(translate('Invalid profile data', 'STMemoryBooks_InvalidProfileData'), 'STMemoryBooks');
                return;
            }

            settings.profiles.push(newProfileData);
            saveSettingsDebounced();

            if (refreshCallback) await refreshCallback();

            toastr.success(translate('Profile created successfully', 'STMemoryBooks_ProfileCreatedSuccess'), 'STMemoryBooks');
        }
    } catch (error) {
        console.error(`${MODULE_NAME}: Error creating profile:`, error);
        toastr.error(translate('Failed to create profile', 'STMemoryBooks_FailedToCreateProfile'), 'STMemoryBooks');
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
    button.textContent = translate('Delete', 'STMemoryBooks_Delete');
    button.disabled = !!profile.isBuiltinCurrentST || settings.profiles.length <= 1;
    if (button.disabled) button.title = profile.isBuiltinCurrentST
        ? translate('Cannot delete the "Current SillyTavern Settings" profile - it is required for the extension to work', 'STMemoryBooks_CannotDeleteDefaultProfile')
        : translate('Cannot delete the last profile', 'STMemoryBooks_CannotDeleteLastProfile');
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
        toastr.error(translate('Cannot delete the last profile', 'STMemoryBooks_CannotDeleteLastProfile'), 'STMemoryBooks');
        return;
    }

    const profile = settings.profiles[profileIndex];
    if (!profile) return;

    // Prevent deletion of the required default profile
    if (profile?.isBuiltinCurrentST) {
        toastr.error(translate('Cannot delete the "Current SillyTavern Settings" profile - it is required for the extension to work', 'STMemoryBooks_CannotDeleteDefaultProfile'), 'STMemoryBooks');
        return;
    }

    try {
        const confirmText = translate('Delete profile "{{name}}"?', 'STMemoryBooks_DeleteProfileConfirm').replace('{{name}}', profile.name);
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

            toastr.success(translate('Profile deleted successfully', 'STMemoryBooks_ProfileDeletedSuccess'), 'STMemoryBooks');
        }
    } catch (error) {
        console.error(`${MODULE_NAME}: Error deleting profile:`, error);
        toastr.error(translate('Failed to delete profile', 'STMemoryBooks_FailedToDeleteProfile'), 'STMemoryBooks');
    }
}

/**
 * Export profiles to JSON file
 * @param {Object} settings - Extension settings
 */
export function exportProfiles(settings) {
    try {
        const exportData = {
            profiles: settings.profiles,
            exportDate: moment().toISOString(),
            version: 1,
            moduleVersion: settings.migrationVersion || 1
        };

        const dataStr = JSON.stringify(exportData, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });

        const link = document.createElement('a');
        link.href = URL.createObjectURL(dataBlob);
        link.download = `stmemorybooks-profiles-${moment().format('YYYY-MM-DD')}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        // Clean up the object URL
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);

        toastr.success(translate('Profiles exported successfully', 'STMemoryBooks_ProfilesExportedSuccess'), 'STMemoryBooks');
    } catch (error) {
        console.error(`${MODULE_NAME}: Error exporting profiles:`, error);
        toastr.error(translate('Failed to export profiles', 'STMemoryBooks_FailedToExportProfiles'), 'STMemoryBooks');
    }
}

function cleanProfile(profile) {
    return createProfileObject(profile);
}

/**
 * Import profiles from JSON file
 * @param {Event} event - File input change event
 * @param {Object} settings - Extension settings
 * @param {Function} refreshCallback - Function to refresh UI after changes
 */
export function importProfiles(event, settings, refreshCallback) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            const importData = JSON.parse(e.target.result);

            if (!importData.profiles || !Array.isArray(importData.profiles)) {
                throw new Error(translate('Invalid profile data format - missing profiles array', 'STMemoryBooks_ImportErrorInvalidFormat'));
            }

            // Validate and clean profile structure
            const validProfiles = importData.profiles
                .filter(profile => validateProfile(profile))
                .map(profile => cleanProfile(profile));

            if (validProfiles.length === 0) {
                throw new Error(translate('No valid profiles found in import file', 'STMemoryBooks_ImportErrorNoValidProfiles'));
            }

            let importedCount = 0;
            let skippedCount = 0;
            const existingNames = settings.profiles.map(p => p.name);
            const existingProfileKeys = new Set(settings.profiles.map(p => String(p?.profileKey || '').trim()).filter(Boolean));

            // Merge profiles (avoid duplicates by name)
            validProfiles.forEach(importProfile => {
                const exists = existingNames.includes(importProfile.name);
                if (!exists) {
                    // Ensure unique name and clean structure
                    const finalName = generateSafeProfileName(importProfile.name, existingNames);
                    importProfile.name = finalName;
                    if (!importProfile.profileKey || existingProfileKeys.has(importProfile.profileKey)) {
                        importProfile.profileKey = generateProfileKey();
                    }
                    existingProfileKeys.add(importProfile.profileKey);
                    existingNames.push(finalName);

                    settings.profiles.push(importProfile);
                    importedCount++;
                } else {
                    skippedCount++;
                }
            });

            if (importedCount > 0) {
                saveSettingsDebounced();
                if (refreshCallback) await refreshCallback();

                let message = __st_t_tag`Imported ${importedCount} profile${importedCount === 1 ? '' : 's'}`;
                if (skippedCount > 0) {
                    message += __st_t_tag` (${skippedCount} duplicate${skippedCount === 1 ? '' : 's'} skipped)`;
                }

                toastr.success(message, translate('STMemoryBooks profile import completed', 'STMemoryBooks_ImportComplete'));
            } else {
                toastr.warning(translate('No new profiles imported - all profiles already exist', 'STMemoryBooks_ImportNoNewProfiles'), 'STMemoryBooks');
            }

        } catch (error) {
            console.error(`${MODULE_NAME}: Error importing profiles:`, error);
            toastr.error(__st_t_tag`Failed to import profiles: ${error.message}`, 'STMemoryBooks');
        }
    };

    reader.onerror = function() {
        console.error(`${MODULE_NAME}: Error reading import file`);
        toastr.error(translate('Failed to read import file', 'STMemoryBooks_ImportReadError'), 'STMemoryBooks');
    };

    reader.readAsText(file);

    // Clear the file input
    event.target.value = '';
}

async function getLorebookEntriesForPicker(lorebookName) {
    const data = await loadWorldInfo(lorebookName);
    return Object.entries(data?.entries || {})
        .map(([key, entry]) => ({
            uid: String(entry?.uid ?? key),
            title: getLorebookEntryDisplayName(entry, key),
        }))
        .sort((a, b) => a.title.localeCompare(b.title));
}

async function resolveAdditionalContextRows(refs) {
    const normalized = normalizeAdditionalContextEntries(refs);
    const cache = new Map();
    const rows = [];

    for (const ref of normalized) {
        let staleReason = '';
        let title = '';
        try {
            if (!Array.isArray(world_names) || !world_names.includes(ref.lorebookName)) {
                staleReason = translate('Missing lorebook', 'STMemoryBooks_Profile_AlsoIncludeMissingLorebook');
            } else {
                if (!cache.has(ref.lorebookName)) {
                    cache.set(ref.lorebookName, await loadWorldInfo(ref.lorebookName));
                }
                const entry = getLorebookEntryByUid(cache.get(ref.lorebookName), ref.uid);
                if (entry) {
                    title = getLorebookEntryDisplayName(entry, ref.uid);
                } else {
                    staleReason = translate('Missing entry', 'STMemoryBooks_Profile_AlsoIncludeMissingEntry');
                }
            }
        } catch (error) {
            console.warn(`${MODULE_NAME}: Failed to resolve additional context entry`, ref, error);
            staleReason = translate('Load failed', 'STMemoryBooks_Profile_AlsoIncludeLoadFailedShort');
        }

        rows.push({
            ...ref,
            title: title || String(ref.uid),
            staleReason,
        });
    }

    return rows;
}

function readAdditionalContextEntriesFromList(list) {
    if (!list) return [];
    return normalizeAdditionalContextEntries(Array.from(list.querySelectorAll('[data-lorebook-name][data-entry-uid]')).map(row => ({
        lorebookName: row.dataset.lorebookName,
        uid: row.dataset.entryUid,
    })));
}

function setupSortableAdditionalContextList(list) {
    if (!list || typeof window.jQuery !== 'function') return;
    try {
        const $list = window.jQuery(list);
        if ($list.data('ui-sortable')) {
            $list.sortable('destroy');
        }
        $list.sortable({
            delay: getSortableDelay(),
            handle: '.stmb-additional-context-drag',
        });
    } catch (error) {
        console.warn(`${MODULE_NAME}: Failed to initialize additional context sorting`, error);
    }
}

function renderAdditionalContextResolvedRows(list, rows) {
    if (!list) return;

    if (rows.length === 0) {
        list.innerHTML = `<div class="opacity70p" data-i18n="STMemoryBooks_Profile_AlsoIncludeEmpty">${escapeHtml(translate('No additional context entries selected.', 'STMemoryBooks_Profile_AlsoIncludeEmpty'))}</div>`;
        return;
    }

    list.innerHTML = rows.map(row => {
        const label = `${row.lorebookName} - ${row.title}`;
        const stale = row.staleReason
            ? `<span class="textWarn" data-i18n="STMemoryBooks_Profile_AlsoIncludeStale">${escapeHtml(translate('Stale', 'STMemoryBooks_Profile_AlsoIncludeStale'))}: ${escapeHtml(row.staleReason)}</span>`
            : '';
        return `
            <div class="stmb-profile-additional-context-row flex-container alignitemscenter gap10px marginTop5" data-lorebook-name="${escapeHtml(row.lorebookName)}" data-entry-uid="${escapeHtml(row.uid)}">
                <span class="fa-solid fa-grip-lines stmb-additional-context-drag drag-handle" title="${escapeHtml(translate('Drag to reorder', 'STMemoryBooks_Profile_AlsoIncludeDrag'))}"></span>
                <span class="flex1">${escapeHtml(label)}</span>
                ${stale}
                <button type="button" class="menu_button stmb-additional-context-remove whitespacenowrap" data-i18n="STMemoryBooks_Profile_AlsoIncludeRemove">${escapeHtml(translate('Remove', 'STMemoryBooks_Profile_AlsoIncludeRemove'))}</button>
            </div>
        `;
    }).join('');

    list.querySelectorAll('.stmb-additional-context-remove').forEach(button => {
        button.addEventListener('click', () => {
            button.closest('[data-lorebook-name][data-entry-uid]')?.remove();
            if (!list.querySelector('[data-lorebook-name][data-entry-uid]')) {
                void renderAdditionalContextRows(list, []);
            }
        });
    });

    setupSortableAdditionalContextList(list);
}

async function renderAdditionalContextRows(list, refs) {
    if (!list) return;
    const normalized = normalizeAdditionalContextEntries(refs);
    const renderToken = `${Date.now()}:${Math.random()}`;
    list.dataset.renderToken = renderToken;

    renderAdditionalContextResolvedRows(list, normalized.map(ref => ({
        ...ref,
        title: String(ref.uid),
        staleReason: '',
    })));

    const rows = await resolveAdditionalContextRows(normalized);
    if (list.dataset.renderToken !== renderToken) return;
    renderAdditionalContextResolvedRows(list, rows);
}

function populateAdditionalContextLorebookSelect(select) {
    if (!select) return;
    const names = Array.isArray(world_names) ? world_names.filter(Boolean) : [];
    if (names.length === 0) {
        select.innerHTML = `<option value="">${escapeHtml(translate('No lorebooks found', 'STMemoryBooks_Profile_AlsoIncludeNoLorebooks'))}</option>`;
        select.disabled = true;
        return;
    }

    select.disabled = false;
    select.innerHTML = [
        `<option value="">${escapeHtml(translate('Select a lorebook...', 'STMemoryBooks_Profile_AlsoIncludeSelectLorebook'))}</option>`,
        ...names.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`),
    ].join('');
}

async function populateAdditionalContextEntrySelect(select, lorebookName) {
    if (!select) return;
    select.disabled = true;
    if (!lorebookName) {
        select.innerHTML = `<option value="">${escapeHtml(translate('Select an entry...', 'STMemoryBooks_Profile_AlsoIncludeSelectEntry'))}</option>`;
        return;
    }

    select.innerHTML = `<option value="">${escapeHtml(translate('Loading entries...', 'STMemoryBooks_Profile_AlsoIncludeLoadingEntries'))}</option>`;
    try {
        const entries = await getLorebookEntriesForPicker(lorebookName);
        if (entries.length === 0) {
            select.innerHTML = `<option value="">${escapeHtml(translate('No entries found', 'STMemoryBooks_Profile_AlsoIncludeNoEntries'))}</option>`;
            return;
        }

        select.innerHTML = [
            `<option value="">${escapeHtml(translate('Select an entry...', 'STMemoryBooks_Profile_AlsoIncludeSelectEntry'))}</option>`,
            ...entries.map(entry => `<option value="${escapeHtml(entry.uid)}">${escapeHtml(entry.title)}</option>`),
        ].join('');
        select.disabled = false;
    } catch (error) {
        console.warn(`${MODULE_NAME}: Failed to load entries for additional context picker`, error);
        select.innerHTML = `<option value="">${escapeHtml(translate('Failed to load entries', 'STMemoryBooks_Profile_AlsoIncludeLoadFailed'))}</option>`;
    }
}

function setupAdditionalContextControls(popupElement, initialRefs = []) {
    const section = popupElement.querySelector('#stmb-profile-additional-context-section');
    if (!section) return;

    const lorebookSelect = section.querySelector('#stmb-profile-additional-lorebook');
    const entrySelect = section.querySelector('#stmb-profile-additional-entry');
    const addButton = section.querySelector('#stmb-profile-additional-add');
    const list = section.querySelector('#stmb-profile-additional-context-list');

    populateAdditionalContextLorebookSelect(lorebookSelect);
    void populateAdditionalContextEntrySelect(entrySelect, lorebookSelect?.value || '');
    void renderAdditionalContextRows(list, initialRefs);

    lorebookSelect?.addEventListener('change', () => {
        void populateAdditionalContextEntrySelect(entrySelect, lorebookSelect.value);
    });

    addButton?.addEventListener('click', async () => {
        const lorebookName = String(lorebookSelect?.value || '').trim();
        const uid = String(entrySelect?.value || '').trim();
        if (!lorebookName || !uid) {
            toastr.warning(translate('Choose a lorebook and entry first.', 'STMemoryBooks_Profile_AlsoIncludeMissingSelection'), 'STMemoryBooks');
            return;
        }

        const current = readAdditionalContextEntriesFromList(list);
        if (current.some(ref => ref.lorebookName === lorebookName && ref.uid === uid)) {
            toastr.warning(translate('That entry is already included in this profile.', 'STMemoryBooks_Profile_AlsoIncludeDuplicate'), 'STMemoryBooks');
            return;
        }

        await renderAdditionalContextRows(list, [...current, { lorebookName, uid }]);
    });
}

/**
 * Setup event handlers for profile edit popup
 */
function setupProfileEditEventHandlers(popupInstance, settings, options = {}) {
    const popupElement = popupInstance.dlg;
    setupAdditionalContextControls(popupElement, options.additionalContextEntries);

    async function refreshSummaryPresetSelects() {
        const selectors = [
            '#stmb-profile-preset',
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
            const prev = previousValues.get(selector) || '';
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
    window.addEventListener('stmb-presets-updated', stmbOnPresetsUpdated);
    popupInstance?.dlg?.addEventListener('close', () => {
        window.removeEventListener('stmb-presets-updated', stmbOnPresetsUpdated);
    });

    // Move legacy custom prompt to a new preset and select it
    popupElement.querySelector('#stmb-move-to-preset')?.addEventListener('click', async () => {
        try {
            const legacyPromptEl = popupElement.querySelector('#stmb-legacy-custom-prompt');
            const legacyPrompt = legacyPromptEl ? legacyPromptEl.textContent : '';
            if (!legacyPrompt || !legacyPrompt.trim()) {
                toastr.error(t('STMemoryBooks_NoCustomPromptToMigrate', 'No custom prompt to migrate'), 'STMemoryBooks');
                return;
            }
            const profileNameInput = popupElement.querySelector('#stmb-profile-name');
            const profileName = profileNameInput?.value?.trim() || 'Profile';
            const displayName = `Custom: ${profileName}`;

            const newKey = await SummaryPromptManager.upsertPreset(null, legacyPrompt, displayName);

            const confirmPopup = new Popup(
                '<h3 data-i18n="STMemoryBooks_MoveToPresetConfirmTitle">Move to Preset</h3><p data-i18n="STMemoryBooks_MoveToPresetConfirmDesc">Create a preset from this profile\'s custom prompt, set the preset on this profile, and clear the custom prompt?</p>',
                POPUP_TYPE.CONFIRM,
                '',
                { okButton: translate('Apply', 'STMemoryBooks_Apply'), cancelButton: translate('Cancel', 'STMemoryBooks_Cancel') }
            );
            const res = await confirmPopup.show();
            if (res === POPUP_RESULT.AFFIRMATIVE) {
                const presetSelect = popupElement.querySelector('#stmb-profile-preset');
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
                popupElement.querySelector('#stmb-move-to-preset')?.remove();
                toastr.success(translate('Preset created and selected. Remember to Save.', 'STMemoryBooks_CustomPromptMigrated'), 'STMemoryBooks');
            }
        } catch (error) {
            console.error(`${MODULE_NAME}: Error moving custom prompt to preset:`, error);
            toastr.error(translate('Failed to move custom prompt to preset', 'STMemoryBooks_FailedToMigrateCustomPrompt'), 'STMemoryBooks');
        }
    });

    // Handler for the new title format dropdown
    popupElement.querySelector('#stmb-profile-title-format-select')?.addEventListener('change', (e) => {
        const customInput = popupElement.querySelector('#stmb-profile-custom-title-format');
        if (e.target.value === 'custom') {
            customInput.classList.remove('displayNone');
            customInput.focus();
        } else {
            customInput.classList.add('displayNone');
        }
    });

    function syncOrderModeInputs(mode) {
        const orderValueInput = popupElement.querySelector('#stmb-profile-order-value');
        const reverseStartInput = popupElement.querySelector('#stmb-profile-reverse-start');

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
    const reverseStartInput = popupElement.querySelector('#stmb-profile-reverse-start');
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
    const positionSelect = popupElement.querySelector('#stmb-profile-position');
    positionSelect?.addEventListener('change', () => {
        const cont = popupElement.querySelector('#stmb-profile-outlet-name-container');
        if (cont) cont.classList.toggle('displayNone', positionSelect.value !== '7');
    });

    // Initial sync for outlet name visibility on open
    (function() {
        const cont = popupElement.querySelector('#stmb-profile-outlet-name-container');
        if (positionSelect && cont) {
            cont.classList.toggle('displayNone', positionSelect.value !== '7');
        }
    })();

    // Inject global "Also convert recursion settings on existing entries" checkbox into Recursion Settings block
    try {
        const recursionHeader = popupElement.querySelector('h4[data-i18n="STMemoryBooks_RecursionSettings"]');
        const recursionBlock = recursionHeader ? recursionHeader.parentElement?.querySelector('.buttons_block') : null;
        if (recursionBlock && !popupElement.querySelector('#stmb-convert-existing-recursion')) {
            const lbl = document.createElement('label');
            lbl.className = 'checkbox_label';

            const input = document.createElement('input');
            input.type = 'checkbox';
            input.id = 'stmb-convert-existing-recursion';
            input.checked = !!(settings && settings.moduleSettings && settings.moduleSettings.convertExistingRecursion);

            const span = document.createElement('span');
            span.textContent = 'Also convert recursion settings on existing entries';
            try { span.setAttribute('data-i18n', 'STMemoryBooks_ConvertExistingRecursion'); } catch (e) { /* noop */ }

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
        additionalContextEntries: existingProfile.additionalContextEntries,
        profileKey: existingProfile?.profileKey,
        name: popupElement.querySelector('#stmb-profile-name')?.value.trim() || fallbackName,
        connection: existingProfile.connection || { api: 'current_st', temperature: 0.7 },
        constVectMode: popupElement.querySelector('#stmb-profile-const-vect')?.value,
        position: popupElement.querySelector('#stmb-profile-position')?.value,
        orderMode: popupElement.querySelector('input[name="order-mode"]:checked')?.value,
        orderValue: popupElement.querySelector('#stmb-profile-order-value')?.value,
        reverseStart: popupElement.querySelector('#stmb-profile-reverse-start')?.value,
        preventRecursion: popupElement.querySelector('#stmb-profile-prevent-recursion')?.checked,
        delayUntilRecursion: popupElement.querySelector('#stmb-profile-delay-recursion')?.checked,
        skipStructuredOutput: existingProfile.skipStructuredOutput,
        useChatCompletionService: existingProfile.useChatCompletionService,
        chatCompletionPreset: existingProfile.chatCompletionPreset,
    };

    const additionalContextList = popupElement.querySelector('#stmb-profile-additional-context-list');
    if (additionalContextList) {
        data.additionalContextEntries = readAdditionalContextEntriesFromList(additionalContextList);
    }

    // Step 2: Intelligently determine whether to use the selected preset or the custom prompt.
    const presetSelect = popupElement.querySelector('#stmb-profile-preset');
    data.prompt = '';
    data.preset = presetSelect?.value || '';

    // Handle the title format dropdown logic
    const titleFormatSelect = popupElement.querySelector('#stmb-profile-title-format-select');
    if (titleFormatSelect?.value === 'custom') {
        data.titleFormat = popupElement.querySelector('#stmb-profile-custom-title-format')?.value;
    } else if (titleFormatSelect) {
        data.titleFormat = titleFormatSelect.value;
    }

    // Step 3: Call the centralized creator function with the gathered and cleaned data.
    if (data.position === '7' || data.position === 7) {
        data.outletName = popupElement.querySelector('#stmb-profile-outlet-name')?.value?.trim() || '';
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
            preset: 'summary',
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
                    preset: 'summary',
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
            profile.name = BUILTIN_CURRENT_ST_NAME;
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
        if (!profile?.isBuiltinCurrentST) {
            const additionalContextEntries = normalizeAdditionalContextEntries(profile.additionalContextEntries);
            if (additionalContextEntries.length > 0) {
                if (JSON.stringify(profile.additionalContextEntries) !== JSON.stringify(additionalContextEntries)) {
                    profile.additionalContextEntries = additionalContextEntries;
                    fixes.push(`Normalized 'additionalContextEntries' for profile "${profile.name}"`);
                }
            } else if ('additionalContextEntries' in profile) {
                delete profile.additionalContextEntries;
                fixes.push(`Removed empty 'additionalContextEntries' from profile "${profile.name}"`);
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
