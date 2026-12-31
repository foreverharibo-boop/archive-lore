import { archiveToast as toastr } from './lore-scoped-toast.js';
import { boundConnectionDisplay } from './lore-native-connection.js';
import { combineDateMemories } from './lore-date-collection.js';
import { simpleMode } from './lore-simple-mode.js';
import { simpleDateReferenceContent } from './lore-simple-date-memory.js';
import { getContext } from '../../../extensions.js';
// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

import { saveSettingsDebounced } from '../../../../script.js';
import { Popup, POPUP_TYPE, POPUP_RESULT } from './lore-popup.js';
import { DOMPurify } from '../../../../lib.js';
import { simpleConfirmationTemplate, advancedOptionsTemplate, memoryPreviewTemplate, consolidationPreviewTemplate } from './templates.js';
import { translate } from '../../../i18n.js';
import {loadWorldInfo} from './lore-world-info.js';
import { identifyMemoryEntries } from './addlore.js';
import { tr } from './i18nHelpers.js';
import { createProfileObject, getUIModelSettings, getCurrentApiInfo, getEffectivePrompt, generateSafeProfileName, getEffectiveLorebookName, markStmbPopup } from './utils.js';
import { playMessageSound } from '../../../power-user.js';

const MODULE_NAME = 'ArchiveLore-ConfirmationPopup';

// Define semantic mappings for custom popup results using SillyTavern's provided constants
const ARCHIVE_LORE_POPUP_RESULTS = {
  ADVANCED: POPUP_RESULT.CUSTOM1,
  SAVE_PROFILE: POPUP_RESULT.CUSTOM2,
  EDIT: POPUP_RESULT.CUSTOM3,
  RETRY: POPUP_RESULT.CUSTOM4
};

const activeMemoryPreviewPopups = new Set();

export function closeActiveMemoryPreviewPopups() {
  for (const popup of Array.from(activeMemoryPreviewPopups)) {
    try {
      if (typeof popup?.completeCancelled === 'function') {
        popup.completeCancelled();
        continue;
      }
    } catch {}

    try {
      if (popup?.dlg?.open && typeof popup.dlg.close === 'function') {
        popup.dlg.close();
      }
    } catch {}
  }
}

/**
 * Plays the messagePopupSound in a safe manner, not blocking anything else if the playback fails
 */
function safePlayMessageSound() {
  try {
    // Play notification sound when popup appears
    playMessageSound();
  } catch (error) {
    console.error("playMessageSound failed", error);
  }
}

/**
 * Show simplified confirmation popup for memory creation
 */
export async function showConfirmationPopup(sceneData, settings, currentModelSettings, currentApiInfo, chat_metadata, selectedProfileIndex = null, options = {}) {
  const profileIndex = selectedProfileIndex !== null ? selectedProfileIndex : settings.defaultProfile;
  const selectedProfile = settings.profiles[profileIndex];
  const effectivePrompt = await getEffectivePrompt(selectedProfile);
  const templateData = {
    ...sceneData,
    profileName: selectedProfile.name,
    effectivePrompt: effectivePrompt,
    profileModel: (selectedProfile.useDynamicSTSettings || (selectedProfile?.connection?.api === 'current_st')) ?
      translate('Current SillyTavern model', 'ArchiveLore_Label_CurrentSTModel') : (selectedProfile.connection?.model || translate('Current SillyTavern model', 'ArchiveLore_Label_CurrentSTModel')),
    profileTemperature: (selectedProfile.useDynamicSTSettings || (selectedProfile?.connection?.api === 'current_st')) ?
      translate('Current SillyTavern temperature', 'ArchiveLore_Label_CurrentSTTemperature') : (selectedProfile.connection?.temperature !== undefined ?
        selectedProfile.connection.temperature : translate('Current SillyTavern temperature', 'ArchiveLore_Label_CurrentSTTemperature')),
    ...(globalThis.archiveLoreFork ? boundConnectionDisplay(selectedProfile, getContext().ConnectionManagerRequestService) : {}),
    currentModel: currentModelSettings?.model || translate('Unknown', 'archiveLoreUI.common.unknown'),
    currentTemperature: currentModelSettings?.temperature ?? 0.7,
    currentApi: currentApiInfo?.api || translate('Unknown', 'archiveLoreUI.common.unknown'),
    tokenThreshold: settings.moduleSettings.tokenWarningThreshold ?? 30000,
    showWarning: sceneData.estimatedTokens > (settings.moduleSettings.tokenWarningThreshold ?? 30000),
    profiles: settings.profiles.map((profile, index) => ({
      ...profile,
      name: profile.name,
      isDefault: index === settings.defaultProfile,
      isSelected: index === profileIndex
    }))
  };

  const content = DOMPurify.sanitize(simpleConfirmationTemplate(templateData));

  safePlayMessageSound();

  try {
    const popup = new Popup(content, POPUP_TYPE.TEXT, '', {
      okButton: translate('Create Memory', 'ArchiveLore_CreateMemory'),
      cancelButton: translate('Cancel', 'ArchiveLore_Cancel'),
      allowVerticalScrolling: true,
      wide: false,
      customButtons: [
        {
          text: translate('Advanced Options...', 'ArchiveLore_Button_AdvancedOptions'),
          result: ARCHIVE_LORE_POPUP_RESULTS.ADVANCED,
          classes: ['menu_button', 'whitespacenowrap'],
          action: null
        }
      ]
    });
    markStmbPopup(popup);

    activeMemoryPreviewPopups.add(popup);
    const result = await popup.show();
    activeMemoryPreviewPopups.delete(popup);

    if (result === POPUP_RESULT.AFFIRMATIVE) {
      return {
        confirmed: true,
        profileSettings: {
          ...selectedProfile,
          effectivePrompt: effectivePrompt
        },
        advancedOptions: {
          memoryCount: settings.moduleSettings.defaultMemoryCount ?? 0,
          overrideSettings: false
        }
      };
    } else if (result === ARCHIVE_LORE_POPUP_RESULTS.ADVANCED) {
      const advancedResult = await showAdvancedOptionsPopup(
        sceneData,
        settings,
        selectedProfile,
        currentModelSettings,
        currentApiInfo,
        chat_metadata,
        options,
      );
      return advancedResult;
    }

    return { confirmed: false };
  } catch (error) {
    return { confirmed: false };
  }
}


/**
 * Show advanced options popup for memory creation
 */
