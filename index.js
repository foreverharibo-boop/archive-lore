import {matchesSelection,captureFollowupSource,stageFollowups,pendingFor,sideRecovery} from './lore-followup-recovery.js';
import { noteCollectionError, runCollectionFollowups } from './lore-collection-followups.js';
import { simpleMode, simpleSettings, SIMPLE_CONSOLIDATION_ENTRY_SETTINGS } from './lore-simple-mode.js';
import { createSimpleHome, createSimpleToggle } from './lore-simple-ui.js';
import { createStatePanel } from './lore-state-ui.js';
import { STATE_KEY, STATE_TYPES, pruneState, readState, rebindStateBooks } from './lore-state-index.js';
import { ARCHIVE_CONSOLIDATION_PRESET_KEY, getDefaultArcPrompt } from './templatesArcPrompts.js';
import { assertSoloChat, isGroupChatContext } from './lore-solo-chat.js';
import { retireStockProfilePrompts } from './lore-retired-prompts.js';
import { archiveToast as toastr } from './lore-scoped-toast.js';
import { planDateCollection, validateDateRanges, dateCollectionSource, runDateCollection } from './lore-date-collection.js';
import { clipCollectionDates, fitCollectionChunk, runCollectionChunks, isSplitCollectionChunk } from './lore-collection-chunks.js';
import { SIMPLE_DATE_MEMORY, appendSimpleDateMemory, finishSimpleDateBatch, simpleDateMessageIndices } from './lore-simple-date-memory.js';
import { mountCollectionPreferences } from './lore-collection-options.js';
import { ARCHIVE_LORE_TITLE_FORMAT } from './lore-native-title.js';
import { mountInjectionPreference } from './lore-injection-view.js';
import { applyAutoHideRanges } from './lore-auto-hide.js';
import { nativePreferences, applyNativeTheme, resolveBookPreference, createNativePreferences, BOOK_MODES } from './lore-native-preferences.js';
import { resolveSearchBooks } from './lore-book-sources.js';
import { scenePreview, mountLazyDetails } from './lore-native-lazy.js';
import { getArchiveLoreBookRoute } from './utils.js';
import { captureSettingsForm, acknowledgeSettingsControl, changedSettingsForm } from './lore-native-settings.js';
import { titleFormatLabel, migrateArchiveLoreTitleFormat } from './lore-native-title.js';
import { createHomeContext } from './lore-native-home.js';
import { recordCollectionResult, dismissCollectionResult, markDeferredCollectionHideDone, collectionResult, createCollectionStatusPanel } from './lore-collection-status.js';
import { advanceCollectionCheckpoint, nextCollectionRange } from './lore-native-progress.js';
import {COLLECTION_UNDO_PENDING,planCollectionUndo,saveCollectionUndo} from './lore-collection-undo.js';
import {collectionResetInventory,planCollectionReset,createCollectionResetForm} from './lore-collection-reset.js';
import {matchesRange as matchesUndoSource,sourceRange as collectionRecoverySource} from './lore-core.js';
import { createConnectionPicker } from './lore-native-connection.js';
import { organizeMemoryBooks, restoreFeatureButtons } from './lore-fork-layout.js';

// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

import { eventSource, event_types, chat, chat_metadata, getCurrentChatId, saveMetadata, saveSettingsDebounced, characters, this_chid, streamingProcessor } from "../../../../script.js";
import { Popup, POPUP_TYPE, POPUP_RESULT } from './lore-popup.js';
import {
  getContext,
  extension_settings,
} from "../../../extensions.js";
import { SlashCommandParser } from "../../../slash-commands/SlashCommandParser.js";
import { SlashCommand } from "../../../slash-commands/SlashCommand.js";
import { SlashCommandEnumValue } from "../../../slash-commands/SlashCommandEnumValue.js";
import {
  ARGUMENT_TYPE,
  SlashCommandArgument,
  SlashCommandNamedArgument,
} from "../../../slash-commands/SlashCommandArgument.js";
import { executeSlashCommands } from "../../../slash-commands.js";
import {METADATA_KEY, world_names, updateWorldInfoList, reloadEditor} from '../../../world-info.js';
import {loadWorldInfo, saveWorldInfo} from './lore-world-info.js';
import { Handlebars, DOMPurify } from "../../../../lib.js";
import { escapeHtml } from "../../../utils.js";
import {
  compileScene,
  createSceneRequest,
  validateCompiledScene,
  getSceneStats,
} from "./chatcompile.js";
import { createMemory, prepareMemoryPrompt, parseAIJsonResponse } from "./stmemory.js";
import {
  addMemoryToLorebook,
  saveSidePromptLorebookChecked,
  DEFAULT_LOREBOOK_ENTRY_SETTINGS,
  getDefaultTitleFormats,
  getAutoHideRanges,
  applySavedMemoryAutoHide,
  identifyMemoryEntries,
  getRangeFromMemoryEntry,
  generateEntryTitleAtNumber,
  normalizeLorebookEntrySettings,
} from "./addlore.js";

import { createBranchLorebookController } from "./branchLorebooks.js";
import { initializePendingProgress, progressChatLoaded, captureProgressSource, buildProgressOrigin, guardPendingProgress, hasPendingProgress, hasAnyPendingProgress, invalidatePendingProgress, discardPendingCollectionProgress, showPendingProgress, pendingProgressLabel } from "./stmbProgress.js";

import { editProfile, newProfile, validateAndFixProfiles } from "./profileManager.js";
import {
  getSceneMarkers,
  setSceneRange,
  clearScene,
  validateSceneMarkers,
  handleMessageDeletion,
  getSceneData,
  updateSceneStateCache,
  saveMetadataForCurrentContext,
  getHighestMemoryProcessed
} from "./sceneManager.js";
import { generalSettingsTemplate, settingsTemplate } from "./templates.js";
import { fetchPreviousSummaries, showMemoryPreviewPopup, showConsolidationPreviewPopup, showRegenerationReviewPopup, closeActiveMemoryPreviewPopups } from "./confirmationPopup.js";
import { getDefaultPrompt, deepClone, getUIModelSettings, getCurrentApiInfo, SELECTORS, getCurrentMemoryBooksContext, getEffectiveLorebookName, showLorebookSelectionPopup, readIntInput, clampInt, createStmbInFlightTask, stmbStopAllInFlight, getStmbInFlightCount, getStmbStopEpoch, isStmbStopError, markStmbPopup, throwIfStmbStopped, withGoBackButton } from "./utils.js";
import * as SummaryPromptManager from "./summaryPromptManager.js";
import { CONSOLIDATION_REGENERATION_PRESET_KEY, MEMORY_TIER_CACHE_REFRESH_EVENT, MEMORY_GENERATION, SCENE_MANAGEMENT, UI_SETTINGS } from "./constants.js";
import { buildConsolidationWorkItemOptions } from "./consolidationWorkItemPolicy.js";

import {
  generateSidePromptFromSnapshot,
  isSidePromptEntryTitle,
  prepareSidePromptRegenerationRun,
  runAfterMemory, planCollectionSides, createSimpleFollowupRequest,
  runSidePrompt,
  runSidePromptSet,
} from "./sidePrompts.js";
import { showStmbEntryReviewPopup } from "./clipManager.js";
import {
  DEFAULT_COMPACTION_PROMPT_TEMPLATE,
} from "./clipPromptDefaults.js";
import { showSidePromptsPopup } from "./sidePromptsPopup.js";
import { collectSetRuntimeMacros, listSets, listTemplates, getSideSearchExclusions } from "./sidePromptsManager.js";
import {
  normalizeDefaultSidePromptSetKeys,
  normalizeSidePromptSetKey,
} from "./sidePromptSetDefaults.js";

import {
  runSummaryAnalysisSequential,
  formatSummaryTitle,
  parseSummaryJsonResponse,
} from "./arcanalysis.js";
import {
  commitSummaryEntriesRecoverable as commitSummaryEntries,
  dismissConsolidationCheckpoint,
  getConsolidationCheckpoint,
  getUnfinishedConsolidationCheckpoints,
  markConsolidationPostEffectsDone,
  resumeConsolidationCheckpointById,
} from "./consolidationRecovery.js";
import * as ArcPrompts from "./arcAnalysisPromptManager.js";
import {
  getDefaultSummaryTitleFormat,
  migrateLorebookSummarySchema,
} from "./summaryTiers.js";
import { compressionIdResolver, mergeCompressionSummaries, isEligibleManualCompressionEntry, getCompressionTitle, formatCompressionResult, selectNonOverlappingCompressionEntries } from "./manualCompressionPolicy.js";
import {
  applyRegenerationReplacement,
  buildRegenerationIndexes,
  fingerprintRegenerationEntry,
  fingerprintRegenerationValue,
  buildConsolidationRegenerationOptions,
  focusRegenerationSetting,
  getEntryByUid,
  getRegenerationEligibility,
  hasLinkedManualGroupMetadata,
  isCanonicalLinkedGroupMemory,
  isLinkedManualGroupEntry,
  isRegenerationSourceChatCurrent,
  preflightRegenerationVisibility,
  SIDE_PROMPT_REGENERATION_METADATA_KEY,
  selectPreviousMemoryContext,
} from "./memoryRegeneration.js";
import {
  refreshMemoryTierMacroCache,
  registerMemoryTierMacros,
  updateMemoryTierMacroCache,
} from "./memoryTierMacros.js";
import { summaryPromptsTableTemplate } from "./templatesSummaryPrompts.js";
import { getPopupSort, mountTableSort, mountListSort, createViewSort } from "./viewSort.js";
import {
  t as __st_t_tag,
  translate,
  applyLocale,
  addLocaleData,
  getCurrentLocale,
} from "../../../i18n.js";
import { localeData, loadLocaleJson } from "./locales.js";
import { tr } from "./i18nHelpers.js";
import { validateLorebookRequirement } from "./lorebookValidation.js";
import { getRegexScripts } from "../../../extensions/regex/engine.js";
import { areStmbJobsEnabled, awaitStmbJobCompletion, awaitStmbJobApproval, cancelAllStmbJobs, enqueueStmbJob, getCurrentStmbChatRef, getCurrentStoreRows, getStmbChatKey, hasActiveStmbJobs, initStmbJobsIfTopInfoBarEnabled, registerStmbJobExecutor, subscribeToStmbJobs, updateHighestMemoryProcessedForChatRef, withStmbWriteLane } from "./stmbJobs.js";
import { createMessageDeletionTracker } from "./memoryRollback.js";
import {
  buildSidePromptMacroSuggestion,
  collectTemplateRuntimeMacros,
  formatQuotedSidePromptName,
  parseSidePromptCommandInput,
} from "./sidePromptMacros.js";
import { applyStloCharacterFilters } from "./stloCharacterFilters.js";
import {
  buildManualGroupRoleMetadata,
  filterManualGroupEntriesForRole,
  getEntrySourceCanonicalNumbers,
} from "./manualGroupLorebookPolicy.js";

import "../../../../lib/select2.min.js";

const summaryPromptViewSort = createViewSort();
const consolidationPromptViewSort = createViewSort();

/**
 * Async effective prompt that respects Summary Prompt Manager overrides
 */
async function getEffectivePromptAsync(profile, targetKind = "") {
  if (profile?.prompt?.trim()) return profile.prompt;
  return await SummaryPromptManager.getPrompt(profile?.preset || '');
}

async function snapshotProfilePrompts(profile, context = getCurrentMemoryBooksContext()) {
  const snapshot = deepClone(profile);
  if (snapshot) snapshot.prompt = await getEffectivePromptAsync(snapshot);
  return snapshot;
}

async function handleHighestMemoryProcessedCommand() {
  // Return string so it works well as a value in STscript/closures
  return String(getHighestMemoryProcessed());
}

async function handleSetHighestMemoryProcessedCommand(namedArgs, unnamedArgs) {
  const raw = String(unnamedArgs || "").trim();

  if (!raw) {
    toastr.error(
      translate(
        "Missing argument. Use: /archive-lore-set-highest <N|none>",
        "ArchiveLore_SetHighest_MissingArg",
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
    return "";
  }

  const stmbData = getSceneMarkers() || {};
  const lastIndex = chat.length - 1;

  if (raw.toLowerCase() === "none") {
    invalidatePendingProgress();
    delete stmbData.highestMemoryProcessed;
    delete stmbData.highestMemoryProcessedManuallySet;
    saveMetadataForCurrentContext();
    await refreshPopupContent();

    toastr.success(
      translate(
        "Last processed message cleared (no memories processed).",
        "ArchiveLore_SetHighest_Cleared",
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
    return "";
  }

  const parsed = parseInt(raw, 10);
  if (!Number.isFinite(parsed) || Number.isNaN(parsed)) {
    toastr.error(
      translate(
        "Invalid argument. Use: /archive-lore-set-highest <N|none>",
        "ArchiveLore_SetHighest_InvalidArg",
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
    return "";
  }

  if (lastIndex < 0) {
    toastr.error(
      translate(
        "There are no messages in this chat yet.",
        "ArchiveLore_SetHighest_NoMessages",
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
    return "";
  }

  if (parsed < 0) {
    toastr.error(
      tr(
        "ArchiveLore_SetHighest_OutOfRange",
        "Message IDs out of range. Valid range: 0-{{max}}",
        { max: lastIndex },
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
    return "";
  }

  const clamped = clampInt(parsed, 0, lastIndex);
  if (clamped !== parsed) {
    toastr.info(
      tr(
        "ArchiveLore_SetHighest_Clamped",
        "Highest message is {{max}}, so last message processed has been set to {{max}}.",
        { max: lastIndex },
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
  }

  invalidatePendingProgress();
  stmbData.highestMemoryProcessed = clamped;
  stmbData.highestMemoryProcessedManuallySet = true;
  saveMetadataForCurrentContext();
  await refreshPopupContent();

  toastr.success(
    tr(
      "ArchiveLore_SetHighest_SetTo",
      "Last processed message manually set to #{{value}}.",
      { value: clamped },
    ),
    translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
  );

  return "";
}

/**
 * Check if memory is currently being processed
 * @returns {boolean} True if memory creation is in progress
 */
let archiveDateCollection = null;
export function isMemoryProcessing() {
  return !!archiveDateCollection || !!globalThis.archiveLoreUndoing || !!globalThis.archiveLoreStateIndex?.busy() || isProcessingMemory || hasActiveStmbJobs(getStmbChatKey());
}

export { currentProfile };

const MODULE_NAME = "ArchiveLore";
const AI_REFERENCE_MANUAL_LOCALES = new Map([
  ["de", "de-de"],
  ["es", "es-es"],
  ["fr", "fr-fr"],
  ["id", "id-id"],
  ["ja", "ja-jp"],
  ["ko", "ko-kr"],
  ["ms", "ms-my"],
  ["pt", "pt-br"],
  ["ru", "ru-ru"],
  ["zh", "zh-cn"],
  ["zh-cn", "zh-cn"],
  ["zh-hans", "zh-cn"],
  ["zh-tw", "zh-tw"],
  ["zh-hant", "zh-tw"],
]);

function getAIReferenceManualLocale(locale = getCurrentLocale?.()) {
  const normalizedLocale = String(locale || "en")
    .trim()
    .replaceAll("_", "-")
    .toLowerCase();
  return AI_REFERENCE_MANUAL_LOCALES.get(normalizedLocale)
    ?? AI_REFERENCE_MANUAL_LOCALES.get(normalizedLocale.split("-")[0])
    ?? "en";
}

function getAIReferenceManualData() {
  const locale = getAIReferenceManualLocale();
  const filename = `Memory_Books_AI_Reference_Manual_${locale}.md`;
  return {
    filename,
    url: new URL(`./userguides/${filename}`, import.meta.url).href,
  };
}

let hasBeenInitialized = false;
let branchLorebookController = null;
const deferredQueuedAutoHideRanges = new Map();


// Supported Chat Completion sources
const SUPPORTED_COMPLETION_SOURCES = [
  "openai",
  "claude",
  "openrouter",
  "ai21",
  "makersuite",
  "vertexai",
  "mistralai",
  "custom",
  "cohere",
  "perplexity",
  "groq",
  "chutes",
  "electronhub",
  "nanogpt",
  "deepseek",
  "aimlapi",
  "xai",
  "pollinations",
  "moonshot",
  "fireworks",
  "cometapi",
  "azure_openai",
  "zai",
  "siliconflow",
];

const DEFAULT_MAX_TOKENS = 4000;
const DEFAULT_TITLE_FORMAT = "[000] - {{title}}";
const STLO_EXTENSION_KEYS = new Set([
  "sillytavern-lorebookordering",
  "lorebookordering",
  "st-lorebookordering",
  "stlo",
]);

const defaultSettings = {
  moduleSettings: {
    showMemoryPreviews: false,
    showConsolidationPreviews: false,

    maxTokens: DEFAULT_MAX_TOKENS,
    tokenWarningThreshold: 50000,
    defaultMemoryCount: 0,
    autoClearSceneAfterMemory: false,

    autoHideMode: "all",
    unhiddenEntriesCount: 2,

    autoCreateLorebook: false,
    copyMemoryBooksOnBranch: true,
    characterAwareMemories: true,
    useSeparateGroupSidePrompts: true,

    lorebookNameTemplate: "LTM - {{char}} - {{chat}}",
    compactionPromptTemplate: "",
    compactionProfileIndex: 0,
    useRegex: false,
    selectedRegexOutgoing: [],
    selectedRegexIncoming: [],
    defaultSoloSidePromptSetKey: "",
    defaultGroupSidePromptSetKey: "",
    sidePromptVersioningEnabled: false,
    // Arc creation ordering (applies to newly created arcs)
    arcOrderMode: "auto",
    arcOrderValue: 100,
    arcReverseStart: 9999,
    summaryOrderMode: "auto",
    summaryOrderValue: 100,
    summaryReverseStart: 9999,
    summaryEntrySettings: {
      ...DEFAULT_LOREBOOK_ENTRY_SETTINGS,
    },
  },
  titleFormat: DEFAULT_TITLE_FORMAT,
  profiles: [], // Will be populated dynamically with current ST settings
  defaultProfile: 0,
  migrationVersion: 4,
};

function getBranchLorebookController() {
  if (branchLorebookController) return branchLorebookController;

  branchLorebookController = createBranchLorebookController({
    getCurrentChatId,
    getChatMessages: () => chat,
    getMessageCount: () => chat?.length || 0,
    getActiveLorebookNames: () => getCurrentChatLorebookNames(initializeSettings()),
    getChatMetadata: () => chat_metadata,
    getSettings: initializeSettings,
    isGroupChat: () => !!getCurrentMemoryBooksContext()?.isGroupChat,

    getWorldNames: () => world_names || [],
    loadWorldInfo,
    saveWorldInfo,
    updateWorldInfoList,
    saveMetadata,
    getEffectiveLorebookName,

    translate,
    notify: (level, message, options) => {
      const method = level === "error"
        ? toastr.error
        : level === "warning"
          ? toastr.warning
          : level === "info"
            ? toastr.info
            : toastr.success;
      return method(message, translate("ArchiveLore", "archiveLoreUI.index.toast.title"), options);
    },
    clearNotification: notification => toastr.clear(notification),
    afterSuccess: async () => {
      if(chat_metadata?.[STATE_KEY]){
        const old=chat_metadata[STATE_KEY],metadata=chat_metadata;
        const mappings=metadata.ArchiveLore?.branchLorebookCopies?.mappings || [];
        metadata[STATE_KEY]=rebindStateBooks(pruneState(readState(metadata),chat),mappings);
        try {await saveMetadata();}
        catch(error){metadata[STATE_KEY]=old;throw error;}
      }
      await eventSource.emit(MEMORY_TIER_CACHE_REFRESH_EVENT);
      await globalThis.archiveLoreStateIndex?.restoreSaved({refresh:true});
    },

    logger: console,
  });
  return branchLorebookController;
}

// Current state variables
let currentPopupInstance = null;
let collectionStatusPanel = null;
function notifyCollectionCompletion(){
  try{globalThis.archiveLoreMemoryBooks?.collectionUpdated?.();}
  catch(error){console.warn('Collection completion display failed',error);}
}
function refreshRecoveryActions(){
  const root = currentPopupInstance?.dlg;
  if (!root) return;
  for (const [id, available] of [
    ['archive-lore-consolidation-recovery', getUnfinishedConsolidationCheckpoints().length > 0],
    ['archive-lore-pending-progress', hasAnyPendingProgress()],
  ]) {
    const button = root.querySelector('#' + id);
    if (button) { button.hidden = !available; (button.closest('.al-feature-card') || button).hidden = !available; }
  }
}
function refreshCollectionStatus(){
  refreshRecoveryActions();
  collectionStatusPanel?.refresh();
  notifyCollectionCompletion();
}
let isProcessingMemory = false;
let isProcessingArc = false;
let currentProfile = null;
let isDryRun = false;
/* Ephemeral failure state for AI errors */
let lastFailedAIError = null;
let lastFailureToast = null;
let lastFailedAIContext = null;
let lastFailedArcError = null;
let lastArcFailureToast = null;
let lastFailedArcContext = null;

let lorebookRegenerationObserver = null;
const messageDeletionTracker = createMessageDeletionTracker();

const childMemoryRollbackInFlight = new Set();
let lorebookRegenerationRefreshTimer = null;

function getCurrentCanonicalLorebookName() { return getArchiveLoreBookRoute()?.name ?? chat_metadata?.[METADATA_KEY] ?? ''; }

function getDefaultProfileTitleFormat(settings) {
  const defaultProfile = settings?.profiles?.[settings.defaultProfile];
  return defaultProfile?.titleFormat || settings?.titleFormat || DEFAULT_TITLE_FORMAT;
}

function setDefaultProfileTitleFormat(settings, titleFormat) {
  const nextTitleFormat = titleFormat || DEFAULT_TITLE_FORMAT;
  const defaultProfile = settings?.profiles?.[settings.defaultProfile];
  if (defaultProfile) {
    defaultProfile.titleFormat = nextTitleFormat;
  }
  settings.titleFormat = nextTitleFormat;
  return nextTitleFormat;
}

/* Settings cache for restoration */
let cachedSettings = null;

let lastContextPromptChatKey = null;

async function handleChatChanged(chatId) {

  if (globalThis.archiveLoreFork && isGroupChatContext(getContext())) {

    return;
  }
  progressChatLoaded();
  await getBranchLorebookController().handleChatChanged(chatId);
  if(chat_metadata?.[STATE_KEY] && getCurrentChatId()===chatId && !globalThis.archiveLoreStateIndex?.busy()) {
    try {await globalThis.archiveLoreStateIndex?.prune();}
    catch (error) {console.warn('[Archive Lore] State Index chat validation',error);}
  }
  console.log(
    translate(
      "ArchiveLore: Chat changed - updating scene state",
      "archiveLoreUI.index.log.chatChanged",
    ),
  );
  if (hasActiveStmbJobs()) {
    toastr.warning(
      translate(
        "Memory Books jobs are still active. Automatic memory collection may not run until you return or another trigger occurs.",
        "ArchiveLore_Jobs_ChatChangedActiveWarning",
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
  }

  updateSceneStateCache();

  messageDeletionTracker.snapshot(getStmbChatKey(), chat);

  void refreshMemoryTierMacroCache();

  setTimeout(() => {
    try {
      flushDeferredQueuedAutoHideRanges().catch((error) => {
        console.warn("ArchiveLore: deferred auto-hide flush failed:", error);
      });
    } catch (error) {
      console.error(
        translate(
          "ArchiveLore: Error processing messages after chat change:",
          "archiveLoreUI.index.error.processingMessagesAfterChange",
        ),
        error,
      );
    }
  }, UI_SETTINGS.CHAT_OBSERVER_DEBOUNCE_MS);
}

/**
 * Validate and clean up orphaned scene markers
 */

async function handleMessageReceived() {
  if (globalThis.archiveLoreFork && isGroupChatContext(getContext())) return;
  setTimeout(validateSceneMarkers, SCENE_MANAGEMENT.VALIDATION_DELAY_MS);
}

async function handleStmbJobStateChanged() {
  if (isGroupChatContext(getContext())) return;
  notifyCollectionCompletion();
}

/**
 * Slash command handlers
 */
async function handleCreateMemoryCommand(namedArgs, unnamedArgs) {
  // Validate selection here; compilation and hidden-range errors belong to collection.
  const markers = getSceneMarkers() || {};
  if (markers.sceneStart == null || markers.sceneEnd == null) {
    console.error(
      translate(
        "ArchiveLore: No scene markers set for createMemory command",
        "archiveLoreUI.index.error.noSceneMarkersForCreate",
      ),
    );
    toastr.error(
      translate(
        "No scene markers set. Use chevron buttons to mark start and end points first.",
        "ArchiveLore_NoSceneMarkersToastr",
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
    return "";
  }

  initiateMemoryCreation();
  return "";
}

function parseRequiredIntegerArg(namedArgs, name) {
  const value = namedArgs?.[name];
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) && Number.isInteger(parsed) ? parsed : null;
}

function validateSceneMemoryRange(startId, endId) {
  // Validate range logic (start = end is valid for single message)
  if (startId > endId) {
    toastr.error(
      translate(
        "Start message cannot be greater than end message",
        "ArchiveLore_StartGreaterThanEnd",
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
    return false;
  }

  // IMPORTANT: Use the global chat array for validation to match compileScene()
  const activeChat = chat;

  // Validate message IDs exist in current chat
  if (startId < 0 || endId >= activeChat.length) {
    toastr.error(
      __st_t_tag`Message IDs out of range. Valid range: 0-${activeChat.length - 1}`,
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
    return false;
  }

  // check if messages actually exist
  if (!activeChat[startId] || !activeChat[endId]) {
    toastr.error(
      translate(
        "One or more specified messages do not exist",
        "ArchiveLore_MessagesDoNotExist",
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
    return false;
  }

  return true;
}

async function collectNextArchiveLore() {
  if (isMemoryProcessing()) throw new Error('진행 중인 수집이 끝난 뒤 다시 눌러 주세요.');
  const range=nextCollectionRange(getSceneMarkers(),chat.length);
  if (!range.count && await recoverCollectionFollowups()) return true;
  if (!range.count) { toastr.info('새로 수집할 메시지가 없습니다.','Archive Lore'); return false; }
  if (simpleMode(initializeSettings()).enabled) return collectArchiveDates({start:range.start,end:range.end,ranges:planDateCollection(chat,range.start,range.end,{mergeUndatedOpening:true}),autoSplit:true});
  return runSceneMemoryRange(range.start,range.end);
}

function compilePendingMessages(indices) {
  return compileScene(createSceneRequest(indices[0],indices.at(-1)),{includeHiddenMessages:true,messageIndices:indices});
}

// Only selection and fingerprints are needed before the write. Reuse the
// resolved templates after saving, including custom sets and target overrides.
async function prepareCollectionWork({book,origin,settings,scene,source,chunk,core}) {
  if(!globalThis.archiveLoreFork || !origin.chatKey)return null;
  const mode=simpleMode(settings);
  const plan=mode.enabled?null:await planCollectionSides({...origin,settings,collectionChunk:chunk});
  const sides=plan?.sides || mode.sides;
  const batch={start:scene.metadata.sceneStart,id:globalThis.crypto?.randomUUID?.() || 'collection-'+Date.now()+'-'+Math.random()};
  const work={plan,sides,batch,rows:[]};
  work.stage=(data,original,ids)=>{
    const current=getStmbChatKeySafe()===origin.chatKey;
    if(!current && !source)return;
    if(current && source && !matchesSelection({start:batch.start,end:scene.metadata.sceneEnd,messages:source},chat))
      throw Error('수집할 메시지가 변경되어 저장을 중단했어요.');
    work.rows=stageFollowups(data,original,{book,chatKey:origin.chatKey,chat:current?chat:null,
      batch,scene,source,ids,sides,core:core ?? !!globalThis.archiveLoreOverallCore?.automatic()});
  };
  return work;
}

function collectionSideOptions(work) {
  if(!work)return {};
  return {sidePlan:work.plan,followupSides:sideRecovery(work.rows,work.sides,work.batch.id,compilePendingMessages)};
}

// A resumed queue job and Collect Now use the same saved work list. Rebuild
// prompts from the latest side history, not a canceled job's stale draft.
async function runPendingCollectionWork({book,data,origin,settings,profileSettings,check,parentJobId,
    keys,skipSides=false,parentSignal,onSummary}) {
    const mode=simpleMode(settings);
    const plan=mode.enabled?null:await planCollectionSides({...origin,settings});
    check();
    const valid=pendingFor(data,book,origin.chatKey,chat).filter(row=>!keys || keys.includes(row.key));
    const state=valid.filter(r=>r.tasks.includes('state') && data.archiveLoreStateIndex?.enabled!==false);
    const core=valid.filter(r=>r.tasks.includes('core') && globalThis.archiveLoreOverallCore?.automatic());
    const sides=skipSides?{}:sideRecovery(valid,plan?.sides || mode.sides,null,compilePendingMessages);
    const ids=items=>items.flatMap(row=>row.anchors.map(a=>a.uid));
    if(!state.length && !core.length && !Object.keys(sides).length)return false;
    const request=mode.enabled?createSimpleFollowupRequest(profileSettings):null;
    await runCollectionFollowups(parentJobId,
      async()=>{if(state.length)await updateStateAfterCollection({entryIds:ids(state)},book,
        {sceneStart:state[0].start,sceneEnd:state.at(-1).end},{messages:[]},mode.enabled,state,request);},
      async()=>{if(core.length && globalThis.archiveLoreOverallCore?.automatic())
        await updateOverallCoreAfterCollection(book,ids(core),settings,core,request);},
      async()=>{
        const first=Object.values(sides)[0];
        if(!first)return;
        const scene=compilePendingMessages(first.messages.map(m=>m.id));
        await runAfterMemory(scene,profileSettings,{...origin,settings,lorebookName:book,
          parentJobId,parentSignal,onSummary,sidePlan:plan,followupSides:sides,recoveryOnly:true});
      });
    return true;
}

// A second click can finish a saved collection even without new dialogue.
// Never re-enter memory generation, move markers, or hide messages here.
async function recoverCollectionFollowups() {
  const book=getCurrentCanonicalLorebookName(), origin=captureMemoryOriginSnapshot(), source=chat;
  if(!book || !origin.chatKey || guardPendingProgress())return false;
  const task=createStmbInFlightTask('ArchiveFollowups');
  archiveDateCollection={task,book};
  try {
    const data=await loadWorldInfo(book);
    const check=()=>{
      task.throwIfStopped();
      if(source!==chat || origin.chatKey!==getStmbChatKeySafe() || book!==getCurrentCanonicalLorebookName())
        throw Error('채팅 또는 로어북이 바뀌어 갱신을 중단했어요.');
    };
    check();
    if(!data?.entries)return false;
    const rows=pendingFor(data,book,origin.chatKey,chat);
    if(!rows.length)return false;
    const {profileSettings,settings}=await showAndGetMemorySettings({}, {name:book,data});
    check();
    return await runPendingCollectionWork({book,data,origin,settings,profileSettings,check,parentJobId:'recover-'+Date.now()});
  } finally {
    task.finish(); archiveDateCollection=null;
    refreshCollectionStatus(); notifyCollectionCompletion();
  }
}

async function runSceneMemoryRange(startId, endId, options = {}) {
  if (globalThis.archiveLoreFork) assertSoloChat(getContext());
  if(globalThis.archiveLoreFork && isMemoryProcessing() && options.dateCollection?.batch !== archiveDateCollection)throw new Error('진행 중인 수집이 끝난 뒤 다시 눌러 주세요.');
  if (guardPendingProgress()) return false;
  const { showSceneToast = true } = options;

  if (!validateSceneMemoryRange(startId, endId)) {
    return false;
  }

  // Atomically set both scene markers for /archive-lore-scenememory
  setSceneRange(startId, endId);

  if (showSceneToast) {
    const context = getCurrentMemoryBooksContext();
    const contextMsg = context.isGroupChat
      ? ` in group "${context.groupName}"`
      : "";
    toastr.info(
      __st_t_tag`Scene set: messages ${startId}-${endId}${contextMsg}`,
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
  }

  return (await initiateMemoryCreation(null, options.dateCollection, options)) === true;
}

async function collectArchiveDates({ start, end, ranges, onProgress, autoSplit = false }) {
  if (globalThis.archiveLoreFork) assertSoloChat(getContext());
  if (isMemoryProcessing()) throw Error('진행 중인 수집이 끝난 뒤 다시 눌러 주세요.');
  if (guardPendingProgress()) throw Error('진행·저장 확인을 먼저 완료해 주세요.');
  const plan = validateDateRanges(ranges, start, end);
  const sourceChat = chat, key = getStmbChatKey();
  if (!key || !validateSceneMemoryRange(start, end)) throw Error('수집할 채팅과 범위를 확인해 주세요.');
  const source = dateCollectionSource(chat, start, end);
  const task = createStmbInFlightTask('ArchiveDateCollection');
  const batch = { task, start, end, autoSplit, id: globalThis.crypto?.randomUUID?.() || `collection-${Date.now()}-${Math.random().toString(36).slice(2)}`, savedCount: 0 }; archiveDateCollection = batch;
  const assertOrigin = () => {
    if (batch.book && getCurrentCanonicalLorebookName() !== batch.book) throw Error('저장할 로어북이 변경되어 날짜별 수집을 중단했습니다.');
    if (chat !== sourceChat || getStmbChatKey() !== key || dateCollectionSource(chat,start,end) !== source)
      throw Error('채팅 또는 수집할 메시지가 변경되어 날짜별 수집을 중단했습니다.');
  };
  const assertCurrent = () => { task.throwIfStopped(); assertOrigin(); };
  batch.assertOrigin = assertOrigin;
  try {
    if (autoSplit) {
      const result = await runCollectionChunks({start,end,assertCurrent,
      collect: async (chunkStart, chunkEnd, number) => {
        batch.number = number;
        const dateCollection = {batch, ranges:clipCollectionDates(plan,chunkStart,chunkEnd),onProgress,assertCurrent};
        const success = await runSceneMemoryRange(chunkStart,chunkEnd,{showSceneToast:false,dateCollection});
        return success ? {end:dateCollection.savedEnd,saved:dateCollection.ranges.length} : null;
      },
      });
      return {...result,saved:batch.savedCount,total:batch.savedCount};
    }
    return await runDateCollection({ ranges: plan, assertCurrent, onProgress,
      collect: async (ranges) => runSceneMemoryRange(start,end, {
        showSceneToast:false, dateCollection:{batch,ranges,onProgress,assertCurrent},
      }),
    });
  } catch (error) {
    if (batch.receipt) batch.receipt.interrupted = true;
    throw error;
  } finally {
    // A failed or stopped next chunk must not orphan a previous index write.
    await batch.stateWork;
    // Publish only the final saved range, including a stopped partial batch.
    if (batch.receipt) batch.receipt.complete = true;
    task.finish(); if (archiveDateCollection === batch) archiveDateCollection = null;
    refreshCollectionStatus(); notifyCollectionCompletion();
  }
}

async function saveArchiveDateMemories({memoryResult,lorebookValidation,settings,sceneData,compiledScene,dateCollection,automaticGroupAddOptions}) {
  const memories = memoryResult.dateMemories;
  if (!Array.isArray(memories) || memories.length !== dateCollection.ranges.length)
    throw Error('날짜별 결과가 모두 준비되지 않아 저장하지 않았습니다.');
  const names = [lorebookValidation.name];
  return withLorebookWriteLanes(names,async()=>{
    dateCollection.assertCurrent();
    const states=[];
    for (const name of names) {
      const originalData=await loadWorldInfo(name);
      if (!originalData?.entries) throw Error(`로어북을 불러오지 못했습니다: ${name}`);
      states.push({name,originalData,data:structuredClone(originalData)});
    }
    const stagedBooks=new Map(states.map(s=>[s.name,s.data]));
    const primary=stagedBooks.get(lorebookValidation.name);

    const splitBatch = dateCollection.batch?.autoSplit ? dateCollection.batch : null;
    const appendByDate = !!splitBatch && simpleMode(settings).enabled;
    const batchMetadata={id:splitBatch?.id || globalThis.crypto?.randomUUID?.() || `dates-${Date.now()}-${Math.random().toString(36).slice(2)}`,start:splitBatch?.start ?? sceneData.sceneStart,end:sceneData.sceneEnd};
    let copiedCount=0;
    const savedEntryIds = new Set();
    for (let i=0;i<memories.length;i++) {
      dateCollection.assertCurrent();
      const range=dateCollection.ranges[i], memory=memories[i];
      if (!memory.content?.trim() || memory.metadata?.sceneRange !== `${range.start}-${range.end}`)
        throw Error('날짜별 본문 또는 메시지 범위가 잘못되어 저장하지 않았습니다.');
      memory.extractedTitle=range.date || '날짜 미상'; memory.titleFormat=ARCHIVE_LORE_TITLE_FORMAT;
      const validation={...lorebookValidation,data:primary};
      let result;
      result=await addMemoryToLorebook(memory,validation,{
        ...automaticGroupAddOptions,stageOnly:true,
        entryMetadata:{...automaticGroupAddOptions?.entryMetadata,ARCHIVE_LORE_dateCollection:batchMetadata},
      });
      if (!result.success) throw Error(result.error || '날짜별 기억을 준비하지 못했습니다.');
      try {
        savedEntryIds.add(appendByDate ? appendSimpleDateMemory(primary,result.entryId,range.date,batchMetadata) : String(result.entryId));
      } catch (error) { error.name = 'SimpleDateAppendError'; throw error; }
      copiedCount+=result.copiedCount || 0;
    }
    // A single click remains one undoable collection, including a saved prefix
    // when a later request fails. Never label unsaved messages as collected.
    if (splitBatch) for (const entry of Object.values(primary.entries)) {
      if (entry.ARCHIVE_LORE_dateCollection?.id === splitBatch.id && !entry[SIMPLE_DATE_MEMORY]) entry.ARCHIVE_LORE_dateCollection = {...batchMetadata};
    }
    if (appendByDate) {
      finishSimpleDateBatch(primary,batchMetadata);
      dateCollection.followups=stageFollowups(primary,states[0].originalData,{
        book:lorebookValidation.name,chatKey:getStmbChatKeySafe(),chat,batch:splitBatch,
        scene:compiledScene,ids:savedEntryIds,sides:simpleMode(settings).sides,
      });
    }
    else automaticGroupAddOptions?.stageCollection?.(primary,states[0].originalData,savedEntryIds);
    dateCollection.onProgress?.({phase:'saving',total:memories.length});
    // All entries are staged before the first write; one checked save per book.
    // Reuse the existing optimistic checks and compensating multi-book writer.
    await saveCollectionUndo(states,{load:loadWorldInfo,save:saveSidePromptLorebookChecked,assertCurrent:dateCollection.assertCurrent});
    Object.assign(lorebookValidation.data,primary);
    for (const name of names) {
      try { await reloadEditor(name); } catch (error) { console.warn('Archive Lore: saved date memories, editor refresh failed',error); }
    }
    return {success:true,entryTitle:memoryResult.extractedTitle,lorebookName:lorebookValidation.name,
      memoryCount:savedEntryIds.size+copiedCount,entryIds:[...savedEntryIds],copiedCount,copiedResults:names.slice(1).map(lorebookName=>({lorebookName}))};
  });
}

function compileSceneForCatchupPreflight(sceneRequest) { return compileScene(sceneRequest); }

async function validateStmbCatchupNonInteractive(settings, chunks) {
  const moduleSettings = settings?.moduleSettings || {};

  if (moduleSettings.showMemoryPreviews) {
    return translate(
      "/archive-lore-catchup is non-interactive. Disable memory previews before running it.",
      "ArchiveLore_CatchupRequiresNoPreviews",
    );
  }
  const lorebookName = getCurrentCanonicalLorebookName();
  const bookRoute = getArchiveLoreBookRoute();
  const canAutoCreateLorebook =
    !!moduleSettings.autoCreateLorebook && (bookRoute
      ? bookRoute.mode === 'chat' || (bookRoute.mode === 'character' && !getCurrentMemoryBooksContext().isGroupChat)
      : true);

  if (!lorebookName && !canAutoCreateLorebook) {
    return __st_t_tag`/archive-lore-catchup is non-interactive. Select a valid chat-bound lorebook before running it.`;
  }

  if (lorebookName) {
    try {
      const lorebookData = await loadWorldInfo(lorebookName);
      if (!lorebookData) {
        return __st_t_tag`/archive-lore-catchup is non-interactive. The selected lorebook "${lorebookName}" could not be loaded.`;
      }
      if (
        Array.isArray(world_names) &&
        world_names.length > 0 &&
        !world_names.includes(lorebookName)
      ) {
        return __st_t_tag`/archive-lore-catchup is non-interactive. Select a valid chat-bound lorebook before running it.`;
      }
    } catch (error) {
      return __st_t_tag`/archive-lore-catchup is non-interactive. The selected lorebook "${lorebookName}" could not be loaded: ${error.message}`;
    }
  }

  const context = getCurrentMemoryBooksContext();

  const tokenThreshold = moduleSettings.tokenWarningThreshold ?? 30000;

  for (const chunk of chunks) {
    try {
      const sceneRequest = createSceneRequest(chunk.start, chunk.end);
      const compiledScene = compileSceneForCatchupPreflight(
        sceneRequest,
      );
      const validation = validateCompiledScene(compiledScene);
      if (!validation.valid) {
        return __st_t_tag`/archive-lore-catchup cannot run non-interactively because chunk ${chunk.start}-${chunk.end} cannot be compiled: ${validation.errors.join(", ")}`;
      }

      const stats = await getSceneStats(compiledScene);
      const estimatedTokens = Number(stats?.estimatedTokens ?? 0);
      if (estimatedTokens > tokenThreshold) {
        return __st_t_tag`/archive-lore-catchup is non-interactive. Chunk ${chunk.start}-${chunk.end} is estimated at ${estimatedTokens} tokens, above the token warning threshold (${tokenThreshold}). Increase the threshold or use a smaller interval.`;
      }
    } catch (error) {
      return __st_t_tag`/archive-lore-catchup cannot run non-interactively because chunk ${chunk.start}-${chunk.end} cannot be compiled: ${error.message}`;
    }
  }

  return null;
}

async function handleSceneMemoryCommand(namedArgs, unnamedArgs) {
  const range = String(unnamedArgs || "").trim();

  if (!range) {
    toastr.error(
      translate(
        "Missing range argument. Use: /archive-lore-scenememory X-Y (e.g., /archive-lore-scenememory 10-15)",
        "ArchiveLore_MissingRangeArgument",
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
    return "";
  }

  const match = range.match(/^(\d+)\s*[-–—]\s*(\d+)$/);

  if (!match) {
    toastr.error(
      translate(
        "Invalid format. Use: /archive-lore-scenememory X-Y (e.g., /archive-lore-scenememory 10-15)",
        "ArchiveLore_InvalidFormat",
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
    return "";
  }

  const startId = Number(match[1]);
  const endId = Number(match[2]);

  if (!Number.isFinite(startId) || !Number.isFinite(endId)) {
    toastr.error(
      translate(
        "Invalid message IDs parsed. Use: /archive-lore-scenememory X-Y (e.g., /archive-lore-scenememory 10-15)",
        "ArchiveLore_InvalidMessageIDs",
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
    return "";
  }

  await runSceneMemoryRange(startId, endId);

  return "";
}

async function handleStmbCatchupCommand(namedArgs) {
  if (globalThis.archiveLoreFork) assertSoloChat(getContext());
  if (guardPendingProgress()) return "";
  try {
    if (isMemoryProcessing()) {
      toastr.info(
        translate(
          "Memory creation is already in progress",
          "ArchiveLore_MemoryAlreadyInProgress",
        ),
        translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
      );
      return "";
    }

    const interval = parseRequiredIntegerArg(namedArgs, "interval");
    const startId = parseRequiredIntegerArg(namedArgs, "start");
    const endId = parseRequiredIntegerArg(namedArgs, "end");

    if (interval === null || startId === null || endId === null) {
      toastr.error(
        translate(
          "Missing or invalid arguments. Use: /archive-lore-catchup interval=<chunk size> start=<message id> end=<message id>",
          "ArchiveLore_CatchupUsage",
        ),
        translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
      );
      return "";
    }

    const context = getCurrentMemoryBooksContext();
    if (context.isGroupChat) {
      if (!context.groupId || !context.groupName) {
        toastr.error(
          translate(
            "Group chat data not available, please wait a few seconds and try again.",
            "ArchiveLore_GroupChatDataUnavailable",
          ),
          translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
        );
        return "";
      }
    } else if (!characters || characters.length === 0 || !characters[this_chid]) {
      toastr.error(
        translate(
          "This command can only be run in an active chat.",
          "ArchiveLore_CatchupRequiresChat",
        ),
        translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
      );
      return "";
    }

    const lastIndex = chat.length - 1;
    if (lastIndex < 0) {
      toastr.error(
        translate(
          "There are no messages in this chat yet.",
          "ArchiveLore_SetHighest_NoMessages",
        ),
        translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
      );
      return "";
    }

    if (interval <= 0) {
      toastr.error(
        translate(
          "Interval must be a positive whole number.",
          "ArchiveLore_CatchupInvalidInterval",
        ),
        translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
      );
      return "";
    }

    if (startId < 0 || endId < 0) {
      toastr.error(
        __st_t_tag`Message IDs out of range. Valid range: 0-${lastIndex}`,
        translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
      );
      return "";
    }

    if (startId > endId) {
      toastr.error(
        translate(
          "Start message cannot be greater than end message",
          "ArchiveLore_StartGreaterThanEnd",
        ),
        translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
      );
      return "";
    }

    if (endId > lastIndex) {
      toastr.error(
        __st_t_tag`Message IDs out of range. Valid range: 0-${lastIndex}`,
        translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
      );
      return "";
    }

    const chunks = [];
    for (let chunkStart = startId; chunkStart <= endId; chunkStart += interval) {
      const chunkEnd = Math.min(chunkStart + interval - 1, endId);
      if (!chat[chunkStart] || !chat[chunkEnd]) {
        toastr.error(
          __st_t_tag`Cannot run catch-up chunk ${chunkStart}-${chunkEnd}: one or more boundary messages do not exist.`,
          translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
        );
        return "";
      }
      chunks.push({ start: chunkStart, end: chunkEnd });
    }

    const sourceChat = chat, sourceKey = getStmbChatKey(), stopEpoch = getStmbStopEpoch();
    const source = dateCollectionSource(chat, startId, endId);
    const canContinue = () => chat === sourceChat && getStmbChatKey() === sourceKey
      && getStmbStopEpoch() === stopEpoch && dateCollectionSource(chat, startId, endId) === source;
    const settings = initializeSettings();
    const interactiveBlocker = await validateStmbCatchupNonInteractive(
      settings,
      chunks,
    );
    if (interactiveBlocker) {
      toastr.error(
        interactiveBlocker,
        translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
      );
      return "";
    }

    toastr.info(
      __st_t_tag`STMB catch-up started: ${chunks.length} chunk${chunks.length === 1 ? "" : "s"}.`,
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      toastr.info(
        __st_t_tag`Creating catch-up memory ${i + 1}/${chunks.length}: messages ${chunk.start}-${chunk.end}`,
        translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
      );

      const success = canContinue() && await runSceneMemoryRange(chunk.start, chunk.end, {
        showSceneToast: false,
        waitForQueuedCompletion: true,
        collectionChunk: { isLast: i === chunks.length - 1 },
      });

      if (!success || !canContinue()) {
        toastr.error(
          __st_t_tag`STMB catch-up stopped at messages ${chunk.start}-${chunk.end}.`,
          translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
        );
        return "";
      }
    }

    toastr.success(
      __st_t_tag`STMB catch-up complete: ${chunks.length} chunk${chunks.length === 1 ? "" : "s"} processed.`,
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
  } catch (error) {
    console.error("ArchiveLore: /archive-lore-catchup failed:", error);
    toastr.error(
      __st_t_tag`Failed to run /archive-lore-catchup: ${error.message}`,
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
  }

  return "";
}

async function handleNextMemoryCommand(namedArgs, unnamedArgs) {
  if (guardPendingProgress()) return "";
  try {
    // Prevent re-entrancy
    if (isProcessingMemory) {
      toastr.info(
        translate(
          "Memory creation is already in progress",
          "ArchiveLore_MemoryAlreadyInProgress",
        ),
        translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
      );
      return "";
    }

    // Validate lorebook exists (fast-fail UX);
    // initiateMemoryCreation will validate again before running
    const lorebookValidation = await validateLorebook();
    if (!lorebookValidation.valid) {
      if (!lorebookValidation.handled) {
        toastr.error(
          translate(
            "No lorebook available: " + lorebookValidation.error,
            "ArchiveLore_NoLorebookAvailable",
          ),
          translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
        );
      }
      return "";
    }

    // Compute next range since last memory
    const stmbData = getSceneMarkers() || {};
    const lastIndex = chat.length - 1;

    if (lastIndex < 0) {
      toastr.info(
        translate(
          "There are no messages to summarize yet.",
          "ArchiveLore_NoMessagesToSummarize",
        ),
        translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
      );
      return "";
    }

    const highestProcessed =
      typeof stmbData.highestMemoryProcessed === "number"
        ? stmbData.highestMemoryProcessed
        : null;

    const sceneStart = highestProcessed === null ? 0 : highestProcessed + 1;
    const sceneEnd = lastIndex;

    if (sceneStart > sceneEnd) {
      toastr.info(
        translate(
          "No new messages since the last memory.",
          "ArchiveLore_NoNewMessagesSinceLastMemory",
        ),
        translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
      );
      return "";
    }

    // Set scene range and run the standard memory pipeline
    setSceneRange(sceneStart, sceneEnd);
    await initiateMemoryCreation();
  } catch (error) {
    console.error(
      translate(
        "ArchiveLore: /archive-lore-nextmemory failed:",
        "archiveLoreUI.index.error.nextMemoryFailed",
      ),
      error,
    );
    toastr.error(
      translate(
        "Failed to run /archive-lore-nextmemory: " + error.message,
        "ArchiveLore_NextMemoryFailed",
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
  }
  return "";
}

/**
 * Slash: /archive-lore-stop
 * Panic button: stop all in-flight STMB generation everywhere.
 */
async function handleStmbStopCommand(namedArgs, unnamedArgs) {
  const before = getStmbInFlightCount();
  const { stoppedCount } = stmbStopAllInFlight();
  const canceledJobs = cancelAllStmbJobs();

  // Force-reset local "busy" flags so STMB returns to idle immediately.
  isProcessingMemory = false;
  isProcessingArc = false;

  const msg =
    stoppedCount > 0 || before > 0 || canceledJobs > 0
      ? translate(
          "STMB generation manually stopped by user.",
          "ArchiveLore_Stop_Stopped",
        )
      : translate(
          "STMB stop issued, but no generation is in progress.",
          "ArchiveLore_Stop_None",
        );

  if (stoppedCount > 0 || before > 0 || canceledJobs > 0) {
    try {
      toastr.clear();
    } catch (e) {
      /* noop */
    }
    try {
      closeActiveMemoryPreviewPopups();
    } catch (e) {
      /* noop */
    }
  }
  toastr.info(msg, "ArchiveLore");
  console.log(`ArchiveLore: ${msg}`);
  return "";
}

/**
 * Slash: /archive-lore-sideprompt (with optional name/range)
 * If no args, open a picker for discoverability.
 */
async function handleSidePromptCommand(namedArgs, unnamedArgs) {
  const raw = String(unnamedArgs || "").trim();
  if (!raw) {
    toastr.info(
      translate(
        'SidePrompt guide: Choose a quoted template name, then fill any prompted macros. Usage: /archive-lore-sideprompt "Name" {{macro}}="value" [X-Y].',
        "ArchiveLore_SidePromptGuide",
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
    return "";
  }
  return runSidePrompt(raw);
}

async function handleSidePromptSetCommand(namedArgs, unnamedArgs) {
  const raw = String(unnamedArgs || "").trim();
  if (!raw) {
    toastr.info(
      translate(
        'SidePrompt set guide: Choose a quoted set name. Usage: /archive-lore-sideprompt-set "Name" [X-Y].',
        "ArchiveLore_SidePromptSetGuide",
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
    return "";
  }
  return runSidePromptSet(raw, { macroMode: false });
}

async function handleSidePromptMacroSetCommand(namedArgs, unnamedArgs) {
  const raw = String(unnamedArgs || "").trim();
  if (!raw) {
    toastr.info(
      translate(
        'SidePrompt macroset guide: Choose a quoted set name, then fill any prompted macros. Usage: /archive-lore-sideprompt-macroset "Name" {{macro}}="value" [X-Y].',
        "ArchiveLore_SidePromptMacroSetGuide",
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
    return "";
  }
  return runSidePromptSet(raw, { macroMode: true });
}

/**
 * Slash: /archive-lore-sideprompt-on and /archive-lore-sideprompt-off
 * Toggle the same underlying "enabled" flag as the UI checkbox (archive-lore-sp-edit-enabled).
 * Uses dynamic import to avoid modifying top-level imports.
 */
async function handleSidePromptToggle(namedArgs, unnamedArgs, enabled) {
  const raw = String(unnamedArgs || "").trim();
  if (!raw) {
    toastr.error(
      translate(
        enabled
          ? 'Missing name. Use: /archive-lore-sideprompt-on "Name" OR /archive-lore-sideprompt-on all'
          : 'Missing name. Use: /archive-lore-sideprompt-off "Name" OR /archive-lore-sideprompt-off all',
        "ArchiveLore_SidePromptToggle_MissingName",
      ),
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
    return "";
  }

  try {
    const { findTemplateByName, upsertTemplate, listTemplates } =
      await import("./sidePromptsManager.js");

    if (raw.toLowerCase() === "all") {
      const templates = await listTemplates();
      let changed = 0;
      for (const p of templates) {
        if (p.enabled !== enabled) {
          await upsertTemplate({ key: p.key, enabled });
          changed++;
        }
      }
      try {
        window.dispatchEvent(new CustomEvent("archive-lore-sideprompts-updated"));
      } catch (e) {
        /* noop */
      }
      toastr.success(
        __st_t_tag`${enabled ? "Enabled" : "Disabled"} ${changed} side prompt${changed === 1 ? "" : "s"}`,
        translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
      );
      return "";
    }

    const tpl = await findTemplateByName(raw);
    if (!tpl) {
      toastr.error(
        __st_t_tag`Side Prompt not found: ${raw}`,
        translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
      );
      return "";
    }
    if (tpl.enabled === enabled) {
      toastr.info(
        __st_t_tag`"${tpl.name}" is already ${enabled ? "enabled" : "disabled"}`,
        translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
      );
      return "";
    }
    await upsertTemplate({ key: tpl.key, enabled });
    try {
      window.dispatchEvent(new CustomEvent("archive-lore-sideprompts-updated"));
    } catch (e) {
      /* noop */
    }
    toastr.success(
      __st_t_tag`${enabled ? "Enabled" : "Disabled"} "${tpl.name}"`,
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
  } catch (e) {
    console.error("ArchiveLore: sideprompt enable/disable failed:", e);
    toastr.error(
      __st_t_tag`Failed to toggle side prompt: ${e.message}`,
      translate("ArchiveLore", "archiveLoreUI.index.toast.title"),
    );
  }
  return "";
}

async function handleSidePromptOnCommand(namedArgs, unnamedArgs) {
  return handleSidePromptToggle(namedArgs, unnamedArgs, true);
}

async function handleSidePromptOffCommand(namedArgs, unnamedArgs) {
  return handleSidePromptToggle(namedArgs, unnamedArgs, false);
}

/**
 * Side Prompt cache for autocomplete
 */
let sidePromptNameCache = [];
let sidePromptSetNameCache = [];

function isManualSidePromptEnabled(template) {
  const cmds = template?.triggers?.commands;
  return (
    Array.isArray(cmds) &&
    cmds.some((c) => String(c).toLowerCase() === "sideprompt")
  );
}

async function refreshSidePromptCache() {
  try {
    const tpls = await listTemplates();
    sidePromptNameCache = (tpls || [])
      .map((t) => ({
        name: t.name,
        runtimeMacros: collectTemplateRuntimeMacros(t),
        manualEnabled: isManualSidePromptEnabled(t),
      }));
    const sets = await listSets();
    const settledSets = await Promise.allSettled((sets || []).map(async (set) => ({
      name: set.name,
      runtimeMacros: await collectSetRuntimeMacros(set),
    })));
    sidePromptSetNameCache = settledSets
      .filter((result) => {
        if (result.status === "fulfilled") return true;
        console.warn(
          translate(
            "ArchiveLore: side prompt cache refresh failed",
            "archiveLoreUI.index.warn.sidePromptCacheRefreshFailed",
          ),
          result.reason,
        );
        return false;
      })
      .map((result) => result.value);
  } catch (e) {
    console.warn(
      translate(
        "ArchiveLore: side prompt cache refresh failed",
        "archiveLoreUI.index.warn.sidePromptCacheRefreshFailed",
      ),
      e,
    );
  }
}
window.addEventListener("archive-lore-sideprompts-updated", refreshSidePromptCache);
// Preload cache early so suggestions are available even before init() completes
try {
  refreshSidePromptCache();
} catch (e) {
  /* noop */
}

function findCachedSidePromptByName(name, entries = sidePromptNameCache) {
  const target = String(name || "").toLowerCase();
  return entries.find((entry) => entry.name.toLowerCase() === target) || null;
}

function findCachedSidePromptSetByName(name, entries = sidePromptSetNameCache) {
  const target = String(name || "").toLowerCase();
  return entries.find((entry) => entry.name.toLowerCase() === target) || null;
}

function buildSidePromptNameSuggestions(rawInput, options = {}) {
  const { manualOnly = false } = options;
  const input = String(rawInput || "").trimStart();
  const filter = input.startsWith('"') || input.startsWith("'")
    ? input.slice(1).toLowerCase()
    : input.toLowerCase();
  const entries = manualOnly
    ? sidePromptNameCache.filter((entry) => entry.manualEnabled)
    : sidePromptNameCache;
  return entries.map((entry) =>
    new SlashCommandEnumValue(
      formatQuotedSidePromptName(entry.name),
      entry.runtimeMacros.length
        ? `Required macros: ${entry.runtimeMacros.join(", ")}`
        : "No required runtime macros",
      "name",
      "📝",
      () => !filter || entry.name.toLowerCase().includes(filter),
    ),
  );
}

function buildSidePromptSetNameSuggestions(rawInput) {
  const input = String(rawInput || "").trimStart();
  const filter = input.startsWith('"') || input.startsWith("'")
    ? input.slice(1).toLowerCase()
    : input.toLowerCase();
  return sidePromptSetNameCache.map((entry) =>
    new SlashCommandEnumValue(
      formatQuotedSidePromptName(entry.name),
      entry.runtimeMacros.length
        ? `Required macros: ${entry.runtimeMacros.join(", ")}`
        : "No required runtime macros",
      "name",
      "📚",
      () => !filter || entry.name.toLowerCase().includes(filter),
    ),
  );
}

function buildSidePromptMacroSuggestions(rawInput, draft, entry) {
  const provided = new Set(Object.keys(draft.runtimeMacros || {}));
  const remaining = (entry?.runtimeMacros || []).filter((token) => !provided.has(token));
  return remaining.map((token) =>
    new SlashCommandEnumValue(
      `${token}=""`,
      `Required macro for "${entry.name}"`,
      "macro",
      "{}",
      () => true,
      () => buildSidePromptMacroSuggestion(rawInput, draft, token),
      true,
    ),
  );
}

// Synchronous enum provider for slash command suggestions
const sidePromptTemplateEnumProvider = (executor, options = {}) => {
  const { manualOnly = false } = options;
  const rawInput = String(executor?.unnamedArgumentList?.[0]?.value || "");
  const draft = parseSidePromptCommandInput(rawInput, { allowIncomplete: true });
  const entries = manualOnly
    ? sidePromptNameCache.filter((entry) => entry.manualEnabled)
    : sidePromptNameCache;
  if (draft.nameClosed) {
    const entry = findCachedSidePromptByName(draft.name, entries);
    if (entry) {
      const macroSuggestions = buildSidePromptMacroSuggestions(rawInput, draft, entry);
      return macroSuggestions;
    }
  }
  return buildSidePromptNameSuggestions(rawInput, { manualOnly });
};

const manualSidePromptTemplateEnumProvider = (executor) =>
  sidePromptTemplateEnumProvider(executor, { manualOnly: true });

const allSidePromptTemplateEnumProvider = (executor) =>
  sidePromptTemplateEnumProvider(executor, { manualOnly: false });

const sidePromptSetEnumProvider = (executor, options = {}) => {
  const { includeMacros = false } = options;
  const rawInput = String(executor?.unnamedArgumentList?.[0]?.value || "");
  const draft = parseSidePromptCommandInput(rawInput, { allowIncomplete: true });
  if (includeMacros && draft.nameClosed) {
    const entry = findCachedSidePromptSetByName(draft.name);
    if (entry) {
      return buildSidePromptMacroSuggestions(rawInput, draft, entry);
    }
  }
  return buildSidePromptSetNameSuggestions(rawInput);
};

/**
 * Helper: build triggers badges for prompt picker
 */
function getSPTriggersSummary(tpl) {
  const badges = [];
  const trig = tpl?.triggers || {};
  if (trig.onAfterMemory && !!trig.onAfterMemory.enabled) {
    badges.push("AfterMemory");
  }
  if (
    trig.commands &&
    Array.isArray(trig.commands) &&
    trig.commands.some((c) => String(c).toLowerCase() === "sideprompt")
  ) {
    badges.push("Manual");
  }
  return badges;
}

/**
 * Initialize and validate extension settings
 */
function initializeSettings() {
  extension_settings.ArchiveLore =
    extension_settings.ArchiveLore || deepClone(defaultSettings);
  if (globalThis.archiveLoreFork && migrateArchiveLoreTitleFormat(extension_settings.ArchiveLore)) {
    saveSettingsDebounced();
  }

  // Migration logic for versions 3-4: Add dynamic profile and clean up titleFormat
  const currentVersion = extension_settings.ArchiveLore.migrationVersion ?? 1;
  if (currentVersion < 4) {
    // Check if dynamic profile already exists (in case of partial migration)
    const hasBuiltinCurrentSTProfile =
      extension_settings.ArchiveLore.profiles?.some(
        (p) =>
          p?.isBuiltinCurrentST ||
          p?.useDynamicSTSettings ||
          (p?.connection?.api === "current_st" &&
            p?.name === "Current SillyTavern Settings"),
      );

    if (!hasBuiltinCurrentSTProfile) {
      // Add dynamic profile for existing installations
      if (!extension_settings.ArchiveLore.profiles) {
        extension_settings.ArchiveLore.profiles = [];
      }

      // Insert dynamic profile at the beginning of the array
      const dynamicProfile = {
        name: "Current SillyTavern Settings",
        isBuiltinCurrentST: true,
        connection: {
          api: "current_st",
        },
        preset: "",
        constVectMode: "link",
        position: 1,
        orderMode: "auto",
        orderValue: 100,
        preventRecursion: false,
        delayUntilRecursion: false,
      };

      extension_settings.ArchiveLore.profiles.unshift(dynamicProfile);

      // Adjust default profile index since we inserted at the beginning
      if (extension_settings.ArchiveLore.defaultProfile !== undefined) {
        extension_settings.ArchiveLore.defaultProfile += 1;
      }

      console.log(
        __st_t_tag`${MODULE_NAME}: Added dynamic profile for existing installation (migration to v3)`,
      );
    }

    // Update migration version
    extension_settings.ArchiveLore.migrationVersion = 4;
    saveSettingsDebounced();
  }

  // If this is a fresh install (no profiles), create default profile that dynamically uses ST settings
  if (
    !extension_settings.ArchiveLore.profiles ||
    extension_settings.ArchiveLore.profiles.length === 0
  ) {
    const dynamicProfile = {
      name: "Current SillyTavern Settings",
      isBuiltinCurrentST: true,
      connection: {
        api: "current_st",
      },
      preset: "",
      constVectMode: "link",
      position: 1,
      orderMode: "auto",
      orderValue: 100,
      preventRecursion: false,
      delayUntilRecursion: false,
    };

    extension_settings.ArchiveLore.profiles = [dynamicProfile];
    console.log(
      __st_t_tag`${MODULE_NAME}: Created dynamic profile for fresh installation`,
    );
  }

  const validationResult = validateSettings(extension_settings.ArchiveLore);

  // Also validate profiles structure
  const profileValidation = validateAndFixProfiles(
    extension_settings.ArchiveLore,
  );
  if (profileValidation.fixes.length > 0) {
    console.log(
      __st_t_tag`${MODULE_NAME}: Applied profile fixes:`,
      profileValidation.fixes,
    );
    saveSettingsDebounced();
  }

  return validationResult;
}

/**
 * Validate settings structure and fix any issues
 */
function validateSettings(settings) {
  if (!settings.profiles || settings.profiles.length === 0) {
    // Avoid creating [undefined]; allow downstream validator to create a proper dynamic profile.
    settings.profiles = [];
    settings.defaultProfile = 0;
  }

  if (settings.defaultProfile >= settings.profiles.length) {
    settings.defaultProfile = 0;
  }

  if (!settings.moduleSettings) {
    settings.moduleSettings = deepClone(defaultSettings.moduleSettings);
  }

  normalizeDefaultSidePromptSetKeys(settings.moduleSettings);
  settings.moduleSettings.sidePromptVersioningEnabled = settings.moduleSettings.sidePromptVersioningEnabled === true;

  // Validate maxTokens and fall back to the app default when unset or invalid.
  // A value of 0 is intentional: it means "inherit SillyTavern's Chat Completion setting".
  if (settings.moduleSettings.maxTokens === undefined || settings.moduleSettings.maxTokens === null) {
    settings.moduleSettings.maxTokens = DEFAULT_MAX_TOKENS;
  } else {
    const mt = Number.parseInt(settings.moduleSettings.maxTokens, 10);
    settings.moduleSettings.maxTokens =
      Number.isFinite(mt) && mt >= 0 ? mt : DEFAULT_MAX_TOKENS;
  }

  if (
    !settings.moduleSettings.tokenWarningThreshold ||
    settings.moduleSettings.tokenWarningThreshold < 1000
  ) {
    settings.moduleSettings.tokenWarningThreshold = 50000;
  }

  settings.moduleSettings.defaultMemoryCount = clampInt(settings.moduleSettings.defaultMemoryCount ?? 0, 0, 7);
  if (
    settings.moduleSettings.unhiddenEntriesCount === undefined ||
    settings.moduleSettings.unhiddenEntriesCount === null
  ) {
    settings.moduleSettings.unhiddenEntriesCount = 2;
  }

  // Discard retired preferences; collection is always explicitly requested.
  let retiredSettingsChanged = false;
  for (const key of ["archiveLoreShowSceneButtons","showNotifications","showFloatingClipButton","memoryBoundaryMode","memoryBoundaryButtonPosition","narratorCastDrawerPosition","narratorCastDrawerCollapsed","unhideBeforeMemory","refreshEditor","manualModeEnabled","allowSceneOverlap","autoRollbackEnabled","autoRollbackApplyToBranches","autoRollbackUpdateLastProcessed","autoRollbackDeleteLastMemory","autoRollbackRestorePreviousSidePrompts",'alwaysUseDefault','autoSummaryEnabled','autoSummaryInterval','autoSummaryTriggerMode','autoSummaryTokenThreshold','autoSummaryBuffer','automaticMemoryReminders','automaticMemoryReminderInterval','manualMemoryReminders','manualMemoryReminderInterval','autoAcceptGroupParticipants','characterAwareMemories','useSeparateGroupSidePrompts']) {
    if (Object.hasOwn(settings.moduleSettings, key)) { delete settings.moduleSettings[key]; retiredSettingsChanged = true; }
  }
  if (retiredSettingsChanged) saveSettingsDebounced();

  if (settings.moduleSettings.showConsolidationPreviews === undefined) {
    settings.moduleSettings.showConsolidationPreviews = false;
  }

  delete settings.moduleSettings.archiveLoreLayout;
  delete settings.moduleSettings.memoryAssistanceMode;
  delete settings.moduleSettings.clipReviewAlwaysAfterMemory;

  // Validate auto-create lorebook setting - always defaults to false
  if (settings.moduleSettings.autoCreateLorebook === undefined) {
    settings.moduleSettings.autoCreateLorebook = false;
  }
  if (settings.moduleSettings.copyMemoryBooksOnBranch === undefined) {
    settings.moduleSettings.copyMemoryBooksOnBranch = true;
  }

  for (const key of ["characterAwareMemories", "useSeparateGroupSidePrompts"]) {
    if (settings.moduleSettings[key] === undefined) settings.moduleSettings[key] = true;
  }

  // Validate lorebook name template
  if (!settings.moduleSettings.lorebookNameTemplate) {
    settings.moduleSettings.lorebookNameTemplate = "LTM - {{char}} - {{chat}}";
  }

  if (
    typeof settings.moduleSettings.compactionPromptTemplate !== "string" ||
    settings.moduleSettings.compactionPromptTemplate.replace(/\r\n?/g, "\n") ===
      DEFAULT_COMPACTION_PROMPT_TEMPLATE.replace(/\r\n?/g, "\n")
  ) {
    settings.moduleSettings.compactionPromptTemplate = "";
  }

  settings.moduleSettings.compactionProfileIndex = clampInt(
    readIntInput(
      { value: settings.moduleSettings.compactionProfileIndex },
      settings.defaultProfile ?? 0,
    ),
    0,
    Math.max(0, settings.profiles.length - 1),
  );

  const legacyOrderMode =
    settings.moduleSettings.summaryOrderMode ??
    settings.moduleSettings.arcOrderMode ??
    "auto";
  const legacyOrderValue =
    settings.moduleSettings.summaryOrderValue ??
    settings.moduleSettings.arcOrderValue ??
    100;
  const legacyReverseStart =
    settings.moduleSettings.summaryReverseStart ??
    settings.moduleSettings.arcReverseStart ??
    9999;

  const som = String(legacyOrderMode || "").toLowerCase();
  settings.moduleSettings.summaryOrderMode =
    som === "manual" || som === "reverse" ? som : "auto";
  settings.moduleSettings.summaryOrderValue = clampInt(
    Number.isFinite(Number(legacyOrderValue))
      ? Math.trunc(Number(legacyOrderValue))
      : 100,
    0,
    9999,
  );
  settings.moduleSettings.summaryReverseStart = clampInt(
    Number.isFinite(Number(legacyReverseStart))
      ? Math.trunc(Number(legacyReverseStart))
      : 9999,
    100,
    9999,
  );

  settings.moduleSettings.summaryEntrySettings = normalizeLorebookEntrySettings(
    {
      ...(settings.moduleSettings.summaryEntrySettings || {}),
      orderMode:
        settings.moduleSettings.summaryEntrySettings?.orderMode ??
        settings.moduleSettings.summaryOrderMode,
      orderValue:
        settings.moduleSettings.summaryEntrySettings?.orderValue ??
        settings.moduleSettings.summaryOrderValue,
      reverseStart:
        settings.moduleSettings.summaryEntrySettings?.reverseStart ??
        settings.moduleSettings.summaryReverseStart,
    },
    defaultSettings.moduleSettings.summaryEntrySettings,
  );
  settings.moduleSettings.summaryOrderMode =
    settings.moduleSettings.summaryEntrySettings.orderMode;
  settings.moduleSettings.summaryOrderValue =
    settings.moduleSettings.summaryEntrySettings.orderValue;
  settings.moduleSettings.summaryReverseStart =
    settings.moduleSettings.summaryEntrySettings.reverseStart;

  settings.moduleSettings.arcOrderMode = settings.moduleSettings.summaryOrderMode;
  settings.moduleSettings.arcOrderValue = settings.moduleSettings.summaryOrderValue;
  settings.moduleSettings.arcReverseStart =
    settings.moduleSettings.summaryReverseStart;

  // Ensure mutual exclusion: both cannot be true at the same time

  // Migrate to version 2 if needed (JSON-based architecture)
  if (!settings.migrationVersion || settings.migrationVersion < 2) {
    console.log(
      __st_t_tag`${MODULE_NAME}: Migrating to JSON-based architecture (v2)`,
    );
    settings.migrationVersion = 2;
    // Update any old tool-based prompts to JSON prompts

  }

  return settings;
}

/**
 * Validate lorebook and return status with data
 */
export async function validateLorebook(skipAutoCreate = false) {
  return validateLorebookRequirement({
    skipAutoCreate,
    createContext: "chat",
  });
}

function normalizeCharacterFilterNamesForGroup(value) {
  const seen = new Set();
  const names = [];
  for (const item of Array.isArray(value) ? value : []) {
    const name = String(item || "").trim();
    if (!name || seen.has(name)) {
      continue;
    }
    seen.add(name);
    names.push(name);
  }
  return names;
}

function getAllManualGroupCharacterFilterNames(manualGroupLorebooks = null) {
  return normalizeCharacterFilterNamesForGroup(
    (manualGroupLorebooks?.members || [])
      .map((member) => member?.characterFilterName),
  );
}

function ensureGroupMemoryParticipantFilters(memoryResult, manualGroupLorebooks = null) {
  const allNames = getAllManualGroupCharacterFilterNames(manualGroupLorebooks);
  const existing = normalizeCharacterFilterNamesForGroup(
    memoryResult?.metadata?.characterFilterNames,
  ).filter((name) => allNames.length === 0 || allNames.includes(name));
  const names = existing.length > 0
    ? existing
    : allNames;

  if (memoryResult && typeof memoryResult === "object") {
    memoryResult.metadata = {
      ...(memoryResult.metadata || {}),
      characterFilterNames: names,
    };
  }

  return names;
}

function getNextCanonicalMemoryNumber(lorebookData) {
  const entries = identifyMemoryEntries(lorebookData);
  let maxNumber = 0;
  for (const entry of entries) {
    const number = Number(entry?.number);
    if (Number.isFinite(number) && number > maxNumber) {
      maxNumber = number;
    }
  }
  return maxNumber + 1;
}

function sanitizeInclusionGroupPart(value, fallback = "Memory") {
  const sanitized = String(value || "")
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return sanitized || fallback;
}

function normalizeExtensionKey(value) {
  const lastSegment = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\\/g, "/")
    .split("/")
    .filter(Boolean)
    .pop();
  return String(lastSegment || "").replace(/^third-party\//, "");
}

function isStloExtensionKey(value) {
  const normalized = normalizeExtensionKey(value);
  return (
    STLO_EXTENSION_KEYS.has(normalized) ||
    normalized.includes("lorebookordering") ||
    normalized.includes("lorebook-ordering")
  );
}

function collectDisabledExtensionKeys(settingsRoot) {
  const disabled = new Set();
  if (!settingsRoot || typeof settingsRoot !== "object") {
    return disabled;
  }

  const candidates = [
    settingsRoot.disabledExtensions,
    settingsRoot.disabled_extensions,
    settingsRoot.disabledExtensionNames,
    settingsRoot.disabled_extension_names,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      for (const item of candidate) {
        disabled.add(normalizeExtensionKey(item));
      }
    } else if (candidate && typeof candidate === "object") {
      for (const [key, value] of Object.entries(candidate)) {
        if (value) {
          disabled.add(normalizeExtensionKey(key));
        }
      }
    }
  }

  return disabled;
}

function getStloExtensionState() {
  const roots = [
    extension_settings,
    window?.extension_settings,
    window?.SillyTavern?.extensionSettings,
  ].filter(Boolean);
  const disabledKeys = new Set();
  const candidates = [];

  for (const root of roots) {
    for (const key of collectDisabledExtensionKeys(root)) {
      disabledKeys.add(key);
    }

    if (!root || typeof root !== "object") {
      continue;
    }

    for (const [key, value] of Object.entries(root)) {
      if (!isStloExtensionKey(key)) {
        continue;
      }

      candidates.push({ key, value });
    }
  }

  const globalInstalled = Boolean(
    window?.SillyTavernLorebookOrdering ||
    window?.LorebookOrdering ||
    window?.STLorebookOrdering ||
    window?.STLO ||
    document?.getElementById?.("lorebook_ordering_button"),
  );
  const installed = candidates.length > 0 || globalInstalled;
  if (!installed) {
    return { installed: false, enabled: false };
  }

  const disabledByKey = candidates.some((candidate) =>
    disabledKeys.has(normalizeExtensionKey(candidate.key)),
  );
  const disabledByAnyStloKey = Array.from(disabledKeys).some((key) =>
    isStloExtensionKey(key),
  );
  const disabledBySetting = candidates.some((candidate) =>
    candidate.value &&
    typeof candidate.value === "object" &&
    (candidate.value.enabled === false || candidate.value.disabled === true),
  );

  return {
    installed: true,
    enabled: !disabledByKey && !disabledByAnyStloKey && !disabledBySetting,
  };
}

async function syncStloCharacterFilterTargets(targets) {
  const safeTargets = Array.isArray(targets) ? targets : [];
  const lorebookNames = safeTargets.map((target) => target?.lorebookName);
  if (lorebookNames.length === 0) {
    return [];
  }

  return await withLorebookWriteLanes(lorebookNames, async () => {
    const results = [];
    for (const target of safeTargets) {
      const lorebookName = String(target?.lorebookName || "").trim();
      if (!lorebookName) continue;

      try {
        const lorebookData = await loadWorldInfo(lorebookName);
        if (!lorebookData) {
          throw new Error(translate(
            "Failed to load the selected lorebook.",
            "ArchiveLore_Error_FailedToLoadSelectedLorebook",
          ));
        }

        const result = applyStloCharacterFilters(
          lorebookData,
          target.characterNames,
        );
        if (result.changed) {
          await saveWorldInfo(lorebookName, lorebookData, true);
        }
        results.push({ lorebookName, ...result });
      } catch (error) {
        throw new Error(tr(
          "ArchiveLore_GroupCharacterLorebookStloSyncFailed",
          'Failed to update STLO character filters for "{{lorebookName}}": {{message}}',
          { lorebookName, message: error?.message || String(error) },
        ));
      }
    }
    return results;
  });
}

function removeLorebookEntryByUid(lorebookData, uid) {
  if (!lorebookData?.entries || uid === undefined || uid === null) {
    return false;
  }

  const uidString = String(uid);
  if (Object.prototype.hasOwnProperty.call(lorebookData.entries, uidString)) {
    delete lorebookData.entries[uidString];
    return true;
  }

  for (const [entryKey, entry] of Object.entries(lorebookData.entries)) {
    if (String(entry?.uid ?? "") === uidString) {
      delete lorebookData.entries[entryKey];
      return true;
    }
  }

  return false;
}

function removeLorebookEntriesByInclusionGroup(lorebookData, inclusionGroup) {
  if (!lorebookData?.entries || !inclusionGroup) {
    return false;
  }

  let removed = false;
  for (const [entryKey, entry] of Object.entries(lorebookData.entries)) {
    if (String(entry?.group ?? "") === String(inclusionGroup)) {
      delete lorebookData.entries[entryKey];
      removed = true;
    }
  }

  return removed;
}

function getMemoryWriteResultLorebookNames(addResult, fallbackName = '') {
  return Array.from(new Set([
    addResult?.lorebookName,
    ...(Array.isArray(addResult?.lorebookNames) ? addResult.lorebookNames : []),
    ...(Array.isArray(addResult?.copiedResults) ? addResult.copiedResults.map(result => result?.lorebookName) : []),
    fallbackName,
  ].map(name => String(name || '').trim()).filter(Boolean)));
}

function formatManualGroupMemberNames(members, fallback = "{{char}}") {
  const sourceMembers = Array.isArray(members)
    ? members
    : (members ? [members] : []);
  const names = sourceMembers
    .map((member) => String(member?.name || member?.characterFilterName || "").trim())
    .filter(Boolean);
  if (names.length === 0) {
    return fallback;
  }
  if (names.length === 1) return names[0];
  try {
    return new Intl.ListFormat(getCurrentLocale?.() || "en", {
      style: "long",
      type: "conjunction",
    }).format(names);
  } catch {
    return names.join(", ");
  }
}

async function getManualGroupConsolidationLorebooks(primaryLorebookName, lorebookData) {
  return [{role:'group',lorebookName:primaryLorebookName,lorebookData,member:null,members:[],sameLorebook:false}];
}

async function confirmPartialGroupConsolidation(readyItems, skippedItems, targetLabel) {
  if (!Array.isArray(skippedItems) || skippedItems.length === 0) {
    return true;
  }

  const readyList = readyItems
    .map((item) => `<li>${escapeHtml(item.lorebookName)} (${item.count})</li>`)
    .join("");
  const skippedList = skippedItems
    .map((item) => `<li>${escapeHtml(item.lorebookName)} (${item.count}/${item.requiredMin})</li>`)
    .join("");
  const content = `
    <h3>${escapeHtml(translate("Some lorebooks are below the threshold", "ArchiveLore_GroupConsolidation_PartialTitle"))}</h3>
    <p>${escapeHtml(tr("ArchiveLore_GroupConsolidation_PartialDesc", "Some bound lorebooks do not have enough eligible entries to create a {{targetLabel}}. Continue with the ready lorebooks?", { targetLabel }))}</p>
    <div class="world_entry_form_control">
      <strong>${escapeHtml(translate("Ready", "ArchiveLore_Ready"))}</strong>
      <ul>${readyList}</ul>
      <strong>${escapeHtml(translate("Skipped", "ArchiveLore_Skipped"))}</strong>
      <ul>${skippedList}</ul>
    </div>
  `;
  const popup = new Popup(DOMPurify.sanitize(content), POPUP_TYPE.CONFIRM, "", {
    okButton: translate("Continue", "ArchiveLore_Continue"),
    cancelButton: translate("Cancel", "ArchiveLore_Cancel"),
  });
  return await popup.show() === POPUP_RESULT.AFFIRMATIVE;
}

function getEntryCanonicalNumber(entry) {
  if (!entry || typeof entry !== "object") return null;
  const direct = Number(entry.ARCHIVE_LORE_canonicalMemoryNumber ?? entry.ARCHIVE_LORE_memoryNumber);
  if (Number.isFinite(direct) && direct > 0) return Math.trunc(direct);
  const title = String(entry.comment || "");
  const bracket = title.match(/\[(\d+)\]/);
  if (bracket) return Number(bracket[1]);
  const leading = title.match(/^(\d+)[\s-]/);
  if (leading) return Number(leading[1]);
  return null;
}

function withCharacterGapMarkers(entries, groupLorebookData, memberOrMembers) {
  const selectedEntries = Array.isArray(entries) ? entries : [];
  const members = Array.isArray(memberOrMembers)
    ? memberOrMembers.filter(Boolean)
    : (memberOrMembers ? [memberOrMembers] : []);
  if (members.length === 0 || selectedEntries.length === 0) {
    return selectedEntries;
  }

  const selectedNumbers = selectedEntries
    .map(getEntryCanonicalNumber)
    .filter((number) => Number.isFinite(number) && number > 0);
  if (selectedNumbers.length < 2) {
    return selectedEntries;
  }

  const minNumber = Math.min(...selectedNumbers);
  const maxNumber = Math.max(...selectedNumbers);
  const selectedSet = new Set(selectedNumbers.map(Number));
  const groupNumbers = identifyMemoryEntries(groupLorebookData)
    .map((item) => Number(item.number))
    .filter((number) => Number.isFinite(number) && number >= minNumber && number <= maxNumber);
  const markerNumbers = groupNumbers.filter((number) => !selectedSet.has(number));
  if (markerNumbers.length === 0) {
    return selectedEntries;
  }

  const characterName = formatManualGroupMemberNames(members);
  const markerText = tr(
    "ArchiveLore_GroupConsolidation_GapPrompt",
    "Some summaries are omitted because {{characterName}} did not participate in them. Treat each omission as a chronological gap, not as context the listed character or characters should know.",
    { characterName },
  );
  const markerKey = members
    .map((member) => String(member?.key || member?.characterFilterName || member?.name || "").trim())
    .filter(Boolean)
    .join("-");
  const markers = markerNumbers.map((number) => ({
    __stmbGapMarker: true,
    id: `gap-${markerKey || characterName}-${number}`,
    order: number - 0.5,
    title: tr(
      "ArchiveLore_GroupConsolidation_GapTitle",
      "Skipped summaries before {{number}}",
      { number: String(number).padStart(3, "0") },
    ),
    content: markerText,
  }));

  return [...selectedEntries, ...markers].sort((a, b) => {
    const aOrder = a.__stmbGapMarker ? a.order : getEntryCanonicalNumber(a) || 0;
    const bOrder = b.__stmbGapMarker ? b.order : getEntryCanonicalNumber(b) || 0;
    return aOrder - bOrder;
  });
}

async function withLorebookWriteLanes(lorebookNames, task) {
  const names = Array.from(new Set(
    (Array.isArray(lorebookNames) ? lorebookNames : [])
      .map((name) => String(name || "").trim())
      .filter(Boolean),
  )).sort((a, b) => a.localeCompare(b));

  const runAt = async (index) => {
    if (index >= names.length) {
      return await task();
    }
    return await withStmbWriteLane(
      { type: "lorebook", name: names[index] },
      () => runAt(index + 1),
    );
  };

  return await runAt(0);
}

/**
 * Extract and validate settings from confirmation popup or defaults
 */
async function showAndGetMemorySettings(
  sceneData,
  lorebookValidation,
  selectedProfileIndex = null,
  options = {},
) {
  const settings = simpleSettings(initializeSettings());
  const tokenThreshold = settings.moduleSettings.tokenWarningThreshold ?? 30000;

  let confirmationResult = null;

    // Use the selected profile when provided; otherwise use the default profile without confirmation.
    const profileIndex =
      selectedProfileIndex !== null
        ? selectedProfileIndex
        : settings.defaultProfile;
    const selectedProfile = settings.profiles[profileIndex] || settings.profiles[settings.defaultProfile];
    confirmationResult = {
      confirmed: true,
      profileSettings: {
        ...selectedProfile,
        effectivePrompt: await getEffectivePromptAsync(selectedProfile),
      },
      advancedOptions: {
        memoryCount: clampInt(settings.moduleSettings.defaultMemoryCount ?? 0, 0, 7),
        overrideSettings: false,
      },
    };

  // Build effective connection settings
  const { profileSettings, advancedOptions } = confirmationResult;

  // Resolve a preset once per run, including all size probes and queued work.
  if(!profileSettings.prompt?.trim())profileSettings.prompt=profileSettings.effectivePrompt;

  // Check if this profile should dynamically use ST settings
  if (
    profileSettings?.connection?.api === "current_st" ||
    advancedOptions.overrideSettings
  ) {
    const currentApiInfo = getCurrentApiInfo();
    const currentSettings = getUIModelSettings();

    profileSettings.effectiveConnection = {
      api: currentApiInfo.completionSource || "openai",
      model: currentSettings.model || "",
      temperature: currentSettings.temperature ?? 0.7,
    };

    if (profileSettings.useDynamicSTSettings) {
      console.log(
        "ArchiveLore: Using dynamic ST settings profile - current settings:",
        profileSettings.effectiveConnection,
      );
    } else {
      console.log(
        "ArchiveLore: Using current SillyTavern settings override for memory creation",
      );
    }
  } else {
    profileSettings.effectiveConnection = { ...profileSettings.connection };
    console.log(
      "ArchiveLore: Using profile connection settings for memory creation",
    );
  }

  return {
    profileSettings,
    summaryCount: advancedOptions.memoryCount ?? 0,
    tokenThreshold,
    settings,
  };
}

function getCurrentLorebookEditorName() {
  const index = Number($("#world_editor_select").val());
  if (Number.isInteger(index) && index >= 0 && world_names[index]) {
    return world_names[index];
  }
  return String($("#world_editor_select option:selected").text() || "").trim();
}

function getRegenerationDisabledMessage(eligibility) {
  switch (eligibility?.reason) {
    case "active-parent":
      return translate(
        "Delete the parent consolidation before regenerating this entry.",
        "ArchiveLore_Regeneration_BlockedByParent",
      );
    case "missing-sources":
    case "wrong-source-tier":
      return translate(
        "The complete set of source entries cannot be recovered.",
        "ArchiveLore_Regeneration_MissingSources",
      );
    case "missing-number":
      return translate(
        "The original memory number cannot be determined.",
        "ArchiveLore_Regeneration_MissingNumber",
      );
    case "missing-range":
      return translate(
        "The original chat range is missing or invalid.",
        "ArchiveLore_Regeneration_MissingRange",
      );
    case "invalid-sideprompt-snapshot":
      return translate(
        "The saved side-prompt run snapshot is invalid. Run the side prompt again to replace it.",
        "ArchiveLore_SidePromptRegeneration_InvalidSnapshot",
      );
    case "missing-sideprompt-snapshot":
      return translate(
        "Run this side prompt once to enable regeneration.",
        "ArchiveLore_SidePromptRegeneration_MissingSnapshot",
      );
    default:
      return translate(
        "This entry cannot be regenerated.",
        "ArchiveLore_Regeneration_Unavailable",
      );
  }
}

function scheduleLorebookRegenerationActionsRefresh() {
  clearTimeout(lorebookRegenerationRefreshTimer);
  lorebookRegenerationRefreshTimer = setTimeout(() => {
    void refreshLorebookRegenerationActions();
  }, 80);
}

async function refreshLorebookRegenerationActions() {
  const lorebookName = getCurrentLorebookEditorName();
  const rows = Array.from(document.querySelectorAll("#world_popup_entries_list .world_entry"));
  if (!lorebookName || rows.length === 0) return;

  let lorebookData = null;
  try {
    lorebookData = await loadWorldInfo(lorebookName);
  } catch {
    return;
  }
  if (!lorebookData?.entries || lorebookName !== getCurrentLorebookEditorName()) return;

  const regenerationIndexes = buildRegenerationIndexes(lorebookData);
  for (const row of rows) {
    const uid = row.dataset.uid ?? row.getAttribute("uid");
    const entry = getEntryByUid(lorebookData, uid, regenerationIndexes);
    const uidDisplay = row.querySelector(".world_entry_form_uid_value");
    if (!entry || !uidDisplay) continue;
    if (Object.hasOwn(entry, "ARCHIVE_LORE_clipReview")) continue;
    let eligibility = getRegenerationEligibility(entry, lorebookData, regenerationIndexes);
    const isSidePrompt = eligibility.kind === "sidePrompt" || isSidePromptEntryTitle(entry.comment);
    if (entry.archiveLoreMemory !== true && !isSidePrompt) continue;
    if (isSidePrompt && !Object.hasOwn(entry, SIDE_PROMPT_REGENERATION_METADATA_KEY)) {
      eligibility = { eligible: false, reason: "missing-sideprompt-snapshot" };
    }

    let button = row.querySelector(".archive-lore-regenerate-entry");
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.className = "menu_button archive-lore-regenerate-entry";
      button.innerHTML = '<i class="fa-solid fa-rotate-right"></i> <span></span>';
      uidDisplay.insertAdjacentElement("afterend", button);
    }
    button.dataset.lorebookName = lorebookName;
    button.dataset.entryUid = String(uid);
    button.dataset.entryKind = isSidePrompt ? "sidePrompt" : "memory";
    const buttonText = isSidePrompt
      ? translate("Regenerate side prompt", "ArchiveLore_SidePromptRegeneration_Button")
      : translate("Regenerate memory", "ArchiveLore_Regeneration_Button");
    const buttonLabel = button.querySelector("span");
    if (buttonLabel && buttonLabel.textContent !== buttonText) {
      buttonLabel.textContent = buttonText;
    }
    button.disabled = !eligibility.eligible;
    button.title = eligibility.eligible
      ? translate(
          "Generate a replacement using current settings. Approval is always required.",
          "ArchiveLore_Regeneration_ButtonTooltip",
        )
      : getRegenerationDisabledMessage(eligibility);
  }
}

function initializeLorebookRegenerationObserver() {
  if (lorebookRegenerationObserver) return;
  const observerRoot = document.querySelector("#world_popup_entries_list");
  if (!observerRoot) return;
  lorebookRegenerationObserver = new MutationObserver(scheduleLorebookRegenerationActionsRefresh);
  lorebookRegenerationObserver.observe(observerRoot, { childList: true, subtree: true });
  $("#world_editor_select").on("change.archive-lore-regeneration", scheduleLorebookRegenerationActionsRefresh);
  scheduleLorebookRegenerationActionsRefresh();
}

function cleanupLorebookRegenerationObserver() {
  lorebookRegenerationObserver?.disconnect();
  lorebookRegenerationObserver = null;
  clearTimeout(lorebookRegenerationRefreshTimer);
  lorebookRegenerationRefreshTimer = null;
  $("#world_editor_select").off(".archive-lore-regeneration");
}

function fingerprintChatRange(start, end) {
  return fingerprintRegenerationValue(
    chat.slice(start, end + 1).map((message, offset) => ({
      messageId: start + offset,
      message,
    })),
  );
}

async function showRegenerationVisibilityGuidance(start, end) {
  const body = tr('ArchiveLore_UnhideRangeManually', 'Messages {{start}}–{{end}} are hidden. Run /unhide {{start}}-{{end}} in chat, then try again.', { start, end });
  const content = '<h3>' + escapeHtml(translate('No visible messages in the original range', 'ArchiveLore_Regeneration_NoVisibleTitle')) + '</h3><p>' + escapeHtml(body) + '</p>';
  await markStmbPopup(new Popup(content, POPUP_TYPE.TEXT, '', {okButton:false,cancelButton:translate('Close','ArchiveLore_Close')})).show();
}

function getCurrentChatLorebookNames(settings, route = getArchiveLoreBookRoute()) {
  const names = new Set();
  const add = value => {
    const name = String(value || "").trim();
    if (name) names.add(name);
  };
  add(route ? route.name : chat_metadata?.[METADATA_KEY]);
  const markers = getSceneMarkers() || {};

  const context = getCurrentMemoryBooksContext();

  return names;
}

async function findLinkedManualGroupEntries(lorebookName, entry) {
  if (!hasLinkedManualGroupMetadata(entry)) return [];

  const markers = getSceneMarkers() || {};
  const groupSnapshot = ({ bindings: {} });

  const candidates = new Set([
    String(entry?.ARCHIVE_LORE_canonicalLorebook || "").trim(),
    String(markers.manualLorebook || "").trim(),
    ...Object.values(groupSnapshot.bindings || {})
      .map(value => String(value || "").trim()),

  ]);
  candidates.delete("");

  const linked = [];
  for (const candidateName of candidates) {
    try {
      const candidateData = await loadWorldInfo(candidateName);
      const matches = Object.entries(candidateData?.entries || {})
        .filter(([entryKey, candidate]) => {
          const candidateUid = String(candidate?.uid ?? entryKey);
          if (candidateName === lorebookName && candidateUid === String(entry?.uid ?? "")) {
            return false;
          }
          return isLinkedManualGroupEntry(entry, candidate, lorebookName);
        });
      for (const [entryKey, candidateEntry] of matches) {
        linked.push({
          lorebookName: candidateName,
          entryUid: String(candidateEntry?.uid ?? entryKey),
        });
      }
    } catch {}
  }
  return linked;
}

async function showGroupRegenerationScopePopup(linkedEntries) {
  const count = Array.isArray(linkedEntries) ? linkedEntries.length : 0;
  const content = DOMPurify.sanitize(`
    <h3>${escapeHtml(translate("Regenerate linked group memory", "ArchiveLore_Regeneration_GroupChoiceTitle"))}</h3>
    <p>${escapeHtml(tr(
      "ArchiveLore_Regeneration_GroupChoiceBody",
      "This group-chat memory has {{count}} linked character entries. What should be regenerated?",
      { count },
    ))}</p>
  `);
  const popup = new Popup(content, POPUP_TYPE.TEXT, "", {
    okButton: false,
    cancelButton: translate("Cancel", "ArchiveLore_Cancel"),
    customButtons: [
      {
        text: translate(
          "Regenerate this entry only",
          "ArchiveLore_Regeneration_GroupChoiceEntryOnly",
        ),
        result: POPUP_RESULT.CUSTOM1,
        classes: ["menu_button"],
      },
      {
        text: translate(
          "Regenerate this entry and the characters' entries",
          "ArchiveLore_Regeneration_GroupChoiceAll",
        ),
        result: POPUP_RESULT.CUSTOM2,
        classes: ["menu_button"],
      },
    ],
  });
  markStmbPopup(popup);
  const result = await popup.show();
  if (result === POPUP_RESULT.CUSTOM1) return "entry";
  if (result === POPUP_RESULT.CUSTOM2) return "all";
  return "cancel";
}

function getCurrentSummaryTitleFormat(tier) {
  return Number(tier) === 1
    ? extension_settings?.ArchiveLore?.arcTitleFormat || getDefaultSummaryTitleFormat(tier)
    : getDefaultSummaryTitleFormat(tier);
}

async function prepareBaseRegenerationDraft(lorebookName, lorebookData, entry, eligibility, options = {}) {
  const settings = initializeSettings();
  const currentSceneRequest = createSceneRequest(eligibility.sceneStart, eligibility.sceneEnd);
  if (!isRegenerationSourceChatCurrent(
    entry,
    lorebookName,
    currentSceneRequest.chatId,
    getCurrentChatLorebookNames(settings),
  )) {
    throw new Error(translate(
      "This memory does not belong to the current chat. Open its source chat before regenerating it.",
      "ArchiveLore_Regeneration_WrongChat",
    ));
  }
  if (!validateSceneMemoryRange(eligibility.sceneStart, eligibility.sceneEnd)) return null;

  const visibility = await preflightRegenerationVisibility({
    messages: chat,
    start: eligibility.sceneStart,
    end: eligibility.sceneEnd,
    });
  if (!visibility.ok) {
    if (visibility.error) {
      console.warn("ArchiveLore: regeneration /unhide failed:", visibility.error);
    }
    await showRegenerationVisibilityGuidance(eligibility.sceneStart, eligibility.sceneEnd);
    return null;
  }

  const compiledScene = compileScene(currentSceneRequest,{messageIndices:simpleDateMessageIndices(entry)});
  const sceneValidation = validateCompiledScene(compiledScene);
  if (!sceneValidation.valid) {
    throw new Error(`Scene compilation failed: ${sceneValidation.errors.join(", ")}`);
  }
  const sourceChatFingerprint = fingerprintChatRange(
    eligibility.sceneStart,
    eligibility.sceneEnd,
  );
  let effectiveSettings = options.regenerationSettings || null;
  if (!effectiveSettings) {
    const sceneStats = await getSceneStats(compiledScene);
    const sceneData = {
      ...sceneStats,
      sceneStart: eligibility.sceneStart,
      sceneEnd: eligibility.sceneEnd,
      messageCount: compiledScene.messages.length,
    };
    const availableContext = selectPreviousMemoryContext(
      lorebookData,
      entry.uid,
      Number.MAX_SAFE_INTEGER,
    ).actualCount;
    effectiveSettings = await showAndGetMemorySettings(
      sceneData,
      { valid: true, name: lorebookName, data: lorebookData },
      null,
      {
        availableMemories: availableContext,
        fetchPreviousSummaries: count => selectPreviousMemoryContext(lorebookData, entry.uid, count),
      },
    );
  }
  if (!effectiveSettings) return null;

  const { profileSettings, summaryCount, tokenThreshold } = effectiveSettings;
  const preparedProfileSettings = options.snapshotProfile && !options.regenerationSettings
    ? await snapshotProfilePrompts(profileSettings, options.memoryBooksContext)
    : profileSettings;
  const fallbackTitleFormat = effectiveSettings.titleFormat || effectiveSettings.settings?.titleFormat;
  const context = options.memoryBooksContext || getCurrentMemoryBooksContext();
  const characterNames = Array.isArray(entry?.characterFilter?.names)
    ? entry.characterFilter.names.filter(Boolean)
    : [];
  const narratorOwnerIds = Array.isArray(entry?.ARCHIVE_LORE_narratorOwnerIds)
    ? entry.ARCHIVE_LORE_narratorOwnerIds.filter(Boolean)
    : [];
  const narratorParticipantIds = narratorOwnerIds.length > 0
    ? narratorOwnerIds
    : (Array.isArray(entry?.ARCHIVE_LORE_narratorParticipantIds) ? entry.ARCHIVE_LORE_narratorParticipantIds.filter(Boolean) : []);

  compiledScene.metadata = {
    ...(compiledScene.metadata || {}),
    groupName: context?.groupName || compiledScene.metadata?.groupName,
    stmbPromptTarget: characterNames.length === 1 || narratorOwnerIds.length === 1
      ? "character"
      : context?.isMultiCharacter ? "group" : "character",
    characterFilterNames: characterNames,
    narratorParticipantIds,
    ...({}),
  };

  compiledScene.previousSummariesContext = selectPreviousMemoryContext(
    lorebookData,
    entry.uid,
    summaryCount,
  ).summaries;

  return {
    kind: "memory",
    compiledScene,
    profileSettings: preparedProfileSettings,
    tokenThreshold,
    fallbackTitleFormat,
    regenerationSettings: {
      profileSettings: preparedProfileSettings,
      summaryCount,
      tokenThreshold,
      titleFormat: fallbackTitleFormat,
    },
    sequenceNumber: eligibility.sequenceNumber,
    sourceUids: [],
    sourceFingerprints: {},
    sourceChatRange: {
      start: eligibility.sceneStart,
      end: eligibility.sceneEnd,
    },
    sourceChatFingerprint,
  };
}

async function generateBaseRegenerationDraft(prepared, task) {
  const isQueued = typeof task.throwIfCancelled === "function";
  if (!isQueued) {
    toastr.info(
      translate("Regenerating memory...", "ArchiveLore_Regeneration_Working"),
      "ArchiveLore",
      { timeOut: 0 },
    );
  }
  // Direct regeneration uses the legacy global profile hook. Queued generation
  // follows the existing queued-memory path and relies on its captured profile.
  if (!isQueued) {
    currentProfile = prepared.profileSettings;
  }
  const memoryResult = await createMemory(prepared.compiledScene, prepared.profileSettings, {
    tokenWarningThreshold: prepared.tokenThreshold,
    signal: task.signal,
  });
  task.throwIfStopped?.();
  task.throwIfCancelled?.();
  const titleFormat = memoryResult.titleFormat ||
    prepared.profileSettings.titleFormat ||
    prepared.fallbackTitleFormat;
  return {
    generatedTitle: String(memoryResult.extractedTitle || "").trim(),
    generatedContent: String(memoryResult.content || "").trim(),
    generatedKeywords: Array.isArray(memoryResult.suggestedKeys) ? memoryResult.suggestedKeys : [],
    formatTitle: semanticTitle => generateEntryTitleAtNumber(
      titleFormat,
      { ...memoryResult, extractedTitle: semanticTitle },
      prepared.sequenceNumber,
      { forceNumber: true },
    ),
    sourceUids: prepared.sourceUids,
    sourceFingerprints: prepared.sourceFingerprints,
    sourceChatRange: prepared.sourceChatRange,
    sourceChatFingerprint: prepared.sourceChatFingerprint,
  };
}

async function prepareConsolidationRegenerationDraft(lorebookData, eligibility, options = {}) {
  const sources = eligibility.sourceUids.map(uid => getEntryByUid(lorebookData, uid));
  const sourceFingerprints = Object.fromEntries(
    sources.map(source => [String(source.uid), fingerprintRegenerationEntry(source)]),
  );
  const analysisOptions = buildConsolidationRegenerationOptions(sources.length, eligibility.tier, eligibility.manualCompression);
  let profileSettings = null;
  if (options.snapshotProfile) {
    const settings = initializeSettings();
    profileSettings = await snapshotProfilePrompts(
      settings.profiles?.[settings.defaultProfile] || null,
      options.memoryBooksContext,
    );
    analysisOptions.promptText = await ArcPrompts.getPrompt(
      CONSOLIDATION_REGENERATION_PRESET_KEY,
    );
  }
  return {
    kind: "consolidation",
    sources,
    ...(eligibility.manualCompression ? { manualCompression: true } : { tier: eligibility.tier }),
    sequenceNumber: eligibility.sequenceNumber,
    titleFormat: eligibility.manualCompression ? null : getCurrentSummaryTitleFormat(eligibility.tier),
    analysisOptions,
    profileSettings,
    sourceUids: [...eligibility.sourceUids],
    sourceFingerprints,
    sourceChatRange: null,
    sourceChatFingerprint: null,
  };
}

async function generateConsolidationRegenerationDraft(prepared, task) {
  if (typeof task.throwIfCancelled !== "function") {
    toastr.info(
      translate("Regenerating consolidation...", "ArchiveLore_Regeneration_WorkingConsolidation"),
      "ArchiveLore",
      { timeOut: 0 },
    );
  }
  const analysis = await runSummaryAnalysisSequential(
    prepared.sources,
    prepared.analysisOptions,
    prepared.profileSettings,
  );
  task.throwIfStopped?.();
  task.throwIfCancelled?.();
  const candidates = Array.isArray(analysis?.summaryCandidates)
    ? analysis.summaryCandidates
    : [];
  if (candidates.length !== 1) {
    throw new Error(translate(
      "Single Consolidation Analysis must generate exactly one consolidation.",
      "ArchiveLore_Regeneration_SingleResultRequired",
    ));
  }
  const candidate = candidates[0];
  const titleFormat = prepared.titleFormat;
  return {
    generatedTitle: String(candidate.title || "").trim(),
    generatedContent: String(candidate.summary || "").trim(),
    generatedKeywords: Array.isArray(candidate.keywords) ? candidate.keywords : [],
    formatTitle: semanticTitle => prepared.manualCompression ? getCompressionTitle(semanticTitle) : formatSummaryTitle(
      prepared.tier,
      titleFormat,
      semanticTitle,
      prepared.sequenceNumber,
    ),
    sourceUids: prepared.sourceUids,
    sourceFingerprints: prepared.sourceFingerprints,
    sourceChatRange: prepared.sourceChatRange,
    sourceChatFingerprint: prepared.sourceChatFingerprint,
  };
}

async function prepareSidePromptRegenerationDraft(entry, eligibility, options = {}) {
  const settings = initializeSettings();
  const currentSceneRequest = createSceneRequest(eligibility.sceneStart, eligibility.sceneEnd);
  if (String(eligibility.snapshot.chatId) !== String(currentSceneRequest.chatId || "")) {
    throw new Error(translate(
      "This side prompt does not belong to the current chat. Open its source chat before regenerating it.",
      "ArchiveLore_SidePromptRegeneration_WrongChat",
    ));
  }
  if (!validateSceneMemoryRange(eligibility.sceneStart, eligibility.sceneEnd)) return null;

  const visibility = await preflightRegenerationVisibility({
    messages: chat,
    start: eligibility.sceneStart,
    end: eligibility.sceneEnd,
    });
  if (!visibility.ok) {
    if (visibility.error) {
      console.warn("ArchiveLore: side-prompt regeneration /unhide failed:", visibility.error);
    }
    await showRegenerationVisibilityGuidance(
      eligibility.sceneStart,
      eligibility.sceneEnd,
      "sidePrompt",
    );
    return null;
  }

  const compiledScene = compileScene(currentSceneRequest);
  const sceneValidation = validateCompiledScene(compiledScene);
  if (!sceneValidation.valid) {
    throw new Error(`Scene compilation failed: ${sceneValidation.errors.join(", ")}`);
  }
  const sourceChatFingerprint = fingerprintChatRange(
    eligibility.sceneStart,
    eligibility.sceneEnd,
  );
  const preparedRun = options.snapshotProfile
    ? await prepareSidePromptRegenerationRun({
        snapshot: eligibility.snapshot,
        compiledScene,
      })
    : null;
  return {
    kind: "sidePrompt",
    entryTitle: String(entry.comment || ""),
    entryKeywords: Array.isArray(entry.key) ? [...entry.key] : [],
    snapshot: eligibility.snapshot,
    compiledScene,
    preparedRun,
    sourceUids: [],
    sourceFingerprints: {},
    sourceChatRange: {
      start: eligibility.sceneStart,
      end: eligibility.sceneEnd,
    },
    sourceChatFingerprint,
  };
}

async function generateSidePromptRegenerationDraft(prepared, task) {
  if (typeof task.throwIfCancelled !== "function") {
    toastr.info(
      translate(
        "Regenerating side prompt...",
        "ArchiveLore_SidePromptRegeneration_Working",
      ),
      "ArchiveLore",
      { timeOut: 0 },
    );
  }
  const generated = await generateSidePromptFromSnapshot({
    snapshot: prepared.snapshot,
    compiledScene: prepared.compiledScene,
    preparedRun: prepared.preparedRun,
    signal: task.signal,
  });
  task.throwIfStopped?.();
  task.throwIfCancelled?.();
  return {
    generatedTitle: prepared.entryTitle,
    generatedContent: generated.content,
    generatedKeywords: prepared.entryKeywords,
    formatTitle: () => prepared.entryTitle,
    sourceUids: prepared.sourceUids,
    sourceFingerprints: prepared.sourceFingerprints,
    sourceChatRange: prepared.sourceChatRange,
    sourceChatFingerprint: prepared.sourceChatFingerprint,
    contentOnly: true,
  };
}

async function prepareLorebookRegenerationDraft(lorebookName, lorebookData, entry, eligibility, options = {}) {
  options = { ...options, memoryBooksContext: options.memoryBooksContext || getCurrentMemoryBooksContext() };
  let prepared;
  if (eligibility.kind === "memory") {
    prepared = await prepareBaseRegenerationDraft(lorebookName, lorebookData, entry, eligibility, options);
  } else if (eligibility.kind === "sidePrompt") {
    prepared = await prepareSidePromptRegenerationDraft(entry, eligibility, options);
  } else {
    prepared = await prepareConsolidationRegenerationDraft(lorebookData, eligibility, options);
  }
  if (prepared) prepared.removeCharacterFilter = eligibility.kind !== "sidePrompt"
    && false;
  return prepared;
}

async function generateLorebookRegenerationDraft(prepared, task) {
  let draft;
  if (prepared.kind === "memory") {
    draft = await generateBaseRegenerationDraft(prepared, task);
  } else if (prepared.kind === "sidePrompt") {
    draft = await generateSidePromptRegenerationDraft(prepared, task);
  } else {
    draft = await generateConsolidationRegenerationDraft(prepared, task);
  }
  return { ...draft, removeCharacterFilter: prepared.removeCharacterFilter === true };
}

async function commitRegeneratedLorebookEntry({
  lorebookName,
  entryUid,
  targetFingerprint,
  sourceUids,
  sourceFingerprints,
  sourceChatRange,
  sourceChatFingerprint,
  review,
  contentOnly = false,
  removeCharacterFilter = false,
  refreshEditor = true,
}) {
  await withStmbWriteLane({ type: "lorebook", name: lorebookName }, async () => {
    if (
      sourceChatRange &&
      fingerprintChatRange(sourceChatRange.start, sourceChatRange.end) !== sourceChatFingerprint
    ) {
      throw new Error(translate(
        "The source chat messages changed while regeneration was running. Nothing was overwritten.",
        "ArchiveLore_Regeneration_ChatChanged",
      ));
    }
    const freshData = await loadWorldInfo(lorebookName);
    const freshEntry = getEntryByUid(freshData, entryUid);
    if (!freshEntry || fingerprintRegenerationEntry(freshEntry) !== targetFingerprint) {
      throw new Error(translate(
        "The target entry changed while regeneration was running. Nothing was overwritten.",
        "ArchiveLore_Regeneration_TargetChanged",
      ));
    }
    const eligibility = getRegenerationEligibility(freshEntry, freshData);
    if (!eligibility.eligible) {
      throw new Error(getRegenerationDisabledMessage(eligibility));
    }
    if (
      sourceUids.length > 0 &&
      JSON.stringify(eligibility.sourceUids) !== JSON.stringify(sourceUids)
    ) {
      throw new Error(translate(
        "The consolidation source set changed while regeneration was running. Nothing was overwritten.",
        "ArchiveLore_Regeneration_SourceChanged",
      ));
    }
    for (const sourceUid of sourceUids) {
      const source = getEntryByUid(freshData, sourceUid);
      if (!source || fingerprintRegenerationEntry(source) !== sourceFingerprints[sourceUid]) {
        throw new Error(translate(
          "A source entry changed while regeneration was running. Nothing was overwritten.",
          "ArchiveLore_Regeneration_SourceChanged",
        ));
      }
    }

    applyRegenerationReplacement(freshEntry, review, {
      sourceUids,
      lorebookData: freshData,
      contentOnly,
      removeCharacterFilter,
    });
    await saveWorldInfo(lorebookName, freshData, true);
    if (refreshEditor) {
      try {
        await Promise.resolve(reloadEditor(lorebookName));
      } catch (error) {
        console.warn("ArchiveLore: regenerated entry was saved, but the lorebook editor did not refresh:", error);
      }
    }
  });
}

async function executeQueuedLorebookRegenerationJob(job, jobContext) {
  const payload = job?.payload || {};
  const lorebookName = String(payload.lorebookName || job.lorebookName || "").trim();
  const entryUid = String(payload.entryUid || "").trim();
  const prepared = payload.prepared;
  if (!lorebookName || !entryUid || !prepared?.kind || !payload.originalEntry) {
    throw new Error("Regeneration job snapshot is incomplete.");
  }

  jobContext.setState("generating", { detail: job.detail });
  const draft = await generateLorebookRegenerationDraft(prepared, jobContext);
  jobContext.throwIfCancelled();

  const approval = await awaitStmbJobApproval(
    jobContext,
    {
      kind: "regenerationApproval",
      title: job.title,
      detail: job.detail,
      open: async () => {
        const review = await showRegenerationReviewPopup({
          originalEntry: payload.originalEntry,
          generatedTitle: draft.generatedTitle,
          generatedContent: draft.generatedContent,
          generatedKeywords: draft.generatedKeywords,
          formatTitle: draft.formatTitle,
          linkedLorebooks: payload.linkedLorebooks || [],
          contentOnly: draft.contentOnly === true,
        });
        return review.action === "replace"
          ? { decision: "accept", review }
          : { decision: "cancel" };
      },
    },
    { detail: job.detail },
  );
  if (approval?.decision === "cancel" || approval?.decision === "reject") {
    jobContext.patch({ state: "canceled", detail: "검토 중 취소됨" });
    return;
  }
  if (approval?.decision === "error") {
    throw approval.error || new Error("Regeneration approval failed.");
  }
  if (!approval?.review) {
    throw new Error("Regeneration approval did not include a replacement.");
  }

  jobContext.throwIfCancelled();
  jobContext.setState("saving", { detail: lorebookName });
  await commitRegeneratedLorebookEntry({
    lorebookName,
    entryUid,
    targetFingerprint: payload.targetFingerprint,
    sourceUids: draft.sourceUids,
    sourceFingerprints: draft.sourceFingerprints,
    sourceChatRange: draft.sourceChatRange,
    sourceChatFingerprint: draft.sourceChatFingerprint,
    review: approval.review,
    contentOnly: draft.contentOnly === true,
    removeCharacterFilter: draft.removeCharacterFilter === true,
    refreshEditor: payload.refreshEditor !== false,
  });
  jobContext.setResult({
    lorebookName,
    entryUid,
    entryTitle: approval.review.formattedTitle || payload.originalEntry.comment || "",
  });
}

async function handleLorebookEntryRegeneration(button) {
  const reminderChatKey = getStmbChatKey();
  const memoryBooksContext = getCurrentMemoryBooksContext();
  if (isProcessingMemory || isProcessingArc) {
    toastr.warning(
      translate("Memory generation is already in progress.", "ArchiveLore_ManualFix_InProgress"),
      "ArchiveLore",
    );
    return;
  }

  const lorebookName = String(button?.dataset?.lorebookName || "").trim();
  const entryUid = String(button?.dataset?.entryUid || "").trim();
  if (!lorebookName || !entryUid) return;
  const task = createStmbInFlightTask(`Regenerate:${lorebookName}:${entryUid}`);
  isProcessingMemory = true;
  isProcessingArc = true;
  button.disabled = true;
  const buttonLabel = button.querySelector("span");
  let entryKind = button?.dataset?.entryKind === "sidePrompt" ? "sidePrompt" : "memory";
  try {
    const lorebookData = await loadWorldInfo(lorebookName);
    const entry = getEntryByUid(lorebookData, entryUid);
    const eligibility = getRegenerationEligibility(entry, lorebookData);
    if (!eligibility.eligible) {
      throw new Error(getRegenerationDisabledMessage(eligibility));
    }
    entryKind = eligibility.kind;

    let linkedEntries = [];
    let regenerationScope = "entry";
    if (hasLinkedManualGroupMetadata(entry)) {
      linkedEntries = await findLinkedManualGroupEntries(lorebookName, entry);
      if (linkedEntries.length > 0 && isCanonicalLinkedGroupMemory(entry, lorebookName)) {
        regenerationScope = await showGroupRegenerationScopePopup(linkedEntries);
        if (regenerationScope === "cancel") return;
      }
    }

    if (buttonLabel) {
      buttonLabel.textContent = entryKind === "sidePrompt"
        ? translate(
            "Regenerating side prompt...",
            "ArchiveLore_SidePromptRegeneration_Working",
          )
        : translate(
            "Regenerating memory...",
            "ArchiveLore_Regeneration_Working",
          );
    }

    const requestedTargets = [{ lorebookName, entryUid, lorebookData, entry, eligibility }];
    if (regenerationScope === "all") {
      requestedTargets.push(...linkedEntries);
    }

    const preparedTargets = [];
    let regenerationSettings = null;
    for (const requestedTarget of requestedTargets) {
      const targetLorebookName = requestedTarget.lorebookName;
      const targetEntryUid = requestedTarget.entryUid;
      const targetLorebookData = requestedTarget.lorebookData || await loadWorldInfo(targetLorebookName);
      const targetEntry = requestedTarget.entry || getEntryByUid(targetLorebookData, targetEntryUid);
      const targetEligibility = requestedTarget.eligibility ||
        getRegenerationEligibility(targetEntry, targetLorebookData);
      if (!targetEligibility.eligible) {
        throw new Error(getRegenerationDisabledMessage(targetEligibility));
      }
      if (requestedTarget !== requestedTargets[0] && targetEligibility.kind !== "memory") {
        throw new Error(getRegenerationDisabledMessage(targetEligibility));
      }

      const prepared = await prepareLorebookRegenerationDraft(
        targetLorebookName,
        targetLorebookData,
        targetEntry,
        targetEligibility,
        {
          snapshotProfile: areStmbJobsEnabled(),
          regenerationSettings,
          memoryBooksContext,
        },
      );
      if (!prepared) return;
      regenerationSettings ||= prepared.regenerationSettings || null;
      preparedTargets.push({
        lorebookName: targetLorebookName,
        entryUid: targetEntryUid,
        entry: targetEntry,
        targetFingerprint: fingerprintRegenerationEntry(targetEntry),
        linkedLorebooks: regenerationScope === "entry"
          ? linkedEntries.map(linked => linked.lorebookName)
          : [],
        prepared,
      });
    }

    if (areStmbJobsEnabled()) {
      const chatRef = getCurrentStmbChatRef();
      for (const [targetIndex, target] of preparedTargets.entries()) {
        enqueueStmbJob({
          type: "regeneration",
          title: entryKind === "sidePrompt"
            ? translate("Regenerate side prompt", "ArchiveLore_SidePromptRegeneration_Button")
            : translate("Regenerate memory", "ArchiveLore_Regeneration_Button"),
          detail: String(target.entry.comment || ""),
          chatRef,
          chatKey: getStmbChatKey(chatRef),
          lorebookName: target.lorebookName,
          range: target.prepared.sourceChatRange
            ? {
                sceneStart: target.prepared.sourceChatRange.start,
                sceneEnd: target.prepared.sourceChatRange.end,
              }
            : null,
          payload: {
            lorebookName: target.lorebookName,
            entryUid: target.entryUid,
            targetFingerprint: target.targetFingerprint,
            originalEntry: deepClone(target.entry),
            linkedLorebooks: target.linkedLorebooks,
            refreshEditor: targetIndex === 0,
            prepared: target.prepared,
          },
        });
      }
      toastr.info(
        preparedTargets.length > 1
          ? tr(
              "ArchiveLore_Regeneration_JobsQueuedMany",
              "{{count}} linked memory regeneration jobs queued.",
              { count: preparedTargets.length },
            )
          : translate("Memory job queued.", "ArchiveLore_Jobs_MemoryQueued"),
        "ArchiveLore",
      );
      return;
    }

    const approvedTargets = [];
    for (const target of preparedTargets) {
      const draft = await generateLorebookRegenerationDraft(target.prepared, task);
      task.throwIfStopped();
      toastr.clear();

      const review = await showRegenerationReviewPopup({
        originalEntry: target.entry,
        generatedTitle: draft.generatedTitle,
        generatedContent: draft.generatedContent,
        generatedKeywords: draft.generatedKeywords,
        formatTitle: draft.formatTitle,
        linkedLorebooks: target.linkedLorebooks,
        contentOnly: draft.contentOnly === true,
      });
      if (review.action !== "replace") return;
      task.throwIfStopped();
      approvedTargets.push({ target, draft, review });
    }

    for (const { target, draft, review } of approvedTargets) {
      await commitRegeneratedLorebookEntry({
        lorebookName: target.lorebookName,
        entryUid: target.entryUid,
        targetFingerprint: target.targetFingerprint,
        sourceUids: draft.sourceUids,
        sourceFingerprints: draft.sourceFingerprints,
        sourceChatRange: draft.sourceChatRange,
        sourceChatFingerprint: draft.sourceChatFingerprint,
        review,
        contentOnly: draft.contentOnly === true,
        removeCharacterFilter: draft.removeCharacterFilter === true,
        refreshEditor: approvedTargets.length === 1,
      });
    }
    if (approvedTargets.length > 1) {
      try {
        await Promise.resolve(reloadEditor(lorebookName));
      } catch (error) {
        console.warn("ArchiveLore: linked entries were saved, but the group lorebook editor did not refresh:", error);
      }
    }
    toastr.success(
      approvedTargets.length > 1
        ? tr(
            "ArchiveLore_Regeneration_SuccessMany",
            "{{count}} linked memory entries regenerated successfully.",
            { count: approvedTargets.length },
          )
        : entryKind === "sidePrompt"
        ? translate(
            "Side prompt regenerated successfully.",
            "ArchiveLore_SidePromptRegeneration_Success",
          )
        : translate("Memory regenerated successfully.", "ArchiveLore_Regeneration_Success"),
      "ArchiveLore",
    );
  } catch (error) {
    if (!isStmbStopError(error)) {
      toastr.clear();
      console.error("ArchiveLore: entry regeneration failed:", error);
      const sidePromptError = error?.code === "ARCHIVE_LORE_SIDE_PROMPT_TEMPLATE_MISSING"
        ? translate(
            "The side-prompt template used for this run no longer exists.",
            "ArchiveLore_SidePromptRegeneration_MissingTemplate",
          )
        : error?.code === "ARCHIVE_LORE_SIDE_PROMPT_REGENERATION_BLANK"
          ? translate(
              "The regenerated side prompt was blank. Nothing was overwritten.",
              "ArchiveLore_SidePromptRegeneration_Blank",
            )
          : null;
      toastr.error(
        sidePromptError || error?.message || (entryKind === "sidePrompt"
          ? translate(
              "Side-prompt regeneration failed.",
              "ArchiveLore_SidePromptRegeneration_Failed",
            )
          : translate("Memory regeneration failed.", "ArchiveLore_Regeneration_Failed")),
        "ArchiveLore",
      );
    }
  } finally {
    currentProfile = null;
    isProcessingMemory = false;
    isProcessingArc = false;
    task.finish();

    button.disabled = false;
    if (buttonLabel) {
      buttonLabel.textContent = entryKind === "sidePrompt"
        ? translate(
            "Regenerate side prompt",
            "ArchiveLore_SidePromptRegeneration_Button",
          )
        : translate(
            "Regenerate memory",
            "ArchiveLore_Regeneration_Button",
          );
    }
    scheduleLorebookRegenerationActionsRefresh();
  }
}

/**
 * Determine if an error is retryable
 */
function isRetryableError(error) {
  // Respect structured recoverability for AIResponseError
  if (error && error.name === "AIResponseError") {
    if (typeof error.recoverable === "boolean") {
      return error.recoverable;
    }
    // If code hints at truncation, treat as retryable
    if (error.code && String(error.code).toUpperCase().includes("TRUNCATION")) {
      return true;
    }
  }

  // Don't retry these error types
  const nonRetryableErrors = [
    "TokenWarningError", // User needs to select smaller range
    "CollectionChunkSizeError",
    "SimpleDateAppendError",
    "InvalidProfileError", // Configuration issue
  ];

  if (nonRetryableErrors.includes(error?.name)) {
    return false;
  }

  // Don't retry validation errors
  if (
    error?.message &&
    (error.message.includes("Scene compilation failed") ||
      error.message.includes("Invalid memory result") ||
      error.message.includes("Invalid lorebook"))
  ) {
    return false;
  }

  // Retry AI response errors and network-related issues by default
  return true;
}

/**
 * Execute the core memory generation process - now with retry logic and BULLETPROOF settings restoration
 */
function sleepWithAbort(ms, signal) {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(resolve, ms);

    if (!signal) return;
    if (signal.aborted) {
      clearTimeout(timeoutId);
      const err = new Error("Cancelled");
      err.name = "AbortError";
      reject(err);
      return;
    }

    const onAbort = () => {
      clearTimeout(timeoutId);
      const err = new Error("Cancelled");
      err.name = "AbortError";
      reject(err);
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function captureMemoryOriginSnapshot(sceneContext = null) {
  const chatRef = deepClone(getCurrentStmbChatRef());
  return {
    chatRef,
    chatKey: getStmbChatKey(chatRef),
    sceneContext: deepClone(sceneContext || getCurrentMemoryBooksContext()),
    sceneMarkers: deepClone(getSceneMarkers() || {}),
    progressSource: captureProgressSource(),
  };
}

async function executeMemoryGeneration(
  sceneData,
  lorebookValidation,
  effectiveSettings,
  retryCount = 0,
  stmbTask = null,
  collectionContext = null,
  retryState = null,
) {
  const ownsTask = !stmbTask;
  if (!stmbTask) stmbTask = createStmbInFlightTask("MemoryGeneration");
  const runEpoch = stmbTask.epoch;
  const { profileSettings, summaryCount, tokenThreshold, settings } =
    effectiveSettings;
  const generationRetryState =
    retryState && typeof retryState === "object" ? retryState : {};
  const savedMemoryChat = chat;
  const memoryOriginSnapshot =
    generationRetryState.memoryOriginSnapshot ||
    captureMemoryOriginSnapshot(
      collectionContext?.memoryBooksContext,
    );
  generationRetryState.memoryOriginSnapshot = memoryOriginSnapshot;
  let collectionReceipt = null;
  let workingToast = null;
  currentProfile = profileSettings;
  let compiledScene = null;
  let memoryFetchResult = null;
  let followupSource;

  // Optional global conversion of recursion flags on existing STMB entries
  try {
    if (
      settings?.moduleSettings?.convertExistingRecursion &&
      lorebookValidation?.valid &&
      lorebookValidation.data?.entries
    ) {
      const entriesList = identifyMemoryEntries(lorebookValidation.data) || [];
      const earliest = entriesList.length > 0 ? entriesList[0].entry : null;

      const targetPrevent = !!profileSettings.preventRecursion;
      const targetDelay = !!profileSettings.delayUntilRecursion;

      let needsConversion = false;
      if (!earliest) {
        // No STMB entries, nothing to do
        needsConversion = false;
      } else {
        const ePrev = !!earliest.preventRecursion;
        const eDelay = !!earliest.delayUntilRecursion;
        needsConversion = ePrev !== targetPrevent || eDelay !== targetDelay;
      }

      if (needsConversion) {
        let examined = 0;
        let updated = 0;
        const allEntries = Object.values(lorebookValidation.data.entries || {});
        for (const entry of allEntries) {
          if (entry && entry.archiveLoreMemory === true) {
            examined++;
            const prevChanged = entry.preventRecursion !== targetPrevent;
            const delayChanged = entry.delayUntilRecursion !== targetDelay;
            if (prevChanged || delayChanged) {
              entry.preventRecursion = targetPrevent;
              entry.delayUntilRecursion = targetDelay;
              updated++;
            }
          }
        }

        if (updated > 0) {
          try {
            await saveWorldInfo(
              lorebookValidation.name,
              lorebookValidation.data,
              true,
            );
            {
              try {
                reloadEditor(lorebookValidation.name);
              } catch (e) {
                /* noop */
              }
            }
          } catch (e) {
            console.warn(
              "ArchiveLore: Failed to save lorebook during recursion conversion:",
              e,
            );
          }
          try {
            toastr.info(
              __st_t_tag`Updated recursion flags on ${updated} of ${examined} memory entr${updated === 1 ? "y" : "ies"}`,
              "ArchiveLore",
            );
          } catch (e) {
            /* noop */
          }
        }
      }
    }
  } catch (e) {
    console.warn("ArchiveLore: convertExistingRecursion check failed:", e);
  }

  const maxRetries = MEMORY_GENERATION.MAX_RETRIES;

  try {
    throwIfStmbStopped(runEpoch);
    effectiveSettings.dateCollection?.assertCurrent();
    // Create and compile scene first
    const sceneRequest = createSceneRequest(
      sceneData.sceneStart,
      sceneData.sceneEnd,
    );
    compiledScene = compileScene(sceneRequest);
    if(globalThis.archiveLoreFork && !effectiveSettings.dateCollection?.batch.autoSplit)
      followupSource=captureFollowupSource(compiledScene,chat);
    if (effectiveSettings.dateCollection) {
      const ranges=effectiveSettings.dateCollection.ranges;
      for (const range of ranges) if (!compiledScene.messages.some(m=>m.id>=range.start && m.id<=range.end))
        throw Error(`날짜별 구간 #${range.start}–#${range.end}에 포함할 본문이 없습니다. 숨긴 메시지 포함 설정이나 수집 범위를 확인해 주세요.`);
      compiledScene.metadata.archiveLoreDateRanges = ranges;
    }
    const promptContext = memoryOriginSnapshot.sceneContext;
    compiledScene.metadata = {
      ...(compiledScene.metadata || {}),
      groupName: promptContext?.groupName || compiledScene.metadata?.groupName,
      stmbPromptTarget: promptContext?.isMultiCharacter ? "group" : "character",
    };

    // Validate compiled scene
    const validation = validateCompiledScene(compiledScene);
    if (!validation.valid) {
      throw new Error(
        `Scene compilation failed: ${validation.errors.join(", ")}`,
      );
    }

    // Fetch previous memories if requested
    let previousMemories = [];
    memoryFetchResult = {
      summaries: [],
      actualCount: 0,
      requestedCount: 0,
    };
    if (summaryCount > 0) {
      // Fetch previous memories silently (no intermediate toast)
      memoryFetchResult = await fetchPreviousSummaries(
        summaryCount,
        settings,
        chat_metadata,
        retryCount === 0 ? lorebookValidation : null,
      );
      previousMemories = memoryFetchResult.summaries;

      if (memoryFetchResult.actualCount > 0) {
        if (memoryFetchResult.actualCount < memoryFetchResult.requestedCount) {
          toastr.warning(
            __st_t_tag`Only ${memoryFetchResult.actualCount} of ${memoryFetchResult.requestedCount} requested memories available`,
            "ArchiveLore",
          );
        }
        console.log(
          `ArchiveLore: Including ${memoryFetchResult.actualCount} previous memories as context`,
        );
      } else if (memoryFetchResult.readFailed) {
        toastr.warning(
          translate(
            "Failed to load the selected lorebook.",
            "ArchiveLore_Error_FailedToLoadSelectedLorebook",
          ),
          "ArchiveLore",
        );
      }
    }

    compiledScene.previousSummariesContext = previousMemories;
    let preparedPrompt;
    const dateCollection = effectiveSettings.dateCollection;
    if (dateCollection?.batch.autoSplit) {
      const batch = dateCollection.batch;
      // Preserve the full source for the one final side run before auto-hide.
      batch.sideScene ||= compiledScene;
      const original = compiledScene, ranges = dateCollection.ranges;
      const fitted = await fitCollectionChunk({messages:original.messages,end:sceneData.sceneEnd,threshold:tokenThreshold,
        assertCurrent:dateCollection.assertCurrent,
        prepare:async end => {
          const scene = end === original.metadata.sceneEnd ? original : compileScene(createSceneRequest(sceneData.sceneStart,end));
          scene.metadata = {...scene.metadata,groupName:original.metadata.groupName,stmbPromptTarget:original.metadata.stmbPromptTarget,
            archiveLoreDateRanges:clipCollectionDates(ranges,sceneData.sceneStart,end)};
          scene.previousSummariesContext = previousMemories;
          return {...await prepareMemoryPrompt(scene,profileSettings),scene};
        },
      });
      dateCollection.assertCurrent();
      compiledScene = fitted.scene;
      preparedPrompt = fitted;
      sceneData = {...sceneData,sceneEnd:fitted.end,messageCount:fitted.end-sceneData.sceneStart+1};
      dateCollection.ranges = compiledScene.metadata.archiveLoreDateRanges;
      setSceneRange(sceneData.sceneStart,sceneData.sceneEnd);
      memoryOriginSnapshot.sceneMarkers = {...memoryOriginSnapshot.sceneMarkers,sceneStart:sceneData.sceneStart,sceneEnd:sceneData.sceneEnd};
      effectiveSettings.collectionChunk = {isLast:fitted.end === batch.end};
      dateCollection.onProgress?.({phase:'generating',chunk:batch.number,start:sceneData.sceneStart,end:fitted.end});
    }

    // Show working toast with actual memory count after fetching
    let workingToastMessage;
    if (isSplitCollectionChunk(dateCollection?.batch, sceneData.sceneEnd)) {
      workingToastMessage = `나눠 수집 중 · ${dateCollection.batch.number}번째 · #${sceneData.sceneStart}–#${sceneData.sceneEnd}`;
    } else if (retryCount > 0) {
      workingToastMessage = `Retrying memory creation (attempt ${retryCount + 1}/${maxRetries + 1})...`;
    } else {
      workingToastMessage =
        memoryFetchResult.actualCount > 0
          ? `Creating memory with ${memoryFetchResult.actualCount} context memories...`
          : "Creating memory...";
    }
    workingToast = toastr.info(__st_t_tag`${workingToastMessage}`, "ArchiveLore", {
      timeOut: 0,
    });

    // Generate memory silently
    const memoryResult = await createMemory(compiledScene, profileSettings, {
      tokenWarningThreshold: tokenThreshold,
      signal: stmbTask.signal,
      preparedPrompt,
    });
    stmbTask.throwIfStopped();
    throwIfStmbStopped(runEpoch);
    effectiveSettings.dateCollection?.assertCurrent();

    // Check if memory previews are enabled and handle accordingly
    let finalMemoryResult = memoryResult;

    if (settings.moduleSettings.showMemoryPreviews) {
      // Clear working toast before showing preview popup
      if (workingToast) toastr.clear(workingToast);

      const previewResult = await showMemoryPreviewPopup(
        memoryResult,
        sceneData,
        profileSettings,
      );
      throwIfStmbStopped(runEpoch);
      effectiveSettings.dateCollection?.assertCurrent();

      if (previewResult.action === "cancel") {
        // User cancelled, abort the process
        return false;
      } else if (previewResult.action === "retry") {
        // User wants to retry - limit user-initiated retries to prevent infinite loops
        const maxUserRetries = 3; // Allow up to 3 user-initiated retries
        const currentUserRetries =
          retryCount >= maxRetries ? retryCount - maxRetries : 0;

        if (currentUserRetries >= maxUserRetries) {
          toastr.warning(
            __st_t_tag`Maximum retry attempts (${maxUserRetries}) reached`,
            "ArchiveLore",
          );
          return false;
        }

        toastr.info(
          __st_t_tag`Retrying memory generation (${currentUserRetries + 1}/${maxUserRetries})...`,
          "ArchiveLore",
        );
        // Keep the retry count properly incremented to track total attempts
        const nextRetryCount = Math.max(
          retryCount + 1,
          maxRetries + currentUserRetries + 1,
        );
        return await executeMemoryGeneration(
          sceneData,
          lorebookValidation,
          effectiveSettings,
          nextRetryCount,
          effectiveSettings.dateCollection ? stmbTask : null,
          collectionContext,
          generationRetryState,
        );
      }

      // Handle preview result based on action
      if (previewResult.action === "accept") {
        // User accepted as-is, use original data
        finalMemoryResult = memoryResult;
      } else if (previewResult.action === "edit") {
        // User edited the data, validate and use edited version
        if (!previewResult.memoryData) {
          console.error("ArchiveLore: Edit action missing memoryData");
          toastr.error(
            translate(
              "Unable to retrieve edited memory data",
              "ArchiveLore_UnableToRetrieveEditedMemoryData",
            ),
            "ArchiveLore",
          );
          return false;
        }

        // Validate that edited memory data has required fields
        if (
          !previewResult.memoryData.extractedTitle ||
          !previewResult.memoryData.content
        ) {
          console.error(
            "ArchiveLore: Edited memory data missing required fields",
          );
          toastr.error(
            translate(
              "Edited memory data is incomplete",
              "ArchiveLore_EditedMemoryDataIncomplete",
            ),
            "ArchiveLore",
          );
          return false;
        }

        finalMemoryResult = previewResult.memoryData;
      } else {
        // Unexpected action, use original data as fallback
        console.warn(
          `ArchiveLore: Unexpected preview action: ${previewResult.action}`,
        );
        finalMemoryResult = memoryResult;
      }
    }

    throwIfStmbStopped(runEpoch);
    effectiveSettings.dateCollection?.assertCurrent();

    // Wait only at the next commit. The new prompt already has the previous
    // saved prose, and does not consume its State Index.
    if(dateCollection?.batch.stateWork){
      await dateCollection.batch.stateWork;
      dateCollection.batch.stateWork=null;
      dateCollection.assertCurrent();
    }

    // Add to lorebook silently
    const saveContext = memoryOriginSnapshot.sceneContext;

    const work=dateCollection?.batch.autoSplit?null:await prepareCollectionWork({
      book:lorebookValidation.name,origin:memoryOriginSnapshot,settings,scene:compiledScene,
      source:followupSource,chunk:effectiveSettings.collectionChunk,
    });
    throwIfStmbStopped(runEpoch);
    const automaticGroupAddOptions = {stageCollection:work?.stage};
    const copyTargets = [];

    const addResult = effectiveSettings.dateCollection
      ? await saveArchiveDateMemories({memoryResult:finalMemoryResult,lorebookValidation,settings,sceneData,compiledScene,
          dateCollection:effectiveSettings.dateCollection,automaticGroupAddOptions,
})
      : await withStmbWriteLane({type:'lorebook',name:lorebookValidation.name},async()=>{
            const data=await loadWorldInfo(lorebookValidation.name);
            effectiveSettings.dateCollection?.assertCurrent();
            if(!data?.entries)throw Error('저장할 로어북을 다시 불러오지 못했어.');

            return addMemoryToLorebook(finalMemoryResult,{...lorebookValidation,data},automaticGroupAddOptions);
          });

    if (!addResult.success) {
      throw new Error(addResult.error || "Failed to add memory to lorebook");
    }

    // Run side prompts that are enabled to run with memories
    if (globalThis.archiveLoreFork) collectionReceipt = recordCollectionResult(memoryOriginSnapshot.chatKey, {
      range: {sceneStart:sceneData.sceneStart,sceneEnd:sceneData.sceneEnd}, memoryCount:addResult.memoryCount || 1+(addResult.copiedCount||0),
      hide:addResult.autoHideResult, side:{updated:0,failed:0}, complete:false,
    });
    if (dateCollection?.batch.autoSplit) {
      const batch = dateCollection.batch;
      batch.savedEntryIds ||= new Set();
      for (const uid of addResult.entryIds || []) batch.savedEntryIds.add(uid);
      batch.savedCount = batch.savedEntryIds.size || batch.savedCount + (addResult.memoryCount || 1);
      if (collectionReceipt) {
        collectionReceipt.range.sceneStart = batch.start;
        collectionReceipt.memoryCount = batch.savedCount;
        collectionReceipt.hide = batch.hide || collectionReceipt.hide;
        batch.receipt = collectionReceipt;
      }
      // Commit progress before cancellable side/hide work. A stopped follow-up
      // must not cause an already saved chunk to be generated a second time.
      batch.assertOrigin();
      advanceCollectionCheckpoint(getSceneMarkers(),sceneData.sceneEnd);
      await saveMetadata();
      dateCollection.savedEnd = sceneData.sceneEnd;
      dateCollection.assertCurrent();
    }
    const simpleBatch = !!dateCollection?.batch.autoSplit && simpleMode(settings).enabled;
    const rows=work?.rows || dateCollection?.followups || [];
    const request=simpleBatch?createSimpleFollowupRequest(profileSettings):null;
    const updateState = async () => {
      if ((globalThis.archiveLoreStateIndex?.bookScoped || globalThis.archiveLoreStateIndex?.enabled()) && savedMemoryChat === chat && getStmbChatKeySafe() === memoryOriginSnapshot.chatKey) {
        await updateStateAfterCollection(addResult,lorebookValidation.name,sceneData,compiledScene,simpleBatch,
          rows.filter(row=>row.tasks.includes('state') && (!simpleBatch || row===rows.at(-1) || dateCollection.batch.number===1 && row.batch!==dateCollection.batch.id)),request);
      }
    };
    const updateCore = async () => {
      if(globalThis.archiveLoreOverallCore?.automatic() && savedMemoryChat===chat && getStmbChatKeySafe()===memoryOriginSnapshot.chatKey &&
          (!dateCollection?.batch.autoSplit || effectiveSettings.collectionChunk.isLast)){
        await updateOverallCoreAfterCollection(lorebookValidation.name,dateCollection?.batch.autoSplit
          ? dateCollection.batch.savedEntryIds : addResult.entryIds || [addResult.entryId],settings,
          rows.filter(row=>row.tasks.includes('core')),request);
      }
    };
    const updateSides = async () => {
      try {
        if((simpleBatch || work) && (savedMemoryChat!==chat || getStmbChatKeySafe()!==memoryOriginSnapshot.chatKey))return;
        const connDbg =
          profileSettings?.effectiveConnection ||
          profileSettings?.connection ||
          {};
        console.debug("ArchiveLore: Passing profile to runAfterMemory", {
          api: connDbg.api,
          model: connDbg.model,
          temperature: connDbg.temperature,
        });
        if (!dateCollection?.batch.autoSplit || effectiveSettings.collectionChunk.isLast) await runAfterMemory(
          dateCollection?.batch.autoSplit ? dateCollection.batch.sideScene : compiledScene, profileSettings, {
          ...(simpleBatch?{followupSides:sideRecovery(rows,simpleMode(settings).sides,dateCollection.batch.id,compilePendingMessages)}
            :collectionSideOptions(work)),
          collectionChunk: effectiveSettings.collectionChunk,
          parentJobId:collectionReceipt?.id || '',
          onSummary:summary=>{if(collectionReceipt)collectionReceipt.side=summary;},
          chatRef: memoryOriginSnapshot.chatRef,
          chatKey: memoryOriginSnapshot.chatKey,
          lorebookName: lorebookValidation.name,
          sceneContext: memoryOriginSnapshot.sceneContext,
          sceneMarkers: dateCollection?.batch.autoSplit ? {...memoryOriginSnapshot.sceneMarkers,sceneStart:dateCollection.batch.start} : memoryOriginSnapshot.sceneMarkers,
          settings,
        });
      } catch (e) {
        if(collectionReceipt)collectionReceipt.side={updated:0,failed:1,failures:[{name:'사이드 작업',message:String(e?.message || e)}]};
        console.warn("ArchiveLore: runAfterMemory failed:", e);
      }
    };
    if(simpleBatch && !effectiveSettings.collectionChunk.isLast){
      // Keep one analysis in flight at most. Failed rows remain pending.
      dateCollection.batch.stateWork=updateState().catch(error=>console.warn('Archive Lore: state follow-up failed',error));
    }else{
      await runCollectionFollowups(collectionReceipt?.id, updateState, updateCore, updateSides);
    }
    if (getStmbChatKeySafe(memoryOriginSnapshot.chatRef) === getStmbChatKeySafe()) {
      await applySavedMemoryAutoHide(finalMemoryResult, settings.moduleSettings, savedMemoryChat, result=>{
        if(collectionReceipt)collectionReceipt.hide=result.status==='done' && collectionReceipt.hide?.status==='done'
          ? {...result,changed:collectionReceipt.hide.changed+result.changed} : result;
      });
    }
    if (dateCollection?.batch.autoSplit && collectionReceipt) dateCollection.batch.hide = collectionReceipt.hide;
    throwIfStmbStopped(runEpoch);
    effectiveSettings.dateCollection?.assertCurrent();

    // Advance the next manual collection boundary after the committed scene.
    try {
      const stmbData = getSceneMarkers() || {};
      if (globalThis.archiveLoreFork) advanceCollectionCheckpoint(stmbData, sceneData.sceneEnd);
      else stmbData.highestMemoryProcessed = sceneData.sceneEnd;
      delete stmbData.highestMemoryProcessedManuallySet;
      saveMetadataForCurrentContext();

    } catch (e) {
      console.warn(
        "ArchiveLore: Failed to update highestMemoryProcessed baseline:",
        e,
      );
    }

    // Success notification
    const contextMsg =
      memoryFetchResult.actualCount > 0
        ? ` (with ${memoryFetchResult.actualCount} context ${memoryFetchResult.actualCount === 1 ? "memory" : "memories"})`
        : "";

    // Clear working toast and show success
    if (workingToast) toastr.clear(workingToast);
    if (lastFailureToast) toastr.clear(lastFailureToast);
    lastFailureToast = null;
    lastFailedAIError = null;
    lastFailedAIContext = null;
    const retryMsg =
      retryCount > 0 ? ` (succeeded on attempt ${retryCount + 1})` : "";
    if (!collectionReceipt) toastr.success(
      __st_t_tag`Memory "${addResult.entryTitle}" created successfully${contextMsg}${retryMsg}!`,
      "ArchiveLore",
    );
    if(collectionReceipt && !dateCollection?.batch.autoSplit){collectionReceipt.complete=true;refreshCollectionStatus();}
    return true;
  } catch (error) {
    if (isStmbStopError(error)) {
      return false;
    }
    console.error("ArchiveLore: Error creating memory:", error);
    try { globalThis.archiveLoreCollectionDiagnostics?.failure({phase:'기억 수집·저장',range:`${sceneData.sceneStart}-${sceneData.sceneEnd}`},error); } catch {}

    // Determine if we should retry
    const shouldRetry = !collectionReceipt && retryCount < maxRetries && isRetryableError(error);

    if (shouldRetry) {
      // Show retry notification and attempt again
      toastr.warning(
        __st_t_tag`Memory creation failed (attempt ${retryCount + 1}). Retrying in ${Math.round(MEMORY_GENERATION.RETRY_DELAY_MS / 1000)} seconds...`,
        "ArchiveLore",
        {
          timeOut: 3000,
        },
      );

      // Wait before retrying
      try {
        await sleepWithAbort(MEMORY_GENERATION.RETRY_DELAY_MS, stmbTask.signal);
      } catch (e) {
        if (isStmbStopError(e)) return false;
        throw e;
      }

      // Recursive retry
      return await executeMemoryGeneration(
        sceneData,
        lorebookValidation,
        effectiveSettings,
        retryCount + 1,
        stmbTask,
        collectionContext,
        generationRetryState,
      );
    }

    // No more retries or non-retryable error - show final error
    const retryMsg =
      retryCount > 0 ? ` (failed after ${retryCount + 1} attempts)` : "";
    const codeTag = error && error.code ? ` [${error.code}]` : "";

    // Provide specific error messages for different types of failures
    if (error.name === "TokenWarningError") {
      toastr.error(
        __st_t_tag`Scene is too large (${error.tokenCount} tokens). Try selecting a smaller range${retryMsg}.`,
        "ArchiveLore",
        {
          timeOut: 8000,
        },
      );
    } else if (error.name === "AIResponseError") {
      try {
        toastr.clear(lastFailureToast);
      } catch (e) {}
      lastFailedAIError = error;
      lastFailedAIContext = {
        followupSource,sceneData,
        compiledScene,
        profileSettings,
        lorebookValidation,
        memoryFetchResult,
        sceneStats: compiledScene && !effectiveSettings.dateCollection ? await getSceneStats(compiledScene).catch(()=>null) : null,
        settings,
        chatRef: deepClone(memoryOriginSnapshot.chatRef),
        chatKey: memoryOriginSnapshot.chatKey,
        sceneMarkers: deepClone(memoryOriginSnapshot.sceneMarkers),
        memoryBooksContext: deepClone(memoryOriginSnapshot.sceneContext),
        summaryCount,
        tokenThreshold,
        sceneRange:
          compiledScene?.metadata?.sceneStart !== undefined
            ? `${compiledScene.metadata.sceneStart}-${compiledScene.metadata.sceneEnd}`
            : `${sceneData.sceneStart}-${sceneData.sceneEnd}`,
      };
      if (effectiveSettings.dateCollection) lastFailedAIContext = null; // Single-memory JSON repair cannot safely split a batch.
      const failureMessage =
        __st_t_tag`AI failed to generate valid memory${codeTag}: ${error.message}${retryMsg}`;
      const rawResponseLinkLabel = translate(
        "Raw response from AI",
        "ArchiveLore_RawResponseFromAI",
      );
      lastFailureToast = toastr.error(
        `${escapeHtml(failureMessage)}<br><a href="#" class="archive-lore-raw-response-link">${escapeHtml(rawResponseLinkLabel)}</a>`,
        "ArchiveLore",
        {
          timeOut: 0,
          extendedTimeOut: 0,
          closeButton: true,
          tapToDismiss: false,
          escapeHtml: false,
        },
      );
      lastFailureToast
        ?.find(".archive-lore-raw-response-link")
        ?.on("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          try {
            showFailedAIResponsePopup(lastFailedAIError);
          } catch (e) {
            console.error(e);
          }
        });
    } else if (error.name === "InvalidProfileError") {
      toastr.error(
        __st_t_tag`Profile configuration error: ${error.message}${retryMsg}`,
        "ArchiveLore",
        {
          timeOut: 8000,
        },
      );
    } else {
      toastr.error(
        __st_t_tag`Failed to create memory: ${error.message}${retryMsg}`,
        "ArchiveLore",
      );
    }
    return false;
  } finally {
    if (workingToast) toastr.clear(workingToast);
    if (ownsTask) {
      stmbTask.finish();
    }
    if(collectionReceipt && effectiveSettings.dateCollection?.batch.receipt !== collectionReceipt){
      if(!collectionReceipt.complete){collectionReceipt.complete=true;collectionReceipt.interrupted=true;}
      refreshCollectionStatus();
    }
  }
}

async function buildQueuedMemoryJob(
  sceneData,
  lorebookValidation,
  effectiveSettings,
  collectionContext = null,
  memoryOriginSnapshot = null,
) {
  const { profileSettings, summaryCount, tokenThreshold, settings } = effectiveSettings;
  const originSnapshot =
    memoryOriginSnapshot ||
    captureMemoryOriginSnapshot(
      collectionContext?.memoryBooksContext,
    );
  const chatRef = originSnapshot.chatRef;
  const progressOrigin = buildProgressOrigin(originSnapshot.progressSource, sceneData.sceneEnd);
  const memoryBooksContext =
    collectionContext?.memoryBooksContext ||
    originSnapshot.sceneContext;
  const manualGroupLorebookBindings =
    collectionContext?.manualGroupLorebookBindings ||
    (
      null
    );
  const sceneRequest = createSceneRequest(sceneData.sceneStart, sceneData.sceneEnd);
  const compiledScene = compileScene(sceneRequest);
  const followupSource=captureFollowupSource(compiledScene,chat);
  const coreEnabled=!!globalThis.archiveLoreOverallCore?.automatic();
  const promptContext = originSnapshot.sceneContext;
  compiledScene.metadata = {
    ...(compiledScene.metadata || {}),
    groupName: promptContext?.groupName || compiledScene.metadata?.groupName,
    stmbPromptTarget: promptContext?.isMultiCharacter ? "group" : "character",
  };

  const validation = validateCompiledScene(compiledScene);
  if (!validation.valid) {
    throw new Error(`Scene compilation failed: ${validation.errors.join(", ")}`);
  }

  let memoryFetchResult = { summaries: [], actualCount: 0, requestedCount: 0 };
  if (summaryCount > 0) {
    memoryFetchResult = await fetchPreviousSummaries(summaryCount, settings, chat_metadata, lorebookValidation);
  }
  compiledScene.previousSummariesContext = Array.isArray(memoryFetchResult?.summaries)
    ? memoryFetchResult.summaries
    : [];

  const profileSnapshot = await snapshotProfilePrompts(profileSettings, promptContext);

  const lorebookName = String(lorebookValidation?.name || "").trim();

  return {
    type: "memory",
    title: translate("Memory", "ArchiveLore_Jobs_Memory"),
    detail: `Messages ${sceneData.sceneStart}-${sceneData.sceneEnd}`,
    chatRef,
    chatKey: originSnapshot.chatKey,
    lorebookName,
    range: {
      sceneStart: sceneData.sceneStart,
      sceneEnd: sceneData.sceneEnd,
    },
    payload: {
      sceneData: deepClone(sceneData),
      collectionChunk: deepClone(effectiveSettings.collectionChunk || null),
      compiledScene: deepClone(compiledScene),
      followupSource,coreEnabled,progressOrigin,
      lorebookName,
      profileSettings: profileSnapshot,
      summaryCount,
      tokenThreshold,
      settings: deepClone(settings),
      memoryFetchResult: deepClone(memoryFetchResult),
      memoryBooksContext: deepClone(memoryBooksContext),
      sceneMarkers: deepClone(originSnapshot.sceneMarkers),
      manualGroupLorebookBindings,
    },
  };
}

function getStmbChatKeySafe(chatRef = null) {
  try {
    return String(getStmbChatKey(chatRef)).trim();
  } catch {
    return "";
  }
}

function isStmbJobChatCurrent(chatRef) {
  const targetKey = getStmbChatKeySafe(chatRef);
  const currentKey = getStmbChatKeySafe();
  return Boolean(targetKey && currentKey && targetKey === currentKey);
}

function normalizeAutoHideRanges(ranges) {
  return (Array.isArray(ranges) ? ranges : [])
    .map((range) => ({
      start: Math.trunc(Number(range?.start)),
      end: Math.trunc(Number(range?.end)),
    }))
    .filter((range) => Number.isInteger(range.start) && Number.isInteger(range.end) && range.start >= 0 && range.end >= range.start);
}

function queueDeferredQueuedAutoHideRanges(chatRef, ranges) {
  const chatKey = getStmbChatKeySafe(chatRef);
  const safeRanges = normalizeAutoHideRanges(ranges);
  if (!chatKey || safeRanges.length === 0) return;

  const pending = deferredQueuedAutoHideRanges.get(chatKey) || [];
  for (const range of safeRanges) {
    if (!pending.some((existing) => existing.start === range.start && existing.end === range.end)) {
      pending.push(range);
    }
  }
  deferredQueuedAutoHideRanges.set(chatKey, pending);
}

async function runAutoHideRangesForCurrentChat(ranges) {
  return await applyAutoHideRanges(normalizeAutoHideRanges(ranges));
}

async function applyQueuedAutoHideRanges(chatRef, ranges) {
  const safeRanges = normalizeAutoHideRanges(ranges);
  if (safeRanges.length === 0) return {status:'done',changed:0};

  if (!isStmbJobChatCurrent(chatRef)) {
    queueDeferredQueuedAutoHideRanges(chatRef, safeRanges);
    return {status:'deferred'};
  }

  try {
    const changed=await runAutoHideRangesForCurrentChat(safeRanges);
    return {status:'done',changed};
  } catch (error) {
    queueDeferredQueuedAutoHideRanges(chatRef, safeRanges);
    console.warn("ArchiveLore: queued auto-hide failed:", error);
    toastr.warning(`기억은 저장됐지만 자동 숨기기에 실패했습니다. ${error.message}`, 'Archive Lore');
    return {status:'failed'};
  }
}

async function flushDeferredQueuedAutoHideRanges() {
  const chatKey = getStmbChatKeySafe();
  const ranges = chatKey ? deferredQueuedAutoHideRanges.get(chatKey) : null;
  if (!ranges?.length) return;

  try {
    await runAutoHideRangesForCurrentChat(ranges);
    deferredQueuedAutoHideRanges.delete(chatKey);
    if(globalThis.archiveLoreFork){markDeferredCollectionHideDone(chatKey);refreshCollectionStatus();}
  } catch (error) {
    console.warn("ArchiveLore: deferred queued auto-hide failed:", error);
    toastr.warning(`보류한 메시지 숨기기에 실패했습니다. ${error.message}`, 'Archive Lore');
  }
}

async function applyQueuedMemoryAutoHide(job, memoryResult, settings) {
  const autoHidePlan = getAutoHideRanges(memoryResult, settings?.moduleSettings || {});
  const report=result=>{job.result={...job.result,autoHide:{...result,recordedAt:Date.now(),keep:settings?.moduleSettings?.unhiddenEntriesCount??2}};};
  if (autoHidePlan.mode === "none") {report({status:'off'});return;}

  if (autoHidePlan.invalidRange) {
    console.warn(
      "ArchiveLore: queued auto-hide skipped - invalid scene range:",
      autoHidePlan.rawRange,
    );
    toastr.warning(
      translate(
        "Auto-hide skipped: invalid scene range metadata",
        "archiveLoreUI.addlore.toast.autohideInvalidRange",
      ),
      translate("ArchiveLore", "archiveLoreUI.addlore.toast.title"),
    );
    report({status:'failed'});return;
  }

  report(await applyQueuedAutoHideRanges(job.chatRef, autoHidePlan.ranges));
}

async function completeQueuedMemoryPostSave({
  job,
  jobContext,
  payload,
  compiledScene,
  profileSettings,
  settings,
  lorebookName,
  queuedContext,
  latestLorebookData,
  lorebookNames,
  work,
}) {
  if (payload.skipAfterMemoryJobs !== true && (!work || isStmbJobChatCurrent(job.chatRef))) {
    const retryJobSnapshots = Array.isArray(payload.retryAfterMemoryJobs)
      ? payload.retryAfterMemoryJobs
      : [];
    try {
      jobContext.setState("post_save", { detail: translate("Running after-memory side prompts", "ArchiveLore_Jobs_PostSaveRunningSidePrompts") });
      await runAfterMemory(compiledScene, profileSettings, {
        ...collectionSideOptions(work),
        collectionChunk: payload.collectionChunk,
        chatRef: job.chatRef,
        onSummary:summary=>{job.result={...job.result,sideSummary:summary};},
        chatKey: job.chatKey,
        lorebookName,
        sceneContext: queuedContext,
        sceneMarkers: payload.sceneMarkers || {},
        settings,
        parentJobId: job.id,
        parentSignal: jobContext.signal,
        parentJobOrderOffset: 0,
        retryJobSnapshots,
      });
    } catch (error) {
      job.result={...job.result,sideSummary:{updated:0,failed:1,failures:[{name:'사이드 작업',message:String(error?.message || error)}]}};
      console.warn("ArchiveLore: queued after-memory side prompts failed:", error);
    }
  }

  jobContext.throwIfCancelled();
  if (isStmbJobChatCurrent(job.chatRef)) {

  }
}

async function updateStateAfterCollection(result,book,scene,compiled,simpleBatch=false,recovery=[],request=null) {
  const manager=globalThis.archiveLoreStateIndex;
  const ids=new Set((result.entryIds || [result.entryId]).filter(id=>id!=null).map(String));
  if((!manager?.bookScoped && !manager?.enabled()) || !ids.size)return;
  try {
    await manager.run({book,ids,simpleBatch,autoCollection:true,recovery,request,range:{start:scene.sceneStart,end:scene.sceneEnd},messageIds:new Set(compiled.messages.map(message=>message.id))});
  } catch(error) {
    noteCollectionError(error);
    try { globalThis.archiveLoreCollectionDiagnostics?.failure({phase:'저장 후 상태 인덱스 갱신',book},error); } catch {}
    if(error.name!=='AbortError')toastr.warning(simpleBatch || recovery.length
      ? '기억은 저장했지만 상태 인덱스 일부를 갱신하지 못했어요. 다음 수집 때 남은 구간을 다시 확인해요.'
      : '기억을 저장했지만 상태 인덱스를 갱신하지 못했어요. 관리 화면에서 누락된 상태를 갱신해 주세요.','Archive Lore');
  }
}
async function updateOverallCoreAfterCollection(book,entryIds,settings,recovery=[],request=null){
  const core=globalThis.archiveLoreOverallCore;
  const ids=new Set([...entryIds].filter(id=>id!=null).map(String));
  if(!ids.size)return;
  try{await core.update(book,ids,{keys:recovery.map(row=>row.key),request});}
  catch(error){
    noteCollectionError(error);
    try { globalThis.archiveLoreCollectionDiagnostics?.failure({phase:'저장 후 전체 코어 갱신',book},error); } catch {}
    if(error.name!=='AbortError')toastr.warning(simpleMode(settings).enabled || recovery.length
      ? '기억은 저장했지만 전체 코어를 갱신하지 못했어요. 다음 기억 수집 때 다시 갱신해요. 일반모드의 전체 코어에서 직접 재시도할 수도 있어요.'
      : '기억은 저장했지만 전체 코어를 갱신하지 못했어요. 전체 코어에서 다시 시도할 수 있어요.','Archive Lore');
    console.warn('[Archive Lore] 전체 코어 갱신 실패',error);
  }
}

async function executeQueuedMemoryJob(job, jobContext) {
  const payload = job?.payload || {};
  const sceneData = payload.sceneData;
  const compiledScene = payload.compiledScene;
  const profileSettings = payload.profileSettings;
  const settings = payload.settings || initializeSettings();
  const lorebookName = String(payload.lorebookName || job.lorebookName || "").trim();
  if (!sceneData || !compiledScene || !profileSettings || !lorebookName) {
    throw new Error("Memory job snapshot is incomplete.");
  }
  const queuedContext = {
    ...(payload.memoryBooksContext || getCurrentMemoryBooksContext()),
    manualGroupLorebookBindings: payload.manualGroupLorebookBindings || null,
  };

  if (payload.resumeSavedMemory === true) {
    const latestLorebookData = await loadWorldInfo(lorebookName);
    if (!latestLorebookData?.entries) {
      throw new Error(`「${lorebookName}」 로어북을 불러오지 못했어요.`);
    }
    jobContext.setResult(payload.retryMemoryResult || {
      lorebookName,
      entryTitle: "",
    });
    await applyQueuedMemoryAutoHide(job, { metadata: { sceneRange: `${sceneData.sceneStart}-${sceneData.sceneEnd}` } }, settings);
    if(Array.isArray(payload.followupKeys)){
      if(!isStmbJobChatCurrent(job.chatRef))return;
      const check=()=>{
        jobContext.throwIfCancelled();
        if(!isStmbJobChatCurrent(job.chatRef))throw Error('채팅이 바뀌어 갱신을 중단했어요.');
      };
      jobContext.setState('post_save');
      await runPendingCollectionWork({book:lorebookName,data:latestLorebookData,settings,profileSettings,check,
        origin:{chatKey:job.chatKey,chatRef:job.chatRef,sceneContext:queuedContext,sceneMarkers:getSceneMarkers()},
        parentJobId:job.id,keys:payload.followupKeys,skipSides:payload.skipAfterMemoryJobs===true,
        parentSignal:jobContext.signal,onSummary:summary=>{job.result={...job.result,sideSummary:summary};}});
      jobContext.throwIfCancelled();
      return;
    }
    await completeQueuedMemoryPostSave({
      job,
      jobContext,
      payload,
      compiledScene,
      profileSettings,
      settings,
      lorebookName,
      queuedContext,
      latestLorebookData,
      lorebookNames: getMemoryWriteResultLorebookNames(payload.retryMemoryResult, lorebookName),
    });
    return;
  }

  jobContext.setState("generating", { detail: profileSettings.name || "Memory" });
  const memoryResult = await createMemory(compiledScene, profileSettings, {
    tokenWarningThreshold: payload.tokenThreshold,
    signal: jobContext.signal,
  });
  jobContext.throwIfCancelled();

  let finalMemoryResult = memoryResult;
  if (settings.moduleSettings?.showMemoryPreviews) {
    const approval = await awaitStmbJobApproval(
      jobContext,
      {
        kind: "memoryApproval",
        title: "Memory",
        detail: job.detail,
        open: async () => {
          const result = await showMemoryPreviewPopup(memoryResult, sceneData, profileSettings);
          if (result?.action === "cancel") return { decision: "cancel" };
          if (result?.action === "retry") return { decision: "retry" };
          if (result?.action === "edit") return { decision: "accept", editedData: result.memoryData };
          return { decision: "accept" };
        },
      },
      { detail: job.detail },
    );
    if (approval?.decision === "cancel" || approval?.decision === "reject") {
      jobContext.patch({ state: "canceled", detail: "검토 중 취소됨" });
      return;
    }
    if (approval?.decision === "retry") {
      throw new Error("Retry requested; use the job retry action to run the original snapshot again.");
    }
    if (approval?.editedData) {
      finalMemoryResult = approval.editedData;
    }
  }

  jobContext.throwIfCancelled();
  jobContext.setState("saving", { detail: lorebookName });
  let addResult = null;
  let latestLorebookData = null;

  const work=await prepareCollectionWork({book:lorebookName,settings,scene:compiledScene,
    origin:{chatKey:job.chatKey,sceneContext:queuedContext,sceneMarkers:payload.sceneMarkers || {}},
    source:payload.followupSource,core:payload.coreEnabled,chunk:payload.collectionChunk});
  jobContext.throwIfCancelled();
  const automaticGroupAddOptions = {stageCollection:work?.stage};

  const lorebookWriteLaneNames = [lorebookName];

  await withLorebookWriteLanes(lorebookWriteLaneNames, async () => {
    const freshLorebook = await loadWorldInfo(lorebookName);
    if (!freshLorebook?.entries) {
      throw new Error(`「${lorebookName}」 로어북을 불러오지 못했어요.`);
    }

    const baseValidation = { valid: true, name: lorebookName, data: freshLorebook };
    addResult =
      await addMemoryToLorebook(
            finalMemoryResult,
            baseValidation,
            {
              ...automaticGroupAddOptions,
              autoHide: false,
              refreshEditor: getStmbChatKey(job.chatRef) === getStmbChatKey(),
              updateHighestMemoryProcessed: false,
            },
          );
    if (!addResult?.success) {
      throw new Error(addResult?.error || "Failed to add memory to lorebook");
    }
    latestLorebookData = freshLorebook;
  });

  // Preserve the saved-memory receipt even if cancellation arrived during the lorebook write.
  job.result = {
    lorebookName,
    lorebookNames: lorebookWriteLaneNames,
    entryTitle: addResult?.entryTitle || "",
    memorySaved: true,
    memoryCount: 1+(addResult?.copiedCount||0),
  };
  payload.resumeSavedMemory = true;
  if(work)payload.followupKeys=work.rows.map(row=>row.key);
  payload.retryMemoryResult = deepClone(job.result);
  const progressResult = await updateHighestMemoryProcessedForChatRef(job.chatRef, sceneData.sceneEnd, {
    jobId: job.id,
    operationId: payload.progressOperationId || (payload.progressOperationId = job.id),
    origin: payload.progressOrigin,
  });
  jobContext.patch({ result: { ...job.result, progressStatus: progressResult.status } });
  jobContext.throwIfCancelled();
  // Only this saved job's own sides may join the two analysis requests.
  await runCollectionFollowups(job.id,
    async()=>{
      if((globalThis.archiveLoreStateIndex?.bookScoped || globalThis.archiveLoreStateIndex?.enabled()) && isStmbJobChatCurrent(job.chatRef))
        await updateStateAfterCollection(addResult,lorebookName,sceneData,compiledScene,false,
          work?.rows.filter(row=>row.tasks.includes('state')));
    },
    async()=>{
      if(globalThis.archiveLoreOverallCore?.automatic() && isStmbJobChatCurrent(job.chatRef))
        await updateOverallCoreAfterCollection(lorebookName,addResult.entryIds || [addResult.entryId],settings,
          work?.rows.filter(row=>row.tasks.includes('core')));
    },
    async()=>{
      await applyQueuedMemoryAutoHide(job, finalMemoryResult, settings);
      jobContext.throwIfCancelled();
      await completeQueuedMemoryPostSave({
        job,jobContext,payload,compiledScene,profileSettings,settings,lorebookName,
        queuedContext,latestLorebookData,lorebookNames:lorebookWriteLaneNames,work,
      });
    });
  jobContext.throwIfCancelled();
}

function fingerprintLorebookEntry(entry) {
  if (!entry || typeof entry !== "object") return "";
  return JSON.stringify({
    uid: entry.uid,
    comment: entry.comment || "",
    content: entry.content || "",
    disable: !!entry.disable,
    archiveLoreMemory: !!entry.archiveLoreMemory,
    archiveLoreSummary: !!entry.archiveLoreSummary,
    archiveLoreSummaryTier: entry.archiveLoreSummaryTier ?? null,
    type: entry.type ?? null,
  });
}

function verifyConsolidationSourceFingerprints(lorebookData, expected, sourceIds = null) {
  const expectedEntries = expected && typeof expected === "object" ? expected : {};
  const idsToCheck = sourceIds
    ? Array.from(new Set(Array.from(sourceIds).map(String)))
    : Object.keys(expectedEntries);
  if (idsToCheck.length === 0) return;

  const entries = Object.values(lorebookData?.entries || {});
  for (const uid of idsToCheck) {
    const fingerprint = expectedEntries[String(uid)];
    if (!fingerprint) continue;
    const freshEntry = entries.find((entry) => String(entry?.uid) === String(uid));
    if (!freshEntry || fingerprintLorebookEntry(freshEntry) !== fingerprint) {
      const error = new Error("압축 중 원본 항목이 변경됐어요. 원본을 확인하고 다시 압축해 주세요.");
      error.name = "StmbJobNeedsReview";
      throw error;
    }
  }
}

function getEntryUid(entry) {
  const uid = entry?.uid;
  return uid === undefined || uid === null ? null : String(uid);
}

function collectSummaryMemberIds(candidates) {
  const ids = new Set();
  for (const candidate of candidates || []) {
    for (const id of candidate?.memberIds || []) {
      ids.add(String(id));
    }
  }
  return ids;
}

function getEntriesById(selectedEntries, ids) {
  const wanted = new Set(Array.from(ids || []).map(String));
  return (selectedEntries || []).filter((entry) => {
    const uid = getEntryUid(entry);
    return uid !== null && wanted.has(uid);
  });
}

function hasAmbiguousMultiSummaryAssignments(summaryCandidates, selectedEntries) {
  const candidates = Array.isArray(summaryCandidates) ? summaryCandidates : [];
  if (candidates.length <= 1) return false;

  const sourceIds = new Set(
    (selectedEntries || [])
      .map(getEntryUid)
      .filter((uid) => uid !== null),
  );
  const seen = new Set();
  for (const candidate of candidates) {
    const memberIds = Array.isArray(candidate?.memberIds)
      ? candidate.memberIds.map(String)
      : [];
    if (!candidate?.memberIdsClear || memberIds.length === 0) {
      return true;
    }
    for (const id of memberIds) {
      if (!sourceIds.has(id) || seen.has(id)) {
        return true;
      }
      seen.add(id);
    }
  }
  return false;
}

async function runConsolidationPreviewWorkflow({
  initialAnalysis,
  selectedEntries,
  manualCompression = false,
  targetTier,
  sourceLabel,
  targetLabel,
  generateAnalysis,
  commitCandidates,
  throwIfCancelled = null,
}) {
  const consolidationRunId = globalThis.crypto?.randomUUID?.() || `archive-lore-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const originalEntries = Array.isArray(selectedEntries) ? selectedEntries : [];
  const pendingIds = new Set(
    originalEntries
      .map(getEntryUid)
      .filter((uid) => uid !== null),
  );
  const committedCandidates = [];
  const committedResults = [];
  let analysis = initialAnalysis || {};

  while (pendingIds.size > 0) {
    if (typeof throwIfCancelled === "function") throwIfCancelled();
    const summaryCandidates = Array.isArray(analysis?.summaryCandidates)
      ? analysis.summaryCandidates
      : [];
    if (summaryCandidates.length === 0) {
      return {
        canceled: false,
        created: committedResults.length,
        leftovers: Array.from(pendingIds),
      };
    }

    const pendingEntries = getEntriesById(originalEntries, pendingIds);
    const ambiguousAssignments = hasAmbiguousMultiSummaryAssignments(
      summaryCandidates,
      pendingEntries,
    );
    const acceptedByDefaultIds = collectSummaryMemberIds(summaryCandidates);
    const pendingAfterAcceptAll = new Set(pendingIds);
    for (const id of acceptedByDefaultIds) {
      pendingAfterAcceptAll.delete(String(id));
    }

    const previewResult = await showConsolidationPreviewPopup({
      summaryCandidates,
      selectedEntries: pendingEntries,
      targetLabel,
      sourceLabel,
      ambiguousAssignments,
      lockedCount: committedCandidates.length,
      pendingCount: pendingAfterAcceptAll.size,
    });
    if (typeof throwIfCancelled === "function") throwIfCancelled();

    if (previewResult?.action === "cancel") {
      return {
        canceled: true,
        created: committedResults.length,
        leftovers: Array.from(pendingIds),
      };
    }

    if (previewResult?.action === "retryAll") {
      analysis = await generateAnalysis(pendingEntries, committedCandidates);
      continue;
    }

    const acceptedCandidates = Array.isArray(previewResult?.acceptedCandidates)
      ? previewResult.acceptedCandidates
      : [];
    if (acceptedCandidates.length > 0) {
      const commitResult = await commitCandidates(acceptedCandidates, consolidationRunId);
      const results = Array.isArray(commitResult?.results) ? commitResult.results : [];
      committedResults.push(...results);
      committedCandidates.push(...acceptedCandidates);
      for (const id of collectSummaryMemberIds(acceptedCandidates)) {
        pendingIds.delete(String(id));
      }
      // The preview is the final combined entry. Report leftovers without
      // starting a second save for unassigned or over-limit sources.
      if (manualCompression) break;
    }

    if (pendingIds.size === 0) break;

    const nextPendingEntries = getEntriesById(originalEntries, pendingIds);
    if (nextPendingEntries.length === 0) break;
    analysis = await generateAnalysis(nextPendingEntries, committedCandidates);
  }

  return {
    canceled: false,
    created: committedResults.length,
    leftovers: Array.from(pendingIds),
  };
}

async function executeQueuedConsolidationJob(job, jobContext) {
  const payload = job?.payload || {};
  // Old queued snapshots must not re-enable the removed tier workflow.
  const compressionOptions = { manualCompression: true };
  const lorebookName = String(payload.lorebookName || job.lorebookName || "").trim();
  const checkpointIds = Array.isArray(payload.consolidationCheckpointIds) ? payload.consolidationCheckpointIds : [];
  if (checkpointIds.length > 0) {
    const results = [];
    for (const id of checkpointIds) results.push(await resumeConsolidationCheckpointById(id));
    const consumed = new Set(checkpointIds.flatMap(id => getConsolidationCheckpoint(id)?.candidate?.memberIds || []).map(String));
    const leftovers = (payload.selectedEntries || []).map(getEntryUid).filter(id => id !== null && !consumed.has(String(id)));
    jobContext.setResult({ lorebookName, ...compressionOptions, created: results.length,
      recovered: true, leftovers: leftovers.length });
    if (leftovers.length) jobContext.setDetail(translate(
      'Saved summaries recovered. Start a new consolidation for the remaining sources.',
      'ArchiveLore_Consolidation_RecoveryPartial'));
    for (const id of checkpointIds) {
      const checkpoint = getConsolidationCheckpoint(id);
      if (checkpoint) await markConsolidationPostEffectsDone(lorebookName, checkpoint.options.targetTier,
        checkpoint.chatKey, checkpoint.options.manualCompression);
    }
    return;
  }
  if (payload.consolidationSaveAttempted) {
    throw new Error(translate(
      "This consolidation has no save receipt. Review saved summaries in the Memory Book before starting a new consolidation.",
      "ArchiveLore_Consolidation_RetryNeedsReview",
    ));
  }
  const sourceLabel = translate("Entries", "ArchiveLore_ContextSettings_Entries");
  const targetLabel = translate("Compress Memories", "ArchiveLore_ConsolidateArcs_Title");
  const selectedEntries = Array.isArray(payload.selectedEntries) ? payload.selectedEntries : [];
  if (!lorebookName || selectedEntries.length === 0) {
    throw new Error("압축 작업에 필요한 로어북 또는 원본 항목 정보가 없어요.");
  }

  jobContext.setState("generating", {
    detail: `${sourceLabel} -> ${targetLabel}`,
  });
  const analysis = await runSummaryAnalysisSequential(
    selectedEntries,
    {
      presetKey: payload.presetKey,
      ...compressionOptions,
      maxItemsPerPass: payload.maxItemsPerPass,
      maxPasses: payload.maxPasses,
      minAssigned: payload.minAssigned,
      tokenTarget: payload.tokenTarget,
      promptText: payload.promptText,
    },
    payload.profileSettings || null,
  );
  jobContext.throwIfCancelled();
  const summaryCandidates = Array.isArray(analysis?.summaryCandidates)
    ? analysis.summaryCandidates
    : [];
  if (summaryCandidates.length === 0) {
    throw new Error("저장할 수 있는 압축 결과를 만들지 못했어요.");
  }

  const liveSettings = simpleSettings(initializeSettings());
  if (liveSettings.moduleSettings?.showConsolidationPreviews) {
    let latestCommittedLorebookData = null;
    const approval = await awaitStmbJobApproval(
      jobContext,
      {
        kind: "consolidationApproval",
        title: targetLabel,
        detail: job.detail,
        open: async () => {
          const previewResult = await runConsolidationPreviewWorkflow({
            initialAnalysis: analysis,
            selectedEntries,
            ...compressionOptions,
            sourceLabel,
            targetLabel,
            throwIfCancelled: () => jobContext.throwIfCancelled(),
            generateAnalysis: async (entries, lockedSummaries) => {
              jobContext.setState("generating", {
                detail: `${sourceLabel} -> ${targetLabel}`,
              });
              return await runSummaryAnalysisSequential(
                entries,
                {
                  presetKey: payload.presetKey,
                  ...compressionOptions,
                  maxItemsPerPass: payload.maxItemsPerPass,
                  maxPasses: payload.maxPasses,
                  minAssigned: payload.minAssigned,
                  tokenTarget: payload.tokenTarget,
                  promptText: payload.promptText,
                  lockedSummaries,
                },
                payload.profileSettings || null,
              );
            },
            commitCandidates: async (candidates, consolidationRunId) => {
              jobContext.setState("saving", { detail: lorebookName });
              let result = null;
              await withStmbWriteLane({ type: "lorebook", name: lorebookName }, async () => {
                const freshLorebook = await loadWorldInfo(lorebookName);
                if (!freshLorebook?.entries) {
                  throw new Error(`「${lorebookName}」 로어북을 불러오지 못했어요.`);
                }
                verifyConsolidationSourceFingerprints(
                  freshLorebook,
                  payload.sourceFingerprints || {},
                  collectSummaryMemberIds(candidates),
                );
                result = await commitSummaryEntries({
                  consolidationRunId,
                  chatRef: job.chatRef,
                  onCheckpoint: id => jobContext.patch({ payload: {
                    ...jobContext.job.payload,
                    consolidationCheckpointIds: [...(jobContext.job.payload.consolidationCheckpointIds || []), id],
                  } }),
                  lorebookName,
                  lorebookData: freshLorebook,
                  summaryCandidates: candidates,
                  ...compressionOptions,
                  disableOriginals: !!payload.disableOriginals,
                  summaryEntrySettings: payload.summaryEntrySettings,
                  orderMode: payload.summaryOrderMode,
                  orderValue: payload.summaryOrderValue,
                  reverseStart: payload.summaryReverseStart,
                  entryMetadata: payload.entryMetadata,
                  applyCharacterFilters: payload.applyCharacterFilters,
                });
                latestCommittedLorebookData = freshLorebook;
              });
              return result;
            },
          });
          return { decision: "accept", previewResult };
        },
      },
      { detail: job.detail },
    );
    if (approval?.decision === "cancel" || approval?.decision === "reject") {
      jobContext.patch({ state: "canceled", detail: "검토 중 취소됨" });
      return;
    }
    if (approval?.decision === "error") {
      throw approval.error || new Error("Consolidation approval failed.");
    }
    const previewResult = approval?.previewResult;
    const created = Number(previewResult?.created || 0);
    if (previewResult?.canceled && !previewResult.created) {
      jobContext.patch({ state: "canceled", detail: "검토 중 취소됨" });
      return;
    }
    jobContext.setResult({
      lorebookName,
      ...compressionOptions,
      created,
      leftovers: Array.isArray(previewResult?.leftovers)
        ? previewResult.leftovers.length
        : 0,
    });
    await runPostConsolidationCommitFlow({
      created,
      ...compressionOptions,
      lorebookName,
      lorebookData: latestCommittedLorebookData,
      chatRef: job.chatRef,
    });
    return;
  }

  jobContext.setState("saving", { detail: lorebookName });
  let created = 0;
  let latestCommittedLorebookData = null;
  await withStmbWriteLane({ type: "lorebook", name: lorebookName }, async () => {
    const freshLorebook = await loadWorldInfo(lorebookName);
    if (!freshLorebook?.entries) {
      throw new Error(`「${lorebookName}」 로어북을 불러오지 못했어요.`);
    }
    verifyConsolidationSourceFingerprints(freshLorebook, payload.sourceFingerprints || {});
    const result = await commitSummaryEntries({
      consolidationRunId: job.id,
      chatRef: job.chatRef,
      onCheckpoint: id => jobContext.patch({ payload: {
        ...jobContext.job.payload,
        consolidationCheckpointIds: [...(jobContext.job.payload.consolidationCheckpointIds || []), id],
      } }),
      lorebookName,
      lorebookData: freshLorebook,
      summaryCandidates,
      ...compressionOptions,
      disableOriginals: !!payload.disableOriginals,
      summaryEntrySettings: payload.summaryEntrySettings,
      orderMode: payload.summaryOrderMode,
      orderValue: payload.summaryOrderValue,
      reverseStart: payload.summaryReverseStart,
      entryMetadata: payload.entryMetadata,
      applyCharacterFilters: payload.applyCharacterFilters,
    });
    created = Array.isArray(result?.results) ? result.results.length : summaryCandidates.length;
    latestCommittedLorebookData = freshLorebook;
    jobContext.setResult({
      lorebookName,
      ...compressionOptions,
      created,
      leftovers: analysis.leftovers?.length || 0,
    });
  });
  await runPostConsolidationCommitFlow({
    created,
    ...compressionOptions,
    lorebookName,
    lorebookData: latestCommittedLorebookData,
    chatRef: job.chatRef,
  });
}

async function showConsolidationRecoveryPopup() {
  const checkpoints = getUnfinishedConsolidationCheckpoints();
  if (checkpoints.length === 0) {
    toastr.info(translate("No pending consolidation saves.", "ArchiveLore_Consolidation_NoPending"), "ArchiveLore");
    return;
  }
  const rows = checkpoints.map(item => `<div class="info_block marginBot5" data-checkpoint-id="${escapeHtml(item.id)}">
    <strong>${escapeHtml(item.lorebookName)}</strong> · ${escapeHtml(item.status === 'needsReview'
      ? translate('Needs Review', 'ArchiveLore_Jobs_NeedsReview')
      : translate('Pending', 'ArchiveLore_Consolidation_Pending'))}
    <p>${escapeHtml(item.status === 'needsReview'
      ? translate('Saved consolidation state could not be confirmed. Review the Memory Book before starting again.', 'ArchiveLore_Consolidation_ReviewRequired')
      : translate('Check the saved summary before resuming.', 'ArchiveLore_Consolidation_RecoveryHint'))}</p>
    <button type="button" class="menu_button archive-lore-review-consolidation">${escapeHtml(translate('Review details', 'ArchiveLore_Consolidation_ReviewAction'))}</button>
    ${item.status === 'needsReview' ? `<button type="button" class="menu_button archive-lore-dismiss-consolidation">${escapeHtml(translate('Dismiss after review', 'ArchiveLore_Consolidation_DismissAction'))}</button>` : ''}
    ${item.status === 'needsReview' ? '' : `<button type="button" class="menu_button archive-lore-resume-consolidation">${escapeHtml(translate('Resume', 'ArchiveLore_Consolidation_Resume'))}</button>`}
  </div>`).join('');
  const popup = new Popup(DOMPurify.sanitize(`<h3>${escapeHtml(translate('Consolidation recovery', 'ArchiveLore_Consolidation_RecoveryTitle'))}</h3><div id="archive-lore-recovery-list">${rows}</div>`),
    POPUP_TYPE.TEXT, '', { wide: true, large: true, allowVerticalScrolling: true, okButton: false,
      cancelButton: translate('Close', 'ArchiveLore_Close') });
  markStmbPopup(popup);
  const shown = popup.show();
  const recoveryList = popup.dlg?.querySelector('#archive-lore-recovery-list');
  mountListSort(recoveryList, getPopupSort(popup), {
    book: translate('Memory Book', 'ArchiveLore_Compaction_MemoryBook'),
  }, { book: row => row.querySelector('strong')?.textContent.trim() }, ':scope > [data-checkpoint-id]');
  popup.dlg?.addEventListener('click', async event => {
    const row = event.target.closest('[data-checkpoint-id]');
    if (!row) return;
    const checkpoint = checkpoints.find(item => item.id === row.dataset.checkpointId);
    if (event.target.closest('.archive-lore-review-consolidation')) {
      const details = new Popup(DOMPurify.sanitize(`<h3>${escapeHtml(checkpoint.lorebookName)}</h3>
        <p>${escapeHtml(checkpoint.candidate.ARCHIVE_LORE_commitTitle || checkpoint.candidate.title || '')}</p>
        <p>${escapeHtml((checkpoint.sources || []).map(source => source.uid).join(', '))}</p>
        <p>${escapeHtml(checkpoint.error || '')}</p>`), POPUP_TYPE.TEXT, '', {
        okButton: false, cancelButton: translate('Close', 'ArchiveLore_Close') });
      markStmbPopup(details);
      await details.show();
      return;
    }
    if (event.target.closest('.archive-lore-dismiss-consolidation')) {
      await dismissConsolidationCheckpoint(row.dataset.checkpointId);
      row.remove();
      return;
    }
    const button = event.target.closest('.archive-lore-resume-consolidation');
    if (!button) return;
    button.disabled = true;
    try {
      await resumeConsolidationCheckpointById(row.dataset.checkpointId);
      if (checkpoint && !checkpoint.postEffectsDone) {
        if (checkpoint.chatKey === getStmbChatKey()) {
          await runPostConsolidationCommitFlow({ created: 1, targetTier: checkpoint.options.targetTier, manualCompression: checkpoint.options.manualCompression,
            lorebookName: checkpoint.lorebookName, lorebookData: await loadWorldInfo(checkpoint.lorebookName) });
        } else {
          await markConsolidationPostEffectsDone(checkpoint.lorebookName, checkpoint.options.targetTier, checkpoint.chatKey, checkpoint.options.manualCompression);
        }
      }
      row.remove();
      toastr.success(translate('Consolidation save confirmed.', 'ArchiveLore_Consolidation_Confirmed'), 'ArchiveLore');
    } catch (error) {
      const message = row.querySelector('p');
      if (message) message.textContent = error?.code === 'ARCHIVE_LORE_CONSOLIDATION_NEEDS_REVIEW'
        ? translate('Saved consolidation state could not be confirmed. Review the Memory Book before starting again.', 'ArchiveLore_Consolidation_ReviewRequired')
        : error.message;
    } finally { button.disabled = false; }
  });
  await shown;
}

async function initiateMemoryCreation(selectedProfileIndex = null, dateCollection = null, options = {}) {
  if (globalThis.archiveLoreFork) assertSoloChat(getContext());
  if (archiveDateCollection && dateCollection?.batch !== archiveDateCollection) return false;
  dateCollection?.assertCurrent();
  if(globalThis.archiveLoreUndoing){toastr.info('되돌리기가 끝난 뒤 수집해 줘.','Archive Lore');return false;}
  const reminderChatKey = getStmbChatKey();
  if (guardPendingProgress()) return false;
  // Early validation checks (no flag set yet) - GROUP CHAT COMPATIBLE
  const context = getCurrentMemoryBooksContext();
  const memoryOriginSnapshot = captureMemoryOriginSnapshot(context);

  // For single character chats, check character data
  if (!context.isGroupChat) {
    if (!characters || characters.length === 0 || !characters[this_chid]) {
      toastr.error(
        translate(
          "SillyTavern is still loading character data, please wait a few seconds and try again.",
          "ArchiveLore_LoadingCharacterData",
        ),
        "ArchiveLore",
      );
      return false;
    }
  }
  // For group chats, check that we have group data
  else {
    if (!context.groupId || !context.groupName) {
      toastr.error(
        translate(
          "Group chat data not available, please wait a few seconds and try again.",
          "ArchiveLore_GroupChatDataUnavailable",
        ),
        "ArchiveLore",
      );
      return false;
    }
  }

  // RACE CONDITION FIX: Check and set flag atomically
  if (isProcessingMemory) {
    return false;
  }

  // Set processing flag IMMEDIATELY after validation to prevent race conditions
  isProcessingMemory = true;

  try {
    const settings = initializeSettings();

    // Optionally unhide hidden messages before any scene compilation/token estimation.
    // getSceneData() compiles a scene for token estimation and can fail with "No visible messages"
    // when the selected range is hidden.

    // All the validation and processing logic
    const sceneData = await getSceneData();
    if (!sceneData) {
      console.error("ArchiveLore: No scene selected for memory initiation");
      const markers = getSceneMarkers() || {};
      const selectedMessages = Number.isInteger(markers.sceneStart)
        && Number.isInteger(markers.sceneEnd)
        ? chat.slice(markers.sceneStart, markers.sceneEnd + 1).filter(Boolean)
        : [];
      const sceneOnlyContainsHiddenMessages = selectedMessages.length > 0
        && selectedMessages.every(message => message.is_system);
      if (!sceneOnlyContainsHiddenMessages) {
        toastr.error(
          translate("No scene selected", "ArchiveLore_NoSceneSelected"),
          "ArchiveLore",
        );
      }
      isProcessingMemory = false;
      return false;
    }

    const lorebookValidation = await validateLorebook();
    if (!lorebookValidation.valid) {
      if (!lorebookValidation.handled) {
        console.error(
          "ArchiveLore: Lorebook validation failed:",
          lorebookValidation.error,
        );
        toastr.error(
          translate(
            lorebookValidation.error,
            "ArchiveLore_LorebookValidationError",
          ),
          "ArchiveLore",
        );
      }
      isProcessingMemory = false;
      return false;
    }

    const collectionContext = {memoryBooksContext: context};

    const effectiveSettings = await showAndGetMemorySettings(
      sceneData,
      lorebookValidation,
      selectedProfileIndex,
    );
    if (!effectiveSettings) {
      isProcessingMemory = false;
      return false; // User cancelled
    }
    if (guardPendingProgress(memoryOriginSnapshot.chatKey)) {
      isProcessingMemory = false;
      return false;
    }

    effectiveSettings.collectionChunk = options.collectionChunk || null;

    if (dateCollection) {
      dateCollection.assertCurrent();
      dateCollection.batch.book ||= lorebookValidation.name;
      if (dateCollection.batch.book !== lorebookValidation.name) throw Error('저장할 로어북이 변경되었습니다.');
      effectiveSettings.dateCollection = dateCollection;
      effectiveSettings.profileSettings = {...effectiveSettings.profileSettings, titleFormat:ARCHIVE_LORE_TITLE_FORMAT};
    }

    // Close settings popup if open
    if (currentPopupInstance) {
      currentPopupInstance.completeCancelled();
      currentPopupInstance = null;
    }

    if (areStmbJobsEnabled() && !dateCollection) {
      const job = await buildQueuedMemoryJob(
        sceneData,
        lorebookValidation,
        effectiveSettings,
        collectionContext,
        memoryOriginSnapshot,
      );
      if (!job) {
        return false;
      }
      if (guardPendingProgress(job.chatKey)) return false;
      const queued = enqueueStmbJob(job);
      if (!queued) return false;
      toastr.info(
        translate("Memory job queued.", "ArchiveLore_Jobs_MemoryQueued"),
        "ArchiveLore",
      );
      return options.waitForQueuedCompletion ? await awaitStmbJobCompletion(queued) : true;
    }

    // Execute the main process with retry logic
    return await executeMemoryGeneration(
      sceneData,
      lorebookValidation,
      effectiveSettings,
      0,
      dateCollection?.batch.task || null,
      collectionContext,
      { memoryOriginSnapshot },
    );
  } catch (error) {
    console.error(
      "ArchiveLore: Critical error during memory initiation:",
      error,
    );
    toastr.error(
      __st_t_tag`An unexpected error occurred: ${error.message}`,
      "ArchiveLore",
    );
    return false;
  } finally {
    // ALWAYS reset the flag, no matter how we exit
    isProcessingMemory = false;
    refreshCollectionStatus();

  }
}

/**
 * Helper function to convert old boolean auto-hide settings to new dropdown format
 */
function getAutoHideMode(moduleSettings) {
  // Handle new format
  if (moduleSettings.autoHideMode) {
    return moduleSettings.autoHideMode;
  }

  // Convert from old boolean format for backward compatibility
  if (moduleSettings.autoHideAllMessages) {
    return "all";
  } else if (moduleSettings.autoHideLastMemory) {
    return "last";
  } else {
    return "none";
  }
}

/**
 * Update lorebook status display in settings popup
 */
function updateLorebookStatusDisplay() {
  const settings = extension_settings.ArchiveLore;
  if (!settings) return;
  const route = getArchiveLoreBookRoute(), name = getCurrentCanonicalLorebookName();
  const badge = document.querySelector('#archive-lore-mode-badge');
  if (badge) badge.textContent = route ? BOOK_MODES.find(([id]) => id === route.mode)?.[1] : '채팅 로어북';
  const status = document.querySelector('#archive-lore-lorebook-status');
  if (status) status.textContent = name || '연결된 로어북 없음';
  const info = document.querySelector('#archive-lore-automatic-info small');
  if (info) info.textContent = '저장·검색 대상 · ' + (name || '연결된 로어북 없음');
  const template = document.querySelector('#archive-lore-lorebook-name-template');
  if (template) template.disabled = !settings.moduleSettings.autoCreateLorebook;
}

/**
 * Populate inline button containers with dynamic buttons (profile and manual lorebook buttons)
 */
function populateInlineButtons() {
  collectionStatusPanel?.dispose();collectionStatusPanel=null;
  if(globalThis.archiveLoreFork) restoreFeatureButtons(currentPopupInstance?.dlg);
  if (!currentPopupInstance?.dlg) return;

  const settings = initializeSettings();
  const stmbData = getSceneMarkers() || {};

  // Get all button containers

  const profileButtonsContainer = currentPopupInstance.content.querySelector(
    "#archive-lore-profile-buttons",
  );
  const extraFunctionContainer = currentPopupInstance.content.querySelector(
    "#archive-lore-extra-function-buttons",
  );
  const promptButtonsContainer = currentPopupInstance.content.querySelector(
    "#archive-lore-prompt-manager-buttons",
  );

  // Populate manual lorebook buttons if container exists and manual mode is enabled

  if (!profileButtonsContainer || !extraFunctionContainer) return;

  // Create profile action buttons
  const profileButtons = [
    {
      text: "⭐ " + translate("Set as Default", "ArchiveLore_SetAsDefault"),
      id: "archive-lore-set-default-profile",
      action: () => {
        const profileSelect = currentPopupInstance?.dlg?.querySelector(
          "#archive-lore-profile-select",
        );
        if (!profileSelect) return;

        const selectedIndex = clampInt(readIntInput(profileSelect, settings.defaultProfile ?? 0), 0, settings.profiles.length - 1);
        if (selectedIndex === settings.defaultProfile) {
          return;
        }

        settings.defaultProfile = selectedIndex;
        saveSettingsDebounced();
        const displayName = settings.profiles[selectedIndex].name;
        toastr.success(
          __st_t_tag`"${displayName}" is now the default profile.`,
          "ArchiveLore",
        );
        refreshPopupContent();
      },
    },
    {
      text: "✏️ " + translate("Edit Profile", "ArchiveLore_EditProfile"),
      id: "archive-lore-edit-profile",
      action: async () => {
        try {
          const profileSelect = currentPopupInstance?.dlg?.querySelector(
            "#archive-lore-profile-select",
          );
          if (!profileSelect) return;

          const selectedIndex = clampInt(readIntInput(profileSelect, settings.defaultProfile ?? 0), 0, settings.profiles.length - 1);
          const selectedProfile = settings.profiles[selectedIndex];

          // Migrate legacy dynamic flag to provider-based current_st and allow editing of non-connection fields
          if (selectedProfile.useDynamicSTSettings) {
            selectedProfile.connection = selectedProfile.connection || {};
            selectedProfile.connection.api = "current_st";
            delete selectedProfile.useDynamicSTSettings;
            saveSettingsDebounced();
          }

          await editProfile(settings, selectedIndex, refreshPopupContent);
        } catch (error) {
          console.error(`${MODULE_NAME}: Error in edit profile:`, error);
          toastr.error(
            translate(
              "Failed to edit profile",
              "ArchiveLore_FailedToEditProfile",
            ),
            "ArchiveLore",
          );
        }
      },
    },
    {
      text: "➕ " + translate("New Profile", "ArchiveLore_NewProfile"),
      id: "archive-lore-new-profile",
      action: async () => {
        try {
          await newProfile(settings, refreshPopupContent);
        } catch (error) {
          console.error(`${MODULE_NAME}: Error in new profile:`, error);
          toastr.error(
            translate(
              "Failed to create profile",
              "ArchiveLore_FailedToCreateProfile",
            ),
            "ArchiveLore",
          );
        }
      },
    },
  ];

  // Create additional function buttons
  const extraFunctionButtons = [];

  // Create additional function buttons
  const promptManagerButtons = [
    {
      text: pendingProgressLabel(),
      id: "archive-lore-pending-progress",
      action: async () => {
        if (currentPopupInstance) await currentPopupInstance.completeCancelled();
        await showPendingProgress();
      },
    },
    {
      text: "⚙️ " + translate("General Settings", "ArchiveLore_Preferences"),
      id: "archive-lore-general-settings",
      action: showGeneralSettingsPopup,
    },
    {
      text:
        "🧩 " +
        translate(
          "Summary Prompt Manager",
          "ArchiveLore_SummaryPromptManager",
        ),
      id: "archive-lore-prompt-manager",
      action: async () => {
        try {
          await showPromptManagerPopup();
          await refreshPopupContent();
        } catch (error) {
          console.error(`${MODULE_NAME}: Error opening prompt manager:`, error);
          toastr.error(
            translate(
              "Failed to open Summary Prompt Manager",
              "ArchiveLore_FailedToOpenSummaryPromptManager",
            ),
            "ArchiveLore",
          );
        }
      },
    },
    {
      text:
        "🧱 " +
        translate(
          "Consolidation Prompt Manager",
          "ArchiveLore_ArcPromptManager",
        ),
      id: "archive-lore-arc-prompt-manager",
      action: async () => {
        try {
          await showArcPromptManagerPopup();
          await refreshPopupContent();
        } catch (error) {
          console.error(
            `${MODULE_NAME}: Error opening Consolidation Prompt Manager:`,
            error,
          );
          toastr.error(
            translate(
              "Failed to open Consolidation Prompt Manager",
              "ArchiveLore_FailedToOpenArcPromptManager",
            ),
            "ArchiveLore",
          );
        }
      },
    },
    {
      text: "🎡 " + translate("Trackers & Side Prompts", "ArchiveLore_SidePrompts"),
      id: "archive-lore-side-prompts",
      action: async () => {
        try {
          await showSidePromptsPopup();
        } catch (error) {
          console.error(`${MODULE_NAME}: Error opening Trackers & Side Prompts Manager:`, error);
          toastr.error(
            translate(
              "Failed to open Trackers & Side Prompts Manager",
              "ArchiveLore_FailedToOpenSidePrompts",
            ),
            "ArchiveLore",
          );
        }
      },
    },
    {
      text: "📝 " + translate("Compaction", "ArchiveLore_Compaction_Title"),
      id: "archive-lore-compact-review",
      action: async () => {
        try {
          await showStmbEntryReviewPopup({ showGoBack: true });
        } catch (error) {
          console.error(`${MODULE_NAME}: Error opening Compaction:`, error);
          toastr.error(
            translate(
              "Failed to open Compaction",
              "ArchiveLore_FailedToOpenCompactReview",
            ),
            "ArchiveLore",
          );
        }
      },
    },
    {
      text: "🛠 " + translate("Consolidation recovery", "ArchiveLore_Consolidation_RecoveryTitle"),
      id: "archive-lore-consolidation-recovery",
      action: showConsolidationRecoveryPopup,
    },
  ];

  // Clear containers and populate with buttons
  profileButtonsContainer.innerHTML = "";
  extraFunctionContainer.innerHTML = "";
  promptButtonsContainer.innerHTML = "";

  // Add profile action buttons
  profileButtons.forEach((buttonConfig) => {
    const button = document.createElement("div");
    button.className = "menu_button interactable whitespacenowrap";
    button.id = buttonConfig.id;
    button.textContent = buttonConfig.text;
    button.addEventListener("click", buttonConfig.action);
    profileButtonsContainer.appendChild(button);
  });

  // Add Extra Function Buttons buttons
  extraFunctionButtons.forEach((buttonConfig) => {
    const button = document.createElement("div");
    button.className = "menu_button interactable whitespacenowrap";
    button.id = buttonConfig.id;
    button.textContent = buttonConfig.text;
    button.addEventListener("click", buttonConfig.action);
    extraFunctionContainer.appendChild(button);
  });

  // break out prompt manager buttons
  promptManagerButtons.forEach((buttonConfig) => {
    const button = document.createElement("div");
    button.className = "menu_button interactable whitespacenowrap";
    button.id = buttonConfig.id;
    button.textContent = buttonConfig.text;
    button.addEventListener("click", buttonConfig.action);
    promptButtonsContainer.appendChild(button);
  });
  if (globalThis.archiveLoreFork) {
  if(globalThis.archiveLoreSearch){
    collectionStatusPanel=createCollectionStatusPanel({
      search:globalThis.archiveLoreSearch,
      readResult:()=>null,
      busy:()=>isMemoryProcessing()||getStmbInFlightCount()>0,
      subscribeJobs:subscribeToStmbJobs,
      undo:undoLastArchiveCollection,
    });
  }
  const actions = {
    'al-context-panel': () => createHomeContext({
      settings, markers:getSceneMarkers(), length:chat.length,
      collectionStatus:collectionStatusPanel?.status,
      book:getCurrentCanonicalLorebookName(),
      books:globalThis.archiveLoreSearch?.books() || [...getCurrentChatLorebookNames(settings)],translate,
      // This home belongs to the Archive layout; storage routing must not pick its UI.
      changeBook:()=>showArchiveLorePreferences(),
      changeProfile:async(index)=>{
        if(isMemoryProcessing())throw new Error('수집이 끝난 뒤 프로필을 변경해 주세요.');
        if(!settings.profiles[index])throw new Error('수집 프로필을 찾을 수 없습니다.');
        settings.defaultProfile=index;
        const select=currentPopupInstance?.dlg?.querySelector('#archive-lore-profile-select');
        if(select)select.value=String(index);
        saveSettingsDebounced();await refreshPopupContent();
      },
      editProfile:()=>editProfile(settings,settings.defaultProfile,refreshPopupContent),
      newProfile:()=>newProfile(settings,refreshPopupContent),
      connection:createConnectionPicker({settings,profiles:extension_settings.connectionManager?.profiles || [],service:getContext().ConnectionManagerRequestService,save:saveSettingsDebounced,compact:true}),
    }),
    'al-native-collect': async () => {try {return await collectNextArchiveLore();} finally {await refreshPopupContent();}},
    'al-native-undo': undoLastArchiveCollection,
    'al-native-recover': () => recoverArchiveCollectionProgress(),
    'al-native-range': () => globalThis.archiveLoreSearch.openRange(),
    'al-native-consolidate': () => showSummaryConsolidationPopup({ showGoBack: true }),
    'al-preferences': () => showArchiveLorePreferences(),
    'al-search-settings': () => globalThis.archiveLoreSearch.openSettings(),
    'al-overall-core': async () => {
      const core=globalThis.archiveLoreOverallCore;
      if(!core)return;
      const key=getStmbChatKeySafe();
      const content=document.createElement('section');
      const heading=document.createElement('h3');
      heading.textContent='전체 코어';
      const text=document.createElement('p');
      text.textContent=(await core.read()) || '저장된 전체 코어가 없어요.';
      text.style.cssText='text-align:left;white-space:pre-wrap;overflow-wrap:anywhere';
      content.append(heading);
      if(!simpleMode(settings).enabled){
        const label=document.createElement('label'),checkbox=document.createElement('input'),caption=document.createElement('span');
        label.className='checkbox_label';
        checkbox.type='checkbox';checkbox.checked=core.automatic();
        caption.textContent='기억 수집 후 전체 코어 자동 갱신';
        label.append(checkbox,caption);
        content.append(label);
        checkbox.onchange=async()=>{
          checkbox.disabled=true;
          try{
            if(key!==getStmbChatKeySafe())throw Error('현재 채팅에서 전체 코어를 다시 열어 주세요.');
            await core.setAutomatic(checkbox.checked);
          }catch(error){
            checkbox.checked=!checkbox.checked;
            toastr.warning(error.message,'Archive Lore');
          }finally{checkbox.disabled=false;}
        };
      }
      content.append(text);
      if(await reviewArchiveStateDraft(content,'전체 코어 다시 만들기')){
        if(key!==getStmbChatKeySafe())throw Error('현재 채팅에서 전체 코어를 다시 열어 주세요.');
        if(await core.update())toastr.success('전체 코어를 로어북에 저장했어요.','Archive Lore');
      }
    },
    'al-state-index': async () => {
      const manager=globalThis.archiveLoreStateIndex;
      if(!manager)return;
      const key=getStmbChatKeySafe();
      const assertCurrent=()=>{
        if(!key || key!==getStmbChatKeySafe())throw Error('현재 채팅에서 상태 인덱스를 다시 열어 주세요.');
      };
      assertCurrent();
      const confirm=async text=>{
        const dialog=new Popup(text,POPUP_TYPE.CONFIRM,'',{okButton:'확인',cancelButton:'취소'});
        markStmbPopup(dialog);
        return await dialog.show()===POPUP_RESULT.AFFIRMATIVE;
      };
      const node=createStatePanel(manager,{confirm,review:reviewArchiveStateDraft,types:STATE_TYPES,assertCurrent});
      const popup=new Popup(node,POPUP_TYPE.TEXT,'',{cancelButton:'닫기',wide:true,large:true,allowVerticalScrolling:true,okButton:false});
      markStmbPopup(popup);
      try {await popup.show();}
      finally {node.dispose?.();}
    },
    'al-search-tools': () => globalThis.archiveLoreSearch.openTools(),
    'al-native-clear': () => {clearScene();return refreshPopupContent();},
  };
  const assertSimpleIdle = () => {
    if(isMemoryProcessing() || hasActiveStmbJobs() || getStmbInFlightCount()>0 || globalThis.archiveLoreSearch?.busy?.() || (streamingProcessor && !streamingProcessor.isFinished))
      throw new Error('진행 중인 작업이 끝난 뒤 간편모드 설정을 바꿔 주세요.');
  };
  const saveSimple = patch => {
    assertSimpleIdle();
    settings.moduleSettings.archiveLoreSimple = {...simpleMode(settings),...patch};
    saveSettingsDebounced();
    globalThis.archiveLoreSearch?.modeChanged?.();
  };
  actions['al-mode-toggle'] = () => createSimpleToggle({settings,translate,change:async enabled=>{saveSimple({enabled});await refreshPopupContent();}});
  if(simpleMode(settings).enabled) {
    const effective = simpleSettings(settings);
    if(effective.profiles[effective.defaultProfile]) effective.profiles[effective.defaultProfile].archiveLoreConnectionProfileId = simpleMode(settings).connectionId;
    const connection = createConnectionPicker({settings:effective,profiles:extension_settings.connectionManager?.profiles || [],service:getContext().ConnectionManagerRequestService,compact:true,
      save:()=>saveSimple({connectionId:effective.profiles[effective.defaultProfile].archiveLoreConnectionProfileId || ''})});
    connection.querySelector('label').firstChild.textContent = '수집·통합·사이드 AI';
    actions['al-simple-panel'] = () => createSimpleHome({settings,markers:getSceneMarkers(),length:chat.length,
      book:getCurrentCanonicalLorebookName(),connection,collectionStatus:collectionStatusPanel?.status,actions,translate,
      changeSides:(id,value)=>saveSimple({sides:{...simpleMode(settings).sides,[id]:value}})});
  }
  organizeMemoryBooks(currentPopupInstance.dlg,actions,currentPopupInstance.content);
  refreshRecoveryActions();
  }

}

/**
 * Show the Summary Prompt Manager popup
 */
async function showPromptManagerPopup() {
  try {
    // Initialize the prompt manager on first use
    const settings = extension_settings.ArchiveLore;
    await SummaryPromptManager.firstRunInitIfMissing(settings);

    // Get list of presets
    const presets = await SummaryPromptManager.listPresets();

    // Build the popup content
    let content =
      '<h3 data-i18n="ArchiveLore_PromptManager_Title">Summary Prompt Manager</h3>';
    content += '<div class="world_entry_form_control">';
    content +=
      '<p data-i18n="ArchiveLore_PromptManager_Desc">Manage your summary generation prompts. All presets are editable.</p>';
    content += "</div>";

    // Search/filter box
    content += '<div class="world_entry_form_control">';
    content +=
      '<input type="text" id="archive-lore-prompt-search" class="text_pole" placeholder="Search presets..." aria-label="Search presets" data-i18n="[placeholder]ArchiveLore_PromptManager_Search;[aria-label]ArchiveLore_PromptManager_Search" />';
    content += "</div>";

    // Preset list container (table content rendered via Handlebars after popup creation)
    content +=
      '<div id="archive-lore-preset-list" class="padding10 marginBot10" style="max-height: 400px; overflow-y: auto;"></div>';
    if(globalThis.archiveLoreOverallCore)
      content += '<button type="button" id="al-overall-core-prompt" class="menu_button">전체 코어 프롬프트</button>';

    // Action buttons
    content +=
      '<div class="buttons_block justifyCenter gap10px whitespacenowrap">';
    content +=
      '<button type="button" id="archive-lore-pm-new" class="menu_button" title="새 프롬프트" aria-label="새 프롬프트"><i class="fa-solid fa-plus" aria-hidden="true"></i></button>';
    content +=
      '<button type="button" id="archive-lore-pm-export" class="menu_button" title="JSON 내보내기" aria-label="JSON 내보내기"><i class="fa-solid fa-file-export" aria-hidden="true"></i></button>';
    content +=
      '<button type="button" id="archive-lore-pm-import" class="menu_button" title="JSON 가져오기" aria-label="JSON 가져오기"><i class="fa-solid fa-file-import" aria-hidden="true"></i></button>';

    content +=
      '<button id="archive-lore-pm-apply" class="menu_button whitespacenowrap" disabled data-i18n="ArchiveLore_PromptManager_ApplyToProfile">✅ Apply to Selected Profile</button>';
    content += "</div>";

    // Hidden file input for import
    content +=
      '<input type="file" id="archive-lore-pm-import-file" accept=".json" style="display: none;" />';

    const popup = new Popup(content, POPUP_TYPE.TEXT, "", withGoBackButton({
      wide: true,
      large: true,
      allowVerticalScrolling: true,
      okButton: false,
      cancelButton: translate("Close", "ArchiveLore_Close"),
    }));

    // Attach handlers before showing the popup to ensure interactivity
    setupPromptManagerEventHandlers(popup);
    popup.dlg?.querySelector('#al-overall-core-prompt')?.addEventListener('click',async()=>{
      const core=globalThis.archiveLoreOverallCore;
      const section=document.createElement('section'),title=document.createElement('h3'),editor=document.createElement('textarea');
      const reset=document.createElement('button');
      title.textContent='전체 코어 프롬프트';
      editor.className='text_pole';editor.rows=12;editor.maxLength=12000;
      editor.value=core.prompt();editor.setAttribute('aria-label','전체 코어 프롬프트');
      reset.className='menu_button';reset.type='button';reset.textContent='기본 프롬프트 불러오기';
      reset.onclick=()=>{editor.value=core.defaultPrompt;};
      section.append(title,editor,reset);
      if(await reviewArchiveStateDraft(section,'프롬프트 저장')){
        core.savePrompt(editor.value);
        toastr.success('전체 코어 프롬프트를 저장했어요.','Archive Lore');
      }
    });

    // Initial render of presets table using Handlebars
    const listEl = popup.dlg?.querySelector("#archive-lore-preset-list");
    if (listEl) {
      const items = (presets || []).map((p) => ({
        key: String(p.key || ""),
        displayName: String(p.displayName || ""),
      }));
      listEl.innerHTML = DOMPurify.sanitize(
        summaryPromptsTableTemplate({ items }),
      );
      mountTableSort(listEl.querySelector('table'), summaryPromptViewSort, ['name'], {
        name: row => row.querySelector('.archive-lore-preset-name')?.textContent.trim(),
      });
    }

    if (await popup.show() !== POPUP_RESULT.AFFIRMATIVE) summaryPromptViewSort.reset();
  } catch (error) {
    console.error("ArchiveLore: Error showing prompt manager:", error);
    toastr.error(
      translate(
        "Failed to open Summary Prompt Manager",
        "ArchiveLore_FailedToOpenSummaryPromptManager",
      ),
      "ArchiveLore",
    );
  }
}

/**
 * Setup event handlers for the prompt manager popup
 */

function setupPromptManagerEventHandlers(popup) {
  const dlg = popup.dlg;
  let selectedPresetKey = null;

  // Row selection and inline actions
  dlg.addEventListener("click", async (e) => {
    // Handle inline action icon buttons first
    const actionBtn = e.target.closest(".archive-lore-action");
    if (actionBtn) {
      e.preventDefault();
      e.stopPropagation();
      const row = actionBtn.closest("tr[data-preset-key]");
      const key = row?.dataset.presetKey;
      if (key == null) return;

      // Keep row visually selected using ST theme colors
      dlg.querySelectorAll("tr[data-preset-key]").forEach((r) => {
        r.classList.remove("ui-state-active");
        r.style.backgroundColor = "";
        r.style.border = "";
      });
      if (row) {
        row.style.backgroundColor = "var(--cobalt30a)";
        row.style.border = "";
        selectedPresetKey = key;
      }
      const applyBtn = dlg.querySelector("#archive-lore-pm-apply");
      if (applyBtn) applyBtn.disabled = false;

      if (actionBtn.classList.contains("archive-lore-action-edit")) {
        await editPreset(popup, key);
      } else if (actionBtn.classList.contains("archive-lore-action-duplicate")) {
        await duplicatePreset(popup, key);
      } else if (actionBtn.classList.contains("archive-lore-action-delete")) {
        await deletePreset(popup, key);
      }
      return;
    }

    // Handle row selection
    const row = e.target.closest("tr[data-preset-key]");
    if (row) {
      dlg.querySelectorAll("tr[data-preset-key]").forEach((r) => {
        r.classList.remove("ui-state-active");
        r.style.backgroundColor = "";
        r.style.border = "";
      });

      row.style.backgroundColor = "var(--cobalt30a)";
      row.style.border = "";
      selectedPresetKey = row.dataset.presetKey;

      const applyBtn = dlg.querySelector("#archive-lore-pm-apply");
      if (applyBtn) applyBtn.disabled = false;
    }
  });

  // Search functionality
  const searchInput = dlg.querySelector("#archive-lore-prompt-search");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      const searchTerm = e.target.value.toLowerCase();
      dlg.querySelectorAll("tr[data-preset-key]").forEach((row) => {
        const displayName = row
          .querySelector("td:first-child")
          .textContent.toLowerCase();
        row.style.display = displayName.includes(searchTerm) ? "" : "none";
      });
    });
  }

  // Button handlers
  dlg.querySelector("#archive-lore-pm-new")?.addEventListener("click", async () => {
    await createNewPreset(popup);
  });

  dlg.querySelector("#archive-lore-pm-edit")?.addEventListener("click", async () => {
    if (selectedPresetKey !== null) {
      await editPreset(popup, selectedPresetKey);
    }
  });

  dlg
    .querySelector("#archive-lore-pm-duplicate")
    ?.addEventListener("click", async () => {
      if (selectedPresetKey !== null) {
        await duplicatePreset(popup, selectedPresetKey);
      }
    });

  dlg.querySelector("#archive-lore-pm-delete")?.addEventListener("click", async () => {
    if (selectedPresetKey !== null) {
      await deletePreset(popup, selectedPresetKey);
    }
  });

  dlg.querySelector("#archive-lore-pm-export")?.addEventListener("click", async () => {
    await exportPrompts();
  });

  dlg.querySelector("#archive-lore-pm-import")?.addEventListener("click", () => {
    dlg.querySelector("#archive-lore-pm-import-file")?.click();
  });

  dlg
    .querySelector("#archive-lore-pm-import-file")
    ?.addEventListener("change", async (e) => {
      await importPrompts(e, popup);
    });

  // Apply selected preset to current profile
  dlg.querySelector("#archive-lore-pm-apply")?.addEventListener("click", async () => {
    if (selectedPresetKey === null) {
      toastr.error(
        translate("Select a preset first", "ArchiveLore_SelectPresetFirst"),
        "ArchiveLore",
      );
      return;
    }
    const settings = extension_settings?.ArchiveLore;
    if (
      !settings ||
      !Array.isArray(settings.profiles) ||
      settings.profiles.length === 0
    ) {
      toastr.error(
        translate("No profiles available", "ArchiveLore_NoProfilesAvailable"),
        "ArchiveLore",
      );
      return;
    }

    // Determine selected profile index from the main settings popup if available
    let selectedIndex = settings.defaultProfile ?? 0;
    if (currentPopupInstance?.dlg) {
      const profileSelect = currentPopupInstance.dlg.querySelector(
        "#archive-lore-profile-select",
      );
      if (profileSelect) {
        selectedIndex = readIntInput(profileSelect, settings.defaultProfile ?? 0);
      }
    }

    const prof = settings.profiles[selectedIndex];
    if (!prof) {
      toastr.error(
        translate(
          "Selected profile not found",
          "ArchiveLore_SelectedProfileNotFound",
        ),
        "ArchiveLore",
      );
      return;
    }

    // If the profile has a custom prompt, ask to clear it so the preset takes effect
    if (prof.prompt && prof.prompt.trim()) {
      const confirmPopup = new Popup(
        `<h3 data-i18n="ArchiveLore_ClearCustomPromptTitle">Clear Custom Prompt?</h3><p data-i18n="ArchiveLore_ClearCustomPromptDesc">This profile has a custom prompt. Clear it so the selected preset is used?</p>`,
        POPUP_TYPE.CONFIRM,
        "",
        {
          okButton: translate("Clear and Apply", "ArchiveLore_ClearAndApply"),
          cancelButton: translate("Cancel", "ArchiveLore_Cancel"),
        },
      );
      const res = await confirmPopup.show();
      if (res === POPUP_RESULT.AFFIRMATIVE) {
        prof.prompt = "";
      } else {
        return;
      }
    }

    // Apply preset and save
    prof.preset = selectedPresetKey;
    saveSettingsDebounced();
    toastr.success(
      translate(
        "Preset applied to profile",
        "ArchiveLore_PresetAppliedToProfile",
      ),
      "ArchiveLore",
    );

    // Refresh main settings popup if open
    if (currentPopupInstance?.dlg) {
      try {
        refreshPopupContent();
      } catch (e) {
        /* noop */
      }
    }
  });
}

/**
 * Create a new preset
 */
async function createNewPreset(popup) {
  const content = `
        <h3 data-i18n="ArchiveLore_CreateNewPresetTitle">Create New Preset</h3>
        <div class="world_entry_form_control">
            <label for="archive-lore-pm-new-display-name">
                <h4 data-i18n="ArchiveLore_DisplayNameTitle">Display Name:</h4>
                <input type="text" id="archive-lore-pm-new-display-name" class="text_pole" data-i18n="[placeholder]ArchiveLore_MyCustomPreset" placeholder="My Custom Preset" />
            </label>
        </div>
        <div class="world_entry_form_control">
            <label for="archive-lore-pm-new-prompt">
                <h4 data-i18n="ArchiveLore_PromptTitle">Prompt:</h4>
                <i class="editor_maximize fa-solid fa-maximize right_menu_button" data-for="archive-lore-pm-new-prompt" title="Expand the editor" data-i18n="[title]ArchiveLore_ExpandEditor"></i>
                <textarea id="archive-lore-pm-new-prompt" class="text_pole textarea_compact" rows="10" data-i18n="[placeholder]ArchiveLore_EnterPromptPlaceholder" placeholder="Enter your prompt here..."></textarea>
            </label>
        </div>
    `;

  const editPopup = new Popup(content, POPUP_TYPE.TEXT, "", withGoBackButton({
    okButton: translate("Create", "ArchiveLore_Create"),
    cancelButton: translate("Cancel", "ArchiveLore_Cancel"),
  }));

  const result = await editPopup.show();

  if (result === POPUP_RESULT.AFFIRMATIVE) {
    const displayName = editPopup.dlg
      .querySelector("#archive-lore-pm-new-display-name")
      .value.trim();
    const prompt = editPopup.dlg
      .querySelector("#archive-lore-pm-new-prompt")
      .value.trim();

    if (!prompt) {
      toastr.error(
        translate(
          "Prompt cannot be empty",
          "ArchiveLore_PromptCannotBeEmpty",
        ),
        "ArchiveLore",
      );
      return;
    }

    try {
      await SummaryPromptManager.upsertPreset(
        null,
        prompt,
        displayName || null,
      );
      toastr.success(
        translate(
          "Preset created successfully",
          "ArchiveLore_PresetCreatedSuccessfully",
        ),
        "ArchiveLore",
      );

      // Refresh the manager popup
      popup.completeAffirmative();
      await showPromptManagerPopup();
    } catch (error) {
      console.error("ArchiveLore: Error creating preset:", error);
      toastr.error(
        translate(
          "Failed to create preset",
          "ArchiveLore_FailedToCreatePreset",
        ),
        "ArchiveLore",
      );
    }
  }
}

/**
 * Edit an existing preset
 */
async function editPreset(popup, presetKey) {
  try {
    const displayName = await SummaryPromptManager.getDisplayName(presetKey);
    const prompt = await SummaryPromptManager.getPrompt(presetKey);

    const content = `
            <h3 data-i18n="ArchiveLore_EditPresetTitle">Edit Preset</h3>
            <div class="world_entry_form_control">
                <label for="archive-lore-pm-edit-display-name">
                    <h4 data-i18n="ArchiveLore_DisplayNameTitle">Display Name:</h4>
                    <input type="text" id="archive-lore-pm-edit-display-name" class="text_pole" value="${escapeHtml(displayName)}" />
                </label>
            </div>
            <div class="world_entry_form_control">
                <label for="archive-lore-pm-edit-prompt">
                    <h4 data-i18n="ArchiveLore_PromptTitle">Prompt:</h4>
                    <i class="editor_maximize fa-solid fa-maximize right_menu_button" data-for="archive-lore-pm-edit-prompt" title="Expand the editor" data-i18n="[title]ArchiveLore_ExpandEditor"></i>
                    <textarea id="archive-lore-pm-edit-prompt" class="text_pole textarea_compact" rows="10">${escapeHtml(prompt)}</textarea>
                </label>
            </div>
        `;

    const editPopup = new Popup(content, POPUP_TYPE.TEXT, "", withGoBackButton({
      okButton: translate("Save", "ArchiveLore_Save"),
      cancelButton: translate("Cancel", "ArchiveLore_Cancel"),
    }));

    const result = await editPopup.show();

    if (result === POPUP_RESULT.AFFIRMATIVE) {
      const newDisplayName = editPopup.dlg
        .querySelector("#archive-lore-pm-edit-display-name")
        .value.trim();
      const newPrompt = editPopup.dlg
        .querySelector("#archive-lore-pm-edit-prompt")
        .value.trim();

      if (!newPrompt) {
        toastr.error(
          translate(
            "Prompt cannot be empty",
            "ArchiveLore_PromptCannotBeEmpty",
          ),
          "ArchiveLore",
        );
        return;
      }

      await SummaryPromptManager.upsertPreset(
        presetKey,
        newPrompt,
        newDisplayName || null,
      );
      toastr.success(
        translate(
          "Preset updated successfully",
          "ArchiveLore_PresetUpdatedSuccessfully",
        ),
        "ArchiveLore",
      );

      // Refresh the manager popup
      popup.completeAffirmative();
      await showPromptManagerPopup();
    }
  } catch (error) {
    console.error("ArchiveLore: Error editing preset:", error);
    toastr.error(
      translate("Failed to edit preset", "ArchiveLore_FailedToEditPreset"),
      "ArchiveLore",
    );
  }
}

/**
 * Duplicate a preset
 */
async function duplicatePreset(popup, presetKey) {
  try {
    const newKey = await SummaryPromptManager.duplicatePreset(presetKey);
    toastr.success(
      translate(
        "Preset duplicated successfully",
        "ArchiveLore_PresetDuplicatedSuccessfully",
      ),
      "ArchiveLore",
    );

    // Refresh the manager popup
    popup.completeAffirmative();
    await showPromptManagerPopup();
  } catch (error) {
    console.error("ArchiveLore: Error duplicating preset:", error);
    toastr.error(
      translate(
        "Failed to duplicate preset",
        "ArchiveLore_FailedToDuplicatePreset",
      ),
      "ArchiveLore",
    );
  }
}

/**
 * Delete a preset
 */
async function deletePreset(popup, presetKey) {
  const displayName = await SummaryPromptManager.getDisplayName(presetKey);

  const confirmPopup = new Popup(
    `<h3 data-i18n="ArchiveLore_DeletePresetTitle">Delete Preset</h3><p>${escapeHtml(tr("ArchiveLore_DeletePresetConfirm", 'Are you sure you want to delete "{{name}}"?', { name: displayName }))}</p>`,
    POPUP_TYPE.CONFIRM,
    "",
    {
      okButton: translate("Delete", "ArchiveLore_Delete"),
      cancelButton: translate("Cancel", "ArchiveLore_Cancel"),
    },
  );
  try {
    applyLocale(confirmPopup.dlg);
  } catch (e) {
    /* no-op */
  }

  const result = await confirmPopup.show();

  if (result === POPUP_RESULT.AFFIRMATIVE) {
    try {
      await SummaryPromptManager.removePreset(presetKey);
      toastr.success(
        translate(
          "Preset deleted successfully",
          "ArchiveLore_PresetDeletedSuccessfully",
        ),
        "ArchiveLore",
      );

      // Refresh the manager popup
      popup.completeAffirmative();
      await showPromptManagerPopup();
    } catch (error) {
      console.error("ArchiveLore: Error deleting preset:", error);
      toastr.error(
        translate(
          "Failed to delete preset",
          "ArchiveLore_FailedToDeletePreset",
        ),
        "ArchiveLore",
      );
    }
  }
}

/**
 * Export prompts to JSON
 */
async function exportPrompts() {
  try {
    const json = await SummaryPromptManager.exportToJSON();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "archive-lore-summary-prompts.json";
    a.click();
    URL.revokeObjectURL(url);
    toastr.success(
      translate(
        "Prompts exported successfully",
        "ArchiveLore_PromptsExportedSuccessfully",
      ),
      "ArchiveLore",
    );
  } catch (error) {
    console.error("ArchiveLore: Error exporting prompts:", error);
    toastr.error(
      translate(
        "Failed to export prompts",
        "ArchiveLore_FailedToExportPrompts",
      ),
      "ArchiveLore",
    );
  }
}

/**
 * Import prompts from JSON
 */
async function importPrompts(event, popup) {
  const file = event.target.files[0];
  if (!file) return;

  try {
    const text = await file.text();
    await SummaryPromptManager.importFromJSON(text);
    toastr.success(
      translate(
        "Prompts imported successfully",
        "ArchiveLore_PromptsImportedSuccessfully",
      ),
      "ArchiveLore",
    );

    // Refresh the manager popup
    popup.completeAffirmative();
    await showPromptManagerPopup();
  } catch (error) {
    console.error("ArchiveLore: Error importing prompts:", error);
    toastr.error(
      __st_t_tag`Failed to import prompts: ${error.message}`,
      "ArchiveLore",
    );
  }
}

/**
 * Show Arc Prompt Manager popup
 */
async function showArcPromptManagerPopup() {
  try {
    // Initialize arc prompts store
    const settings = extension_settings.ArchiveLore;
    await ArcPrompts.firstRunInitIfMissing(settings);

    // Get list of arc presets
    const presets = await ArcPrompts.listPresets();
    const defaultPresetKey = await ArcPrompts.getDefaultPresetKey();

    // Build the popup content
    let content =
      '<h3 data-i18n="ArchiveLore_ArcPromptManager_Title">Consolidation Prompt Manager</h3>';
    content += '<div class="world_entry_form_control">';
    content +=
      '<p data-i18n="ArchiveLore_ArcPromptManager_Desc">Manage your Consolidation Analysis prompts. All presets are editable.</p>';
    content += "</div>";

    content += '<div class="world_entry_form_control">';
    content += `<label for="archive-lore-apm-default"><strong>${escapeHtml(translate("Set Default", "ArchiveLore_ArcPromptManager_SetDefault"))}:</strong> `;
    content += '<select id="archive-lore-apm-default" class="text_pole">';
    for (const p of presets.filter(
      (preset) => !preset.regenerationOnly && !preset.groupChatOnly,
    )) {
      const key = String(p.key || "");
      const name = String(p.displayName || key);
      const selected = key === defaultPresetKey ? " selected" : "";
      content += `<option value="${escapeHtml(key)}"${selected}>${escapeHtml(name)}</option>`;
    }
    content += "</select></label></div>";

    // Search/filter box
    content += '<div class="world_entry_form_control">';
    content +=
      '<input type="text" id="archive-lore-apm-search" class="text_pole" placeholder="Search consolidation presets..." aria-label="Search consolidation presets" data-i18n="[placeholder]ArchiveLore_ArcPromptManager_Search;[aria-label]ArchiveLore_ArcPromptManager_Search" />';
    content += "</div>";

    // Preset list container
    content +=
      '<div id="archive-lore-apm-list" class="padding10 marginBot10" style="max-height: 400px; overflow-y: auto;"></div>';

    // Action buttons
    content +=
      '<div class="buttons_block justifyCenter gap10px whitespacenowrap">';
    content +=
      '<button type="button" id="archive-lore-apm-new" class="menu_button" title="새 통합 프롬프트" aria-label="새 통합 프롬프트"><i class="fa-solid fa-plus" aria-hidden="true"></i></button>';
    content +=
      '<button type="button" id="archive-lore-apm-export" class="menu_button" title="JSON 내보내기" aria-label="JSON 내보내기"><i class="fa-solid fa-file-export" aria-hidden="true"></i></button>';
    content +=
      '<button type="button" id="archive-lore-apm-import" class="menu_button" title="JSON 가져오기" aria-label="JSON 가져오기"><i class="fa-solid fa-file-import" aria-hidden="true"></i></button>';

    content += "</div>";

    // Hidden file input for import
    content +=
      '<input type="file" id="archive-lore-apm-import-file" accept=".json" style="display: none;" />';

    const popup = new Popup(content, POPUP_TYPE.TEXT, "", withGoBackButton({
      wide: true,
      large: true,
      allowVerticalScrolling: true,
      okButton: false,
      cancelButton: translate("Close", "ArchiveLore_Close"),
    }));

    // Attach handlers before showing the popup
    setupArcPromptManagerEventHandlers(popup);

    // Initial render of presets table using existing template
    const listEl = popup.dlg?.querySelector("#archive-lore-apm-list");
    if (listEl) {
      const items = (presets || []).map((p) => ({
        key: String(p.key || ""),
        displayName: String(p.displayName || ""),
        usageNote: p.regenerationOnly
          ? translate(
              "Regeneration only. Cannot be used for ordinary consolidation or set as the default.",
              "ArchiveLore_ArcPromptManager_RegenerationOnlyNote",
            )
          : p.groupChatOnly
            ? translate(
                "Automatically used only for the group Memory Book when character Memory Books are also configured. Cannot be selected for ordinary consolidation or set as the default.",
                "ArchiveLore_ArcPromptManager_GroupChatOnlyNote",
              )
            : "",
        disableDuplicate: !!p.regenerationOnly,
      }));
      listEl.innerHTML = DOMPurify.sanitize(
        summaryPromptsTableTemplate({ items }),
      );
      mountTableSort(listEl.querySelector('table'), consolidationPromptViewSort, ['name'], {
        name: row => row.querySelector('.archive-lore-preset-name')?.textContent.trim(),
      });
    }

    if (await popup.show() !== POPUP_RESULT.AFFIRMATIVE) consolidationPromptViewSort.reset();
  } catch (error) {
    console.error(
      "ArchiveLore: Error showing Consolidation Prompt Manager:",
      error,
    );
    toastr.error(
      translate(
        "Failed to open Consolidation Prompt Manager",
        "ArchiveLore_FailedToOpenArcPromptManager",
      ),
      "ArchiveLore",
    );
  }
}

/**
 * Setup event handlers for the Arc prompt manager popup
 */
function setupArcPromptManagerEventHandlers(popup) {
  const dlg = popup.dlg;
  let selectedPresetKey = null;

  // Row actions and selection
  dlg.addEventListener("click", async (e) => {
    const actionBtn = e.target.closest(".archive-lore-action");
    if (actionBtn) {
      e.preventDefault();
      e.stopPropagation();
      const row = actionBtn.closest("tr[data-preset-key]");
      const key = row?.dataset.presetKey;
      if (key == null) return;

      dlg.querySelectorAll("tr[data-preset-key]").forEach((r) => {
        r.classList.remove("ui-state-active");
        r.style.backgroundColor = "";
        r.style.border = "";
      });
      if (row) {
        row.style.backgroundColor = "var(--cobalt30a)";
        row.style.border = "";
        selectedPresetKey = key;
      }

      if (actionBtn.classList.contains("archive-lore-action-edit")) {
        await editArcPreset(popup, key);
      } else if (actionBtn.classList.contains("archive-lore-action-duplicate")) {
        await duplicateArcPreset(popup, key);
      } else if (actionBtn.classList.contains("archive-lore-action-delete")) {
        await deleteArcPreset(popup, key);
      }
      return;
    }

    const row = e.target.closest("tr[data-preset-key]");
    if (row) {
      dlg.querySelectorAll("tr[data-preset-key]").forEach((r) => {
        r.classList.remove("ui-state-active");
        r.style.backgroundColor = "";
        r.style.border = "";
      });
      row.style.backgroundColor = "var(--cobalt30a)";
      row.style.border = "";
      selectedPresetKey = row.dataset.presetKey;
    }
  });

  // Search box
  dlg.querySelector("#archive-lore-apm-search")?.addEventListener("input", (e) => {
    const term = e.target.value.toLowerCase();
    dlg.querySelectorAll("tr[data-preset-key]").forEach((row) => {
      const displayName = row
        .querySelector("td:first-child")
        .textContent.toLowerCase();
      row.style.display = displayName.includes(term) ? "" : "none";
    });
  });

  dlg.querySelector("#archive-lore-apm-default")?.addEventListener("change", async (e) => {
    const key = String(e.target.value || "").trim();
    try {
      await ArcPrompts.setDefaultPresetKey(key);
      const displayName = await ArcPrompts.getDisplayName(key);
      toastr.success(
        tr(
          "ArchiveLore_ArcPromptManager_DefaultSaved",
          '"{{name}}" is now the default consolidation prompt.',
          { name: displayName },
        ),
        "ArchiveLore",
      );
      window.dispatchEvent(new CustomEvent("archive-lore-arc-presets-updated"));
    } catch (error) {
      console.error("ArchiveLore: Error setting default arc preset:", error);
      toastr.error(
        translate(
          "Failed to set default consolidation prompt",
          "ArchiveLore_ArcPromptManager_DefaultSaveFailed",
        ),
        "ArchiveLore",
      );
    }
  });

  // Buttons
  dlg.querySelector("#archive-lore-apm-new")?.addEventListener("click", async () => {
    await createNewArcPreset(popup);
  });
  dlg.querySelector("#archive-lore-apm-export")?.addEventListener("click", async () => {
    await exportArcPrompts();
  });
  dlg.querySelector("#archive-lore-apm-import")?.addEventListener("click", () => {
    dlg.querySelector("#archive-lore-apm-import-file")?.click();
  });
  dlg
    .querySelector("#archive-lore-apm-import-file")
    ?.addEventListener("change", async (e) => {
      await importArcPrompts(e, popup);
    });

  // Recreate built-ins (remove overrides for built-in keys)

}

/**
 * Arc preset CRUD helpers
 */
async function createNewArcPreset(popup) {
  const content = `
        <h3 data-i18n="ArchiveLore_CreateNewPresetTitle">Create New Preset</h3>
        <div class="world_entry_form_control">
            <label for="archive-lore-apm-new-display-name">
                <h4 data-i18n="ArchiveLore_DisplayNameTitle">Display Name:</h4>
                <input type="text" id="archive-lore-apm-new-display-name" class="text_pole" data-i18n="[placeholder]ArchiveLore_MyCustomPreset" placeholder="My Custom Preset" />
            </label>
        </div>
        <div class="world_entry_form_control">
            <label for="archive-lore-apm-new-prompt">
                <h4 data-i18n="ArchiveLore_PromptTitle">Prompt:</h4>
                <i class="editor_maximize fa-solid fa-maximize right_menu_button" data-for="archive-lore-apm-new-prompt" title="Expand the editor" data-i18n="[title]ArchiveLore_ExpandEditor"></i>
                <textarea id="archive-lore-apm-new-prompt" class="text_pole textarea_compact" rows="10" data-i18n="[placeholder]ArchiveLore_EnterPromptPlaceholder" placeholder="Enter your prompt here..."></textarea>
            </label>
        </div>
    `;
  const editPopup = new Popup(content, POPUP_TYPE.TEXT, "", withGoBackButton({
    okButton: translate("Create", "ArchiveLore_Create"),
    cancelButton: translate("Cancel", "ArchiveLore_Cancel"),
  }));
  const result = await editPopup.show();
  if (result === POPUP_RESULT.AFFIRMATIVE) {
    const displayName = editPopup.dlg
      .querySelector("#archive-lore-apm-new-display-name")
      .value.trim();
    const prompt = editPopup.dlg
      .querySelector("#archive-lore-apm-new-prompt")
      .value.trim();
    if (!prompt) {
      toastr.error(
        translate(
          "Prompt cannot be empty",
          "ArchiveLore_PromptCannotBeEmpty",
        ),
        "ArchiveLore",
      );
      return;
    }
    try {
      await ArcPrompts.upsertPreset(null, prompt, displayName || null);
      toastr.success(
        translate(
          "Preset created successfully",
          "ArchiveLore_PresetCreatedSuccessfully",
        ),
        "ArchiveLore",
      );
      window.dispatchEvent(new CustomEvent("archive-lore-arc-presets-updated"));
      popup.completeAffirmative();
      await showArcPromptManagerPopup();
    } catch (error) {
      console.error("ArchiveLore: Error creating arc preset:", error);
      toastr.error(
        translate(
          "Failed to create preset",
          "ArchiveLore_FailedToCreatePreset",
        ),
        "ArchiveLore",
      );
    }
  }
}

async function editArcPreset(popup, presetKey) {
  try {
    const displayName = await ArcPrompts.getDisplayName(presetKey);
    const prompt = await ArcPrompts.getPrompt(presetKey);
    const content = `
            <h3 data-i18n="ArchiveLore_EditPresetTitle">Edit Preset</h3>
            <div class="world_entry_form_control">
                <label for="archive-lore-apm-edit-display-name">
                    <h4 data-i18n="ArchiveLore_DisplayNameTitle">Display Name:</h4>
                    <input type="text" id="archive-lore-apm-edit-display-name" class="text_pole" value="${escapeHtml(displayName)}" />
                </label>
            </div>
            <div class="world_entry_form_control">
                <label for="archive-lore-apm-edit-prompt">
                    <h4 data-i18n="ArchiveLore_PromptTitle">Prompt:</h4>
                    <i class="editor_maximize fa-solid fa-maximize right_menu_button" data-for="archive-lore-apm-edit-prompt" title="Expand the editor" data-i18n="[title]ArchiveLore_ExpandEditor"></i>
                    <textarea id="archive-lore-apm-edit-prompt" class="text_pole textarea_compact" rows="10">${escapeHtml(prompt)}</textarea>
                </label>
            </div>
        `;
    const editPopup = new Popup(content, POPUP_TYPE.TEXT, "", withGoBackButton({
      okButton: translate("Save", "ArchiveLore_Save"),
      cancelButton: translate("Cancel", "ArchiveLore_Cancel"),
    }));
    const result = await editPopup.show();
    if (result === POPUP_RESULT.AFFIRMATIVE) {
      const newDisplayName = editPopup.dlg
        .querySelector("#archive-lore-apm-edit-display-name")
        .value.trim();
      const newPrompt = editPopup.dlg
        .querySelector("#archive-lore-apm-edit-prompt")
        .value.trim();
      if (!newPrompt) {
        toastr.error(
          translate(
            "Prompt cannot be empty",
            "ArchiveLore_PromptCannotBeEmpty",
          ),
          "ArchiveLore",
        );
        return;
      }
      await ArcPrompts.upsertPreset(
        presetKey,
        newPrompt,
        newDisplayName || null,
      );
      toastr.success(
        translate(
          "Preset updated successfully",
          "ArchiveLore_PresetUpdatedSuccessfully",
        ),
        "ArchiveLore",
      );
      window.dispatchEvent(new CustomEvent("archive-lore-arc-presets-updated"));
      popup.completeAffirmative();
      await showArcPromptManagerPopup();
    }
  } catch (error) {
    console.error("ArchiveLore: Error editing arc preset:", error);
    toastr.error(
      translate("Failed to edit preset", "ArchiveLore_FailedToEditPreset"),
      "ArchiveLore",
    );
  }
}

async function duplicateArcPreset(popup, presetKey) {
  try {
    const newKey = await ArcPrompts.duplicatePreset(presetKey);
    toastr.success(
      translate(
        "Preset duplicated successfully",
        "ArchiveLore_PresetDuplicatedSuccessfully",
      ),
      "ArchiveLore",
    );
    window.dispatchEvent(new CustomEvent("archive-lore-arc-presets-updated"));
    popup.completeAffirmative();
    await showArcPromptManagerPopup();
  } catch (error) {
    console.error("ArchiveLore: Error duplicating arc preset:", error);
    toastr.error(
      translate(
        "Failed to duplicate preset",
        "ArchiveLore_FailedToDuplicatePreset",
      ),
      "ArchiveLore",
    );
  }
}

async function deleteArcPreset(popup, presetKey) {
  const displayName = await ArcPrompts.getDisplayName(presetKey);
  const confirmPopup = new Popup(
    `<h3 data-i18n="ArchiveLore_DeletePresetTitle">Delete Preset</h3><p>${escapeHtml(tr("ArchiveLore_DeletePresetConfirm", 'Are you sure you want to delete "{{name}}"?', { name: displayName }))}</p>`,
    POPUP_TYPE.CONFIRM,
    "",
    {
      okButton: translate("Delete", "ArchiveLore_Delete"),
      cancelButton: translate("Cancel", "ArchiveLore_Cancel"),
    },
  );
  try {
    applyLocale(confirmPopup.dlg);
  } catch (e) {
    /* no-op */
  }
  const result = await confirmPopup.show();
  if (result === POPUP_RESULT.AFFIRMATIVE) {
    try {
      await ArcPrompts.removePreset(presetKey);
      toastr.success(
        translate(
          "Preset deleted successfully",
          "ArchiveLore_PresetDeletedSuccessfully",
        ),
        "ArchiveLore",
      );
      window.dispatchEvent(new CustomEvent("archive-lore-arc-presets-updated"));
      popup.completeAffirmative();
      await showArcPromptManagerPopup();
    } catch (error) {
      console.error("ArchiveLore: Error deleting arc preset:", error);
      toastr.error(
        translate(
          "Failed to delete preset",
          "ArchiveLore_FailedToDeletePreset",
        ),
        "ArchiveLore",
      );
    }
  }
}

async function exportArcPrompts() {
  try {
    const json = await ArcPrompts.exportToJSON();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "archive-lore-arc-prompts.json";
    a.click();
    URL.revokeObjectURL(url);
    toastr.success(
      translate(
        "Prompts exported successfully",
        "ArchiveLore_PromptsExportedSuccessfully",
      ),
      "ArchiveLore",
    );
  } catch (error) {
    console.error("ArchiveLore: Error exporting arc prompts:", error);
    toastr.error(
      translate(
        "Failed to export prompts",
        "ArchiveLore_FailedToExportPrompts",
      ),
      "ArchiveLore",
    );
  }
}

async function importArcPrompts(event, popup) {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    await ArcPrompts.importFromJSON(text);
    toastr.success(
      translate(
        "Prompts imported successfully",
        "ArchiveLore_PromptsImportedSuccessfully",
      ),
      "ArchiveLore",
    );
    window.dispatchEvent(new CustomEvent("archive-lore-arc-presets-updated"));
    popup.completeAffirmative();
    await showArcPromptManagerPopup();
  } catch (error) {
    console.error("ArchiveLore: Error importing arc prompts:", error);
    toastr.error(
      __st_t_tag`Failed to import prompts: ${error.message}`,
      "ArchiveLore",
    );
  }
}

async function runPostConsolidationCommitFlow({
  created,
  targetTier,
  manualCompression = false,
  lorebookName,
  lorebookData,
  chatRef = null,
} = {}) {
  if (Number(created || 0) <= 0) return;
  if (manualCompression) {
    await markConsolidationPostEffectsDone(lorebookName, undefined, getStmbChatKey(chatRef), true);
    return;
  }
  if (chatRef && !isStmbJobChatCurrent(chatRef)) {
    await markConsolidationPostEffectsDone(lorebookName, targetTier, getStmbChatKey(chatRef));
    return;
  }

  await markConsolidationPostEffectsDone(lorebookName, targetTier, getStmbChatKey(chatRef));
}

/**
 * Show summary consolidation popup
 */
async function showSummaryConsolidationPopup(popupOptions = {}) {
  const memoryBooksContext = getCurrentMemoryBooksContext();
  const applyCharacterFilters = true;
  let compressionProgressToast = null;
  try {
    // Do not auto-create a lorebook for this path; allow UI to render
    const lorebookValidation = popupOptions?.lorebookValidation?.valid
      ? popupOptions.lorebookValidation
      : await validateLorebook(true);

    if (lorebookValidation?.handled) {
      return;
    }

    // If no lorebook is assigned, show a toast but still render the popup
    let lorebookName = lorebookValidation?.name || null;
    let lorebookData = lorebookValidation?.data || { entries: {} };

    if (!lorebookValidation?.valid || !lorebookName) {
      toastr.info(
        "연결된 로어북이 없어요. 압축할 로어북을 선택해 주세요.",
        "SillyTavern Memory Books",
      );
      // Keep rendering the popup with empty data so the UI can render
      lorebookName = null;
      lorebookData = { entries: {} };
    }

    if (lorebookName && migrateLorebookSummarySchema(lorebookData)) {
      await saveWorldInfo(lorebookName, lorebookData, true);
    }

    const configuredLorebookName = lorebookName;
    let allEntries = Object.values(lorebookData.entries || {});
    const parseOrder = (t) => {
      if (typeof t !== "string") return 0;
      const m1 = t.match(/\[(\d+)\]/);
      if (m1) return parseInt(m1[1], 10);
      const m2 = t.match(/^(\d+)[\s-]/);
      if (m2) return parseInt(m2[1], 10);
      return 0;
    };
    const sortEntries = (entries) =>
      [...entries].sort(
        (a, b) => parseOrder(a.comment || "") - parseOrder(b.comment || ""),
      );

    // Presets for Arc Analysis
    await ArcPrompts.firstRunInitIfMissing(extension_settings?.ArchiveLore);
    const presets = (await ArcPrompts.listPresets())
      .filter((preset) => !preset.regenerationOnly && !preset.groupChatOnly);
    const defaultPresetKey = simpleMode(initializeSettings()).enabled ? ARCHIVE_CONSOLIDATION_PRESET_KEY : await ArcPrompts.getDefaultPresetKey();

    // Defaults from settings
    const settings = simpleSettings(initializeSettings());
    const tokenThreshold = settings?.moduleSettings?.tokenWarningThreshold ?? 30000;
    const arcOrderMode = String(settings?.moduleSettings?.summaryOrderMode || "auto");
    const arcOrderValue = Number.isFinite(Number(settings?.moduleSettings?.summaryOrderValue))
      ? Math.trunc(Number(settings.moduleSettings.summaryOrderValue))
      : 100;
    const arcReverseStart = Number.isFinite(Number(settings?.moduleSettings?.summaryReverseStart))
      ? Math.trunc(Number(settings.moduleSettings.summaryReverseStart))
      : 9999;
    const summaryEntrySettings = normalizeLorebookEntrySettings(
      settings?.moduleSettings?.summaryEntrySettings,
      {
        ...DEFAULT_LOREBOOK_ENTRY_SETTINGS,
        orderMode: arcOrderMode,
        orderValue: arcOrderValue,
        reverseStart: arcReverseStart,
      },
    );
    let content = "";
    content += `<h3>${escapeHtml(translate("Consolidate Memories", "ArchiveLore_ConsolidateArcs_Title"))}</h3>`;

    const selectableLorebooks = Array.from(new Set([
      ...(Array.isArray(world_names) ? world_names : []),
      lorebookName,
    ].map((name) => String(name || "").trim()).filter(Boolean)));
    content += '<div class="world_entry_form_control">';
    content += `<label for="archive-lore-consolidation-lorebook"><strong>${escapeHtml(translate("Memory Book to consolidate", "ArchiveLore_Consolidation_SourceMemoryBook"))}:</strong></label>`;
    content += '<select id="archive-lore-consolidation-lorebook" class="text_pole">';
    content += `<option value=""${lorebookName ? "" : " selected"} disabled>${escapeHtml(translate("Select a Memory Book...", "ArchiveLore_Consolidation_SelectMemoryBook"))}</option>`;
    for (const name of selectableLorebooks) {
      const selected = name === lorebookName ? " selected" : "";
      content += `<option value="${escapeHtml(name)}"${selected}>${escapeHtml(name)}</option>`;
    }
    content += "</select>";
    content += `<small class="opacity70p al-optional-help">${escapeHtml(translate("Choose the Memory Book whose eligible entries should be consolidated. This choice applies only to this run.", "ArchiveLore_Consolidation_SourceMemoryBookDesc"))}</small>`;
    content += "</div>";

    // Preset selector
    content += '<div class="world_entry_form_control">';
    content += `<label><strong>${escapeHtml(translate("Preset", "ArchiveLore_ConsolidateArcs_Preset"))}:</strong> `;
    content += '<select id="archive-lore-arc-preset" class="text_pole">';
    for (const p of presets.filter(p => !simpleMode(settings).enabled || p.key === ARCHIVE_CONSOLIDATION_PRESET_KEY)) {
      const key = String(p.key || "");
      const name = String(p.displayName || key);
      const sel = key === defaultPresetKey ? " selected" : "";
      content += `<option value="${escapeHtml(key)}"${sel}>${escapeHtml(name)}</option>`;
    }
    content += "</select></label></div>";

    // Options row
    content += '<div class="flex-container">';
    content += `<label><span id="archive-lore-summary-maxpass-label">${escapeHtml(tr("ArchiveLore_Arc_MaxPerPass", "Maximum number of {{stmbchildtier}} entries to process in each pass", { stmbchildtier: "memory" }))}</span> <input id="archive-lore-arc-maxpass" type="number" min="1" max="100" value="15" class="text_pole" style="width:80px"/></label>`;
    content += `<label>${escapeHtml(translate("Token Budget", "ArchiveLore_Arc_TokenBudget"))} <input id="archive-lore-arc-token" type="number" min="1000" max="150000" value="${tokenThreshold}" class="text_pole" style="width:120px"/></label>`;
    content += `<label>${escapeHtml(translate("Number of automatic summary attempts", "ArchiveLore_Arc_MaxPasses"))} <input id="archive-lore-arc-maxpasses" type="number" min="1" max="50" value="10" class="text_pole" style="width:100px"/></label>`;
    content += "</div>";

    // Saved lorebook entry settings for summaries
    content += '<div class="world_entry_form_control">';
    content += `<div><h4 class="archive-lore-section-title">${escapeHtml(translate("Lorebook Entry Settings", "ArchiveLore_LorebookEntrySettings"))}</h4></div>`;
    content += `<small class="opacity70p al-optional-help">${escapeHtml(translate("These settings control how the generated summary is saved into the lorebook.", "ArchiveLore_ConsolidateArcs_LorebookEntrySettingsDesc"))}</small>`;
    content += '</div>';

    content += '<div class="world_entry_form_control">';
    content += `<label for="archive-lore-summary-entry-const-vect"><strong>${escapeHtml(translate("Activation Mode", "ArchiveLore_ActivationMode"))}:</strong></label>`;
    content += `<small class="opacity70p">${escapeHtml(translate("Vectorized is recommended for summaries.", "ArchiveLore_ConsolidateArcs_ActivationModeDesc"))}</small>`;
    content += '<select id="archive-lore-summary-entry-const-vect" class="text_pole">';
    content += `<option value="link"${summaryEntrySettings.constVectMode === "link" ? " selected" : ""}>${escapeHtml(translate("Vectorized (Default)", "ArchiveLore_Vectorized"))}</option>`;
    content += `<option value="blue"${summaryEntrySettings.constVectMode === "blue" ? " selected" : ""}>${escapeHtml(translate("Constant", "ArchiveLore_Constant"))}</option>`;
    content += `<option value="green"${summaryEntrySettings.constVectMode === "green" ? " selected" : ""}>${escapeHtml(translate("Normal", "ArchiveLore_Normal"))}</option>`;
    content += "</select>";
    content += "</div>";

    content += '<div class="world_entry_form_control">';
    content += `<label for="archive-lore-summary-entry-position"><strong>${escapeHtml(translate("Insertion Position", "ArchiveLore_InsertionPosition"))}:</strong></label>`;
    content += `<small class="opacity70p al-optional-help">${escapeHtml(translate("Choose where consolidated summaries should be inserted in the lorebook.", "ArchiveLore_ConsolidateArcs_InsertionPositionDesc"))}</small>`;
    content += '<select id="archive-lore-summary-entry-position" class="text_pole">';
    content += `<option value="0"${summaryEntrySettings.position === 0 ? " selected" : ""}>${escapeHtml(translate("↑Char", "ArchiveLore_CharUp"))}</option>`;
    content += `<option value="1"${summaryEntrySettings.position === 1 ? " selected" : ""}>${escapeHtml(translate("↓Char", "ArchiveLore_CharDown"))}</option>`;
    content += `<option value="5"${summaryEntrySettings.position === 5 ? " selected" : ""}>${escapeHtml(translate("↑EM", "ArchiveLore_EMUp"))}</option>`;
    content += `<option value="6"${summaryEntrySettings.position === 6 ? " selected" : ""}>${escapeHtml(translate("↓EM", "ArchiveLore_EMDown"))}</option>`;
    content += `<option value="2"${summaryEntrySettings.position === 2 ? " selected" : ""}>${escapeHtml(translate("↑AN", "ArchiveLore_ANUp"))}</option>`;
    content += `<option value="3"${summaryEntrySettings.position === 3 ? " selected" : ""}>${escapeHtml(translate("↓AN", "ArchiveLore_ANDown"))}</option>`;
    content += `<option value="7"${summaryEntrySettings.position === 7 ? " selected" : ""}>${escapeHtml(translate("Outlet", "ArchiveLore_Outlet"))}</option>`;
    content += "</select>";
    content += "</div>";

    content += `<div id="archive-lore-summary-entry-outlet-name-container" class="world_entry_form_control${summaryEntrySettings.position === 7 ? "" : " displayNone"}">`;
    content += `<label for="archive-lore-summary-entry-outlet-name"><strong>${escapeHtml(translate("Outlet Name", "ArchiveLore_OutletName"))}:</strong></label>`;
    content += `<input type="text" id="archive-lore-summary-entry-outlet-name" class="text_pole" placeholder="${escapeHtml(translate("Outlet name", "ArchiveLore_OutletNamePlaceholder"))}" value="${escapeHtml(summaryEntrySettings.outletName || "")}">`;
    content += "</div>";

    content += '<div class="world_entry_form_control">';
    content += `<div><h4 class="archive-lore-section-title">${escapeHtml(translate("Insertion Order", "ArchiveLore_InsertionOrder"))}</h4></div>`;
    content += `<small class="opacity70p">${escapeHtml(translate("Controls the lorebook 'order' for newly created summaries only.", "ArchiveLore_Arc_Order_Help"))}</small>`;
    content += '<div style="display:flex; flex-direction:column; gap:6px; margin-top:6px">';
    content += `<label class="checkbox_label"><input type="radio" name="archive-lore-arc-order-mode" value="auto"${
      summaryEntrySettings.orderMode === "auto" ? " checked" : ""
    }> <span>${escapeHtml(translate("Auto (uses summary #)", "ArchiveLore_Arc_AutoOrder"))}</span></label>`;
    content += `<label class="checkbox_label"><input type="radio" name="archive-lore-arc-order-mode" value="reverse"${
      summaryEntrySettings.orderMode === "reverse" ? " checked" : ""
    }> <span>${escapeHtml(translate("Reverse (only use with Outlets)", "ArchiveLore_ReverseOrder"))}</span> <input type="number" id="archive-lore-arc-reverse-start" value="${escapeHtml(String(summaryEntrySettings.reverseStart))}" class="text_pole ${
      summaryEntrySettings.orderMode === "reverse" ? "" : "displayNone"
    } width100px" min="100" max="9999" step="1" style="margin-left: auto;"></label>`;
    content += `<label class="checkbox_label"><input type="radio" name="archive-lore-arc-order-mode" value="manual"${
      summaryEntrySettings.orderMode === "manual" ? " checked" : ""
    }> <span>${escapeHtml(translate("Manual", "ArchiveLore_ManualOrder"))}</span> <input type="number" id="archive-lore-arc-order-value" value="${escapeHtml(String(summaryEntrySettings.orderValue))}" class="text_pole ${
      summaryEntrySettings.orderMode === "manual" ? "" : "displayNone"
    } width100px" min="0" max="9999" step="1" style="margin-left: auto;"></label>`;
    content += "</div>";
    content += "</div>";

    content += '<div class="world_entry_form_control">';
    content += `<div><h4 class="archive-lore-section-title">${escapeHtml(translate("Recursion Settings", "ArchiveLore_RecursionSettings"))}</h4></div>`;
    content += '<div class="buttons_block justifyCenter">';
    content += `<label class="checkbox_label"><input type="checkbox" id="archive-lore-summary-entry-prevent-recursion"${
      summaryEntrySettings.preventRecursion ? " checked" : ""
    }> <span>${escapeHtml(translate("Prevent Recursion", "ArchiveLore_PreventRecursion"))}</span></label>`;
    content += `<label class="checkbox_label"><input type="checkbox" id="archive-lore-summary-entry-delay-recursion"${
      summaryEntrySettings.delayUntilRecursion ? " checked" : ""
    }> <span>${escapeHtml(translate("Delay Until Recursion", "ArchiveLore_DelayUntilRecursion"))}</span></label>`;
    content += '</div>';
    content += '</div>';

    // Disable originals toggle
    content += '<div class="world_entry_form_control" class="flex-container"><div class="flex flexFlowRow alignItemsBaseline">';
    content += `<label class="checkbox_label"><input id="archive-lore-arc-disable-originals" type="checkbox" checked /> ${escapeHtml(translate("Disable selected source entries after creating summaries", "ArchiveLore_ConsolidateArcs_DisableOriginals"))}</label>`;
    content += "</div></div>";

    // Entries checklist
    content += `<div class="world_entry_form_control"><div id="archive-lore-summary-lock-status" class="opacity70p marginBot5"></div>`;
    content += `<div class="archive-lore-button-row marginBot5">`;
    content += `<button id="archive-lore-arc-select-all" class="menu_button archive-lore-nowrap-button">${escapeHtml(translate("Select All", "ArchiveLore_SelectAll"))}</button>`;
    content += `<button id="archive-lore-arc-deselect-all" class="menu_button archive-lore-nowrap-button">${escapeHtml(translate("Deselect All", "ArchiveLore_DeselectAll"))}</button>`;
    content += `</div>`;
    content += `<div id="archive-lore-arc-list" style="max-height:300px; overflow-y:auto; border:1px solid var(--SmartHover2); padding:6px"></div>`;
    content += `<small id="archive-lore-summary-tip" class="opacity70p al-optional-help">${escapeHtml(translate("Tip: uncheck entries that should not be included.", "ArchiveLore_ConsolidateArcs_Tip"))}</small>`;
    content += "</div>";

    let popup;
    const persistSummaryConsolidationPopupSettings = (popupElement) => {
      if (!popupElement || simpleMode(settings).enabled) {
        return false;
      }

      const liveSettings = initializeSettings();
      const nextSummaryEntrySettings = readSummaryEntrySettings();
      let hasChanges = false;

      if (
        JSON.stringify(nextSummaryEntrySettings) !==
        JSON.stringify(liveSettings.moduleSettings.summaryEntrySettings || {})
      ) {
        liveSettings.moduleSettings.summaryEntrySettings = {
          ...nextSummaryEntrySettings,
        };
        liveSettings.moduleSettings.summaryOrderMode =
          nextSummaryEntrySettings.orderMode;
        liveSettings.moduleSettings.summaryOrderValue =
          nextSummaryEntrySettings.orderValue;
        liveSettings.moduleSettings.summaryReverseStart =
          nextSummaryEntrySettings.reverseStart;
        liveSettings.moduleSettings.arcOrderMode = nextSummaryEntrySettings.orderMode;
        liveSettings.moduleSettings.arcOrderValue =
          nextSummaryEntrySettings.orderValue;
        liveSettings.moduleSettings.arcReverseStart =
          nextSummaryEntrySettings.reverseStart;
        hasChanges = true;
      }

      if (hasChanges) {
        saveSettingsDebounced();
      }

      return hasChanges;
    };

    const summaryPopupOptions = {
      wide: true,
      large: true,
      allowVerticalScrolling: true,
      okButton: translate("Run", "ArchiveLore_Run"),
      cancelButton: translate("Cancel", "ArchiveLore_Cancel"),
      onClose: () => {
        try {
          persistSummaryConsolidationPopupSettings(popup?.dlg);
        } catch (error) {
          console.error(
            "ArchiveLore: Failed to save consolidation popup settings:",
            error,
          );
        }
      },
    };
    popup = new Popup(
      DOMPurify.sanitize(content),
      POPUP_TYPE.TEXT,
      "",
      popupOptions.showGoBack ? withGoBackButton(summaryPopupOptions) : summaryPopupOptions,
    );

    markStmbPopup(popup);
    popup.dlg?.classList.add("al-compression-popup");

    // Attach handlers before show
    const dlg = popup.dlg;
    let isSourceLorebookLoading = false;
    let sourceLorebookLoadSequence = 0;
    if (simpleMode(settings).enabled) {
      dlg.querySelectorAll('#archive-lore-summary-entry-const-vect, #archive-lore-summary-entry-position, #archive-lore-summary-entry-prevent-recursion, #archive-lore-arc-order-value, input[name="archive-lore-arc-order-mode"]')
        .forEach(control => { control.disabled = true; });
    }
    try {
      applyLocale(dlg);
    } catch (e) {
      /* noop */
    }
    const getCandidates = () => {
      const eligibleEntries = allEntries.filter(isEligibleManualCompressionEntry);
      const isConfiguredGroupLorebook =
        applyCharacterFilters && memoryBooksContext.isGroupChat &&
        lorebookName === configuredLorebookName;
      return sortEntries(filterManualGroupEntriesForRole(eligibleEntries, {
        role: "group",
        sameLorebook: isConfiguredGroupLorebook,
      }));
    };
    const readSummaryEntrySettings = () =>
      normalizeLorebookEntrySettings(
        {
          constVectMode:
            dlg.querySelector("#archive-lore-summary-entry-const-vect")?.value ||
            summaryEntrySettings.constVectMode,
          position: readIntInput(
            dlg.querySelector("#archive-lore-summary-entry-position"),
            summaryEntrySettings.position,
          ),
          outletName:
            dlg.querySelector("#archive-lore-summary-entry-outlet-name")?.value || "",
          orderMode:
            dlg.querySelector('input[name="archive-lore-arc-order-mode"]:checked')?.value ||
            summaryEntrySettings.orderMode,
          orderValue: readIntInput(
            dlg.querySelector("#archive-lore-arc-order-value"),
            summaryEntrySettings.orderValue,
          ),
          reverseStart: readIntInput(
            dlg.querySelector("#archive-lore-arc-reverse-start"),
            summaryEntrySettings.reverseStart,
          ),
          preventRecursion:
            !!dlg.querySelector("#archive-lore-summary-entry-prevent-recursion")?.checked,
          delayUntilRecursion:
            !!dlg.querySelector("#archive-lore-summary-entry-delay-recursion")?.checked,
          ...(simpleMode(settings).enabled ? SIMPLE_CONSOLIDATION_ENTRY_SETTINGS : {}),
        },
        summaryEntrySettings,
      );
    const updateCompressionSelection = (preferredUid = null) => {
      const checkedIds = new Set(Array.from(dlg.querySelectorAll('.archive-lore-arc-item'))
        .filter(cb => cb.checked).map(cb => cb.value));
      const selectedIds = new Set(selectNonOverlappingCompressionEntries(
        getCandidates().filter(entry => checkedIds.has(String(entry.uid))), lorebookData, preferredUid,
      ).map(entry => String(entry.uid)));
      dlg.querySelectorAll('.archive-lore-arc-item').forEach(cb => { cb.checked = selectedIds.has(cb.value); });
      if (popup.okButton) {
        popup.okButton.disabled = isSourceLorebookLoading || !lorebookName || selectedIds.size === 0;
      }
    };
    const renderCompressionEntries = () => {
      const candidates = getCandidates();
      const statusEl = dlg.querySelector("#archive-lore-summary-lock-status");
      if (statusEl) {
        statusEl.textContent = isSourceLorebookLoading
          ? translate("Loading Memory Book...", "ArchiveLore_Consolidation_LoadingMemoryBook")
          : candidates.length === 0
            ? translate("No entries found", "ArchiveLore_Profile_AlsoIncludeNoEntries") : "";
      }
      const listEl = dlg.querySelector("#archive-lore-arc-list");
      if (listEl) {
        listEl.innerHTML = "";
        if (!isSourceLorebookLoading) {
          for (const entry of candidates) {
            const row = document.createElement("label");
            row.className = "flex-container flexGap10";
            row.style.alignItems = "center";
            row.style.margin = "2px 0";
            row.innerHTML = `<input type="checkbox" class="archive-lore-arc-item" value="${escapeHtml(String(entry.uid))}" checked /> <span>${escapeHtml(entry.comment || "(untitled)")}</span>`;
            listEl.appendChild(row);
          }
        }
      }
      updateCompressionSelection();
    };
    dlg.querySelector('#archive-lore-arc-list')?.addEventListener('change', event => {
      if (event.target.matches('.archive-lore-arc-item')) {
        updateCompressionSelection(event.target.checked ? event.target.value : null);
      }
    });
    dlg
      .querySelector("#archive-lore-consolidation-lorebook")
      ?.addEventListener("change", async (event) => {
        const selectedLorebookName = String(event.target.value || "").trim();
        if (!selectedLorebookName || selectedLorebookName === lorebookName) return;

        const loadSequence = ++sourceLorebookLoadSequence;
        isSourceLorebookLoading = true;
        renderCompressionEntries();

        try {
          const selectedLorebookData = await loadWorldInfo(selectedLorebookName);
          if (!selectedLorebookData?.entries) {
            throw new Error("Failed to load the selected Memory Book.");
          }
          if (loadSequence !== sourceLorebookLoadSequence) return;

          if (migrateLorebookSummarySchema(selectedLorebookData)) {
            await saveWorldInfo(selectedLorebookName, selectedLorebookData, true);
          }
          if (loadSequence !== sourceLorebookLoadSequence) return;

          lorebookName = selectedLorebookName;
          lorebookData = selectedLorebookData;
          allEntries = Object.values(lorebookData.entries || {});
        } catch (error) {
          if (loadSequence !== sourceLorebookLoadSequence) return;
          console.error(
            `ArchiveLore: Failed to load consolidation Memory Book "${selectedLorebookName}":`,
            error,
          );
          event.target.value = lorebookName || "";
          toastr.error(
            tr(
              "ArchiveLore_Consolidation_LoadFailed",
              'Could not load Memory Book "{{name}}".',
              { name: selectedLorebookName },
            ),
            "ArchiveLore",
          );
        } finally {
          if (loadSequence === sourceLorebookLoadSequence) {
            isSourceLorebookLoading = false;
            renderCompressionEntries();
          }
        }
      });
    dlg
      .querySelector("#archive-lore-arc-select-all")
      ?.addEventListener("click", (e) => {
        e.preventDefault();
        dlg
          .querySelectorAll(".archive-lore-arc-item")
          .forEach((cb) => (cb.checked = true));
        updateCompressionSelection();
      });
    dlg
      .querySelector("#archive-lore-arc-deselect-all")
      ?.addEventListener("click", (e) => {
        e.preventDefault();
        dlg
          .querySelectorAll(".archive-lore-arc-item")
          .forEach((cb) => (cb.checked = false));
        updateCompressionSelection();
      });

    // Arc order mode visibility
    const syncSummaryEntrySettingsVisibility = () => {
      const mode =
        dlg.querySelector('input[name="archive-lore-arc-order-mode"]:checked')?.value ||
        "auto";
      const position = readIntInput(
        dlg.querySelector("#archive-lore-summary-entry-position"),
        summaryEntrySettings.position,
      );
      dlg
        .querySelector("#archive-lore-summary-entry-outlet-name-container")
        ?.classList.toggle("displayNone", position !== 7);
      dlg
        .querySelector("#archive-lore-arc-reverse-start")
        ?.classList.toggle("displayNone", mode !== "reverse");
      dlg
        .querySelector("#archive-lore-arc-order-value")
        ?.classList.toggle("displayNone", mode !== "manual");
    };
    dlg
      .querySelector("#archive-lore-summary-entry-position")
      ?.addEventListener("change", syncSummaryEntrySettingsVisibility);
    dlg
      .querySelectorAll('input[name="archive-lore-arc-order-mode"]')
      .forEach((el) => el.addEventListener("change", syncSummaryEntrySettingsVisibility));
    dlg
      .querySelectorAll(
        [
          "#archive-lore-summary-entry-const-vect",
          "#archive-lore-summary-entry-position",
          "#archive-lore-summary-entry-outlet-name",
          "#archive-lore-arc-reverse-start",
          "#archive-lore-arc-order-value",
          "#archive-lore-summary-entry-prevent-recursion",
          "#archive-lore-summary-entry-delay-recursion",
          'input[name="archive-lore-arc-order-mode"]',
        ].join(", "),
      )
      .forEach((el) =>
        el.addEventListener("change", () => {
          persistSummaryConsolidationPopupSettings(dlg);
        }),
      );
    syncSummaryEntrySettingsVisibility();
    renderCompressionEntries();

    const res = await popup.show();
    if (res !== POPUP_RESULT.AFFIRMATIVE) return;

    const candidates = getCandidates();
    const requiredMin = 1;
    const sourceLabel = translate("Entries", "ArchiveLore_ContextSettings_Entries");
    const selected = Array.from(dlg.querySelectorAll(".archive-lore-arc-item"))
      .filter((cb) => cb.checked)
      .map((cb) => cb.value);
    if (selected.length === 0) {
      toastr.error(
        "압축할 로어북 항목을 하나 이상 선택해 주세요.",
        "ArchiveLore",
      );
      return;
    }

    if (!lorebookName) {
      toastr.info(
        "압축할 로어북을 먼저 선택해 주세요.",
        "ArchiveLore",
      );
      return;
    }

    const entryMap = new Map(candidates.map(entry => [String(entry.uid), entry]));
    const selectedEntries = selected.map(id => entryMap.get(String(id))).filter(Boolean);
    if (selectedEntries.length === 0) return;
    const targetLabel = translate("Compress Memories", "ArchiveLore_ConsolidateArcs_Title");
    const presetKey = String(
      dlg.querySelector("#archive-lore-arc-preset")?.value || defaultPresetKey,
    );
    const options = {
      presetKey,
      manualCompression: true,
      maxItemsPerPass: clampInt(readIntInput(dlg.querySelector("#archive-lore-arc-maxpass"), 15), 1, 100),
      maxPasses: clampInt(readIntInput(dlg.querySelector("#archive-lore-arc-maxpasses"), 10), 1, 50),
      minAssigned: 0,
      tokenTarget: Math.max(
        1000,
        readIntInput(dlg.querySelector("#archive-lore-arc-token"), tokenThreshold),
      ),
    };
    const disableOriginals = !!dlg.querySelector("#archive-lore-arc-disable-originals")
      ?.checked;

    const chosenSummaryEntrySettings = readSummaryEntrySettings();
    const normalizedArcOrderMode = chosenSummaryEntrySettings.orderMode;
    const chosenArcOrderValue = chosenSummaryEntrySettings.orderValue;
    const chosenArcReverseStart = chosenSummaryEntrySettings.reverseStart;
    persistSummaryConsolidationPopupSettings(dlg);

    const selectedCanonicalNumbers = new Set(
      selectedEntries.flatMap((entry) =>
        getEntrySourceCanonicalNumbers(entry, lorebookData),
      ),
    );
    const selectedSourceFingerprints = Object.fromEntries(
      selectedEntries.map((entry) => [String(entry.uid), fingerprintLorebookEntry(entry)]),
    );
    let consolidationWorkItems = [{
      lorebookName,
      lorebookData,
      selectedEntries,
      sourceFingerprints: selectedSourceFingerprints,
      count: selectedEntries.length,
      requiredMin,
      role: "group",
      entryMetadata: applyCharacterFilters ? buildManualGroupRoleMetadata("group") : null,
    }];

    try {
      const boundLorebooks = lorebookName === configuredLorebookName
        ? await getManualGroupConsolidationLorebooks(lorebookName, lorebookData, null, memoryBooksContext)
        : [{ role: "group", lorebookName, lorebookData, member: null, members: [] }];

      if (boundLorebooks.length > 1) {
        const readyItems = [];
        const skippedItems = [];
        for (const item of boundLorebooks) {
          if (item.role === "group" && item.lorebookName === lorebookName) {
            readyItems.push(consolidationWorkItems[0]);
            continue;
          }
          const eligibleItemEntries = Object.values(item.lorebookData.entries || {}).filter((entry) => {
            if (!isEligibleManualCompressionEntry(entry)) return false;
            if (selectedCanonicalNumbers.size === 0) return false;
            return getEntrySourceCanonicalNumbers(entry, item.lorebookData)
              .some((number) => selectedCanonicalNumbers.has(number));
          });
          const itemEntries = selectNonOverlappingCompressionEntries(sortEntries(filterManualGroupEntriesForRole(
            eligibleItemEntries,
            {
              role: item.role,
              sameLorebook: item.sameLorebook,
              members: item.members || (item.member ? [item.member] : []),
            },
          )), item.lorebookData);
          const selectedItemEntries = item.role === "character"
            ? withCharacterGapMarkers(itemEntries, lorebookData, item.members || item.member)
            : itemEntries;
          const workItem = {
            ...item,
            selectedEntries: selectedItemEntries,
            sourceFingerprints: Object.fromEntries(
              itemEntries.map((entry) => [String(entry.uid), fingerprintLorebookEntry(entry)]),
            ),
            count: itemEntries.length,
            requiredMin,
            entryMetadata: buildManualGroupRoleMetadata(item.role, {
              prioritizeCharacter: item.sameLorebook,
            }),
          };
          if (itemEntries.length >= requiredMin) {
            readyItems.push(workItem);
          } else {
            skippedItems.push(workItem);
          }
        }
        if (!await confirmPartialGroupConsolidation(readyItems, skippedItems, targetLabel.toLowerCase())) {
          return;
        }
        consolidationWorkItems = readyItems;
      }
    } catch (error) {
      toastr.error(`압축할 원본 항목을 준비하지 못했어요. 오류 상세(원문): ${error.message || error}`, "ArchiveLore");
      return;
    }

    const selectedPromptText = simpleMode(settings).enabled ? getDefaultArcPrompt() : await ArcPrompts.getPrompt(presetKey);

    consolidationWorkItems = consolidationWorkItems.map((workItem) => ({
      ...workItem,
      analysisOptions: buildConsolidationWorkItemOptions(
        workItem,
        options,
        {
          selectedPromptText,

        },
      ),
    }));
    const primaryWorkItem =
      consolidationWorkItems.find((workItem) =>
        workItem.role === "group" && workItem.lorebookName === lorebookName,
      )
      || consolidationWorkItems[0];
    const primarySelectedEntries = primaryWorkItem?.selectedEntries || selectedEntries;
    const primaryAnalysisOptions = primaryWorkItem?.analysisOptions || {
      ...options,
      promptText: selectedPromptText,
    };
    const primaryEntryMetadata = primaryWorkItem?.entryMetadata || null;

    if (areStmbJobsEnabled()) {
      const chatRef = getCurrentStmbChatRef();
      const profileSettings = await snapshotProfilePrompts(settings.profiles?.[settings.defaultProfile] || null, memoryBooksContext);
      if (profileSettings) {
        profileSettings.effectiveConnection = profileSettings.connection
          ? { ...profileSettings.connection }
          : profileSettings.effectiveConnection;
      }
      for (const workItem of consolidationWorkItems) {
        const analysisOptions = workItem.analysisOptions || primaryAnalysisOptions;
        enqueueStmbJob({
          type: "consolidation",
          title: targetLabel,
          detail: `${workItem.lorebookName}: ${sourceLabel} -> ${targetLabel}`,
          chatRef,
          chatKey: getStmbChatKey(chatRef),
          lorebookName: workItem.lorebookName,
          payload: {
            lorebookName: workItem.lorebookName,
            manualCompression: true,
            selectedEntries: deepClone(workItem.selectedEntries),
            sourceFingerprints: workItem.sourceFingerprints,
            presetKey: analysisOptions.presetKey,
            promptText: analysisOptions.promptText,
            profileSettings,
            maxItemsPerPass: analysisOptions.maxItemsPerPass,
            maxPasses: analysisOptions.maxPasses,
            minAssigned: analysisOptions.minAssigned,
            tokenTarget: analysisOptions.tokenTarget,
            disableOriginals,
            summaryEntrySettings: chosenSummaryEntrySettings,
            summaryOrderMode: normalizedArcOrderMode,
            summaryOrderValue: chosenArcOrderValue,
            summaryReverseStart: chosenArcReverseStart,
            entryMetadata: workItem.entryMetadata,
            applyCharacterFilters,
          },
        });
      }
      toastr.info(
        consolidationWorkItems.length === 1
          ? translate("Consolidation job queued.", "ArchiveLore_Jobs_ConsolidationQueued")
          : tr("ArchiveLore_Jobs_ConsolidationQueuedMany", "{{count}} consolidation jobs queued.", { count: consolidationWorkItems.length }),
        "ArchiveLore",
      );
      return;
    }

    compressionProgressToast = toastr.info(
      "선택한 로어북 항목을 압축하고 있어요…",
      "ArchiveLore",
      { timeOut: 0 },
    );

    if (consolidationWorkItems.length > 1 && !settings.moduleSettings?.showConsolidationPreviews) {
      let totalCreated = 0;
      for (const workItem of consolidationWorkItems) {
        let itemAnalysis = null;
        try {
          itemAnalysis = await runSummaryAnalysisSequential(
            workItem.selectedEntries,
            workItem.analysisOptions,
            null,
          );
        } catch (e) {
          if (isStmbStopError(e)) return;
          toastr.error(`「${workItem.lorebookName}」 압축에 실패했어요. 오류 상세(원문): ${e.message}`, "ArchiveLore");
          return;
        }
        const itemCandidates = Array.isArray(itemAnalysis?.summaryCandidates)
          ? itemAnalysis.summaryCandidates
          : [];
        if (itemCandidates.length === 0) {
          toastr.warning(`「${workItem.lorebookName}」에서 저장할 수 있는 압축 결과를 만들지 못했어요.`, "ArchiveLore");
          continue;
        }
        try {
          let result = null;
          await withStmbWriteLane({ type: "lorebook", name: workItem.lorebookName }, async () => {
            const freshLorebook = await loadWorldInfo(workItem.lorebookName);
            if (!freshLorebook?.entries) {
              throw new Error(`「${workItem.lorebookName}」 로어북을 불러오지 못했어요.`);
            }
            verifyConsolidationSourceFingerprints(freshLorebook, workItem.sourceFingerprints || {});
            result = await commitSummaryEntries({
              lorebookName: workItem.lorebookName,
              lorebookData: freshLorebook,
              summaryCandidates: itemCandidates,
              manualCompression: true,
              disableOriginals,
              summaryEntrySettings: chosenSummaryEntrySettings,
              orderMode: normalizedArcOrderMode,
              orderValue: chosenArcOrderValue,
              reverseStart: chosenArcReverseStart,
              entryMetadata: workItem.entryMetadata,
              applyCharacterFilters,
            });
            await runPostConsolidationCommitFlow({
              created: Array.isArray(result?.results) ? result.results.length : itemCandidates.length,
              manualCompression: true,
              lorebookName: workItem.lorebookName,
              lorebookData: freshLorebook,
            });
          });
          totalCreated += Array.isArray(result?.results) ? result.results.length : itemCandidates.length;
        } catch (e) {
          if (isStmbStopError(e)) return;
          toastr.error(`「${workItem.lorebookName}」의 압축 결과를 저장하지 못했어요. 오류 상세(원문): ${e.message}`, "ArchiveLore");
          return;
        }
      }
      toastr.success(
        tr("ArchiveLore_GroupConsolidation_CreatedMany", "Created {{count}} consolidated summaries across bound lorebooks.", { count: totalCreated }),
        "ArchiveLore",
      );
      return;
    }

    if (consolidationWorkItems.length > 1 && settings.moduleSettings?.showConsolidationPreviews) {
      let totalCreated = 0;
      for (const workItem of consolidationWorkItems) {
        let itemAnalysis;
        try {
          itemAnalysis = await runSummaryAnalysisSequential(
            workItem.selectedEntries,
            workItem.analysisOptions,
            null,
          );
        } catch (e) {
          if (isStmbStopError(e)) return;
          toastr.error(`「${workItem.lorebookName}」 압축에 실패했어요. 오류 상세(원문): ${e.message}`, "ArchiveLore");
          return;
        }
        const itemCandidates = Array.isArray(itemAnalysis?.summaryCandidates)
          ? itemAnalysis.summaryCandidates
          : [];
        if (itemCandidates.length === 0) {
          toastr.warning(`「${workItem.lorebookName}」에서 저장할 수 있는 압축 결과를 만들지 못했어요.`, "ArchiveLore");
          continue;
        }

        try {
          let latestCommittedLorebookData = null;
          const previewResult = await runConsolidationPreviewWorkflow({
            initialAnalysis: itemAnalysis,
            selectedEntries: workItem.selectedEntries,
            manualCompression: true,
            sourceLabel,
            targetLabel,
            throwIfCancelled: null,
            generateAnalysis: async (entries, lockedSummaries) => {
              return await runSummaryAnalysisSequential(
                entries,
                {
                  ...workItem.analysisOptions,
                  lockedSummaries,
                },
                null,
              );
            },
            commitCandidates: async (candidates, consolidationRunId) => {
              let result = null;
              await withStmbWriteLane({ type: "lorebook", name: workItem.lorebookName }, async () => {
                const freshLorebook = await loadWorldInfo(workItem.lorebookName);
                if (!freshLorebook?.entries) {
                  throw new Error(`「${workItem.lorebookName}」 로어북을 불러오지 못했어요.`);
                }
                verifyConsolidationSourceFingerprints(
                  freshLorebook,
                  workItem.sourceFingerprints || {},
                  collectSummaryMemberIds(candidates),
                );
                result = await commitSummaryEntries({
                  consolidationRunId,
                  lorebookName: workItem.lorebookName,
                  lorebookData: freshLorebook,
                  summaryCandidates: candidates,
                  manualCompression: true,
                  disableOriginals,
                  summaryEntrySettings: chosenSummaryEntrySettings,
                  orderMode: normalizedArcOrderMode,
                  orderValue: chosenArcOrderValue,
                  reverseStart: chosenArcReverseStart,
                  entryMetadata: workItem.entryMetadata,
                  applyCharacterFilters,
                });
                latestCommittedLorebookData = freshLorebook;
              });
              return result;
            },
          });
          const created = Number(previewResult?.created || 0);
          totalCreated += created;
          if (created > 0) {
            await runPostConsolidationCommitFlow({
              created,
              manualCompression: true,
              lorebookName: workItem.lorebookName,
              lorebookData: latestCommittedLorebookData,
            });
          }
          if (previewResult?.canceled) {
            toastr.info(translate("Remaining consolidation canceled.", "ArchiveLore_GroupConsolidation_RemainingCanceled"), "ArchiveLore");
            return;
          }
        } catch (e) {
          if (isStmbStopError(e)) return;
          toastr.error(`「${workItem.lorebookName}」의 압축 미리보기를 열지 못했어요. 오류 상세(원문): ${e.message || e}`, "ArchiveLore");
          return;
        }
      }
      toastr.success(
        tr("ArchiveLore_GroupConsolidation_CreatedMany", "Created {{count}} consolidated summaries across bound lorebooks.", { count: totalCreated }),
        "ArchiveLore",
      );
      return;
    }

    let analysis;
    try {
      analysis = await runSummaryAnalysisSequential(
        primarySelectedEntries,
        primaryAnalysisOptions,
        null,
      );
    } catch (e) {
      if (isStmbStopError(e)) {
        return;
      }
      try {
        if (lastArcFailureToast) toastr.clear(lastArcFailureToast);
      } catch (e2) {}
      lastFailedArcError = e;
      lastFailedArcContext = {
        compressionContext: e.compressionContext,
        lorebookName,
        lorebookData,
        selectedEntries: primarySelectedEntries,
        options: primaryAnalysisOptions,
        disableOriginals,
        manualCompression: true,
        summaryEntrySettings: chosenSummaryEntrySettings,
        summaryOrderMode: normalizedArcOrderMode,
        summaryOrderValue: chosenArcOrderValue,
        summaryReverseStart: chosenArcReverseStart,
        entryMetadata: primaryEntryMetadata,
        applyCharacterFilters,
      };

      if (e?.name === "ArcAIResponseError") {
        lastArcFailureToast = toastr.error(
          `압축 응답의 형식이 올바르지 않아요. 알림을 눌러 응답을 확인해 주세요. 오류 상세(원문): ${e.message}`,
          "ArchiveLore",
          {
            timeOut: 0,
            extendedTimeOut: 0,
            closeButton: true,
            tapToDismiss: false,
            onclick: () => {
              try {
                showFailedSummaryResponsePopup(lastFailedArcError);
              } catch (e3) {
                console.error(e3);
              }
            },
          },
        );
      } else {
        toastr.error(
          `압축에 실패했어요. 오류 상세(원문): ${e.message}`,
          "ArchiveLore",
        );
      }
      return;
    }
    const { summaryCandidates, leftovers } = analysis || {
      summaryCandidates: [],
      leftovers: [],
    };

    if (!summaryCandidates || summaryCandidates.length === 0) {
      const syntheticError = {
        name: "ArcAIResponseError",
        code: "SUMMARY_NO_USABLE_SUMMARIES",
        message: translate(
          "No usable summaries were produced from the model response.",
          "ArchiveLore_ArcAnalysis_NoUsableArcs",
        ),
        rawText: analysis?.rawText || "",
        retryRawText: analysis?.retryRawText || "",
      };
      lastFailedArcError = syntheticError;
      lastFailedArcContext = {
        compressionContext: analysis?.compressionContext,
        lorebookName,
        lorebookData,
        selectedEntries: primarySelectedEntries,
        options: primaryAnalysisOptions,
        disableOriginals,
        manualCompression: true,
        summaryEntrySettings: chosenSummaryEntrySettings,
        summaryOrderMode: normalizedArcOrderMode,
        summaryOrderValue: chosenArcOrderValue,
        summaryReverseStart: chosenArcReverseStart,
        entryMetadata: primaryEntryMetadata,
        applyCharacterFilters,
      };
      try {
        if (lastArcFailureToast) toastr.clear(lastArcFailureToast);
      } catch (e2) {}
      lastArcFailureToast = toastr.warning(
        "저장할 수 있는 압축 결과가 없어요. 알림을 눌러 AI 응답을 확인하거나 수정해 주세요.",
        "ArchiveLore",
        {
          timeOut: 0,
          extendedTimeOut: 0,
          closeButton: true,
          tapToDismiss: false,
          onclick: () => {
            try {
              showFailedSummaryResponsePopup(lastFailedArcError);
            } catch (e3) {
              console.error(e3);
            }
          },
        },
      );
      try {
        showFailedSummaryResponsePopup(lastFailedArcError);
      } catch (e2) {
        console.error(e2);
      }
      return;
    }

    if (settings.moduleSettings?.showConsolidationPreviews) {
      try {
        let latestCommittedLorebookData = null;
        const previewResult = await runConsolidationPreviewWorkflow({
          initialAnalysis: analysis,
          selectedEntries: primarySelectedEntries,
          manualCompression: true,
          sourceLabel,
          targetLabel,
          throwIfCancelled: null,
          generateAnalysis: async (entries, lockedSummaries) => {
            return await runSummaryAnalysisSequential(
              entries,
              {
                ...primaryAnalysisOptions,
                lockedSummaries,
              },
              null,
            );
          },
          commitCandidates: async (candidates, consolidationRunId) => {
            let result = null;
            await withStmbWriteLane({ type: "lorebook", name: lorebookName }, async () => {
              const freshLorebook = await loadWorldInfo(lorebookName);
              if (!freshLorebook?.entries) {
                throw new Error(`「${lorebookName}」 로어북을 불러오지 못했어요.`);
              }
              verifyConsolidationSourceFingerprints(
                freshLorebook,
                selectedSourceFingerprints,
                collectSummaryMemberIds(candidates),
              );
              result = await commitSummaryEntries({
                consolidationRunId,
                lorebookName,
                lorebookData: freshLorebook,
                summaryCandidates: candidates,
                manualCompression: true,
                disableOriginals,
                summaryEntrySettings: chosenSummaryEntrySettings,
                orderMode: normalizedArcOrderMode,
                orderValue: chosenArcOrderValue,
                reverseStart: chosenArcReverseStart,
                entryMetadata: primaryEntryMetadata,
                applyCharacterFilters,
              });
              latestCommittedLorebookData = freshLorebook;
            });
            return result;
          },
        });
        const created = Number(previewResult?.created || 0);
        if (created > 0) {
          toastr.success(formatCompressionResult(created, previewResult?.leftovers?.length || 0, previewResult?.canceled), "ArchiveLore");
          await runPostConsolidationCommitFlow({
            created,
            manualCompression: true,
            lorebookName,
            lorebookData: latestCommittedLorebookData || lorebookData,
          });
        }
        lastFailedArcError = null;
        lastFailedArcContext = null;
        try {
          if (lastArcFailureToast) toastr.clear(lastArcFailureToast);
        } catch (e) {}
        lastArcFailureToast = null;
      } catch (e) {
        if (isStmbStopError(e)) {
          return;
        }
        toastr.error(
          `압축 미리보기를 열지 못했어요. 오류 상세(원문): ${e.message || e}`,
          "ArchiveLore",
        );
      }
      return;
    }

    try {
      const res2 = await withStmbWriteLane({ type: "lorebook", name: lorebookName }, () => commitSummaryEntries({
        lorebookName,
        lorebookData,
        summaryCandidates,
        manualCompression: true,
        disableOriginals,
        summaryEntrySettings: chosenSummaryEntrySettings,
        orderMode: normalizedArcOrderMode,
        orderValue: chosenArcOrderValue,
        reverseStart: chosenArcReverseStart,
        entryMetadata: primaryEntryMetadata,
        applyCharacterFilters,
      }));
      const created = Array.isArray(res2?.results)
        ? res2.results.length
        : summaryCandidates.length;
      toastr.success(formatCompressionResult(created, leftovers?.length || 0), "ArchiveLore");
      lastFailedArcError = null;
      lastFailedArcContext = null;
      try {
        if (lastArcFailureToast) toastr.clear(lastArcFailureToast);
      } catch (e) {}
      lastArcFailureToast = null;
      await runPostConsolidationCommitFlow({
        created,
        manualCompression: true,
        lorebookName,
        lorebookData,
      });
    } catch (e) {
      if (isStmbStopError(e)) {
        return;
      }
      toastr.error(
        `압축 결과를 저장하지 못했어요. 오류 상세(원문): ${e.message}`,
        "ArchiveLore",
      );
    }
  } catch (error) {
    console.error("ArchiveLore: showSummaryConsolidationPopup failed:", error);
    toastr.error(
      `여러 기억 압축 창을 열지 못했어요. 오류 상세(원문): ${error.message}`,
      "ArchiveLore",
    );
  } finally {
    if (compressionProgressToast) toastr.clear(compressionProgressToast);
  }
}

async function showArcConsolidationPopup() {
  return showSummaryConsolidationPopup();
}

async function buildSettingsTemplateData({ includeSidePromptSets = false } = {}) {
  const settings = initializeSettings();
  const lightweight = globalThis.archiveLoreFork && !includeSidePromptSets;
  if(!lightweight)await SummaryPromptManager.firstRunInitIfMissing(settings);
  const sceneMarkers = getSceneMarkers();
  const sceneData = lightweight ? scenePreview(sceneMarkers,chat) : await getSceneData({
    includeHiddenMessages: !!false,
  });

  // Build Regex script options (Global, Scoped, Preset), include disabled too.
  const selectedRegexOutgoing = Array.isArray(
    settings.moduleSettings.selectedRegexOutgoing,
  )
    ? settings.moduleSettings.selectedRegexOutgoing
    : [];
  const selectedRegexIncoming = Array.isArray(
    settings.moduleSettings.selectedRegexIncoming,
  )
    ? settings.moduleSettings.selectedRegexIncoming
    : [];
  const regexOptions = [];
  try {
    const scripts = getRegexScripts({ allowedOnly: false }) || [];
    scripts.forEach((script, index) => {
      const key = `idx:${index}`;
      const label = `${script?.scriptName || "Untitled"}${script?.disabled ? " (disabled)" : ""}`;
      regexOptions.push({
        key,
        label,
        selectedOutgoing: selectedRegexOutgoing.includes(key),
        selectedIncoming: selectedRegexIncoming.includes(key),
      });
    });
  } catch (e) {
    console.warn("ArchiveLore: Failed to enumerate Regex scripts for UI", e);
  }

  const selectedProfile = settings.profiles[settings.defaultProfile];
  const defaultProfileTitleFormat = getDefaultProfileTitleFormat(settings);
  const isCustomTitleFormat = !getDefaultTitleFormats().includes(defaultProfileTitleFormat);
  const chatBoundLorebook = chat_metadata?.[METADATA_KEY] ?? null;

  const memoryBooksContext = getCurrentMemoryBooksContext();

  const sidePromptSets = includeSidePromptSets ? await listSets() : [];
  const buildDefaultSidePromptSetOptions = (selectedKey) => {
    const normalizedSelectedKey = normalizeSidePromptSetKey(selectedKey);
    const hasSelectedSet = !!normalizedSelectedKey
      && sidePromptSets.some((set) => set.key === normalizedSelectedKey);
    return [
      {
        key: "",
        name: translate(
          "Use individually-enabled side prompts",
          "ArchiveLore_UseIndividuallyEnabledSidePrompts",
        ),
        isSelected: !normalizedSelectedKey,
      },
      ...(!hasSelectedSet && normalizedSelectedKey
        ? [{
            key: normalizedSelectedKey,
            name: tr(
              "ArchiveLore_MissingSidePromptSetOption",
              "Missing set: {{key}}",
              { key: normalizedSelectedKey },
            ),
            isSelected: true,
            isMissing: true,
          }]
        : []),
      ...sidePromptSets.map((set) => ({
        key: set.key,
        name: set.name,
        isSelected: set.key === normalizedSelectedKey,
      })),
    ];
  };

  const aiReferenceManual = getAIReferenceManualData();

  return {
    aiReferenceManualUrl: aiReferenceManual.url,
    aiReferenceManualFilename: aiReferenceManual.filename,
    archiveLoreRoute: getArchiveLoreBookRoute(),
    lazyScene: lightweight,
    hasScene: !!sceneData,
    sceneData: sceneData,
    highestMemoryProcessed: sceneMarkers?.highestMemoryProcessed,
    hasHighestMemoryProcessed: Number.isFinite(sceneMarkers?.highestMemoryProcessed),
    highestMemoryProcessedManuallySet:
      !!sceneMarkers?.highestMemoryProcessedManuallySet,

    showMemoryPreviews: settings.moduleSettings.showMemoryPreviews,
    showConsolidationPreviews: settings.moduleSettings.showConsolidationPreviews,

    isGroupChat: memoryBooksContext.isGroupChat,

    maxTokens:
      settings.moduleSettings.maxTokens ?? DEFAULT_MAX_TOKENS,

    // Lorebook status information
    lorebookMode: getArchiveLoreBookRoute() ? BOOK_MODES.find(([id])=>id===getArchiveLoreBookRoute().mode)?.[1] : "Chat-bound",
    currentLorebookName: getCurrentCanonicalLorebookName(),

    chatBoundLorebookName: chatBoundLorebook,
    availableLorebooks: world_names ?? [],
    autoHideMode: getAutoHideMode(settings.moduleSettings),
    unhiddenEntriesCount: settings.moduleSettings.unhiddenEntriesCount ?? 2,
    tokenWarningThreshold:
      settings.moduleSettings.tokenWarningThreshold ?? 50000,
    defaultMemoryCount: settings.moduleSettings.defaultMemoryCount ?? 0,
    defaultSoloSidePromptSetOptions: buildDefaultSidePromptSetOptions(
      settings.moduleSettings.defaultSoloSidePromptSetKey,
    ),

    autoCreateLorebook: settings.moduleSettings.autoCreateLorebook ?? false,
    copyMemoryBooksOnBranch:
      settings.moduleSettings.copyMemoryBooksOnBranch !== false,
    lorebookNameTemplate:
      settings.moduleSettings.lorebookNameTemplate ||
      "LTM - {{char}} - {{chat}}",
    profiles: settings.profiles.map((profile, index) => ({
      ...profile,
      name:
        profile.name,
      isDefault: index === settings.defaultProfile,
    })),
    titleFormat: defaultProfileTitleFormat,
    // Regex selection UI
    useRegex: settings.moduleSettings.useRegex,
    regexOptions,
    selectedRegexOutgoing,
    selectedRegexIncoming,
    titleFormats: getDefaultTitleFormats().map((format) => ({
      value: format,
      label: titleFormatLabel(format),
      isSelected: format === defaultProfileTitleFormat,
    })),
    isCustomTitleFormat,
    showCustomInput: isCustomTitleFormat,
    selectedProfile: {
      ...selectedProfile,
      connection:
        selectedProfile.useDynamicSTSettings ||
        selectedProfile?.connection?.api === "current_st"
          ? (() => {
              const currentApiInfo = getCurrentApiInfo();
              const currentSettings = getUIModelSettings();
              return {
                api: currentApiInfo.completionSource || "openai",
                model: currentSettings.model || "Not Set",
                temperature: currentSettings.temperature ?? 0.7,
              };
            })()
          : {
              api: selectedProfile.connection?.api || "openai",
              model: selectedProfile.connection?.model || "Not Set",
              temperature:
                selectedProfile.connection?.temperature !== undefined
                  ? selectedProfile.connection.temperature
                  : 0.7,
            },
      titleFormat: selectedProfile.titleFormat || defaultProfileTitleFormat,
      effectivePrompt: lightweight ? (selectedProfile.prompt || '') :
        selectedProfile.prompt && selectedProfile.prompt.trim()
          ? selectedProfile.prompt
          : selectedProfile.preset
            ? await SummaryPromptManager.getPrompt(selectedProfile.preset)
            : getDefaultPrompt(),
    },
  };
}

/**
 * Show main settings popup
 */
function mountArchiveLoreLazyDetails(popup) {
  const settings=initializeSettings(),profile=settings.profiles[settings.defaultProfile];
  const markers=getSceneMarkers(),start=markers?.sceneStart,end=markers?.sceneEnd;
  const context=getContext(),chatId=context.chatId,chatRef=chat;
  const selectedIndex=popup.content.querySelector('#archive-lore-profile-select')?.value;
  const isCurrent=()=>currentPopupInstance===popup && popup.dlg.hasAttribute('open') && chat===chatRef && getContext().chatId===chatId && popup.content.querySelector('#archive-lore-profile-select')?.value===selectedIndex && settings.profiles[settings.defaultProfile]===profile && getSceneMarkers()?.sceneStart===start && getSceneMarkers()?.sceneEnd===end;
  mountLazyDetails(popup.content,{
    isCurrent,
    hiddenSceneWarning:translate('More than 50% of the messages in this scene are hidden. Please ensure that the scene selection is correct.','ArchiveLore_MostlyHiddenSceneWarning'),
    loadPrompt:async()=>{await SummaryPromptManager.firstRunInitIfMissing(settings);return getEffectivePromptAsync(profile);},
    loadScene:()=>{
      const current=getSceneMarkers();
      if(current?.sceneStart!==start || current?.sceneEnd!==end)return null;
      return getSceneData({includeHiddenMessages:!!false});
    },
  });
}

async function showArchiveLorePreferences() {
  const settings=initializeSettings(),main=currentPopupInstance;let popup;
  const search=globalThis.archiveLoreSearch,sourceKey=search?.context().key;
  const sourceContext=()=>search?.additionalBooks?{chatBook:chat_metadata?.[METADATA_KEY] || '',characterBook:characters?.[this_chid]?.data?.extensions?.world || '',isGroup:!!getContext().groupId}:null;
  const sourceBooks=patch=>[...getCurrentChatLorebookNames(settings,resolveBookPreference({moduleSettings:{...settings.moduleSettings,...patch}},sourceContext()))];

  const panel=createNativePreferences({settings,books:[...world_names],activeBook:getCurrentCanonicalLorebookName(),translate,
    changeLegacyBook:async()=>{
      if(search && search.context().key!==sourceKey)throw new Error('채팅이 변경되었습니다. 로어북 연결 설정을 다시 열어 주세요.');
      if(isMemoryProcessing() || search?.controller.state().busy || (streamingProcessor && !streamingProcessor.isFinished))throw new Error('작업이 끝난 뒤 연결을 변경해 주세요.');

      const character=characters?.[this_chid];
      const before=chat_metadata?.[METADATA_KEY];
      const selected=await showLorebookSelectionPopup(before,{binding:'chat'});
      if(search && search.context().key!==sourceKey)throw new Error('채팅이 변경되었습니다. 로어북 연결 설정을 다시 열어 주세요.');
      if(selected){
        search?.clearPrompts();search?.controller.clearRecall();search?.controller.invalidateEmbeddingCounts();
        await refreshMemoryTierMacroCache();search?.sourcesChanged?.();
        await refreshPopupContent();
      }
      return getCurrentCanonicalLorebookName();
    },
    searchSources:search?.additionalBooks?{selected:search.additionalBooks(),baseBooks:sourceBooks}:null,save:async (patch,additional)=>{
    if(search && search.context().key!==sourceKey)throw new Error('채팅이 변경되었습니다. 로어북 연결 설정을 다시 열어 주세요.');
    const before=nativePreferences(settings);
    const routeChanged=patch.archiveLoreBookMode!==before.mode || (patch.archiveLoreBookMode==='fixed' && patch.archiveLoreBook!==before.book);
    const sourcesChanged=additional!==undefined && JSON.stringify(additional)!==JSON.stringify(search.additionalBooks());
    if((routeChanged || sourcesChanged) && (isMemoryProcessing() || search?.controller.state().busy || (streamingProcessor && !streamingProcessor.isFinished)))throw new Error('작업이 끝난 뒤 연결을 변경해 주세요.');
    if(patch.archiveLoreBookMode==='fixed' && !world_names.includes(patch.archiveLoreBook))throw new Error('선택한 로어북을 찾을 수 없습니다. 다시 선택해 주세요.');

    if(additional!==undefined && resolveSearchBooks(sourceBooks(patch),additional,world_names).length>100)throw new Error(translate('검색할 로어북은 기본 연결을 포함하여 최대 100개입니다.','ArchiveLore_SearchBookLimit'));
    if(sourcesChanged)await search.saveAdditionalBooks(additional,sourceKey);
    Object.assign(settings.moduleSettings,patch);saveSettingsDebounced();
    if(routeChanged){
      globalThis.archiveLoreSearch?.clearPrompts();
      globalThis.archiveLoreSearch?.controller.clearRecall();
      globalThis.archiveLoreSearch?.controller.invalidateEmbeddingCounts();
      void refreshMemoryTierMacroCache();
    }
    if(routeChanged || sourcesChanged)search?.sourcesChanged?.();
    for(const surface of document.querySelectorAll('.al-fork-surface'))applyNativeTheme(surface,settings);
    await refreshPopupContent();
    return getCurrentCanonicalLorebookName();
  }});
  popup=markStmbPopup(new Popup(panel,POPUP_TYPE.TEXT,'',{wide:true,allowVerticalScrolling:true,okButton:false,cancelButton:translate('Close','ArchiveLore_Close')}));
  await popup.show();
}

async function showSettingsPopup() {
  adoptArchiveChat({claimed:true});
  const settings = initializeSettings();
  if(currentPopupInstance?.dlg?.hasAttribute('open'))return;
  const templateData = await buildSettingsTemplateData();

  const content = DOMPurify.sanitize(settingsTemplate(templateData));

  // Manual lorebook and profile buttons will be populated after popup creation

  const popupOptions = {
    wide: true,
    large: true,
    allowVerticalScrolling: true,
    customButtons: [],
    cancelButton: translate("Close", "ArchiveLore_Close"),
    okButton: false,
    onClose: handleSettingsPopupClose,
  };

  try {
    currentPopupInstance = new Popup(
      content,
      POPUP_TYPE.TEXT,
      "",
      popupOptions,
    );
    markStmbPopup(currentPopupInstance);
    setupSettingsEventListeners(currentPopupInstance);
    populateInlineButtons();
    captureSettingsForm(currentPopupInstance.dlg);
    const openedPopup=currentPopupInstance;
    const closed=openedPopup.show();
    if(globalThis.archiveLoreFork){
      mountArchiveLoreLazyDetails(openedPopup);
    }
    await closed;
  } catch (error) {
    console.error("ArchiveLore: Error showing settings popup:", error);
    currentPopupInstance = null;
  }
}

async function showGeneralSettingsPopup(options = {}) {
  try {
    const templateData = await buildSettingsTemplateData({ includeSidePromptSets: true });
    const content = DOMPurify.sanitize(generalSettingsTemplate(templateData));
    const popup = new Popup(content, POPUP_TYPE.TEXT, "", {
      wide: true,
      large: true,
      allowVerticalScrolling: true,
      cancelButton: translate("Close", "ArchiveLore_Close"),
      okButton: false,
      onClose: handleSettingsFormPopupClose,
    });
    markStmbPopup(popup);
    if(globalThis.archiveLoreFork){
        mountCollectionPreferences(popup.dlg,{settings:initializeSettings(),save:saveSettingsDebounced,translate});
        mountInjectionPreference(popup.dlg,{settings:initializeSettings(),save:saveSettingsDebounced,changed:()=>globalThis.archiveLoreSearch?.refreshInjectionMenu?.()});
    }
    setupSettingsEventListeners(popup);
    if (options.focusControlId) {
      setTimeout(() => {
        focusRegenerationSetting(popup.dlg, options.focusControlId);
      }, 100);
    }
    const closed=popup.show();

    updateLorebookStatusDisplay();
    await closed;
  } catch (error) {
    console.error("ArchiveLore: Error showing general settings popup:", error);
    toastr.error(
      translate(
        "Failed to open settings",
        "ArchiveLore_FailedToOpenSettings",
      ),
      "ArchiveLore",
    );
  }
}

/** Setup event listeners for settings popups using full event delegation. */
function setupSettingsEventListeners(popupInstance = currentPopupInstance) {
  if (!popupInstance?.dlg) return;

  const popupElement = popupInstance.dlg;
  captureSettingsForm(popupElement);
  // Flush an unblurred edit before opening a nested editor or changing profile.
  popupElement.addEventListener("click", (event) => {
    if (event.target.closest('input, select, textarea, label')) return;
    if (event.target.closest('button, .menu_button, a')) persistMainPopupSettings(popupElement);
  }, true);

  // Use full event delegation for all interactions
  popupElement.addEventListener("click", async (e) => {
    const hideButton = e.target.closest('#archive-lore-apply-auto-hide-now');
    if (hideButton) {
      e.preventDefault();
      hideButton.disabled = true;
      try {
        if (isMemoryProcessing()) throw new Error('진행 중인 수집이 끝난 뒤 적용해 주세요.');
        const settings = initializeSettings();
        const mode = popupElement.querySelector('#archive-lore-auto-hide-mode')?.value || 'none';
        const keep = Number(popupElement.querySelector('#archive-lore-unhidden-entries-count')?.value);
        if (mode === 'none') throw new Error('자동 숨기기 방식을 먼저 선택해 주세요.');
        if (!Number.isInteger(keep) || keep < 0 || keep > 50) throw new Error('남길 메시지 수는 0~50 사이 정수로 입력해 주세요.');
        const markers = getSceneMarkers();
        const end = markers?.highestMemoryProcessed;
        if (!Number.isInteger(end) || end < 0 || end >= chat.length) throw new Error('현재 채팅의 저장 완료 수집 위치를 확인할 수 없습니다.');
        const origin = chat;
        let start = 0;
        if (mode === 'last') {
          const name = getCurrentCanonicalLorebookName();
          const data = name ? await loadWorldInfo(name) : null;
          const memory = identifyMemoryEntries(data || { entries: {} }).find(({ entry }) => {
            const range = getRangeFromMemoryEntry(entry);
            return range?.end === end && String(entry.ARCHIVE_LORE_chatId || '') === String(getCurrentChatId() || '');
          });
          const range = memory && getRangeFromMemoryEntry(memory.entry);
          if (!range) throw new Error('현재 채팅의 마지막 기억 범위를 확인할 수 없습니다.');
          start = range.start;
        }
        const moduleSettings = { ...settings.moduleSettings, autoHideMode: mode, unhiddenEntriesCount: keep };
        const plan = getAutoHideRanges({ metadata: { sceneRange: `${start}-${end}` } }, moduleSettings);
        const count = await applyAutoHideRanges(plan.ranges, origin);
        settings.moduleSettings.autoHideMode = mode;
        settings.moduleSettings.unhiddenEntriesCount = keep;
        saveSettingsDebounced();
        toastr.success(count ? `${count}개 메시지에 숨기기를 적용했습니다.` : '추가로 숨길 메시지가 없습니다. 수집 구간과 남길 개수를 확인해 주세요.', 'Archive Lore');
      } catch (error) {
        toastr.warning(error.message, 'Archive Lore');
      } finally {
        hideButton.disabled = false;
      }
      return;
    }

    const settings = initializeSettings();

    // Regex selection button (visible only when "Use regex" is checked)
    if (e.target && e.target.matches("#archive-lore-configure-regex")) {
      e.preventDefault();
      try {
        await showRegexSelectionPopup();
      } catch (err) {
        console.warn("ArchiveLore: showRegexSelectionPopup failed", err);
      }
      return;
    }

    // Note: Manual lorebook and profile management buttons are now handled via customButtons
  });

  // Handle change events using delegation
  popupElement.addEventListener("change", async (e) => {
    try {
    const settings = initializeSettings();

    if (e.target.matches("#archive-lore-show-memory-previews")) {
      settings.moduleSettings.showMemoryPreviews = e.target.checked;
      saveSettingsDebounced();
      return;
    }

    if (e.target.matches("#archive-lore-show-consolidation-previews")) {
      settings.moduleSettings.showConsolidationPreviews = e.target.checked;
      saveSettingsDebounced();
      return;
    }

    if (e.target.matches("#archive-lore-default-solo-side-prompt-set")) {
      settings.moduleSettings.defaultSoloSidePromptSetKey = normalizeSidePromptSetKey(
        e.target.value,
      );
      saveSettingsDebounced();
      return;
    }

    // Use regex gate
    if (e.target.matches("#archive-lore-use-regex")) {
      settings.moduleSettings.useRegex = e.target.checked;
      saveSettingsDebounced();
      const btn = popupElement.querySelector("#archive-lore-configure-regex");
      if (btn) btn.style.display = e.target.checked ? "" : "none";
      return;
    }

    // Regex multi-selects
    if (e.target.matches("#archive-lore-regex-outgoing")) {
      try {
        const values = Array.from(e.target.selectedOptions || []).map(
          (o) => o.value,
        );
        settings.moduleSettings.selectedRegexOutgoing = values;
        saveSettingsDebounced();
      } catch (err) {
        console.warn(
          "ArchiveLore: failed to save selectedRegexOutgoing",
          err,
        );
      }
      return;
    }
    if (e.target.matches("#archive-lore-regex-incoming")) {
      try {
        const values = Array.from(e.target.selectedOptions || []).map(
          (o) => o.value,
        );
        settings.moduleSettings.selectedRegexIncoming = values;
        saveSettingsDebounced();
      } catch (err) {
        console.warn(
          "ArchiveLore: failed to save selectedRegexIncoming",
          err,
        );
      }
      return;
    }

    if (e.target.matches("#archive-lore-copy-memory-books-on-branch")) {
      settings.moduleSettings.copyMemoryBooksOnBranch = e.target.checked;
      saveSettingsDebounced();
      return;
    }

    if (e.target.matches("#archive-lore-auto-hide-mode")) {
      settings.moduleSettings.autoHideMode = e.target.value;
      delete settings.moduleSettings.autoHideAllMessages;
      delete settings.moduleSettings.autoHideLastMemory;
      saveSettingsDebounced();
      return;
    }

    if (e.target.matches("#archive-lore-profile-select")) {
      const newIndex = clampInt(readIntInput(e.target), 0, settings.profiles.length - 1);
      if (newIndex >= 0 && newIndex < settings.profiles.length) {
        const selectedProfile = settings.profiles[newIndex];
        const summaryApi = popupElement.querySelector("#archive-lore-summary-api");
        const summaryModel = popupElement.querySelector("#archive-lore-summary-model");
        const summaryTemp = popupElement.querySelector("#archive-lore-summary-temp");
        const summaryTitle = popupElement.querySelector("#archive-lore-summary-title");
        const summaryPrompt = popupElement.querySelector(
          "#archive-lore-summary-prompt",
        );

        if (
          selectedProfile.useDynamicSTSettings ||
          selectedProfile?.connection?.api === "current_st"
        ) {
          // For dynamic/current_st profiles, show current ST settings
          const currentApiInfo = getCurrentApiInfo();
          const currentSettings = getUIModelSettings();

          if (summaryApi)
            summaryApi.textContent =
              currentApiInfo.completionSource || "openai";
          if (summaryModel)
            summaryModel.textContent =
              currentSettings.model ||
              translate("Not Set", "ArchiveLore_NotSet");
          if (summaryTemp)
            summaryTemp.textContent = Number(currentSettings.temperature ?? 0.7);
        } else {
          // For regular profiles, show stored settings
          if (summaryApi)
            summaryApi.textContent =
              selectedProfile.connection?.api || "openai";
          if (summaryModel)
            summaryModel.textContent =
              selectedProfile.connection?.model ||
              translate("Not Set", "ArchiveLore_NotSet");
          if (summaryTemp)
            summaryTemp.textContent =
              selectedProfile.connection?.temperature !== undefined
                ? selectedProfile.connection.temperature
                : "0.7";
        }
        // Title format is profile-specific
        if (summaryTitle)
          summaryTitle.textContent =
            selectedProfile.titleFormat || getDefaultProfileTitleFormat(settings);
        if (summaryPrompt)
          summaryPrompt.textContent =
            await getEffectivePromptAsync(selectedProfile);
      }
      return;
    }

    if (e.target.matches("#archive-lore-title-format-select")) {
      const customInput = popupElement.querySelector(
        "#archive-lore-custom-title-format",
      );
      const summaryTitle = popupElement.querySelector("#archive-lore-summary-title");

      if (e.target.value === "custom") {
        customInput.classList.remove("displayNone");
        customInput.focus();
      } else {
        customInput.classList.add("displayNone");
        setDefaultProfileTitleFormat(settings, e.target.value);
        saveSettingsDebounced();

        // Update the preview
        if (summaryTitle) {
          const profileSelect = popupElement.querySelector("#archive-lore-profile-select");
          const selectedIndex = clampInt(readIntInput(profileSelect, settings.defaultProfile), 0, settings.profiles.length - 1);
          summaryTitle.textContent =
            selectedIndex === settings.defaultProfile
              ? e.target.value
              : settings.profiles[selectedIndex]?.titleFormat || getDefaultProfileTitleFormat(settings);
        }
      }
      return;
    }

    if (e.target.matches("#archive-lore-default-memory-count")) {
      const value = clampInt(readIntInput(e.target, settings.moduleSettings.defaultMemoryCount ?? 0), 0, 7);
      settings.moduleSettings.defaultMemoryCount = value;
      saveSettingsDebounced();
      return;
    }

    if (e.target.matches("#archive-lore-auto-create-lorebook")) {
      const isEnabling = e.target.checked;

      // Mutual exclusion: If enabling auto-create, disable manual mode

      settings.moduleSettings.autoCreateLorebook = e.target.checked;
      saveSettingsDebounced();
      updateLorebookStatusDisplay();

      return;
    }

    if (e.target.matches("#archive-lore-max-tokens")) {
      const value = readIntInput(e.target, DEFAULT_MAX_TOKENS);
      settings.moduleSettings.maxTokens =
        Number.isFinite(value) && value >= 0 ? value : DEFAULT_MAX_TOKENS;
      saveSettingsDebounced();
      return;
    }

    if (e.target.matches("#archive-lore-lorebook-name-template")) {
      settings.moduleSettings.lorebookNameTemplate = e.target.value.trim();
      saveSettingsDebounced();
      return;
    }

    if (e.target.matches("#archive-lore-token-warning-threshold")) {
      const value = parseInt(e.target.value);
      if (!isNaN(value) && value >= 1000 && value <= 100000) {
        settings.moduleSettings.tokenWarningThreshold = value;
        saveSettingsDebounced();
      }
      return;
    }

    if (e.target.matches("#archive-lore-unhidden-entries-count")) {
      const value = parseInt(e.target.value);
      if (!isNaN(value) && value >= 0 && value <= 50) {
        settings.moduleSettings.unhiddenEntriesCount = value;
        saveSettingsDebounced();
      }
      return;
    }

    if (e.target.matches("#archive-lore-custom-title-format")) {
      const value = e.target.value.trim();
      if (value) {
        setDefaultProfileTitleFormat(settings, value);
        saveSettingsDebounced();

        const summaryTitle = popupElement.querySelector("#archive-lore-summary-title");
        if (summaryTitle) {
          const profileSelect = popupElement.querySelector("#archive-lore-profile-select");
          const selectedIndex = clampInt(readIntInput(profileSelect, settings.defaultProfile), 0, settings.profiles.length - 1);
          summaryTitle.textContent =
            selectedIndex === settings.defaultProfile
              ? value
              : settings.profiles[selectedIndex]?.titleFormat || getDefaultProfileTitleFormat(settings);
        }
      }
    }
    } finally {
      // Selecting Custom only reveals the input; its value is committed on edit
      // or close, so keep that selection dirty until then.
      if (!(e.target.matches('#archive-lore-title-format-select') && e.target.value === 'custom')) {
        acknowledgeSettingsControl(popupElement, e.target);
      }
    }
  });

  popupElement.addEventListener("input", (e) => {
    if (!e.target.matches("#archive-lore-custom-title-format")) {
      return;
    }

    const value = e.target.value.trim();
    if (!value) {
      return;
    }

    const summaryTitle = popupElement.querySelector("#archive-lore-summary-title");
    if (summaryTitle) {
      const settings = initializeSettings();
      const profileSelect = popupElement.querySelector("#archive-lore-profile-select");
      const selectedIndex = clampInt(readIntInput(profileSelect, settings.defaultProfile), 0, settings.profiles.length - 1);
      if (selectedIndex === settings.defaultProfile) {
        summaryTitle.textContent = value;
      }
    }
  });
}

/** Persist all main popup settings currently present in the DOM. */
function persistMainPopupSettings(popupElement) {
  if (!popupElement) {
    return false;
  }

  const sourceElement = popupElement;
  popupElement = changedSettingsForm(sourceElement);
  const settings = initializeSettings();
  let hasChanges = false;

  const showMemoryPreviews =
    popupElement.querySelector("#archive-lore-show-memory-previews")?.checked ??
    settings.moduleSettings.showMemoryPreviews;
  const showConsolidationPreviews =
    popupElement.querySelector("#archive-lore-show-consolidation-previews")?.checked ??
    settings.moduleSettings.showConsolidationPreviews;

  const defaultSoloSidePromptSetKey = normalizeSidePromptSetKey(
    popupElement.querySelector("#archive-lore-default-solo-side-prompt-set")?.value ??
      settings.moduleSettings.defaultSoloSidePromptSetKey,
  );

  const autoCreateLorebook =
    popupElement.querySelector("#archive-lore-auto-create-lorebook")?.checked ??
    settings.moduleSettings.autoCreateLorebook;
  const copyMemoryBooksOnBranch =
    popupElement.querySelector("#archive-lore-copy-memory-books-on-branch")?.checked ??
    (settings.moduleSettings.copyMemoryBooksOnBranch !== false);
  const autoHideMode =
    popupElement.querySelector("#archive-lore-auto-hide-mode")?.value ??
    getAutoHideMode(settings.moduleSettings);
  const lorebookNameTemplate =
    popupElement.querySelector("#archive-lore-lorebook-name-template")?.value?.trim() ??
    (settings.moduleSettings.lorebookNameTemplate || "");
  const tokenWarningThreshold = readIntInput(
    popupElement.querySelector("#archive-lore-token-warning-threshold"),
    settings.moduleSettings.tokenWarningThreshold ?? 50000,
  );
  const defaultMemoryCount = clampInt(
    readIntInput(
      popupElement.querySelector("#archive-lore-default-memory-count"),
      settings.moduleSettings.defaultMemoryCount ?? 0,
    ),
    0,
    7,
  );
  const unhiddenEntriesCount = readIntInput(
    popupElement.querySelector("#archive-lore-unhidden-entries-count"),
    settings.moduleSettings.unhiddenEntriesCount ?? 0,
  );

  const maxTokens = readIntInput(
    popupElement.querySelector("#archive-lore-max-tokens"),
    settings.moduleSettings.maxTokens ?? DEFAULT_MAX_TOKENS,
  );
  const maxTokensNormalized =
    Number.isFinite(maxTokens) && maxTokens >= 0 ? maxTokens : DEFAULT_MAX_TOKENS;

  if (showMemoryPreviews !== settings.moduleSettings.showMemoryPreviews) {
    settings.moduleSettings.showMemoryPreviews = showMemoryPreviews;
    hasChanges = true;
  }

  if (
    showConsolidationPreviews !==
    settings.moduleSettings.showConsolidationPreviews
  ) {
    settings.moduleSettings.showConsolidationPreviews =
      showConsolidationPreviews;
    hasChanges = true;
  }

  if (
    defaultSoloSidePromptSetKey !==
    settings.moduleSettings.defaultSoloSidePromptSetKey
  ) {
    settings.moduleSettings.defaultSoloSidePromptSetKey =
      defaultSoloSidePromptSetKey;
    hasChanges = true;
  }

  if (autoCreateLorebook !== settings.moduleSettings.autoCreateLorebook) {
    settings.moduleSettings.autoCreateLorebook = autoCreateLorebook;
    hasChanges = true;
  }

  if (
    copyMemoryBooksOnBranch !==
    (settings.moduleSettings.copyMemoryBooksOnBranch !== false)
  ) {
    settings.moduleSettings.copyMemoryBooksOnBranch = copyMemoryBooksOnBranch;
    hasChanges = true;
  }

  if (
    autoHideMode !== getAutoHideMode(settings.moduleSettings) ||
    "autoHideAllMessages" in settings.moduleSettings ||
    "autoHideLastMemory" in settings.moduleSettings
  ) {
    settings.moduleSettings.autoHideMode = autoHideMode;
    delete settings.moduleSettings.autoHideAllMessages;
    delete settings.moduleSettings.autoHideLastMemory;
    hasChanges = true;
  }

  if (
    lorebookNameTemplate !== (settings.moduleSettings.lorebookNameTemplate || "")
  ) {
    settings.moduleSettings.lorebookNameTemplate = lorebookNameTemplate;
    hasChanges = true;
  }

  if (tokenWarningThreshold !== settings.moduleSettings.tokenWarningThreshold) {
    settings.moduleSettings.tokenWarningThreshold = tokenWarningThreshold;
    hasChanges = true;
  }

  if (defaultMemoryCount !== settings.moduleSettings.defaultMemoryCount) {
    settings.moduleSettings.defaultMemoryCount = defaultMemoryCount;
    hasChanges = true;
  }

  if (unhiddenEntriesCount !== settings.moduleSettings.unhiddenEntriesCount) {
    settings.moduleSettings.unhiddenEntriesCount = unhiddenEntriesCount;
    hasChanges = true;
  }

  if (
    maxTokensNormalized !==
    (settings.moduleSettings.maxTokens ?? DEFAULT_MAX_TOKENS)
  ) {
    settings.moduleSettings.maxTokens = maxTokensNormalized;
    hasChanges = true;
  }

  const titleFormatSelect = popupElement.querySelector("#archive-lore-title-format-select");
  const customTitleFormat = popupElement
    .querySelector("#archive-lore-custom-title-format")
    ?.value?.trim();
  let nextTitleFormat = getDefaultProfileTitleFormat(settings);
  if (titleFormatSelect?.value === "custom") {
    if (customTitleFormat) {
      nextTitleFormat = customTitleFormat;
    }
  } else if (titleFormatSelect?.value) {
    nextTitleFormat = titleFormatSelect.value;
  }

  if (
    nextTitleFormat !== settings.titleFormat ||
    nextTitleFormat !== settings.profiles?.[settings.defaultProfile]?.titleFormat
  ) {
    setDefaultProfileTitleFormat(settings, nextTitleFormat);
    hasChanges = true;
  }

  if (hasChanges) {
    saveSettingsDebounced();
  }

  captureSettingsForm(sourceElement);

  return hasChanges;
}

/**
 * Handle any settings form popup close.
 */
function handleSettingsFormPopupClose(popup) {
  try {
    persistMainPopupSettings(popup.dlg);
  } catch (error) {
    console.error("ArchiveLore: Failed to save settings:", error);
    toastr.warning(
      translate(
        "Failed to save settings. Please try again.",
        "ArchiveLore_FailedToSaveSettings",
      ),
      "ArchiveLore",
    );
  }
}

/**
 * Handle main settings popup close.
 */
function handleSettingsPopupClose(popup) {
  handleSettingsFormPopupClose(popup);
  if(currentPopupInstance===popup){collectionStatusPanel?.dispose();collectionStatusPanel=null;currentPopupInstance = null;}
}

/**
 * Refresh popup content while preserving popup properties
 */
async function refreshPopupContent() {
  if (!currentPopupInstance || !currentPopupInstance.dlg.hasAttribute("open")) {
    return;
  }

  try {
    const popup=currentPopupInstance;
    persistMainPopupSettings(popup.dlg);
    const settings = initializeSettings();
    const templateData = await buildSettingsTemplateData();
    if(currentPopupInstance!==popup || !popup.dlg.hasAttribute("open"))return;
    const newHtml = DOMPurify.sanitize(settingsTemplate(templateData));

    // Update the popup content directly
    collectionStatusPanel?.dispose();collectionStatusPanel=null;
    currentPopupInstance.content.innerHTML = newHtml;

    captureSettingsForm(currentPopupInstance.dlg);

    // After updating content, refresh the profile dropdown selection
    const profileSelect = currentPopupInstance.content.querySelector(
      "#archive-lore-profile-select",
    );
    if (profileSelect) {
      profileSelect.value = settings.defaultProfile;
      // Trigger change event to update profile summary
      profileSelect.dispatchEvent(new Event("change"));
    }

    const requiredClasses = [
      "archive-lore-popup",
      "wide_dialogue_popup",
      "large_dialogue_popup",
      "vertical_scrolling_dialogue_popup",
    ];
    currentPopupInstance.dlg.classList.add(...requiredClasses);
    currentPopupInstance.content.style.overflowY = "auto";

    // Repopulate profile buttons after content refresh
    populateInlineButtons();
    captureSettingsForm(currentPopupInstance.dlg);
    if(globalThis.archiveLoreFork)mountArchiveLoreLazyDetails(currentPopupInstance);
  } catch (error) {
    console.error("ArchiveLore: Error refreshing popup content:", error);
  }
}



/**
 * Register slash commands using proper SlashCommand classes
 */
function registerSlashCommands() {
  const createMemoryCmd = SlashCommand.fromProps({
    name: "archive-lore-creatememory",
    callback: handleCreateMemoryCommand,
    helpString: translate(
      "Create memory from marked scene",
      "ArchiveLore_Slash_CreateMemory_Help",
    ),
  });

  const sceneMemoryCmd = SlashCommand.fromProps({
    name: "archive-lore-scenememory",
    callback: handleSceneMemoryCommand,
    helpString: translate(
      "Set scene range and create memory (e.g., /archive-lore-scenememory 10-15)",
      "ArchiveLore_Slash_SceneMemory_Help",
    ),
    unnamedArgumentList: [
      SlashCommandArgument.fromProps({
        description: translate(
          "Message range (X-Y format)",
          "ArchiveLore_Slash_SceneMemory_ArgRangeDesc",
        ),
        typeList: [ARGUMENT_TYPE.STRING],
        isRequired: true,
      }),
    ],
  });

  const nextMemoryCmd = SlashCommand.fromProps({
    name: "archive-lore-nextmemory",
    callback: handleNextMemoryCommand,
    helpString: translate(
      "Create memory from end of last memory to current message",
      "ArchiveLore_Slash_NextMemory_Help",
    ),
  });

  const stmbCatchupCmd = SlashCommand.fromProps({
    name: "archive-lore-catchup",
    callback: handleStmbCatchupCommand,
    helpString: translate(
      "Create scene memories over a message range in chunks. Usage: /archive-lore-catchup interval=50 start=0 end=600",
      "ArchiveLore_Slash_Catchup_Help",
    ),
    namedArgumentList: [
      SlashCommandNamedArgument.fromProps({
        name: "interval",
        description: translate(
          "How many memories per chunk?",
          "ArchiveLore_Slash_Catchup_ArgIntervalDesc",
        ),
        typeList: [ARGUMENT_TYPE.NUMBER],
        isRequired: true,
      }),
      SlashCommandNamedArgument.fromProps({
        name: "start",
        description: translate(
          "start from which message id?",
          "ArchiveLore_Slash_Catchup_ArgStartDesc",
        ),
        typeList: [ARGUMENT_TYPE.NUMBER],
        isRequired: true,
      }),
      SlashCommandNamedArgument.fromProps({
        name: "end",
        description: translate(
          "End at which message id?",
          "ArchiveLore_Slash_Catchup_ArgEndDesc",
        ),
        typeList: [ARGUMENT_TYPE.NUMBER],
        isRequired: true,
      }),
    ],
  });

  const sidePromptCmd = SlashCommand.fromProps({
    name: "archive-lore-sideprompt",
    callback: handleSidePromptCommand,
    rawQuotes: true,
    helpString: translate(
      'Run side prompt. Usage: /archive-lore-sideprompt "Name" {{macro}}="value" [X-Y]',
      "ArchiveLore_Slash_SidePrompt_Help",
    ),
    unnamedArgumentList: [
      SlashCommandArgument.fromProps({
        description: translate(
          'Quoted template name, then any required {{macro}}="value" assignments, optionally followed by X-Y range',
          "ArchiveLore_Slash_SidePrompt_ArgDesc",
        ),
        typeList: [ARGUMENT_TYPE.STRING],
        isRequired: true,
        enumProvider: manualSidePromptTemplateEnumProvider,
      }),
    ],
  });

  const sidePromptSetCmd = SlashCommand.fromProps({
    name: "archive-lore-sideprompt-set",
    callback: handleSidePromptSetCommand,
    rawQuotes: true,
    helpString: translate(
      'Run side prompt set. Usage: /archive-lore-sideprompt-set "Name" [X-Y]',
      "ArchiveLore_Slash_SidePromptSet_Help",
    ),
    unnamedArgumentList: [
      SlashCommandArgument.fromProps({
        description: translate(
          'Quoted set name, optionally followed by X-Y range',
          "ArchiveLore_Slash_SidePromptSet_ArgDesc",
        ),
        typeList: [ARGUMENT_TYPE.STRING],
        isRequired: true,
        enumProvider: sidePromptSetEnumProvider,
      }),
    ],
  });

  const sidePromptMacroSetCmd = SlashCommand.fromProps({
    name: "archive-lore-sideprompt-macroset",
    callback: handleSidePromptMacroSetCommand,
    rawQuotes: true,
    helpString: translate(
      'Run side prompt set with runtime macros. Usage: /archive-lore-sideprompt-macroset "Name" {{macro}}="value" [X-Y]',
      "ArchiveLore_Slash_SidePromptMacroSet_Help",
    ),
    unnamedArgumentList: [
      SlashCommandArgument.fromProps({
        description: translate(
          'Quoted set name, then any required {{macro}}="value" assignments, optionally followed by X-Y range',
          "ArchiveLore_Slash_SidePromptMacroSet_ArgDesc",
        ),
        typeList: [ARGUMENT_TYPE.STRING],
        isRequired: true,
        enumProvider: (executor) => sidePromptSetEnumProvider(executor, { includeMacros: true }),
      }),
    ],
  });

  // Register enable/disable sideprompt commands
  const sidePromptOnCmd = SlashCommand.fromProps({
    name: "archive-lore-sideprompt-on",
    callback: handleSidePromptOnCommand,
    helpString: translate(
      'Enable a Side Prompt by name or all. Usage: /archive-lore-sideprompt-on "Name" | all',
      "ArchiveLore_Slash_SidePromptOn_Help",
    ),
    unnamedArgumentList: [
      SlashCommandArgument.fromProps({
        description: translate(
          'Template name (quote if contains spaces) or "all"',
          "ArchiveLore_Slash_SidePromptOn_ArgDesc",
        ),
        typeList: [ARGUMENT_TYPE.STRING],
        isRequired: true,
        enumProvider: () => [
          new SlashCommandEnumValue("all"),
          ...allSidePromptTemplateEnumProvider(),
        ],
      }),
    ],
  });

  const sidePromptOffCmd = SlashCommand.fromProps({
    name: "archive-lore-sideprompt-off",
    callback: handleSidePromptOffCommand,
    helpString: translate(
      'Disable a Side Prompt by name or all. Usage: /archive-lore-sideprompt-off "Name" | all',
      "ArchiveLore_Slash_SidePromptOff_Help",
    ),
    unnamedArgumentList: [
      SlashCommandArgument.fromProps({
        description: translate(
          'Template name (quote if contains spaces) or "all"',
          "ArchiveLore_Slash_SidePromptOff_ArgDesc",
        ),
        typeList: [ARGUMENT_TYPE.STRING],
        isRequired: true,
        enumProvider: () => [
          new SlashCommandEnumValue("all"),
          ...allSidePromptTemplateEnumProvider(),
        ],
      }),
    ],
  });

  const highestMemCmd = SlashCommand.fromProps({
    name: "archive-lore-highest",
    callback: handleHighestMemoryProcessedCommand,
    helpString: translate(
      "Return the highest message index for processed memories in this chat. Usage: /archive-lore-highest",
      "ArchiveLore_Slash_Highest_Help",
    ),
    returns: "Highest memory processed message index as a string.",
  });

  const setHighestMemCmd = SlashCommand.fromProps({
    name: "archive-lore-set-highest",
    callback: handleSetHighestMemoryProcessedCommand,
    helpString: translate(
      "Manually set the highest processed message index for this chat. Usage: /archive-lore-set-highest <N|none>",
      "ArchiveLore_Slash_SetHighest_Help",
    ),
    unnamedArgumentList: [
      SlashCommandArgument.fromProps({
        description: translate(
          'Message index (0-based) or "none" to reset',
          "ArchiveLore_Slash_SetHighest_ArgDesc",
        ),
        typeList: [ARGUMENT_TYPE.STRING],
        isRequired: true,
      }),
    ],
  });

  const stmbStopCmd = SlashCommand.fromProps({
    name: "archive-lore-stop",
    callback: handleStmbStopCommand,
    helpString: translate(
      "Stop all in-flight STMB generation everywhere. Usage: /archive-lore-stop",
      "ArchiveLore_Slash_Stop_Help",
    ),
  });

  SlashCommandParser.addCommandObject(createMemoryCmd);
  SlashCommandParser.addCommandObject(sceneMemoryCmd);
  SlashCommandParser.addCommandObject(nextMemoryCmd);
  SlashCommandParser.addCommandObject(stmbCatchupCmd);
  SlashCommandParser.addCommandObject(sidePromptCmd);
  SlashCommandParser.addCommandObject(sidePromptSetCmd);
  SlashCommandParser.addCommandObject(sidePromptMacroSetCmd);
  SlashCommandParser.addCommandObject(sidePromptOnCmd);
  SlashCommandParser.addCommandObject(sidePromptOffCmd);
  SlashCommandParser.addCommandObject(highestMemCmd);
  SlashCommandParser.addCommandObject(setHighestMemCmd);
  SlashCommandParser.addCommandObject(stmbStopCmd);
}

/**
 * Create main menu UI
 */
function createUI() {
  const menuItem = $(
    `
        <div id="archive-lore-menu-item-container" class="extension_container interactable" tabindex="0">
            <div id="archive-lore-menu-item" class="list-group-item flex-container flexGap5 interactable" tabindex="0">
                <div class="fa-fw fa-solid fa-book extensionsMenuExtensionButton"></div>
                <span data-i18n="ArchiveLore_MenuItem">Memory Books</span>
            </div>
        </div>
        `,
  );

  if(globalThis.archiveLoreFork) menuItem.find("[data-i18n=ArchiveLore_MenuItem]").removeAttr("data-i18n").text("Archive Lore");
  const extensionsMenu = $("#extensionsMenu");
  if (extensionsMenu.length > 0) {
    extensionsMenu.append(menuItem);
    applyLocale(menuItem[0]);
  } else {
    console.warn(
      "ArchiveLore: Extensions menu not found - retrying initialization",
    );
  }
}

function getMemoryRollbackChatId() {
  return String(getCurrentChatId() || getCurrentStmbChatRef()?.chatId || getCurrentStmbChatRef()?.fileName || "").trim();
}

async function loadArchiveCollectionBooks(search, settings, markers, assertCurrent) {
  const manager=await import('./sidePromptsManager.js');
  const names=new Set([...getCurrentChatLorebookNames(settings),...(search.baseBooks?.() || search.books())]);
  for(const name of Object.values(markers.sidePromptLorebookOverrides || {}))if(name && name!=='__memory__')names.add(name);
  // Only current bindings may offer unidentified old records. Global template
  // destinations are discovery candidates, not bindings to this chat.
  const connectedNames=new Set(names),identity={chatId:getMemoryRollbackChatId(),chatKey:getStmbChatKey()};
  for(const tpl of await manager.listTemplates()) {
    const name=tpl.settings?.lorebook?.targetLorebookName;if(name && world_names.includes(name))names.add(name);
  }
  const books=[],missing=[];
  for(const name of names) {
    assertCurrent();
    try {
      const data=await search.loadBook(name);assertCurrent();
      const book={name,data,allowUnverified:connectedNames.has(name)};
      const inventory=collectionResetInventory([book],identity);
      const pending=data[COLLECTION_UNDO_PENDING];
      if(book.allowUnverified || inventory.items.length || (pending?.chatKey===identity.chatKey && pending?.chatId===identity.chatId))books.push(book);
      for(const item of inventory.items){const entry=data.entries[item.key];if(entry.ARCHIVE_LORE_canonicalLorebook)names.add(entry.ARCHIVE_LORE_canonicalLorebook);}
    }
    catch(error) {if(error.status!==404)throw error;if(connectedNames.has(name))missing.push(name);}
  }
  assertCurrent();return {books,names,missing};
}

async function finishArchiveCollectionReset(receipt,search,context,markers,assertCurrent) {
  const options=receipt.options;
  const check=()=>{
    assertCurrent();
    if(!matchesUndoSource(receipt.source,chat) || receipt.source.end!==chat.length-1)throw Error('대화가 변경돼서 수집 초기화를 멈췄어. 원래 대화에서 다시 확인해 줘.');
    const current=markers.highestMemoryProcessed??null,expected=options.start===0?null:options.start-1;
    if(getSceneMarkers()!==markers || (options.resetProgress && current!==receipt.previousCheckpoint && current!==expected))throw Error('수집 위치가 변경돼서 초기화를 멈췄어.');
  };
  check();
  // All selected books must have committed before resuming the chat-side work.
  for(const name of receipt.books) {
    const data=await search.loadBook(name);check();
    if(data[COLLECTION_UNDO_PENDING]?.id!==receipt.id)throw Error(`초기화 저장 상태를 확인할 수 없어: ${name}. 추가 삭제 없이 중단했어.`);
  }
  if(options.unhide) {
    await executeSlashCommands(`/unhide ${options.start}-${receipt.source.end}`);check();
    if(chat.slice(options.start,receipt.source.end+1).some(message=>message.is_system))throw Error('메시지 숨김 해제를 완료하지 못했어. 수집 복구·초기화를 다시 눌러 줘.');
    await context.saveChat();check();
  }
  if(options.resetProgress) {
    const previous=markers.highestMemoryProcessed,previousManual=markers.highestMemoryProcessedManuallySet;
    invalidatePendingProgress();
    if(options.start===0)delete markers.highestMemoryProcessed;else markers.highestMemoryProcessed=options.start-1;
    delete markers.highestMemoryProcessedManuallySet;
    const oldState=context.chatMetadata?.[STATE_KEY];
    if(oldState) context.chatMetadata[STATE_KEY]=pruneState(readState(context.chatMetadata),chat,{start:options.start,end:receipt.source.end});
    try {await context.saveMetadata();}
    catch(error) {
      if(previous===undefined)delete markers.highestMemoryProcessed;else markers.highestMemoryProcessed=previous;
      if(previousManual===undefined)delete markers.highestMemoryProcessedManuallySet;else markers.highestMemoryProcessedManuallySet=previousManual;
      if(oldState)context.chatMetadata[STATE_KEY]=oldState;
      throw error;
    }
    if(globalThis.archiveLoreStateIndex?.bookScoped)await globalThis.archiveLoreStateIndex.prune({start:options.start,end:receipt.source.end});
    check();
  }
  if(options.clearPending){await discardPendingCollectionProgress(receipt.chatKey);check();}
  await withLorebookWriteLanes(receipt.books,async()=>{
    const cleanup=[];
    for(const name of receipt.books) {
      const originalData=await search.loadBook(name);check();
      if(originalData[COLLECTION_UNDO_PENDING]?.id!==receipt.id)throw Error(`초기화 기록이 변경됐어: ${name}`);
      const data=structuredClone(originalData);delete data[COLLECTION_UNDO_PENDING];cleanup.push({name,data,originalData});
    }
    await saveCollectionUndo(cleanup,{load:search.loadBook,save:search.saveBook,assertCurrent:check});
  });
  check();dismissCollectionResult(receipt.chatKey);
  search.controller.clearRecall();search.clearPrompts();search.controller.invalidateEmbeddingCounts?.();
  for(const name of receipt.books)try{await reloadEditor(name);}catch(error){console.warn('Archive Lore: reset editor refresh failed',error);}
  toastr.success('선택한 항목의 복구·초기화를 완료했어. 다시 수집하려면 저장할 로어북과 수집 범위를 확인해 줘.','Archive Lore');
}

async function recoverArchiveCollectionProgress({reason='',suggestedStart=0,alreadyLocked=false}={}) {
  const search=globalThis.archiveLoreSearch;
  if(!search)throw Error('아카이브 로어가 준비된 뒤 다시 눌러 줘.');
  if(!alreadyLocked && isMemoryProcessing())throw Error('진행 중인 수집·되돌리기가 끝난 뒤 복구해 줘.');
  const context=getContext(),chatKey=getStmbChatKey(),chatId=getMemoryRollbackChatId(),messages=chat;
  if(!chatId || !chat.length)throw Error('대화가 있는 채팅방에서 열어 줘.');
  if(typeof context.saveChat!=='function' || typeof context.saveMetadata!=='function')throw Error('대화 저장 기능을 확인할 수 없어. 실리태번을 새로고침해 줘.');
  const assertCurrent=()=>{
    if(getStmbChatKey()!==chatKey || getMemoryRollbackChatId()!==chatId || chat!==messages)throw Error('채팅이 바뀌어서 복구를 멈췄어. 원래 채팅에서 다시 열어 줘.');
    if(getStmbInFlightCount() || hasActiveStmbJobs(chatKey) || search.controller.state().busy || (streamingProcessor && !streamingProcessor.isFinished))throw Error('진행 중인 생성·수집·사이드 작업이 끝난 뒤 복구해 줘.');
  };
  assertCurrent();
  if(!alreadyLocked)globalThis.archiveLoreUndoing=true;
  try {
    const markers=getSceneMarkers(),settings=initializeSettings();
    const {books,missing}=await loadArchiveCollectionBooks(search,settings,markers,assertCurrent);
    const pending=books.map(book=>book.data[COLLECTION_UNDO_PENDING]).filter(p=>p?.chatKey===chatKey);
    if(pending.length) {
      if(pending.some(p=>p.id!==pending[0].id))throw Error('중단된 복구 기록이 여러 개라서 확인이 필요해. 추가 삭제 없이 중단했어.');
      if(pending[0].kind!=='reset')throw Error('중단된 되돌리기가 있어. 직전 수집 되돌리기를 다시 눌러 먼저 완료해 줘.');
      return await finishArchiveCollectionReset(pending[0],search,context,markers,assertCurrent);
    }
    const previous=markers.highestMemoryProcessed,previousManual=markers.highestMemoryProcessedManuallySet;
    const source=collectionRecoverySource(chat,0,chat.length-1);
    const unchanged=()=>{
      assertCurrent();
      if(!matchesUndoSource(source,chat) || source.end!==chat.length-1)throw Error('확인 중 대화가 변경됐어. 복구 화면을 다시 열어 줘.');
      if(getSceneMarkers()!==markers || markers.highestMemoryProcessed!==previous || markers.highestMemoryProcessedManuallySet!==previousManual)throw Error('확인 중 수집 위치가 변경됐어. 복구 화면을 다시 열어 줘.');
    };
    const inventory=collectionResetInventory(books,{chatId,chatKey});
    const form=createCollectionResetForm({inventory,previous,suggestedStart,length:chat.length,reason,missing});
    const popup=new Popup(form.node,POPUP_TYPE.CONFIRM,'',{okButton:'선택한 항목 실행',cancelButton:'취소',wide:true,allowVerticalScrolling:true});markStmbPopup(popup);
    if(await popup.show()!==POPUP_RESULT.AFFIRMATIVE)return;
    unchanged();
    const options=form.read(),start=Number(options.start);
    if((options.resetProgress || options.unhide) && (!options.start || !Number.isInteger(start) || start<0 || start>=chat.length))throw Error('현재 채팅에 있는 메시지 번호를 정수로 입력해 줘.');
    options.start=Number.isInteger(start)&&start>=0&&start<chat.length?start:0;
    const plan=planCollectionReset(books,{chatId,chatKey},options.selectedIds,{allowUnverified:options.allowUnverified});delete options.selectedIds;delete options.allowUnverified;
    if(!plan.rows.length && !options.resetProgress && !options.clearPending && !options.unhide)throw Error('복구하거나 초기화할 항목을 하나 이상 선택해 줘.');
    if(plan.rows.length) {
      const preview=document.createElement('div'),heading=document.createElement('h3'),notice=document.createElement('p'),list=document.createElement('ul');
      heading.textContent=`선택한 기억 ${plan.rows.length}개 삭제 확인`;
      notice.textContent=[`아래 항목만 삭제합니다. 로어북 파일과 연결·사이드 프롬프트 설정·대화 원문은 보존합니다.`,
        ...(plan.rows.some(row=>row.unverified)?['소속 미확인 옛 기록이 포함되어 있습니다. 공유 기록을 삭제하면 다른 채팅에서도 사용할 수 없습니다.']:[]),
        options.resetProgress?`수집 위치: #${options.start}부터 다시 수집`:'수집 완료 위치 유지',
        options.clearPending?'대기된 수집 위치 초기화':'대기 기록 유지',
        options.unhide?`#${options.start}–#${source.end} 숨김 해제`:'대화 숨김 상태 유지'].join(' · ');
      for(const row of plan.rows){const li=document.createElement('li');li.textContent=`${row.unverified?'[소속 미확인] ':''}${row.kind==='side'?'사이드':'기억'} · ${row.title} (${row.book})`;list.append(li);}
      preview.append(heading,notice,list);
      const confirmation=new Popup(preview,POPUP_TYPE.CONFIRM,'',{okButton:'선택한 항목 삭제·실행',cancelButton:'취소',wide:true,allowVerticalScrolling:true});markStmbPopup(confirmation);
      if(await confirmation.show()!==POPUP_RESULT.AFFIRMATIVE)return;
      unchanged();
    }
    const receipt={kind:'reset',id:globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`,chatKey,chatId,source,
      previousCheckpoint:previous??null,options,books:plan.states.map(s=>s.name)};
    for(const state of plan.states) {
      if(state.data[COLLECTION_UNDO_PENDING])throw Error('이 책에 중단된 되돌리기가 있어. 해당 채팅에서 먼저 완료해 줘.');
      state.data[COLLECTION_UNDO_PENDING]=receipt;
    }
    if(plan.states.length)await withLorebookWriteLanes(receipt.books,()=>saveCollectionUndo(plan.states,{load:search.loadBook,save:search.saveBook,assertCurrent:unchanged}));
    await finishArchiveCollectionReset(receipt,search,context,markers,assertCurrent);
  } finally {
    if(!alreadyLocked){globalThis.archiveLoreUndoing=false;await refreshPopupContent();}
  }
}

async function undoLastArchiveCollection() {
  const search=globalThis.archiveLoreSearch;
  if(!search)throw Error('아카이브 로어가 준비된 뒤 다시 눌러 줘.');
  if(isMemoryProcessing() || getStmbInFlightCount() || search.controller.state().busy || (streamingProcessor && !streamingProcessor.isFinished))
    throw Error('진행 중인 생성·수집·사이드 작업이 끝난 뒤 되돌려 줘.');
  const context=getContext(),chatKey=getStmbChatKey(),chatId=getMemoryRollbackChatId();
  if(!chatId || !chat.length)throw Error('대화가 있는 채팅방에서 열어 줘.');
  if(typeof context.saveChat!=='function')throw Error('대화 저장 기능을 확인할 수 없어. 실리태번을 새로고침해 줘.');
  const assertCurrent=()=>{if(getStmbChatKey()!==chatKey || getMemoryRollbackChatId()!==chatId)throw Error('채팅이 바뀌어서 되돌리기를 멈췄어. 원래 채팅에서 다시 열어 줘.');};
  globalThis.archiveLoreUndoing=true;
  try {
    await search.controller.restore?.(true,false);assertCurrent();
    if(search.controller.state().busy)throw Error('서버 작업이 아직 진행 중이야. 완료하거나 중지한 뒤 되돌려 줘.');
    const settings=initializeSettings(),markers=getSceneMarkers();
    const {books,names,missing}=await loadArchiveCollectionBooks(search,settings,markers,assertCurrent);
    const pending=books.map(b=>b.data[COLLECTION_UNDO_PENDING]).find(p=>p?.chatKey===chatKey);
    let receipt,states;
    if(pending) {
      receipt=pending;
      if(books.some(b=>b.data[COLLECTION_UNDO_PENDING]?.chatKey===chatKey && b.data[COLLECTION_UNDO_PENDING].id!==receipt.id))throw Error('중단된 되돌리기 정보가 여러 개라서 먼저 확인이 필요해.');
      if(receipt.kind==='reset')return await finishArchiveCollectionReset(receipt,search,context,markers,assertCurrent);
      for(const name of receipt.books)if(!names.has(name)){books.push({name,data:await search.loadBook(name)});names.add(name);}
      if(books.some(b=>b.data[COLLECTION_UNDO_PENDING]?.chatKey===chatKey && b.data[COLLECTION_UNDO_PENDING].id!==receipt.id))throw Error('중단된 되돌리기 정보가 여러 개라서 먼저 확인이 필요해.');
    } else {
      if(missing.length)return await recoverArchiveCollectionProgress({reason:'삭제된 로어북 때문에 저장 항목을 되돌릴 수 없어. 수집 위치와 숨김 상태를 복구할 수 있어.',alreadyLocked:true});
      let plan;
      try {plan=planCollectionUndo(books,{chatId,messages:chat,checkpoint:markers.highestMemoryProcessed});}
      catch(error) {
        if(error.code!=='ARCHIVE_COLLECTION_MISSING')throw error;
        return await recoverArchiveCollectionProgress({reason:error.message,suggestedStart:error.suggestedStart,alreadyLocked:true});
      }
      const node=document.createElement('div');
      const title=document.createElement('h3');title.textContent='직전 수집 되돌리기';
      const note=document.createElement('p');note.textContent=`#${plan.range.start}–#${plan.range.end} 수집을 되돌립니다. 아래 항목은 로어북에서도 삭제·복원되고, 이 범위의 대화 숨김을 해제합니다. 대화 원문은 삭제하지 않습니다. 나눠 수집은 마지막 범위만 대상입니다.`;
      const list=document.createElement('ul');for(const row of plan.rows){const li=document.createElement('li');li.textContent=`${row.action} · ${row.title || '제목 없음'} (${row.book})`;list.append(li);}
      node.append(title,note,list);
      const popup=new Popup(node,POPUP_TYPE.CONFIRM,'',{okButton:'되돌리기',cancelButton:'취소',wide:true,allowVerticalScrolling:true});markStmbPopup(popup);
      if(await popup.show()!==POPUP_RESULT.AFFIRMATIVE)return;
      assertCurrent();
      if(getStmbInFlightCount() || hasActiveStmbJobs(chatKey) || search.controller.state().busy || (streamingProcessor && !streamingProcessor.isFinished))throw Error('새 작업이 시작돼서 되돌리기를 멈췄어. 완료 후 다시 눌러 줘.');
      if(!matchesUndoSource(plan.source,chat))throw Error('확인 중 대화가 수정됐어. 다시 열어서 확인해 줘.');
      receipt={id:globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`,chatKey,chatId,source:plan.source,
        checkpoint:plan.checkpoint,previousCheckpoint:markers.highestMemoryProcessed??null,books:plan.states.map(s=>s.name)};
      states=plan.states;
      for(const s of states) {
        if(s.data[COLLECTION_UNDO_PENDING])throw Error('이 책에 다른 채팅의 중단된 되돌리기가 있어. 해당 채팅에서 먼저 완료해 줘.');
        s.data[COLLECTION_UNDO_PENDING]=receipt;
      }
      await withLorebookWriteLanes(states.map(s=>s.name),()=>saveCollectionUndo(states,{load:search.loadBook,save:search.saveBook,assertCurrent}));
    }
    assertCurrent();
    if(!matchesUndoSource(receipt.source,chat))throw Error('대화가 수정돼서 숨김·수집 위치 복원을 멈췄어. 로어북 되돌리기 결과는 저장되어 있어.');
    const current=markers.highestMemoryProcessed??null;
    if(current!==receipt.previousCheckpoint && current!==receipt.checkpoint && !(current===null&&receipt.checkpoint<0))throw Error('수집 위치가 변경돼서 자동 복원을 멈췄어.');
    invalidatePendingProgress();
    if(receipt.checkpoint<0)delete markers.highestMemoryProcessed;else markers.highestMemoryProcessed=receipt.checkpoint;
    delete markers.highestMemoryProcessedManuallySet;
    const oldState=context.chatMetadata?.[STATE_KEY];
    if(oldState) context.chatMetadata[STATE_KEY]=pruneState(readState(context.chatMetadata),chat,receipt.source);
    try {await context.saveMetadata();}
    catch(error){if(oldState)context.chatMetadata[STATE_KEY]=oldState;throw error;}
    if(globalThis.archiveLoreStateIndex?.bookScoped)await globalThis.archiveLoreStateIndex.prune(receipt.source);
    assertCurrent();
    await executeSlashCommands(`/unhide ${receipt.source.start}-${receipt.source.end}`);assertCurrent();
    if(chat.slice(receipt.source.start,receipt.source.end+1).some(message=>message.is_system))throw Error('메시지 숨김 해제를 완료하지 못했어. 직전 수집 되돌리기를 다시 눌러 이어서 완료해 줘.');
    await context.saveChat();assertCurrent();
    await discardPendingCollectionProgress(chatKey,{start:receipt.source.start,end:receipt.source.end});assertCurrent();
    // Tiny in-book receipt survives a failed chat save/unhide. A second click resumes
    // that operation instead of deleting the previous collection as well.
    await withLorebookWriteLanes(receipt.books,async()=>{
      const cleanup=[];
      for(const name of receipt.books){assertCurrent();const originalData=await search.loadBook(name);
        if(originalData[COLLECTION_UNDO_PENDING]?.id!==receipt.id)continue;
        const data=structuredClone(originalData);delete data[COLLECTION_UNDO_PENDING];cleanup.push({name,data,originalData});}
      await saveCollectionUndo(cleanup,{load:search.loadBook,save:search.saveBook,assertCurrent});
    });
    assertCurrent();
    search.controller.clearRecall();search.clearPrompts();search.controller.invalidateEmbeddingCounts?.();

    for(const name of receipt.books)try{await reloadEditor(name);}catch(e){console.warn('Archive Lore: undo editor refresh failed',e);}
    toastr.success('직전 수집을 되돌렸어. 로어북과 수집 위치에 반영했어.','Archive Lore');
    if(globalThis.archiveLoreFork)dismissCollectionResult(chatKey);
  } finally {globalThis.archiveLoreUndoing=false;await refreshPopupContent();}
}

function setupEventListeners() {
  $(document).on("click", SELECTORS.menuItem, showSettingsPopup);
  $(document).on("click", ".archive-lore-regenerate-entry", function (event) {
    event.preventDefault();
    event.stopPropagation();
    void handleLorebookEntryRegeneration(this);
  });

  getBranchLorebookController().initialize();
  eventSource.on(event_types.CHAT_CHANGED, handleChatChanged);
  eventSource.on(MEMORY_TIER_CACHE_REFRESH_EVENT, refreshMemoryTierMacroCache);
  eventSource.on(event_types.WORLDINFO_UPDATED, (name, data) => {
    updateMemoryTierMacroCache(name, data);
    scheduleLorebookRegenerationActionsRefresh();
    populateInlineButtons();
  });

  eventSource.on(event_types.MESSAGE_DELETED, (deletedId) => {
    if (globalThis.archiveLoreFork && isGroupChatContext(getContext())) return;
    const settings = initializeSettings();
    const chatKey = getStmbChatKey();
    const deletion = messageDeletionTracker.detect(chatKey, chat) || {
      start: Number(deletedId),
      end: Number(deletedId),
      count: 1,
      previousLength: chat.length + 1,
      currentLength: chat.length,
      isTail: Number(deletedId) === chat.length,
    };
    handleMessageDeletion(deletion, settings);

  });

  eventSource.on(event_types.MESSAGE_RECEIVED, handleMessageReceived);
  for (const event of [event_types.MESSAGE_SENT, event_types.MESSAGE_RECEIVED, event_types.MESSAGE_EDITED, event_types.MESSAGE_SWIPED]) {
    eventSource.on(event, () => {
      if (globalThis.archiveLoreFork && isGroupChatContext(getContext())) return;
      messageDeletionTracker.snapshot(getStmbChatKey(), chat);
    });
  }

  // Track dry-run state for generation events
  eventSource.on(event_types.GENERATION_STARTED, (type, options, dryRun) => {
    if (globalThis.archiveLoreFork && isGroupChatContext(getContext())) return;
    isDryRun = dryRun;
    // Clear any prior persistent failure toast and error when a new generation starts
    try {
      if (lastFailureToast) {
        toastr.clear(lastFailureToast);
      }
    } catch (e) {
      /* noop */
    }
    lastFailureToast = null;
    lastFailedAIError = null;
    lastFailedAIContext = null;
    const context = getCurrentMemoryBooksContext();

  });

  // Model settings change handlers
  const modelSelectors = Object.values(SELECTORS)
    .filter(
      (selector) => selector.includes("model_") || selector.includes("temp_"),
    )
    .join(", ");

  eventSource.on(event_types.GENERATE_AFTER_DATA, (generate_data) => {
    if (globalThis.archiveLoreFork && isGroupChatContext(getContext())) return;
    if (isDryRun) {
      return; // Skip all processing during dry-run
    }
    if (isProcessingMemory && currentProfile) {
      const conn =
        currentProfile.effectiveConnection || currentProfile.connection || {};
      const apiToSource = {
        openai: "openai",
        claude: "claude",
        openrouter: "openrouter",
        ai21: "ai21",
        makersuite: "makersuite",
        google: "makersuite",
        vertexai: "vertexai",
        mistralai: "mistralai",
        custom: "custom",
        cohere: "cohere",
        perplexity: "perplexity",
        groq: "groq",
        chutes: "chutes",
        nanogpt: "nanogpt",
        deepseek: "deepseek",
        electronhub: "electronhub",
        aimlapi: "aimlapi",
        xai: "xai",
        pollinations: "pollinations",
        moonshot: "moonshot",
        fireworks: "fireworks",
        cometapi: "cometapi",
        azure_openai: "azure_openai",
        zai: "zai",
        siliconflow: "siliconflow",
      };
      const src = apiToSource[conn.api] || "openai";

      // Force source/model/temp
      generate_data.chat_completion_source = src;

      // Disable thinking mode for memory generation
      generate_data.include_reasoning = false;

      if (conn.model) {
        generate_data.model = conn.model;
      }
      if (typeof conn.temperature === "number") {
        generate_data.temperature = conn.temperature;
      }
    }
  });

  window.addEventListener("beforeunload", cleanupLorebookRegenerationObserver);

}

/**
 * Show a popup with details for a failed AI response, including raw response and provider body if available.
 */
async function applyManualFixedJson(correctedRaw) {
  const reminderChatKey = getStmbChatKey();
  let collectionReceipt=null;
  if (isProcessingMemory) {
    toastr.warning(
      translate(
        "Memory generation is already in progress.",
        "ArchiveLore_ManualFix_InProgress",
      ),
      "ArchiveLore",
    );
    return;
  }

  const stmbTask = createStmbInFlightTask("MemoryManualRepair");
  const runEpoch = stmbTask.epoch;
  try {
    // Set processing flag IMMEDIATELY after validation to prevent race conditions.
    // NOTE: placing the assignment *inside* the try ensures the matching `finally` clears the flag
    // even if an error/exception occurs before the try body completes. The trade-off is a very
    // small window between the initial guard and this assignment where a race could occur.
    isProcessingMemory = true;
    const context = lastFailedAIContext;
    if (
      !context?.compiledScene ||
      !context?.profileSettings ||
      !context?.lorebookValidation?.valid
    ) {
      toastr.error(
        translate(
          "Missing failure context; cannot apply corrected JSON.",
          "ArchiveLore_ManualFix_NoContext",
        ),
        "ArchiveLore",
      );
      return;
    }
    throwIfStmbStopped(runEpoch);
    if (
      !context?.sceneData ||
      context.sceneData.sceneEnd === undefined ||
      context.sceneData.sceneStart === undefined
    ) {
      toastr.error(
        translate(
          "Missing scene range; cannot apply corrected JSON.",
          "ArchiveLore_ManualFix_NoSceneRange",
        ),
        "ArchiveLore",
      );
      return;
    }

    const trimmedRaw = String(correctedRaw || "").trim();
    if (!trimmedRaw) {
      toastr.error(
        translate(
          "Corrected JSON is empty.",
          "ArchiveLore_ManualFix_EmptyJson",
        ),
        "ArchiveLore",
      );
      return;
    }

    let jsonResult;
    try {
      jsonResult = parseAIJsonResponse(trimmedRaw);
    } catch (error) {
      const msg = error?.message || "Failed to parse corrected JSON.";
      const code = error?.code ? ` [${error.code}]` : "";
      toastr.error(
        __st_t_tag`Corrected JSON is still invalid${code}: ${msg}`,
        "ArchiveLore",
      );
      return;
    }

    if (!jsonResult.content && !jsonResult.summary && !jsonResult.memory_content) {
      toastr.error(
        translate(
          "Corrected JSON is missing content.",
          "ArchiveLore_ManualFix_MissingContent",
        ),
        "ArchiveLore",
      );
      return;
    }
    if (!jsonResult.title) {
      toastr.error(
        translate(
          "Corrected JSON is missing title.",
          "ArchiveLore_ManualFix_MissingTitle",
        ),
        "ArchiveLore",
      );
      return;
    }
    if (!Array.isArray(jsonResult.keywords)) {
      toastr.error(
        translate(
          "Corrected JSON is missing keywords array.",
          "ArchiveLore_ManualFix_MissingKeywords",
        ),
        "ArchiveLore",
      );
      return;
    }

    const compiledScene = context.compiledScene;
    const profile = context.profileSettings;
    const cleanContent = (
      jsonResult.content ||
      jsonResult.summary ||
      jsonResult.memory_content ||
      ""
    ).trim();
    const cleanTitle = (jsonResult.title || "Memory").trim();
    const cleanKeywords = Array.isArray(jsonResult.keywords)
      ? jsonResult.keywords.filter((k) => k && typeof k === "string" && k.trim() !== "")
      : [];
    const resolvedSceneStats = context.sceneStats || null;
    const sceneRange =
      context.sceneRange ||
      `${compiledScene.metadata.sceneStart}-${compiledScene.metadata.sceneEnd}`;
    const memoryResult = {
      content: cleanContent,
      extractedTitle: cleanTitle,
      metadata: {
        sceneRange,
        messageCount: compiledScene.metadata?.messageCount,
        characterName: compiledScene.metadata?.characterName,
        groupName: compiledScene.metadata?.groupName,
        userName: compiledScene.metadata?.userName,
        chatId: compiledScene.metadata?.chatId,
        characterFilterNames: Array.isArray(compiledScene.metadata?.characterFilterNames)
          ? [...compiledScene.metadata.characterFilterNames]
          : undefined,
        presentCharacterNames: Array.isArray(compiledScene.metadata?.presentCharacterNames)
          ? [...compiledScene.metadata.presentCharacterNames]
          : undefined,
        narratorParticipantIds: Array.isArray(compiledScene.metadata?.narratorParticipantIds)
          ? [...compiledScene.metadata.narratorParticipantIds]
          : undefined,
        createdAt: new Date().toISOString(),
        profileUsed: profile.name,
        presetUsed: profile.preset || "custom",
        tokenUsage: resolvedSceneStats
          ? { estimatedTokens: resolvedSceneStats.estimatedTokens }
          : undefined,
        generationMethod: "manual-json-repair",
        version: "2.0",
      },
      suggestedKeys: cleanKeywords,
      titleFormat: profile.titleFormat || DEFAULT_TITLE_FORMAT,
      lorebookSettings: {
        constVectMode: profile.constVectMode,
        position: profile.position,
        orderMode: profile.orderMode,
        orderValue: profile.orderValue,
        preventRecursion: profile.preventRecursion,
        delayUntilRecursion: profile.delayUntilRecursion,
        outletName:
          Number(profile.position) === 7 ? profile.outletName || "" : undefined,
      },
      lorebook: {
        content: cleanContent,
        comment: `Auto-generated memory from messages ${sceneRange}. Profile: ${profile.name}.`,
        key: cleanKeywords || [],
        keysecondary: [],
        selective: true,
        constant: false,
        order: 100,
        position: "after_char",
        disable: false,
        addMemo: true,
        excludeRecursion: false,
        delayUntilRecursion: true,
        probability: 100,
        useProbability: false,
      },
    };

    throwIfStmbStopped(runEpoch);
    const settings = context.settings || initializeSettings();
    const saveContext = {
      ...(context.memoryBooksContext || getCurrentMemoryBooksContext()),
      manualGroupLorebookBindings: context.manualGroupLorebookBindings || null,
    };

    const book=context.lorebookValidation.name;
    const origin={...context,sceneContext:saveContext};
    const work=await prepareCollectionWork({book,origin,settings,scene:compiledScene,source:context.followupSource});
    const addResult=await withStmbWriteLane({type:'lorebook',name:book},async()=>{
      const data=await loadWorldInfo(book);
      throwIfStmbStopped(runEpoch);
      if(!data?.entries || context.chatKey!==getStmbChatKeySafe() ||
          !matchesSelection({start:context.sceneData.sceneStart,end:context.sceneData.sceneEnd,messages:context.followupSource},chat))
        throw Error('채팅 또는 원본 메시지가 변경되어 저장을 중단했어요.');
      return addMemoryToLorebook(memoryResult,{...context.lorebookValidation,data},{stageCollection:work?.stage});
    });
    throwIfStmbStopped(runEpoch);

    if (!addResult.success) {
      throw new Error(addResult.error || "Failed to add memory to lorebook");
    }

    try {
      const connDbg = profile.effectiveConnection || profile.connection || {};
      if(globalThis.archiveLoreFork)collectionReceipt=recordCollectionResult(context.chatKey || reminderChatKey,{
        range:{sceneStart:context.sceneData.sceneStart,sceneEnd:context.sceneData.sceneEnd},memoryCount:1+(addResult.copiedCount||0),
        hide:addResult.autoHideResult,side:{updated:0,failed:0},complete:false,
      });
      console.debug("ArchiveLore: Passing profile to runAfterMemory", {
        api: connDbg.api,
        model: connDbg.model,
        temperature: connDbg.temperature,
      });
      const current=()=>getStmbChatKeySafe()===context.chatKey;
      await runCollectionFollowups(collectionReceipt?.id,
        async()=>{if(current())await updateStateAfterCollection(addResult,book,context.sceneData,compiledScene,false,
          work?.rows.filter(row=>row.tasks.includes('state')));},
        async()=>{if(current() && globalThis.archiveLoreOverallCore?.automatic())
          await updateOverallCoreAfterCollection(book,[addResult.entryId],settings,work?.rows.filter(row=>row.tasks.includes('core')));},
        async()=>current() && runAfterMemory(compiledScene, profile, {
        ...collectionSideOptions(work),
        parentJobId:collectionReceipt?.id || '',
        onSummary:summary=>{if(collectionReceipt)collectionReceipt.side=summary;},
        chatRef: context.chatRef || null,
        chatKey: context.chatKey || null,
        lorebookName: context.lorebookValidation.name,
        sceneContext: context.memoryBooksContext || saveContext,
        sceneMarkers: context.sceneMarkers || {},
        settings,
      }));
    } catch (e) {
      if(collectionReceipt)collectionReceipt.side={updated:0,failed:1,failures:[{name:'사이드 작업',message:String(e?.message || e)}]};
      console.warn("ArchiveLore: runAfterMemory failed:", e);
    }
    throwIfStmbStopped(runEpoch);

    try {
      const stmbData = getSceneMarkers() || {};
      if (globalThis.archiveLoreFork) advanceCollectionCheckpoint(stmbData, context.sceneData.sceneEnd);
      else stmbData.highestMemoryProcessed = context.sceneData.sceneEnd;
      delete stmbData.highestMemoryProcessedManuallySet;
      saveMetadataForCurrentContext();

    } catch (e) {
      console.warn(
        "ArchiveLore: Failed to update highestMemoryProcessed baseline:",
        e,
      );
    }

    const contextMsg =
      context.memoryFetchResult?.actualCount > 0
        ? ` (with ${context.memoryFetchResult.actualCount} context ${context.memoryFetchResult.actualCount === 1 ? "memory" : "memories"})`
        : "";

    if (lastFailureToast) toastr.clear(lastFailureToast);
    lastFailureToast = null;
    lastFailedAIError = null;
    lastFailedAIContext = null;
    if (!collectionReceipt) toastr.success(
      __st_t_tag`Memory "${addResult.entryTitle}" created successfully${contextMsg}!`,
      "ArchiveLore",
    );

  } catch (error) {
    if (isStmbStopError(error)) {
      return;
    }
    console.error("ArchiveLore: Manual JSON repair failed:", error);
    toastr.error(
      __st_t_tag`Failed to create memory from corrected JSON: ${error.message}`,
      "ArchiveLore",
    );
  } finally {
    stmbTask.finish();
    // ALWAYS reset the flag, no matter how we exit.
    // This clears the `isProcessingMemory` flag set inside the try block above.
    isProcessingMemory = false;
    if(collectionReceipt){collectionReceipt.complete=true;refreshCollectionStatus();}

  }
}

async function applyManualFixedSummaryJson(correctedRaw) {
  if (isProcessingArc) {
    toastr.warning(
      translate(
        "Summary consolidation is already in progress.",
        "ArchiveLore_ArcManualFix_InProgress",
      ),
      "ArchiveLore",
    );
    return;
  }

  try {
    isProcessingArc = true;
    const context = lastFailedArcContext;
    if (
      !context?.lorebookName ||
      !context?.lorebookData ||
      !Array.isArray(context?.selectedEntries) ||
      !context?.options
    ) {
      toastr.error(
        translate(
          "Missing failure context; cannot apply corrected summary JSON.",
          "ArchiveLore_ArcManualFix_NoContext",
        ),
        "ArchiveLore",
      );
      return;
    }

    const trimmedRaw = String(correctedRaw || "").trim();
    if (!trimmedRaw) {
      toastr.error(
        translate(
          "Corrected JSON is empty.",
          "ArchiveLore_ArcManualFix_EmptyJson",
        ),
        "ArchiveLore",
      );
      return;
    }

    let parsed;
    try {
      parsed = parseSummaryJsonResponse(trimmedRaw);
    } catch (error) {
      const msg = error?.message || "수정한 압축 응답을 읽지 못했어요.";
      const code = error?.code ? ` [${error.code}]` : "";
      toastr.error(
        `수정한 압축 응답의 형식이 올바르지 않아요${code}. 오류 상세(원문): ${msg}`,
        "ArchiveLore",
      );
      return;
    }

    const summaries = Array.isArray(parsed?.summaries) ? parsed.summaries : [];
    if (summaries.length === 0) {
      toastr.error(
        translate(
          "Corrected JSON is missing summaries.",
          "ArchiveLore_ArcManualFix_MissingArcs",
        ),
        "ArchiveLore",
      );
      return;
    }

    const hasAnyMemberIds = summaries.some(
      (a) => Array.isArray(a?.member_ids) && a.member_ids.length > 0,
    );
    if (summaries.length > 1 && !hasAnyMemberIds) {
      toastr.error(
        translate(
          "Multiple summaries require member_ids to avoid ambiguous assignment. Add member_ids or reduce to one summary.",
          "ArchiveLore_ArcManualFix_MultiArcNeedsMemberIds",
        ),
        "ArchiveLore",
      );
      return;
    }

    const selectedEntries = context.selectedEntries;
    const selectedUids = selectedEntries
      .map((e) => String(e?.uid))
      .filter(Boolean);

    // Corrected labels belong to the failed request, not the full selection.
    const { sourceIds = selectedUids, batchIds = selectedUids, acceptedSummaries = [] } = context.compressionContext || {};
    const resolveId = compressionIdResolver(batchIds);

    const unassignedIds = new Set();
    const unassigned = Array.isArray(parsed?.unassigned_items)
      ? parsed.unassigned_items
      : [];
    unassigned.forEach((u) => {
      const rid = resolveId(u?.id);
      if (rid) unassignedIds.add(rid);
    });
    const assignedIds = batchIds.filter(id => sourceIds.includes(id) && !unassignedIds.has(id));

    const repaired = summaries.map((a) => {
      const title = String(a?.title || "").trim();
      const summary = String(a?.summary || "").trim();
      let keywords = Array.isArray(a?.keywords) ? a.keywords : [];
      keywords = keywords
        .filter((k) => typeof k === "string" && k.trim())
        .map((k) => k.trim());

      let memberIds = null;
      if (Array.isArray(a?.member_ids)) {
        memberIds = a.member_ids
          .map(resolveId)
          .filter(id => assignedIds.includes(id));
        if (a.member_ids.length && !memberIds.length) return null;
      }
      if (!memberIds || memberIds.length === 0) {
        memberIds = assignedIds;
      }
      memberIds = Array.from(new Set(memberIds)).filter(Boolean);

      return { title, summary, keywords, memberIds };
    }).filter(part => part?.memberIds.length);
    if (!repaired.length) throw new Error('수정한 응답에서 압축할 원본 항목 번호를 확인해 주세요.');
    const summaryCandidates = mergeCompressionSummaries([...acceptedSummaries, ...repaired], sourceIds);

    const arcOrderFallback = initializeSettings();
    const fallbackMode = String(
      arcOrderFallback?.moduleSettings?.summaryOrderMode || "auto",
    ).toLowerCase();
    const fallbackOrderMode =
      fallbackMode === "manual" || fallbackMode === "reverse"
        ? fallbackMode
        : "auto";
    const fallbackOrderValue = clampInt(
      Number.isFinite(Number(arcOrderFallback?.moduleSettings?.summaryOrderValue))
        ? Math.trunc(Number(arcOrderFallback.moduleSettings.summaryOrderValue))
        : 100,
      0,
      9999,
    );
    const fallbackReverseStart = clampInt(
      Number.isFinite(Number(arcOrderFallback?.moduleSettings?.summaryReverseStart))
        ? Math.trunc(Number(arcOrderFallback.moduleSettings.summaryReverseStart))
        : 9999,
      100,
      9999,
    );
    const fallbackSummaryEntrySettings = normalizeLorebookEntrySettings(
      context?.summaryEntrySettings ||
        arcOrderFallback?.moduleSettings?.summaryEntrySettings ||
        {
          orderMode: fallbackOrderMode,
          orderValue: fallbackOrderValue,
          reverseStart: fallbackReverseStart,
        },
      {
        ...DEFAULT_LOREBOOK_ENTRY_SETTINGS,
        orderMode: fallbackOrderMode,
        orderValue: fallbackOrderValue,
        reverseStart: fallbackReverseStart,
      },
    );

    const compressionOptions = { manualCompression: true };
    const res = await withStmbWriteLane({ type: "lorebook", name: context.lorebookName }, () => commitSummaryEntries({
      lorebookName: context.lorebookName,
      lorebookData: context.lorebookData,
      summaryCandidates,
      ...compressionOptions,
      disableOriginals: !!context.disableOriginals,
      summaryEntrySettings: fallbackSummaryEntrySettings,
      orderMode: context.summaryOrderMode || fallbackOrderMode,
      orderValue:
        context.summaryOrderValue !== undefined && context.summaryOrderValue !== null
          ? clampInt(Number(context.summaryOrderValue), 0, 9999)
          : fallbackOrderValue,
      reverseStart:
        context.summaryReverseStart !== undefined && context.summaryReverseStart !== null
          ? clampInt(Number(context.summaryReverseStart), 100, 9999)
          : fallbackReverseStart,
      entryMetadata: context.entryMetadata,
      applyCharacterFilters: context.applyCharacterFilters,
    }));

    const created = Array.isArray(res?.results)
      ? res.results.length
      : summaryCandidates.length;
    toastr.success(
      formatCompressionResult(created, selectedUids.length - summaryCandidates[0].memberIds.length),
      "ArchiveLore",
    );

    lastFailedArcError = null;
    lastFailedArcContext = null;
    try {
      if (lastArcFailureToast) toastr.clear(lastArcFailureToast);
    } catch (e) {}
    lastArcFailureToast = null;
    await runPostConsolidationCommitFlow({
      created,
      ...compressionOptions,
      lorebookName: context.lorebookName,
      lorebookData: context.lorebookData,
    });
  } catch (e) {
    if (isStmbStopError(e)) {
      return;
    }
    console.error("ArchiveLore: applyManualFixedSummaryJson failed:", e);
    toastr.error(
      `수정한 압축 응답을 적용하지 못했어요. 오류 상세(원문): ${e.message}`,
      "ArchiveLore",
    );
  } finally {
    isProcessingArc = false;
  }
}

function showFailedSummaryResponsePopup(error) {
  try {
    const esc = (s) => escapeHtml(String(s ?? ""));
    const message = esc(
      error?.message ||
        translate("Unknown error", "ArchiveLore_UnknownError"),
    );
    const code = esc(error?.code || "");
    const rawPrimary = String(error?.retryRawText || error?.rawText || "").trim();
    const rawOriginal = String(error?.rawText || "").trim();
    const canManualFix =
      !!lastFailedArcContext?.lorebookName && !!lastFailedArcContext?.lorebookData;

    const splitKeywords = (s) =>
      String(s || "")
        .split(/[\n,]+/g)
        .map((x) => String(x || "").trim())
        .map((x) => x.replace(/^["']|["']$/g, ""))
        .map((x) => x.replace(/^\d+\.\s*/, ""))
        .map((x) => x.replace(/^[\-\*\u2022]\s*/, ""))
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 30);

      const extractArcFieldsFromText = (raw) => {
      const text = String(raw || "");

      try {
        const parsed = parseSummaryJsonResponse(text);
        const a0 = Array.isArray(parsed?.summaries) ? parsed.summaries[0] : null;
        if (a0) {
          return {
            title: String(a0.title || "").trim(),
            summary: String(a0.summary || "").trim(),
            keywords: Array.isArray(a0.keywords) ? a0.keywords : [],
          };
        }
      } catch {}

      // Heuristics for messy responses
      let title = "";
      let summary = "";
      let keywords = [];

      const titleLine =
        text.match(/(?:^|\n)\s*(?:title|arc\s*title)\s*[:\-]\s*(.+)\s*$/im) ||
        text.match(/(?:^|\n)\s*#{1,6}\s*(.+)\s*$/m);
      if (titleLine) {
        title = String(titleLine[1] || "")
          .trim()
          .replace(/^["']|["']$/g, "");
      }

      const summaryMatch = text.match(
        /(?:^|\n)\s*(?:summary|arc\s*summary|content)\s*[:\-]\s*([\s\S]*?)(?=\n\s*(?:keywords?|tags?)\s*[:\-]|\n\s*$)/im,
      );
      if (summaryMatch) {
        summary = String(summaryMatch[1] || "").trim();
      } else if (title) {
        // Fallback: first non-empty paragraph after the title line
        const afterTitle = text.split(title).slice(1).join(title);
        const paras = afterTitle
          .split(/\n\s*\n/g)
          .map((p) => p.trim())
          .filter(Boolean);
        if (paras.length) summary = paras[0];
      }

      const keywordSection = text.match(
        /(?:^|\n)\s*(?:keywords?|tags?)\s*[:\-]\s*([\s\S]*)$/im,
      );
      if (keywordSection) {
        keywords = splitKeywords(keywordSection[1]);
      } else {
        // Fallback: collect bullet-ish lines if any
        const bulletish = text
          .split(/\r?\n/)
          .filter((l) => /^\s*(?:[\-\*\u2022]|\d+\.)\s+/.test(l))
          .slice(0, 60)
          .join("\n");
        if (bulletish) keywords = splitKeywords(bulletish);
      }

      return { title, summary, keywords };
    };

    const prefill = rawPrimary ? extractArcFieldsFromText(rawPrimary) : null;

    let content = "";
    content += `<h3>${esc(translate("Review Failed Summary Response", "ArchiveLore_ReviewFailedArc_Title"))}</h3>`;
    content += `<div><strong>${esc(translate("Error", "ArchiveLore_ReviewFailedArc_ErrorLabel"))}:</strong> ${message}</div>`;
    if (code) {
      content += `<div><strong>${esc(translate("Code", "ArchiveLore_ReviewFailedArc_CodeLabel"))}:</strong> ${code}</div>`;
    }

    if (rawPrimary) {
      content += `<div class="world_entry_form_control">`;
      content += `<h4>${esc(translate("Raw AI Response", "ArchiveLore_ReviewFailedArc_RawLabel"))}</h4>`;
      content += `<textarea id="archive-lore-arc-corrected-raw" class="text_pole" style="width: 100%; min-height: 220px; max-height: 360px; white-space: pre; overflow:auto;">${escapeHtml(rawPrimary)}</textarea>`;
      content += `<div class="buttons_block gap10px">`;
      content += `<button id="archive-lore-arc-copy-raw" class="menu_button">${esc(translate("Copy Raw", "ArchiveLore_ReviewFailedArc_CopyRaw"))}</button>`;
      content += `<button id="archive-lore-arc-extract-fields" class="menu_button">${esc(translate("Extract Title/Summary/Keywords", "ArchiveLore_ReviewFailedArc_ExtractFields"))}</button>`;
      content += `<button id="archive-lore-arc-fill-json" class="menu_button">${esc(translate("Fill JSON from fields", "ArchiveLore_ReviewFailedArc_FillJson"))}</button>`;
      content += `<button id="archive-lore-arc-apply-corrected-raw" class="menu_button" ${canManualFix ? "" : "disabled"}>${esc(translate("Create summaries from corrected JSON", "ArchiveLore_ReviewFailedArc_CreateArcs"))}</button>`;
      content += `</div>`;

      content += `<div class="world_entry_form_control">`;
      content += `<h4>${esc(translate("Extractable Fields", "ArchiveLore_ReviewFailedArc_FieldsTitle"))}</h4>`;
      content += `<div class="opacity70p">${esc(translate("Use Extract to populate fields from the raw response, then Fill JSON to generate valid summary JSON.", "ArchiveLore_ReviewFailedArc_FieldsDesc"))}</div>`;
      content += `<div class="world_entry_form_control"><label>${esc(translate("Title", "ArchiveLore_Title"))}</label><input id="archive-lore-arc-field-title" class="text_pole" style="width:100%" value="${escapeHtml(String(prefill?.title || ""))}"></div>`;
      content += `<div class="world_entry_form_control"><label>${esc(translate("Summary", "ArchiveLore_Summary"))}</label><textarea id="archive-lore-arc-field-summary" class="text_pole" style="width:100%; min-height: 110px; white-space: pre-wrap;">${escapeHtml(String(prefill?.summary || ""))}</textarea></div>`;
      content += `<div class="world_entry_form_control"><label>${esc(translate("Keywords (one per line or comma-separated)", "ArchiveLore_Keywords"))}</label><textarea id="archive-lore-arc-field-keywords" class="text_pole" style="width:100%; min-height: 90px; white-space: pre-wrap;">${escapeHtml(Array.isArray(prefill?.keywords) ? prefill.keywords.join("\n") : "")}</textarea></div>`;
      content += `</div>`;

      if (!canManualFix) {
        content += `<div class="opacity70p">${esc(translate("Unable to apply corrected JSON because the original consolidation context is missing.", "ArchiveLore_ReviewFailedArc_NoContext"))}</div>`;
      }
      if (rawOriginal && rawOriginal !== rawPrimary) {
        content += `<details class="world_entry_form_control"><summary class="opacity70p">${esc(translate("Show original (pre-retry) response", "ArchiveLore_ReviewFailedArc_ShowOriginal"))}</summary>`;
        content += `<textarea class="text_pole" style="width: 100%; min-height: 160px; max-height: 260px; white-space: pre; overflow:auto;">${escapeHtml(rawOriginal)}</textarea>`;
        content += `</details>`;
      }
      content += `</div>`;
    } else {
      content += `<div class="world_entry_form_control opacity70p">${esc(translate("No raw response was captured.", "ArchiveLore_ReviewFailedArc_NoRaw"))}</div>`;
    }

    const popup = new Popup(DOMPurify.sanitize(content), POPUP_TYPE.TEXT, "", {
      wide: true,
      large: true,
      allowVerticalScrolling: true,
      okButton: false,
      cancelButton: translate("Close", "ArchiveLore_Close"),
    });

    markStmbPopup(popup);
    popup.dlg?.classList.add("al-compression-popup");
    const dlg = popup.dlg;
    dlg
      .querySelector("#archive-lore-arc-copy-raw")
      ?.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(rawPrimary || rawOriginal);
          toastr.success(
            translate("Copied raw response", "ArchiveLore_CopiedRaw"),
            "ArchiveLore",
          );
        } catch (e) {
          toastr.error(
            translate("Copy failed", "ArchiveLore_CopyFailed"),
            "ArchiveLore",
          );
        }
      });
    dlg
      .querySelector("#archive-lore-arc-extract-fields")
      ?.addEventListener("click", async () => {
        try {
          const rawNow =
            dlg.querySelector("#archive-lore-arc-corrected-raw")?.value ??
            rawPrimary ??
            rawOriginal;
          const extracted = extractArcFieldsFromText(rawNow);
          const titleEl = dlg.querySelector("#archive-lore-arc-field-title");
          const summaryEl = dlg.querySelector("#archive-lore-arc-field-summary");
          const kwEl = dlg.querySelector("#archive-lore-arc-field-keywords");
          if (titleEl) titleEl.value = extracted?.title || "";
          if (summaryEl) summaryEl.value = extracted?.summary || "";
          if (kwEl)
            kwEl.value = Array.isArray(extracted?.keywords)
              ? extracted.keywords.join("\n")
              : "";
          toastr.success(
            translate(
              "Extracted fields from response",
              "ArchiveLore_ReviewFailedArc_ExtractedFieldsToast",
            ),
            "ArchiveLore",
          );
        } catch (e) {
          toastr.error(
            translate(
              "Failed to extract fields",
              "ArchiveLore_ReviewFailedArc_ExtractFieldsFailed",
            ),
            "ArchiveLore",
          );
        }
      });
    dlg
      .querySelector("#archive-lore-arc-fill-json")
      ?.addEventListener("click", async () => {
        try {
          const title = String(
            dlg.querySelector("#archive-lore-arc-field-title")?.value || "",
          ).trim();
          const summary = String(
            dlg.querySelector("#archive-lore-arc-field-summary")?.value || "",
          ).trim();
          const kwRaw = dlg.querySelector("#archive-lore-arc-field-keywords")?.value || "";
          const keywords = splitKeywords(kwRaw);

          if (!title || !summary) {
            toastr.warning(
              translate(
                "Title and Summary are required to build a summary.",
                "ArchiveLore_ReviewFailedArc_TitleSummaryRequired",
              ),
              "ArchiveLore",
            );
            return;
          }

          const obj = {
            summaries: [{ title, summary, keywords }],
            unassigned_items: [],
          };
          const json = JSON.stringify(obj, null, 2);
          const rawEl = dlg.querySelector("#archive-lore-arc-corrected-raw");
          if (rawEl) rawEl.value = json;
          toastr.success(
            translate(
              "Filled JSON from fields",
              "ArchiveLore_ReviewFailedArc_FilledJsonToast",
            ),
            "ArchiveLore",
          );
        } catch (e) {
          toastr.error(
            translate(
              "Failed to build JSON",
              "ArchiveLore_ReviewFailedArc_FillJsonFailed",
            ),
            "ArchiveLore",
          );
        }
      });
    dlg
      .querySelector("#archive-lore-arc-apply-corrected-raw")
      ?.addEventListener("click", async () => {
        const corrected =
          dlg.querySelector("#archive-lore-arc-corrected-raw")?.value ??
          rawPrimary ??
          rawOriginal;
        void applyManualFixedSummaryJson(corrected);
      });

    void popup.show();
  } catch (e) {
    console.error("ArchiveLore: Failed to show failed summary response popup:", e);
  }
}

/**
 * Show a popup with details for a failed AI response, including raw response and provider body if available.
 */
function showFailedAIResponsePopup(error) {
  try {
    const esc = (s) => escapeHtml(String(s || ""));
    const code = error?.code ? esc(error.code) : "";
    const message = esc(error?.message || "Unknown error");
    const raw = typeof error?.rawResponse === "string" ? error.rawResponse : "";
    const providerBody =
      typeof error?.providerBody === "string" ? error.providerBody : "";
    const chatCompletionServiceError =
      typeof error?.chatCompletionServiceError === "string"
        ? error.chatCompletionServiceError
        : "";
    const canManualFix =
      !!raw &&
      !!lastFailedAIContext?.compiledScene &&
      !!lastFailedAIContext?.lorebookValidation?.valid;
    let content = "";
    content += `<h3>${esc(translate("Review Failed AI Response", "ArchiveLore_ReviewFailedAI_Title"))}</h3>`;
    content += `<div class="world_entry_form_control">`;
    content += `<div><strong>${esc(translate("Error", "ArchiveLore_ReviewFailedAI_ErrorLabel"))}:</strong> ${message}</div>`;
    if (code)
      content += `<div><strong>${esc(translate("Code", "ArchiveLore_ReviewFailedAI_CodeLabel"))}:</strong> ${code}</div>`;
    content += `</div>`;

    if (chatCompletionServiceError) {
      content += `<div class="world_entry_form_control">`;
      content += `<h4>ChatCompletionService</h4>`;
      content += `<div><strong>${esc(translate("Error", "ArchiveLore_ReviewFailedAI_ErrorLabel"))}:</strong> ${esc(chatCompletionServiceError)}</div>`;
      content += `</div>`;
    }

    if (raw) {
      content += `<div class="world_entry_form_control">`;
      content += `<h4>${esc(translate("Raw AI Response", "ArchiveLore_ReviewFailedAI_RawLabel"))}</h4>`;
      content += `<textarea id="archive-lore-corrected-raw" class="text_pole" style="width: 100%; min-height: 220px; max-height: 360px; white-space: pre; overflow:auto;">${escapeHtml(raw)}</textarea>`;
      content += `<div class="buttons_block gap10px">`;
      content += `<button id="archive-lore-copy-raw" class="menu_button">${esc(translate("Copy Raw", "ArchiveLore_ReviewFailedAI_CopyRaw"))}</button>`;
      content += `<button id="archive-lore-apply-corrected-raw" class="menu_button" ${canManualFix ? "" : "disabled"}>${esc(translate("Create Memory from corrected JSON", "ArchiveLore_ReviewFailedAI_CreateMemory"))}</button>`;
      content += `</div>`;
      if (!canManualFix) {
        content += `<div class="opacity70p">${esc(translate("Unable to apply corrected JSON because the original generation context is missing.", "ArchiveLore_ReviewFailedAI_NoContext"))}</div>`;
      }
      content += `</div>`;
    } else {
      content += `<div class="world_entry_form_control opacity70p">${esc(translate("No raw response was captured.", "ArchiveLore_ReviewFailedAI_NoRaw"))}</div>`;
    }

    if (providerBody) {
      content += `<div class="world_entry_form_control">`;
      content += `<h4>${esc(translate("Provider Error Body", "ArchiveLore_ReviewFailedAI_ProviderBody"))}</h4>`;
      content += `<pre class="text_pole" style="white-space: pre-wrap; max-height: 200px; overflow:auto;"><code>${escapeHtml(providerBody)}</code></pre>`;
      content += `<div class="buttons_block gap10px"><button id="archive-lore-copy-provider" class="menu_button">${esc(translate("Copy Provider Body", "ArchiveLore_ReviewFailedAI_CopyProvider"))}</button></div>`;
      content += `</div>`;
    }

    const popup = new Popup(DOMPurify.sanitize(content), POPUP_TYPE.TEXT, "", {
      wide: true,
      large: true,
      allowVerticalScrolling: true,
      okButton: false,
      cancelButton: translate("Close", "ArchiveLore_Close"),
    });

    // Attach handlers before showing the popup so they are active immediately
    const dlg = popup.dlg;
    dlg.querySelector("#archive-lore-copy-raw")?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(raw);
        toastr.success(
          translate("Copied raw response", "ArchiveLore_CopiedRaw"),
          "ArchiveLore",
        );
      } catch (e) {
        toastr.error(
          translate("Copy failed", "ArchiveLore_CopyFailed"),
          "ArchiveLore",
        );
      }
    });
    dlg
      .querySelector("#archive-lore-apply-corrected-raw")
      ?.addEventListener("click", async () => {
        const correctedRaw =
          dlg.querySelector("#archive-lore-corrected-raw")?.value ?? raw;
        void applyManualFixedJson(correctedRaw);
      });
    dlg
      .querySelector("#archive-lore-copy-provider")
      ?.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(providerBody);
          toastr.success(
            translate("Copied provider body", "ArchiveLore_CopiedProvider"),
            "ArchiveLore",
          );
        } catch (e) {
          toastr.error(
            translate("Copy failed", "ArchiveLore_CopyFailed"),
            "ArchiveLore",
          );
        }
      });

    // Now show the popup
    void popup.show();
  } catch (e) {
    console.error("ArchiveLore: Failed to show failed AI response popup:", e);
  }
}

/**
 * Initialize the extension
 */
async function init() {
  if (hasBeenInitialized) return;
  hasBeenInitialized = true;
  console.log("ArchiveLore: Initializing");
  // Merge this extension's locale data into SillyTavern's current locale:
  // - Do not reinitialize ST i18n (host owns init)
  // - Load JSON for current locale if available, then ensure English fallback exists
  try {
    const current = getCurrentLocale?.() || "en";

    // Try to fetch JSON bundle for current locale (works without JSON import assertions)
    try {
      const jsonData = await loadLocaleJson(current);
      if (jsonData) {
        addLocaleData(current, jsonData);
      }
    } catch (e) {
      console.warn("ArchiveLore: Failed to load JSON locale bundle:", e);
    }

    // Merge statically-bundled locales (English fallback, and any inline bundles)
    if (localeData && typeof localeData === "object") {
      if (localeData[current]) {
        addLocaleData(current, localeData[current]);
      }
      if (current !== "en" && localeData["en"]) {
        addLocaleData(
          current,
          Object.fromEntries(
            Object.entries(localeData["en"]).filter(([k]) => true),
          ),
        );
      }
    }
  } catch (e) {
    console.warn("ArchiveLore: Failed to merge plugin locales:", e);
  }
  // Wait for SillyTavern to be ready
  let attempts = 0;
  const maxAttempts = 20;

  while (attempts < maxAttempts) {
    if (
      $(SELECTORS.extensionsMenu).length > 0 &&
      eventSource &&
      typeof Popup !== "undefined"
    ) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
    attempts++;
  }

  // Create UI now that extensions menu is available
  createUI();

  // Apply locale to any initial DOM injected by this module
  try {
    applyLocale();
  } catch (e) {
    /* no-op */
  }

  // Initialize settings with validation
  const settings = initializeSettings();
  if (getUnfinishedConsolidationCheckpoints().length > 0) {
    setTimeout(() => { void showConsolidationRecoveryPopup(); }, 1000);
  }
  if (await retireStockProfilePrompts(settings)) saveSettingsDebounced();
  const profileValidation = validateAndFixProfiles(settings);
  initializePendingProgress({
    getChatRef: getCurrentStmbChatRef,
    getChatKey: getStmbChatKey,
    resolved: (chatKey) => {
      if (getStmbChatKey() !== chatKey) return;

      refreshCollectionStatus();
    },
  });

  if (!profileValidation.valid) {
    console.warn(
      "ArchiveLore: Profile validation issues found:",
      profileValidation.issues,
    );
    if (profileValidation.fixes.length > 0) {
      saveSettingsDebounced();
    }
  }

  // Initialize scene state
  updateSceneStateCache();

  // Setup event listeners
  messageDeletionTracker.snapshot(getStmbChatKey(), chat);
  setupEventListeners();

  initializeLorebookRegenerationObserver();
  registerMemoryTierMacros();
  await refreshMemoryTierMacroCache();
  registerStmbJobExecutor("memory", executeQueuedMemoryJob);
  registerStmbJobExecutor("consolidation", executeQueuedConsolidationJob);
  registerStmbJobExecutor("regeneration", executeQueuedLorebookRegenerationJob);
  subscribeToStmbJobs(handleStmbJobStateChanged);
  initStmbJobsIfTopInfoBarEnabled();

  // Preload side prompt names cache for autocomplete
  await refreshSidePromptCache();

  // Register slash commands
  registerSlashCommands();

  try {
    progressChatLoaded();
  } catch (error) {
    console.error("ArchiveLore: Error restoring collection progress during init:", error);
  }

  // Add CSS classes helper for Handlebars
  Handlebars.registerHelper("eq", function (a, b) {
    return a === b;
  });

  console.log("ArchiveLore: Extension loaded successfully");
}

/**
 * Regex selection helpers and popup
 */
function buildFlatRegexOptions() {
  const list = [];
  try {
    const scripts = getRegexScripts({ allowedOnly: false }) || [];
    scripts.forEach((script, index) => {
      const key = `idx:${index}`;
      const label = `${script?.scriptName || "Untitled"}${script?.disabled ? " (disabled)" : ""}`;
      list.push({ key, label });
    });
  } catch (e) {
    console.warn("ArchiveLore: buildFlatRegexOptions failed", e);
  }
  return list;
}

async function showRegexSelectionPopup() {
  const settings = initializeSettings();
  const allOptions = buildFlatRegexOptions();
  const selOut = Array.isArray(settings.moduleSettings.selectedRegexOutgoing)
    ? settings.moduleSettings.selectedRegexOutgoing
    : [];
  const selIn = Array.isArray(settings.moduleSettings.selectedRegexIncoming)
    ? settings.moduleSettings.selectedRegexIncoming
    : [];

  let content = "";
  content +=
    '<h3 data-i18n="ArchiveLore_RegexSelection_Title">📐 Regex selection</h3>';
  content +=
    '<div class="world_entry_form_control"><small class="opacity70p" data-i18n="ArchiveLore_RegexSelection_Desc">Selecting a regex here will run it REGARDLESS of whether it is enabled or disabled.</small></div>';

  // Outgoing
  content += '<div class="world_entry_form_control">';
  content +=
    '<h4 data-i18n="ArchiveLore_RegexSelection_Outgoing">Run regex before sending to AI</h4>';
  content += '<select id="archive-lore-regex-outgoing" multiple style="width:100%">';
  for (const o of allOptions) {
    const sel = selOut.includes(o.key) ? " selected" : "";
    content += `<option value="${escapeHtml(o.key)}"${sel}>${escapeHtml(o.label)}</option>`;
  }
  content += "</select>";
  content += "</div>";

  // Incoming
  content += '<div class="world_entry_form_control">';
  content +=
    '<h4 data-i18n="ArchiveLore_RegexSelection_Incoming">Run regex before adding to lorebook (before previews)</h4>';
  content += '<select id="archive-lore-regex-incoming" multiple style="width:100%">';
  for (const o of allOptions) {
    const sel = selIn.includes(o.key) ? " selected" : "";
    content += `<option value="${escapeHtml(o.key)}"${sel}>${escapeHtml(o.label)}</option>`;
  }
  content += "</select>";
  content += "</div>";

  const popup = new Popup(content, POPUP_TYPE.TEXT, "", {
    wide: true,
    large: true,
    allowVerticalScrolling: true,
    okButton: translate("Save", "ArchiveLore_Save"),
    cancelButton: translate("Close", "ArchiveLore_Close"),
  });
  // Apply i18n to the newly created popup content
  try {
    applyLocale(popup.dlg);
  } catch (e) {
    /* noop */
  }

  setTimeout(() => {
    try {
      if (window.jQuery && typeof window.jQuery.fn.select2 === "function") {
        const $parent = window.jQuery(popup.dlg);
        window.jQuery("#archive-lore-regex-outgoing").select2({
          width: "100%",
          placeholder: translate(
            "Select outgoing regex…",
            "ArchiveLore_RegexSelect_PlaceholderOutgoing",
          ),
          closeOnSelect: false,
          dropdownParent: $parent,
        });
        window.jQuery("#archive-lore-regex-incoming").select2({
          width: "100%",
          placeholder: translate(
            "Select incoming regex…",
            "ArchiveLore_RegexSelect_PlaceholderIncoming",
          ),
          closeOnSelect: false,
          dropdownParent: $parent,
        });
      }
    } catch (e) {
      console.warn(
        "ArchiveLore: Select2 initialization failed (using native selects)",
        e,
      );
    }
  }, 0);

  const res = await popup.show();

  if (res === POPUP_RESULT.AFFIRMATIVE) {
    try {
      const outVals = Array.from(
        popup.dlg?.querySelector("#archive-lore-regex-outgoing")?.selectedOptions || [],
      ).map((o) => o.value);
      const inVals = Array.from(
        popup.dlg?.querySelector("#archive-lore-regex-incoming")?.selectedOptions || [],
      ).map((o) => o.value);
      settings.moduleSettings.selectedRegexOutgoing = outVals;
      settings.moduleSettings.selectedRegexIncoming = inVals;
      saveSettingsDebounced();
      toastr.success(
        translate(
          "Regex selections saved",
          "ArchiveLore_RegexSelectionsSaved",
        ),
        "ArchiveLore",
      );
    } catch (e) {
      console.warn("ArchiveLore: Failed to save regex selections", e);
      toastr.error(
        translate(
          "Failed to save regex selections",
          "ArchiveLore_FailedToSaveRegexSelections",
        ),
        "ArchiveLore",
      );
    }
  }
}

// Initialize when ready
$(document).ready(() => {
  if (eventSource && event_types.APP_READY) {
    eventSource.on(event_types.APP_READY, init);
  }
  // Fallback initialization
  setTimeout(init, 2000);
});

// Narrow bridge: the fork uses the original workflows rather than reimplementing them.
async function reviewArchiveStateDraft(content,okButton='선택한 항목 적용') {
  const dialog=new Popup(content,POPUP_TYPE.CONFIRM,'',{
    okButton,cancelButton:'닫기',wide:true,large:true,allowVerticalScrolling:true,
  });
  markStmbPopup(dialog);
  return await dialog.show()===POPUP_RESULT.AFFIRMATIVE;
}

if (globalThis.archiveLoreFork) globalThis.archiveLoreMemoryBooks = {
  reviewStateDraft:reviewArchiveStateDraft,
  writeLane:(name,work)=>withStmbWriteLane({type:'lorebook',name},work),
  coreTask:()=>createStmbInFlightTask('Archive Lore 전체 코어'),
  sideTemplates: listTemplates, sideSearchExclusions: getSideSearchExclusions,
  initialize: init, open: showSettingsPopup, settings: initializeSettings, busy: isMemoryProcessing,
  collect: collectNextArchiveLore, collectRange: runSceneMemoryRange, collectDates: collectArchiveDates, catchup: handleStmbCatchupCommand, undo: undoLastArchiveCollection, stop: stmbStopAllInFlight,
  route: getArchiveLoreBookRoute,
  books: () => [...getCurrentChatLorebookNames(initializeSettings())],
  refresh: refreshPopupContent,
  refreshHomeStatus:refreshCollectionStatus,
  collectionResult:()=>collectionResult(getStmbChatKey(),getCurrentStoreRows()),
  collectionKey:getStmbChatKey,
  subscribeJobs:subscribeToStmbJobs,
};
import {adoptArchiveChat} from './lore-namespace-host.js';