export async function showAdvancedOptionsPopup(sceneData, settings, selectedProfile, currentModelSettings, currentApiInfo, chat_metadata, options = {}) {
  // Get available memories count
  const availableMemories = Number.isFinite(Number(options.availableMemories))
    ? Math.max(0, Math.trunc(Number(options.availableMemories)))
    : await getAvailableMemoriesCount(settings, chat_metadata);

  const effectivePrompt = await getEffectivePrompt(selectedProfile);
  const profileModel = selectedProfile.connection?.model || translate('Current SillyTavern model', 'ArchiveLore_Label_CurrentSTModel');
  const profileTemperature = selectedProfile.connection?.temperature !== undefined ?
    selectedProfile.connection.temperature : translate('Current SillyTavern temperature', 'ArchiveLore_Label_CurrentSTTemperature');

  const templateData = {
    ...sceneData,
    availableMemories: availableMemories,
    profiles: settings.profiles.map((profile, index) => ({
      ...profile,
      name: profile.name,
      isDefault: index === settings.defaultProfile
    })),
    effectivePrompt: effectivePrompt,
    defaultMemoryCount: settings.moduleSettings.defaultMemoryCount ?? 0,
    profileModel: profileModel,
    profileTemperature: profileTemperature,
    ...(globalThis.archiveLoreFork ? boundConnectionDisplay(selectedProfile, getContext().ConnectionManagerRequestService) : {}),
    currentModel: currentModelSettings?.model || translate('Unknown', 'archiveLoreUI.common.unknown'),
    currentTemperature: currentModelSettings?.temperature ?? 0.7,
    currentApi: currentApiInfo?.api || translate('Unknown', 'archiveLoreUI.common.unknown'),
    suggestedProfileName: tr('ArchiveLore_ModifiedProfileName', '{{name}} - Modified', { name: selectedProfile.name }),
    tokenThreshold: settings.moduleSettings.tokenWarningThreshold ?? 30000,
    showWarning: sceneData.estimatedTokens > (settings.moduleSettings.tokenWarningThreshold ?? 30000)
  };

  const content = DOMPurify.sanitize(advancedOptionsTemplate(templateData));

  // Play notification sound when popup appears
  safePlayMessageSound();

  try {
    const popup = new Popup(content, POPUP_TYPE.TEXT, '', {
      okButton: translate('Create Memory', 'ArchiveLore_Button_CreateMemory'),
      cancelButton: translate('Cancel', 'ArchiveLore_Cancel'),
      wide: true,
      large: true,
      allowVerticalScrolling: true,
      customButtons: [
        {
          text: translate('Save as New Profile', 'ArchiveLore_Button_SaveAsNewProfile'),
          result: ARCHIVE_LORE_POPUP_RESULTS.SAVE_PROFILE,
          classes: ['menu_button', 'whitespacenowrap'],
          action: null
        }
      ]
    });
    markStmbPopup(popup);

    // Set up event listeners BEFORE popup is shown
    setupAdvancedOptionsListeners(popup, sceneData, settings, selectedProfile, chat_metadata, options);

    const result = await popup.show();

    // Handle different results
    if (result === POPUP_RESULT.AFFIRMATIVE) {
      return await handleAdvancedConfirmation(popup, settings);
    } else if (result === ARCHIVE_LORE_POPUP_RESULTS.SAVE_PROFILE) {
      return await handleSaveNewProfile(popup, settings);
    }

    return { confirmed: false };
  } catch (error) {
    return { confirmed: false };
  }
}

/**
 * Handle advanced options confirmation - Enhanced to handle dynamic button behavior
 */
async function handleAdvancedConfirmation(popup, settings) {
  const popupElement = popup.dlg;
  const selectedProfileIndex = Number(popupElement.querySelector('#archive-lore-profile-select-advanced').value);
  const customPrompt = popupElement.querySelector('#archive-lore-effective-prompt-advanced')?.value;
  const memoryCount = Number(popupElement.querySelector('#archive-lore-context-memories-advanced').value);
  const overrideSettings = popupElement.querySelector('#archive-lore-override-settings-advanced')?.checked || false;

  // Check if settings should be saved as new profile (when button text indicates it)
  const createButton = popup.okButton;
  const shouldSaveProfile = createButton?.dataset.shouldSave === 'true';

  if (shouldSaveProfile) {
    const newProfileName = popupElement.querySelector('#archive-lore-new-profile-name-advanced').value.trim();
    if (newProfileName) {
      try {
        await saveNewProfileFromAdvancedSettings(popupElement, settings, newProfileName);
        toastr.success(tr('ArchiveLore_Toast_ProfileSaved', 'Profile "{{name}}" saved successfully', { name: newProfileName }), translate('ArchiveLore', 'archiveLoreUI.confirmationPopup.toast.title'));
      } catch (error) {
        console.error(translate(`${MODULE_NAME}: Failed to save profile:`, 'archiveLoreUI.confirmationPopup.log.saveFailed'), error);
        toastr.error(tr('ArchiveLore_Toast_ProfileSaveFailed', 'Failed to save profile: {{message}}', { message: error.message }), translate('ArchiveLore', 'archiveLoreUI.confirmationPopup.toast.title'));
        // Continues with memory creation even if profile save fails
      }
    } else {
      // No profile name provided, show error and don't proceed
      console.error(translate(`${MODULE_NAME}: Profile creation cancelled - no name provided`, 'archiveLoreUI.confirmationPopup.log.saveCancelledNoName'));
      toastr.error(translate('Please enter a profile name or use "Create Memory" to proceed without saving', 'ArchiveLore_Toast_ProfileNameOrProceed'), translate('ArchiveLore', 'archiveLoreUI.confirmationPopup.toast.title'));
      return { confirmed: false };
    }
  }

  // Build effective profile settings
  const baseProfile = settings.profiles[selectedProfileIndex];
  const profileSettings = {
    ...baseProfile,
    prompt: customPrompt || baseProfile.prompt,
    effectiveConnection: { ...baseProfile.connection } // Start with a copy of base connection
  };

  // Determine effective connection settings
  if (overrideSettings) {
    const currentSettings = getUIModelSettings();
    const currentApiInfo = getCurrentApiInfo();

    delete profileSettings.effectiveConnection.connectionProfileId;
    if (currentApiInfo.api) {
      profileSettings.effectiveConnection.api = currentApiInfo.api; // Override API
    }
    if (currentSettings.model) {
      profileSettings.effectiveConnection.model = currentSettings.model; // Override Model
    }
    if (typeof currentSettings.temperature === 'number') {
      profileSettings.effectiveConnection.temperature = currentSettings.temperature; // Override Temp
    }
  }

  return {
    confirmed: true,
    profileSettings: profileSettings,
    advancedOptions: {
      memoryCount: memoryCount,
      overrideSettings: overrideSettings
    }
  };
}

/**
 * Handle saving new profile from advanced options
 */
async function handleSaveNewProfile(popup, settings) {
  const newProfileName = popup.dlg.querySelector('#archive-lore-new-profile-name-advanced').value.trim();
  if (!newProfileName) {
    console.error(translate(`${MODULE_NAME}: Profile name validation failed - empty name`, 'archiveLoreUI.confirmationPopup.log.validationFailedEmptyName'));
    toastr.error(translate('Please enter a profile name', 'ArchiveLore_Toast_ProfileNameRequired'), translate('ArchiveLore', 'archiveLoreUI.confirmationPopup.toast.title'));
    return { confirmed: false };
  }

  await saveNewProfileFromAdvancedSettings(popup.dlg, settings, newProfileName);
  toastr.success(tr('ArchiveLore_Toast_ProfileSaved', 'Profile "{{name}}" saved successfully', { name: newProfileName }), translate('ArchiveLore', 'archiveLoreUI.confirmationPopup.toast.title'));
  return { confirmed: false }; // Don't create memory, just save profile
}

/**
 * Setup event listeners for advanced options popup - Enhanced with dynamic button text
 */
function setupAdvancedOptionsListeners(popup, sceneData, settings, selectedProfile, chat_metadata, options = {}) {
  const popupElement = popup.dlg;

  // Track original settings for comparison
  const originalSettings = {
    prompt: popupElement.querySelector('#archive-lore-effective-prompt-advanced').value,
    memoryCount: parseInt(popupElement.querySelector('#archive-lore-context-memories-advanced').value),
    overrideSettings: popupElement.querySelector('#archive-lore-override-settings-advanced').checked,
    profileIndex: parseInt(popupElement.querySelector('#archive-lore-profile-select-advanced').value)
  };

  // Function to check if settings have changed and update button text
  const checkForChanges = () => {
    const currentPrompt = popupElement.querySelector('#archive-lore-effective-prompt-advanced').value;
    const currentMemoryCount = parseInt(popupElement.querySelector('#archive-lore-context-memories-advanced').value);
    const currentOverride = popupElement.querySelector('#archive-lore-override-settings-advanced').checked;
    const currentProfileIndex = parseInt(popupElement.querySelector('#archive-lore-profile-select-advanced').value);

    const hasChanges = currentPrompt !== originalSettings.prompt ||
      currentMemoryCount !== originalSettings.memoryCount ||
      currentOverride !== originalSettings.overrideSettings ||
      currentProfileIndex !== originalSettings.profileIndex;

    const saveSection = popupElement.querySelector('#archive-lore-save-profile-section-advanced');

    // Update button text based on whether settings have changed
    const createButton = popup.okButton;
    if (createButton) {
      if (hasChanges) {
        createButton.textContent = translate('Save Profile & Create Memory', 'ArchiveLore_SaveProfileAndCreateMemory');
        createButton.title = translate('Save the modified settings as a new profile and create the memory', 'ArchiveLore_Tooltip_SaveProfileAndCreateMemory');
        createButton.dataset.shouldSave = 'true';
      } else {
        createButton.textContent = translate('Create Memory', 'ArchiveLore_CreateMemory');
        createButton.title = translate('Create memory using the selected profile settings', 'ArchiveLore_Tooltip_CreateMemory');
        createButton.dataset.shouldSave = 'false';
      }
    }

    if (hasChanges) {
      saveSection.style.display = 'block';
    } else {
      saveSection.style.display = 'none';
    }
  };

  // Add change listeners with immediate button text update
  popupElement.querySelector('#archive-lore-effective-prompt-advanced')?.addEventListener('input', checkForChanges);
  popupElement.querySelector('#archive-lore-context-memories-advanced')?.addEventListener('change', checkForChanges);
  popupElement.querySelector('#archive-lore-override-settings-advanced')?.addEventListener('change', checkForChanges);
  popupElement.querySelector('#archive-lore-profile-select-advanced')?.addEventListener('change', async (e) => {
    const newProfileIndex = parseInt(e.target.value);
    const newProfile = settings.profiles[newProfileIndex];

    // Update effective prompt
    const newEffectivePrompt = await getEffectivePrompt(newProfile);
    popupElement.querySelector('#archive-lore-effective-prompt-advanced').value = newEffectivePrompt;

    // Update profile settings display
    const profileModelDisplay = popupElement.querySelector('#archive-lore-profile-model-display');
    const profileTempDisplay = popupElement.querySelector('#archive-lore-profile-temp-display');

    if (profileModelDisplay) {
      const bound = globalThis.archiveLoreFork ? boundConnectionDisplay(newProfile, getContext().ConnectionManagerRequestService) : {};
      profileModelDisplay.textContent = bound.profileModel || newProfile.connection?.model || translate('Current SillyTavern model', 'ArchiveLore_Label_CurrentSTModel');
    }
    if (profileTempDisplay) {
      profileTempDisplay.textContent = newProfile.connection?.temperature !== undefined ?
        newProfile.connection.temperature : translate('Current SillyTavern temperature', 'ArchiveLore_Label_CurrentSTTemperature');
    }

    // Update original settings for comparison
    originalSettings.prompt = newEffectivePrompt;
    originalSettings.profileIndex = newProfileIndex;
    checkForChanges();
  });

  // Enhanced token estimation with context memories
  setupTokenEstimation(popupElement, sceneData, settings, chat_metadata, checkForChanges, options);

  // Initial button text check
  checkForChanges();
}

/**
 * Setup token estimation functionality
 */
function setupTokenEstimation(popupElement, sceneData, settings, chat_metadata, checkForChanges, options = {}) {
  const summaryCountSelect = popupElement.querySelector('#archive-lore-context-memories-advanced');
  const totalTokensDisplay = popupElement.querySelector('#archive-lore-total-tokens-display');
  const tokenWarning = popupElement.querySelector('#archive-lore-token-warning-advanced');
  const tokenThreshold = settings.moduleSettings.tokenWarningThreshold ?? 50000;

  if (summaryCountSelect && totalTokensDisplay) {
    let cachedMemories = {}; // Cache fetched memories

    const updateTokenEstimate = async () => {
      const memoryCount = Number(summaryCountSelect.value);

      if (memoryCount === 0) {
        totalTokensDisplay.textContent = tr('ArchiveLore_Label_TotalTokens', 'Total tokens: {{count}}', { count: sceneData.estimatedTokens });
        if (tokenWarning) {
          tokenWarning.style.display = sceneData.estimatedTokens > tokenThreshold ? 'block' : 'none';
        }
        return;
      }

      // Fetch actual memories for accurate token calculation
      if (!cachedMemories[memoryCount]) {
        totalTokensDisplay.textContent = translate('Total tokens: Calculating...', 'ArchiveLore_Label_TotalTokensCalculating');

        const fetchSummaries = typeof options.fetchPreviousSummaries === 'function'
          ? options.fetchPreviousSummaries
          : count => fetchPreviousSummaries(count, settings, chat_metadata);
        const memoryFetchResult = await fetchSummaries(memoryCount);
        cachedMemories[memoryCount] = memoryFetchResult.summaries;
      }

      const memories = cachedMemories[memoryCount];
      const totalTokens = await calculateTokensWithContext(sceneData, memories);
      totalTokensDisplay.textContent = tr('ArchiveLore_Label_TotalTokens', 'Total tokens: {{count}}', { count: totalTokens });

      // Update warning visibility
      if (tokenWarning) {
        if (totalTokens > tokenThreshold) {
          tokenWarning.style.display = 'block';
          tokenWarning.querySelector('span').textContent =
            tr('ArchiveLore_Warn_LargeSceneTokens', '⚠️ Large scene ({{tokens}} tokens) may take some time to process.', { tokens: totalTokens });
        } else {
          tokenWarning.style.display = 'none';
        }
      }
    };

    // Update on change
    summaryCountSelect.addEventListener('change', () => {
      updateTokenEstimate();
      checkForChanges();
    });

    // Initial update
    updateTokenEstimate();
  }
}

/**
 * Save new profile from advanced settings popup
 */
async function saveNewProfileFromAdvancedSettings(popupElement, settings, profileName) {
  const selectedProfileIndex = parseInt(popupElement.querySelector('#archive-lore-profile-select-advanced')?.value || settings.defaultProfile);
  const baseProfile = settings.profiles[selectedProfileIndex];

  // Step 1: Gather base data from the form and the selected profile.
  const data = {
    name: profileName,
    prompt: popupElement.querySelector('#archive-lore-effective-prompt-advanced')?.value,
    api: baseProfile.connection?.api,
    model: baseProfile.connection?.model,
    temperature: baseProfile.connection?.temperature,
    connectionProfileId: baseProfile.connection?.connectionProfileId,
    preset: baseProfile.preset,
    titleFormat: baseProfile.titleFormat || settings.titleFormat,
  };

  // Step 2: If overriding, update the data with current SillyTavern settings.
  const overrideSettings = popupElement.querySelector('#archive-lore-override-settings-advanced')?.checked || false;
  if (overrideSettings) {
    const currentSettings = getUIModelSettings();
    const currentApiInfo = getCurrentApiInfo();

    data.connectionProfileId = '';
    data.api = currentApiInfo.api;
    data.model = currentSettings.model;
    data.temperature = currentSettings.temperature;
  }

  // Step 3: Call the centralized function to create the final profile object.
  const newProfile = createProfileObject(data);

  // Ensure the final profile name is unique before saving.
  const existingNames = settings.profiles.map(p => p.name);
  newProfile.name = generateSafeProfileName(newProfile.name, existingNames);

  settings.profiles.push(newProfile);
  saveSettingsDebounced();
}

/**
 * Fetch previous summaries using the flag-based identification
 * @param {number} count - Number of summaries to fetch
 * @param {Object} settings - Extension settings (titleFormat no longer needed)
 * @param {Object} chat_metadata - Chat metadata for lorebook access
 * @returns {Promise<Object>} Summaries result; readFailed distinguishes unavailable data from an empty book.
 */
export async function fetchPreviousSummaries(count, settings, chat_metadata, validated = null) {
  if (count <= 0) {
    return { summaries: [], actualCount: 0, requestedCount: 0 };
  }

  try {
    // Intentionally do not use the shared interactive lorebook validator here.
    // This is a passive preview helper, so missing lorebooks should degrade to
    // empty results instead of launching recovery UI. Preserve the failure
    // signal so collection can distinguish it from a normal first collection.
    const lorebookName = await getEffectiveLorebookName();
    if (!lorebookName) {
      return { summaries: [], actualCount: 0, requestedCount: count, readFailed: true };
    }

    // Collection has just validated this book. Reuse the snapshot solely
    // for prompt context. Writes still reload under the book's write lane.
    const lorebookData = validated?.valid && validated.name === lorebookName && validated.data?.entries
      ? validated.data : await loadWorldInfo(lorebookName);
    if (!lorebookData) {
      return { summaries: [], actualCount: 0, requestedCount: count, readFailed: true };
    }

    // Use flag-based identification - no titleFormat needed
    const memoryEntries = identifyMemoryEntries(lorebookData);

    const simple = simpleMode(settings).enabled;
    if (simple) memoryEntries.sort((a,b)=>(a.entry?.ARCHIVE_LORE_end ?? -1)-(b.entry?.ARCHIVE_LORE_end ?? -1));

    // Return the last N summaries (most recent ones)
    const recentSummaries = memoryEntries.slice(-count);
    const actualCount = recentSummaries.length;

    return {
      summaries: recentSummaries.map(entry => ({
        number: entry.number,
        title: entry.title,
        content: simple ? simpleDateReferenceContent(entry.entry || entry) : entry.content,
        keywords: entry.keywords
      })),
      actualCount: actualCount,
      requestedCount: count
    };

  } catch (error) {
    return { summaries: [], actualCount: 0, requestedCount: count, readFailed: true };
  }
}

/**
 * Calculate actual token count including real context memories
 */
export async function calculateTokensWithContext(sceneData, memories) {
  let baseTokens = sceneData.estimatedTokens;

  if (memories && memories.length > 0) {
    // Calculate actual tokens from memory content
    let contextTokens = 200; // Headers and formatting overhead

    for (const memory of memories) {
      const memoryContent = memory.content || '';
      const memoryTokens = Math.ceil(memoryContent.length / 4); // Rough estimation
      contextTokens += memoryTokens;
    }

    return baseTokens + contextTokens;
  }

  return baseTokens;
}

/**
 * Get available memories count from lorebook using flag-based identification
 * @param {Object} settings - Extension settings (titleFormat no longer needed)
 * @param {Object} chat_metadata - Chat metadata for lorebook access
 * @returns {Promise<number>} Number of available memories
 */
async function getAvailableMemoriesCount(settings, chat_metadata) {
  try {
    // Intentionally do not use the shared interactive lorebook validator here.
    // This is a passive count helper, so missing lorebooks should read as 0
    // instead of interrupting the user with recovery prompts.
    const lorebookName = await getEffectiveLorebookName();
    if (!lorebookName) {
      return 0;
    }

    const lorebookData = await loadWorldInfo(lorebookName);
    if (!lorebookData) {
      return 0;
    }

    // Use flag-based identification - no titleFormat needed
    const memoryEntries = identifyMemoryEntries(lorebookData);

    return memoryEntries.length;
  } catch (error) {
    return 0;
  }
}

/**
 * Confirm saving new profile
 * @param {string} profileName - Name of the profile to save
 * @returns {Promise<boolean>} Whether the user confirmed
 */
export async function confirmSaveNewProfile(profileName) {
  try {
    const result = await new Popup(
      tr('ArchiveLore_Prompt_SaveAsNewProfileConfirm', 'Save current settings as new profile "{{name}}"?', { name: profileName }),
      POPUP_TYPE.CONFIRM,
      ''
    ).show();
    return result === POPUP_RESULT.AFFIRMATIVE;
  } catch (error) {
    return false;
  }
}

/**
 * Show memory preview popup that allows user to review and edit memory before saving
 * @param {Object} memoryResult - The generated memory result containing content, title, and keywords
 * @param {Object} sceneData - Scene information for context
 * @param {Object} profileSettings - Profile settings used for generation
 * @returns {Promise<Object>} Result object with action and optional edited memory data
 */
async function showDateMemoryPreviewPopup(memoryResult) {
  const box=document.createElement('div'), heading=document.createElement('h3');
  heading.textContent=`날짜별 기억 ${memoryResult.dateMemories.length}개 · 한 번에 저장`;
  box.append(heading);
  const fields=memoryResult.dateMemories.map(memory=>{
    const section=document.createElement('section'),title=document.createElement('h4');
    title.textContent=`${memory.extractedTitle} · #${memory.metadata.sceneRange}`;
    const content=document.createElement('textarea'),keywords=document.createElement('input');
    content.className='text_pole';content.rows=10;content.value=memory.content;content.setAttribute('aria-label',`${memory.extractedTitle} 본문`);
    keywords.className='text_pole';keywords.value=(memory.suggestedKeys || []).join(', ');keywords.setAttribute('aria-label',`${memory.extractedTitle} 키워드`);
    section.append(title,content,keywords);box.append(section);
    return {memory,content,keywords};
  });
  const popup=new Popup(box,POPUP_TYPE.TEXT,'',{
    okButton:'모두 저장',cancelButton:'취소',wide:true,allowVerticalScrolling:true,
    customButtons:[{text:'전체 다시 생성',result:ARCHIVE_LORE_POPUP_RESULTS.RETRY,classes:['menu_button'],action:null}],
    onClosing:()=>{
      if (popup.result === POPUP_RESULT.AFFIRMATIVE && fields.some(f=>!f.content.value.trim())) {
        toastr.error('날짜별 본문을 모두 채워 주세요.'); return false;
      }
      return true;
    },
  });
  markStmbPopup(popup);activeMemoryPreviewPopups.add(popup);safePlayMessageSound();
  try {
    const result=await popup.show();
    if (result === ARCHIVE_LORE_POPUP_RESULTS.RETRY) return {action:'retry'};
    if (result !== POPUP_RESULT.AFFIRMATIVE) return {action:'cancel'};
    const edited=fields.map(({memory,content,keywords})=>({...memory,content:content.value.trim(),
      suggestedKeys:keywords.value.split(',').map(s=>s.trim()).filter(Boolean)}));
    if (edited.some(m=>!m.content)) throw Error('날짜별 본문을 모두 채워 주세요.');
    return {action:'edit',memoryData:combineDateMemories(memoryResult,edited)};
  } finally {activeMemoryPreviewPopups.delete(popup);}
}

export async function showMemoryPreviewPopup(memoryResult, sceneData, profileSettings, options = {}) {
  if (memoryResult?.dateMemories) return showDateMemoryPreviewPopup(memoryResult);
  let popup = null;
  try {
    // Input validation
    if (!memoryResult || typeof memoryResult !== 'object') {
      console.error(translate(`${MODULE_NAME}: Invalid memoryResult passed to showMemoryPreviewPopup`, 'archiveLoreUI.confirmationPopup.log.invalidMemoryResult'));
      return { action: 'cancel' };
    }

    if (!sceneData || typeof sceneData !== 'object') {
      console.error(translate(`${MODULE_NAME}: Invalid sceneData passed to showMemoryPreviewPopup`, 'archiveLoreUI.confirmationPopup.log.invalidSceneData'));
      return { action: 'cancel' };
    }

    if (!profileSettings || typeof profileSettings !== 'object') {
      console.error(translate(`${MODULE_NAME}: Invalid profileSettings passed to showMemoryPreviewPopup`, 'archiveLoreUI.confirmationPopup.log.invalidProfileSettings'));
      return { action: 'cancel' };
    }

    // Validate required sceneData properties
    if (typeof sceneData.sceneStart !== 'number' ||
      typeof sceneData.sceneEnd !== 'number' ||
      typeof sceneData.messageCount !== 'number') {
      console.error(translate(`${MODULE_NAME}: sceneData missing required numeric properties`, 'archiveLoreUI.confirmationPopup.log.sceneDataMissingProps'));
      return { action: 'cancel' };
    }

    // Helper function to safely convert keywords to string
    const keywordsToString = (keywords) => {
      if (Array.isArray(keywords)) {
        return keywords.filter(k => k && typeof k === 'string').join(', ');
      } else if (typeof keywords === 'string') {
        return keywords.trim();
      } else {
        return '';
      }
    };

    // Prepare template data
    const templateData = {
      title: memoryResult.extractedTitle || translate('Memory', 'archiveLoreUI.addlore.defaults.title'),
      content: memoryResult.content || '',
      keywordsText: keywordsToString(memoryResult.suggestedKeys),
      sceneStart: sceneData.sceneStart,
      sceneEnd: sceneData.sceneEnd,
      messageCount: sceneData.messageCount,
      titleReadonly: !!options.lockTitle,
      profileName: (profileSettings?.isBuiltinCurrentST)
        ? translate('Current SillyTavern Settings', 'ArchiveLore_Profile_CurrentST')
        : (profileSettings.name || translate('Unknown Profile', 'ArchiveLore_UnknownProfile'))
    };

    const content = DOMPurify.sanitize(memoryPreviewTemplate(templateData));

    // Play notification sound when popup appears
    safePlayMessageSound();

    popup = new Popup(content, POPUP_TYPE.TEXT, '', {
      okButton: translate('Edit & Save', 'ArchiveLore_EditAndSave'),
      cancelButton: translate('Cancel', 'ArchiveLore_Cancel'),
      allowVerticalScrolling: true,
      wide: true,
      customButtons: [
        {
          text: translate('Retry Generation', 'ArchiveLore_RetryGeneration'),
          result: ARCHIVE_LORE_POPUP_RESULTS.RETRY,
          classes: ['menu_button', 'whitespacenowrap'],
          action: null
        }
      ]
    });
    markStmbPopup(popup);

    activeMemoryPreviewPopups.add(popup);
    const result = await popup.show();

    switch (result) {
      case POPUP_RESULT.AFFIRMATIVE:
      case ARCHIVE_LORE_POPUP_RESULTS.EDIT:
        // User wants to edit and save
        const popupElement = popup.dlg;

        // Check if popup element is still available
        if (!popupElement) {
          console.error(translate(`${MODULE_NAME}: Popup element not available for reading edited values`, 'archiveLoreUI.confirmationPopup.log.popupNotAvailable'));
          toastr.error(translate('Unable to read edited values', 'ArchiveLore_Toast_UnableToReadEditedValues'), translate('ArchiveLore', 'archiveLoreUI.confirmationPopup.toast.title'));
          return { action: 'cancel' };
        }

        // Safely extract values with null checks
        const titleElement = popupElement.querySelector('#archive-lore-preview-title');
        const contentElement = popupElement.querySelector('#archive-lore-preview-content');
        const keywordsElement = popupElement.querySelector('#archive-lore-preview-keywords');

        if (!titleElement || !contentElement || !keywordsElement) {
          console.error(translate(`${MODULE_NAME}: Required input elements not found in popup`, 'archiveLoreUI.confirmationPopup.log.inputsNotFound'));
          toastr.error(translate('Unable to find input fields', 'ArchiveLore_Toast_UnableToFindInputFields'), translate('ArchiveLore', 'archiveLoreUI.confirmationPopup.toast.title'));
          return { action: 'cancel' };
        }

        let editedTitle = titleElement.value?.trim() || '';
        const editedContent = contentElement.value?.trim() || '';
        const editedKeywordsText = keywordsElement.value?.trim() || '';

        // If title is locked for side prompts, ignore any user edits and keep the original
        if (options?.lockTitle) {
          editedTitle = memoryResult.extractedTitle || editedTitle;
        }

        // Validate required fields
        if (!editedTitle || editedTitle.length === 0) {
          console.error(translate(`${MODULE_NAME}: Memory title validation failed - empty title`, 'archiveLoreUI.confirmationPopup.log.titleValidationFailed'));
          toastr.error(translate('Memory title cannot be empty', 'ArchiveLore_Toast_TitleCannotBeEmpty'), translate('ArchiveLore', 'archiveLoreUI.confirmationPopup.toast.title'));
          return { action: 'cancel' };
        }

        if (!editedContent || editedContent.length === 0) {
          console.error(translate(`${MODULE_NAME}: Memory content validation failed - empty content`, 'archiveLoreUI.confirmationPopup.log.contentValidationFailed'));
          toastr.error(translate('Memory content cannot be empty', 'ArchiveLore_Toast_ContentCannotBeEmpty'), translate('ArchiveLore', 'archiveLoreUI.confirmationPopup.toast.title'));
          return { action: 'cancel' };
        }

        // Parse keywords back to array with robust handling
        const parseKeywordsToArray = (keywordText) => {
          if (!keywordText || typeof keywordText !== 'string') {
            return [];
          }
          return keywordText
            .split(',')
            .map(k => k.trim())
            .filter(k => k.length > 0 && typeof k === 'string');
        };

        const editedKeywords = parseKeywordsToArray(editedKeywordsText);

        // Preserve all original memoryResult fields and only override the user-edited ones
        const editedMemoryResult = {
          ...memoryResult,  // This preserves metadata, titleFormat, lorebookSettings, etc.
          extractedTitle: editedTitle,
          content: editedContent,
          suggestedKeys: editedKeywords
        };

        return {
          action: 'edit',
          memoryData: editedMemoryResult
        };
      case ARCHIVE_LORE_POPUP_RESULTS.RETRY:
        return {
          action: 'retry'
        };
      default:
        return {
          action: 'cancel'
        };
    }

  } catch (error) {
    console.error(translate(`${MODULE_NAME}: Error showing memory preview popup:`, 'archiveLoreUI.confirmationPopup.log.previewError'), error);
    return {
      action: 'cancel'
    };
  } finally {
    if (popup) {
      activeMemoryPreviewPopups.delete(popup);
    }
  }
}

function previewKeywordsToString(keywords) {
  if (Array.isArray(keywords)) {
    return keywords.filter(k => k && typeof k === 'string').join(', ');
  }
  if (typeof keywords === 'string') {
    return keywords.trim();
  }
  return '';
}

function parsePreviewKeywords(keywordText) {
  if (!keywordText || typeof keywordText !== 'string') {
    return [];
  }
  return keywordText
    .split(',')
    .map(k => k.trim())
    .filter(k => k.length > 0 && typeof k === 'string');
}

function escapeReviewValue(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Mandatory before/after review for replacing an existing lorebook entry.
 */
export async function showRegenerationReviewPopup({
  originalEntry,
  generatedTitle,
  generatedContent,
  generatedKeywords,
  formatTitle,
  linkedLorebooks = [],
  contentOnly = false,
} = {}) {
  let popup = null;
  try {
    const originalKeywords = previewKeywordsToString(originalEntry?.key);
    const afterKeywords = previewKeywordsToString(generatedKeywords);
    const initialFinalTitle = typeof formatTitle === 'function'
      ? formatTitle(generatedTitle)
      : generatedTitle;
    const linkedNames = Array.from(new Set(
      (Array.isArray(linkedLorebooks) ? linkedLorebooks : [])
        .map(name => String(name || '').trim())
        .filter(Boolean),
    ));
    const linkedWarning = linkedNames.length > 0
      ? `
        <div class="archive-lore-regeneration-linked-warning">
          <strong>${escapeReviewValue(translate('Linked copies will not be updated', 'ArchiveLore_Regeneration_LinkedWarningTitle'))}</strong>
          <div>${escapeReviewValue(translate('Approval replaces only the clicked entry. The following linked lorebooks are unchanged:', 'ArchiveLore_Regeneration_LinkedWarningBody'))}</div>
          <div>${escapeReviewValue(linkedNames.join(', '))}</div>
        </div>`
      : '';
    const afterIdentityFields = contentOnly
      ? ''
      : `
            <label for="archive-lore-regeneration-title">${escapeReviewValue(translate('Semantic title', 'ArchiveLore_Regeneration_SemanticTitle'))}</label>
            <input id="archive-lore-regeneration-title" class="text_pole" value="${escapeReviewValue(generatedTitle)}">
            <label for="archive-lore-regeneration-final-title">${escapeReviewValue(translate('Final formatted title', 'ArchiveLore_Regeneration_FinalTitle'))}</label>
            <input id="archive-lore-regeneration-final-title" class="text_pole" value="${escapeReviewValue(initialFinalTitle)}" readonly>`;
    const afterKeywordField = contentOnly
      ? ''
      : `
            <label for="archive-lore-regeneration-keywords">${escapeReviewValue(translate('Keywords', 'ArchiveLore_Regeneration_Keywords'))}</label>
            <input id="archive-lore-regeneration-keywords" class="text_pole" value="${escapeReviewValue(afterKeywords)}">`;
    const content = DOMPurify.sanitize(`
      <div class="archive-lore-regeneration-review">
        <p>${escapeReviewValue(translate('Review the original and regenerated entry. Approval is required before anything is overwritten.', 'ArchiveLore_Regeneration_ReviewDescription'))}</p>
        ${linkedWarning}
        <div class="archive-lore-regeneration-columns">
          <section class="archive-lore-regeneration-column">
            <h3>${escapeReviewValue(translate('Before', 'ArchiveLore_Regeneration_Before'))}</h3>
            <label>${escapeReviewValue(translate('Title', 'ArchiveLore_Regeneration_Title'))}</label>
            <input class="text_pole" value="${escapeReviewValue(originalEntry?.comment)}" readonly>
            <label>${escapeReviewValue(translate('Content', 'ArchiveLore_Regeneration_Content'))}</label>
            <textarea class="text_pole archive-lore-regeneration-content" readonly>${escapeReviewValue(originalEntry?.content)}</textarea>
            <label>${escapeReviewValue(translate('Keywords', 'ArchiveLore_Regeneration_Keywords'))}</label>
            <input class="text_pole" value="${escapeReviewValue(originalKeywords)}" readonly>
          </section>
          <section class="archive-lore-regeneration-column">
            <h3>${escapeReviewValue(translate('After', 'ArchiveLore_Regeneration_After'))}</h3>
            ${afterIdentityFields}
            <label for="archive-lore-regeneration-content">${escapeReviewValue(translate('Content', 'ArchiveLore_Regeneration_Content'))}</label>
            <textarea id="archive-lore-regeneration-content" class="text_pole archive-lore-regeneration-content">${escapeReviewValue(generatedContent)}</textarea>
            ${afterKeywordField}
          </section>
        </div>
      </div>
    `);

    safePlayMessageSound();
    popup = new Popup(content, POPUP_TYPE.TEXT, '', {
      okButton: translate('Approve replacement', 'ArchiveLore_Regeneration_Approve'),
      cancelButton: translate('Cancel', 'ArchiveLore_Cancel'),
      allowVerticalScrolling: true,
      wide: true,
      large: true,
    });
    markStmbPopup(popup);

    const titleInput = popup.dlg?.querySelector('#archive-lore-regeneration-title');
    const finalTitleInput = popup.dlg?.querySelector('#archive-lore-regeneration-final-title');
    const contentInput = popup.dlg?.querySelector('#archive-lore-regeneration-content');
    const validateReview = () => {
      const hasTitle = contentOnly || Boolean(titleInput?.value?.trim());
      const hasContent = Boolean(contentInput?.value?.trim());
      const isValid = hasTitle && hasContent;

      if (popup.okButton) {
        popup.okButton.classList.toggle('disabled', !isValid);
        popup.okButton.setAttribute('aria-disabled', String(!isValid));
      }

      return { hasTitle, hasContent, isValid };
    };

    titleInput?.addEventListener('input', () => {
      if (finalTitleInput) {
        finalTitleInput.value = typeof formatTitle === 'function'
          ? formatTitle(titleInput.value)
          : titleInput.value;
      }
      validateReview();
    });
    contentInput?.addEventListener('input', validateReview);
    popup.onClosing = closingPopup => {
      if (closingPopup.result !== POPUP_RESULT.AFFIRMATIVE) {
        return true;
      }

      const validation = validateReview();
      if (validation.isValid) {
        return true;
      }

      if (!validation.hasTitle) {
        toastr.error(translate('Memory title cannot be empty', 'ArchiveLore_Toast_TitleCannotBeEmpty'), 'ArchiveLore');
        titleInput?.focus();
      } else {
        toastr.error(translate('Memory content cannot be empty', 'ArchiveLore_Toast_ContentCannotBeEmpty'), 'ArchiveLore');
        contentInput?.focus();
      }

      return false;
    };
    validateReview();

    activeMemoryPreviewPopups.add(popup);
    const result = await popup.show();
    if (result !== POPUP_RESULT.AFFIRMATIVE || !popup.dlg) {
      return { action: 'cancel' };
    }

    const semanticTitle = contentOnly
      ? String(originalEntry?.comment || '').trim()
      : popup.dlg.querySelector('#archive-lore-regeneration-title')?.value?.trim() || '';
    const editedContent = popup.dlg.querySelector('#archive-lore-regeneration-content')?.value?.trim() || '';
    const keywordsText = contentOnly
      ? originalKeywords
      : popup.dlg.querySelector('#archive-lore-regeneration-keywords')?.value?.trim() || '';
    if (!semanticTitle) {
      toastr.error(translate('Memory title cannot be empty', 'ArchiveLore_Toast_TitleCannotBeEmpty'), 'ArchiveLore');
      return { action: 'cancel' };
    }
    if (!editedContent) {
      toastr.error(translate('Memory content cannot be empty', 'ArchiveLore_Toast_ContentCannotBeEmpty'), 'ArchiveLore');
      return { action: 'cancel' };
    }

    return {
      action: 'replace',
      semanticTitle,
      formattedTitle: typeof formatTitle === 'function'
        ? formatTitle(semanticTitle)
        : semanticTitle,
      content: editedContent,
      keywords: parsePreviewKeywords(keywordsText),
    };
  } catch (error) {
    console.error(`${MODULE_NAME}: Error showing regeneration review popup:`, error);
    return { action: 'cancel' };
  } finally {
    if (popup) activeMemoryPreviewPopups.delete(popup);
  }
}

function truncatePreviewText(text, maxLength = 180) {
  const value = String(text || '').replace(/\s+/g, ' ').trim();
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength - 3)}...`;
}

/**
 * Show consolidation preview popup for one generated summary batch.
 * Users can edit title/content/keywords, but source memberIds are read-only.
 */
export async function showConsolidationPreviewPopup({
  summaryCandidates,
  selectedEntries,
  targetLabel = 'Summary',
  sourceLabel = 'Memory',
  ambiguousAssignments = false,
  lockedCount = 0,
  pendingCount = 0,
} = {}) {
  let popup = null;
  try {
    const candidates = Array.isArray(summaryCandidates) ? summaryCandidates : [];
    const sources = Array.isArray(selectedEntries) ? selectedEntries : [];
    if (candidates.length === 0) {
      return { action: 'cancel' };
    }

    const sourceMap = new Map(
      sources
        .filter(entry => entry && entry.uid !== undefined && entry.uid !== null)
        .map(entry => [String(entry.uid), entry]),
    );
    const allowIndividualActions = !ambiguousAssignments;
    const templateData = {
      ambiguousAssignments,
      allowIndividualActions,
      lockedCount,
      pendingCount,
      summaries: candidates.map((candidate, index) => {
        const memberIds = Array.isArray(candidate?.memberIds)
          ? candidate.memberIds.map(id => String(id))
          : [];
        return {
          index,
          displayNumber: index + 1,
          tierLabel: targetLabel,
          title: String(candidate?.title || '').trim(),
          summary: String(candidate?.summary || '').trim(),
          keywordsText: previewKeywordsToString(candidate?.keywords),
          sources: memberIds.map(id => {
            const entry = sourceMap.get(String(id));
            return {
              id,
              title: String(entry?.comment || entry?.title || `${sourceLabel} ${id}`).trim(),
              excerpt: truncatePreviewText(entry?.content || ''),
            };
          }),
        };
      }),
    };

    const content = DOMPurify.sanitize(consolidationPreviewTemplate(templateData));
    safePlayMessageSound();

    popup = new Popup(content, POPUP_TYPE.TEXT, '', {
      okButton: ambiguousAssignments
        ? translate('Save Entire Batch', 'ArchiveLore_ConsolidationPreview_SaveEntireBatch')
        : translate('Finish Review and Save', 'ArchiveLore_ConsolidationPreview_ApplySelections'),
      cancelButton: translate('Cancel', 'ArchiveLore_Cancel'),
      allowVerticalScrolling: true,
      wide: true,
      large: true,
      customButtons: [
        {
          text: translate('Regenerate Batch', 'ArchiveLore_ConsolidationPreview_RegenerateBatch'),
          result: ARCHIVE_LORE_POPUP_RESULTS.RETRY,
          classes: ['menu_button', 'whitespacenowrap'],
          action: null,
        },
      ],
    });
    markStmbPopup(popup);
    popup.dlg?.classList.add("al-compression-popup");

    activeMemoryPreviewPopups.add(popup);
    const result = await popup.show();

    if (result === ARCHIVE_LORE_POPUP_RESULTS.RETRY) {
      return { action: 'retryAll' };
    }
    if (result !== POPUP_RESULT.AFFIRMATIVE) {
      return { action: 'cancel' };
    }

    const popupElement = popup.dlg;
    if (!popupElement) {
      toastr.error(
        translate('Unable to read edited values', 'ArchiveLore_Toast_UnableToReadEditedValues'),
        translate('ArchiveLore', 'archiveLoreUI.confirmationPopup.toast.title'),
      );
      return { action: 'cancel' };
    }

    const acceptedCandidates = [];
    const rejectedCandidates = [];
    for (const card of Array.from(popupElement.querySelectorAll('.archive-lore-consolidation-preview-card'))) {
      const index = Number(card.dataset.summaryIndex);
      const original = candidates[index];
      if (!original) continue;

      const title = card.querySelector('.archive-lore-consolidation-preview-title')?.value?.trim() || '';
      const summary = card.querySelector('.archive-lore-consolidation-preview-content')?.value?.trim() || '';
      const keywordsText = card.querySelector('.archive-lore-consolidation-preview-keywords')?.value?.trim() || '';
      if (!title) {
        toastr.error(
          translate('Summary title cannot be empty', 'ArchiveLore_ConsolidationPreview_TitleRequired'),
          'ArchiveLore',
        );
        return { action: 'cancel' };
      }
      if (!summary) {
        toastr.error(
          translate('Summary content cannot be empty', 'ArchiveLore_ConsolidationPreview_ContentRequired'),
          'ArchiveLore',
        );
        return { action: 'cancel' };
      }

      const editedCandidate = {
        ...original,
        title,
        summary,
        keywords: parsePreviewKeywords(keywordsText),
        memberIds: Array.isArray(original.memberIds)
          ? original.memberIds.map(id => String(id))
          : [],
      };
      const action = ambiguousAssignments
        ? 'accept'
        : card.querySelector(`input[name="archive-lore-consolidation-action-${index}"]:checked`)?.value || 'accept';
      if (action === 'reject') {
        rejectedCandidates.push(editedCandidate);
      } else {
        acceptedCandidates.push(editedCandidate);
      }
    }

    return {
      action: 'apply',
      acceptedCandidates,
      rejectedCandidates,
    };
  } catch (error) {
    console.error(`${MODULE_NAME}: Error showing consolidation preview popup:`, error);
    return { action: 'cancel' };
  } finally {
    if (popup) {
      activeMemoryPreviewPopups.delete(popup);
    }
  }
}
