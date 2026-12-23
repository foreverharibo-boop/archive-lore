// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Localization data for Memory Books extension
 * This file contains translation strings for the UI
 *
 * Usage: Import this and call addLocaleData() during extension initialization
 */

import { namespaceLocale } from './lore-namespace.js';
import {
    DEFAULT_COMPACTION_PROMPT_TEMPLATE,
    DEFAULT_TOPICAL_CLIP_PROMPT_TEMPLATE,
} from './clipPromptDefaults.js';
import { DEFAULT_CONSOLIDATION_KEYWORD_PROMPT } from './consolidationPromptDefaults.js';

/**
 * Runtime JSON loader for locales that don't support JSON import assertions
 */
export async function loadLocaleJson(lang) {
    const alias = {
        // Chinese (both already match ST base)
        'zh': 'zh-cn',
        'zh_cn': 'zh-cn',
        'zh_tw': 'zh-tw',
        'zh.tw': 'zh-tw',
        'zh-cn': 'zh-cn',
        'zh-tw': 'zh-tw',
        'zh-CN': 'zh-cn',
        'zh-TW': 'zh-tw',

        // Japanese -> ja-jp
        'ja': 'ja-jp',
        'ja_jp': 'ja-jp',
        'ja-JP': 'ja-jp',
        'ja-jp': 'ja-jp',

        // Russian -> ru-ru
        'ru': 'ru-ru',
        'ru_ru': 'ru-ru',
        'ru-RU': 'ru-ru',
        'ru-ru': 'ru-ru',

        // Spanish -> es-es
        'es': 'es-es',
        'es-es': 'es-es',

        // German -> de-de
        'de': 'de-de',
        'de_de': 'de-de',
        'de-DE': 'de-de',
        'de-de': 'de-de',

        // French -> fr-fr
        'fr': 'fr-fr',
        'fr_fr': 'fr-fr',
        'fr-FR': 'fr-fr',
        'fr-fr': 'fr-fr',

        // Korean -> ko-kr
        'ko': 'ko-kr',
        'ko_kr': 'ko-kr',
        'ko-KR': 'ko-kr',
        'ko-kr': 'ko-kr',

        // Malay -> ms-my
        'ms': 'ms-my',
        'ms_my': 'ms-my',
        'ms-MY': 'ms-my',
        'ms-my': 'ms-my',

        // Indonesian -> id-id
        'id': 'id-id',
        'id_id': 'id-id',
        'id-ID': 'id-id',
        'id-id': 'id-id',

        // Brazilian Portuguese -> pt-br
        'pt': 'pt-br',
        'pt_br': 'pt-br',
        'pt-BR': 'pt-br',
        'pt-br': 'pt-br',

        // English -> en (use built-in locales.js, no JSON file)
        'en': 'en',
        'en_us': 'en',
        'en-US': 'en',
        'en-us': 'en',
        'en_gb': 'en',
        'en-GB': 'en',
        'en-gb': 'en',
    };
    const normalized = alias[lang] || lang;

    const paths = {
        'zh-cn': './locales/zh-cn.json',
        'zh-tw': './locales/zh-tw.json',
        'ja-jp': './locales/ja-jp.json',
        'ru-ru': './locales/ru-ru.json',
        'es-es': './locales/es-es.json',
        'de-de': './locales/de-de.json',
        'fr-fr': './locales/fr-fr.json',
        'ko-kr': './locales/ko-kr.json',
        'ms-my': './locales/ms-my.json',
        'id-id': './locales/id-id.json',
        'pt-br': './locales/pt-br.json',
    };

    const rel = paths[normalized];
    if (!rel) return null;

    try {
        const res = await fetch(new URL(rel, import.meta.url));
        if (!res.ok) return null;
        return namespaceLocale(await res.json());
    } catch (e) {
        console.warn('ArchiveLore: Failed to load locale JSON for', normalized, e);
        return null;
    }
}
// import { localeData_fr } from './locales/fr-fr.js';
// import { localeData_es } from './locales/es-es.js';

/**
 * English (default) locale data
 */
export const localeData_en = {
    'ArchiveLore_SidePromptRegeneration_Button': 'Regenerate side prompt',
    'ArchiveLore_SidePromptRegeneration_InvalidSnapshot': 'The saved side-prompt run snapshot is invalid. Run the side prompt again to replace it.',
    'ArchiveLore_SidePromptRegeneration_MissingSnapshot': 'Run this side prompt once to enable regeneration.',
    'ArchiveLore_SidePromptRegeneration_NoVisibleBody': 'Messages {{start}}-{{end}} are all hidden. Restore their visibility manually, or enable this setting: {{path}}. Then click Regenerate side prompt again.',
    'ArchiveLore_SidePromptRegeneration_WrongChat': 'This side prompt does not belong to the current chat. Open its source chat before regenerating it.',
    'ArchiveLore_SidePromptRegeneration_Working': 'Regenerating side prompt...',
    'ArchiveLore_SidePromptRegeneration_Success': 'Side prompt regenerated successfully.',
    'ArchiveLore_SidePromptRegeneration_MissingTemplate': 'The side-prompt template used for this run no longer exists.',
    'ArchiveLore_SidePromptRegeneration_Blank': 'The regenerated side prompt was blank. Nothing was overwritten.',
    'ArchiveLore_SidePromptRegeneration_Failed': 'Side-prompt regeneration failed.',
    'ArchiveLore_Regeneration_Button': 'Regenerate memory',
    'ArchiveLore_Regeneration_ButtonTooltip': 'Generate a replacement using current settings. Approval is always required.',
    'ArchiveLore_Regeneration_BlockedByParent': 'Delete the parent consolidation before regenerating this entry.',
    'ArchiveLore_Regeneration_MissingSources': 'The complete set of source entries cannot be recovered.',
    'ArchiveLore_Regeneration_MissingNumber': 'The original memory number cannot be determined.',
    'ArchiveLore_Regeneration_MissingRange': 'The original chat range is missing or invalid.',
    'ArchiveLore_Regeneration_Unavailable': 'This entry cannot be regenerated.',
    'ArchiveLore_Regeneration_UnhideSettingPath': 'Memory Books → General Settings → Token Saving (Hide/Unhide Messages) → "Unhide hidden messages for memory generation (runs /unhide X-Y)"',
    'ArchiveLore_Regeneration_NoVisibleTitle': 'No visible messages in the original range',
    'ArchiveLore_Regeneration_NoVisibleBody': 'Messages {{start}}-{{end}} are all hidden. Restore their visibility manually, or enable this setting: {{path}}. Then click Regenerate memory again.',
    'ArchiveLore_Regeneration_OpenGeneralSettings': 'Open General Settings',
    'ArchiveLore_Regeneration_WrongChat': 'This memory does not belong to the current chat. Open its source chat before regenerating it.',
    'ArchiveLore_Regeneration_Working': 'Regenerating memory...',
    'ArchiveLore_Regeneration_WorkingConsolidation': 'Regenerating consolidation...',
    'ArchiveLore_Regeneration_SingleResultRequired': 'Single Consolidation Analysis must generate exactly one consolidation.',
    'ArchiveLore_Regeneration_TargetChanged': 'The target entry changed while regeneration was running. Nothing was overwritten.',
    'ArchiveLore_Regeneration_SourceChanged': 'A source entry changed while regeneration was running. Nothing was overwritten.',
    'ArchiveLore_Regeneration_ChatChanged': 'The source chat messages changed while regeneration was running. Nothing was overwritten.',
    'ArchiveLore_Regeneration_Success': 'Memory regenerated successfully.',
    'ArchiveLore_Regeneration_Failed': 'Memory regeneration failed.',
    'ArchiveLore_Regeneration_LinkedWarningTitle': 'Linked copies will not be updated',
    'ArchiveLore_Regeneration_LinkedWarningBody': 'Approval replaces only the clicked entry. The following linked lorebooks are unchanged:',
    'ArchiveLore_Regeneration_GroupChoiceTitle': 'Regenerate linked group memory',
    'ArchiveLore_Regeneration_GroupChoiceBody': 'This group-chat memory has {{count}} linked character entries. What should be regenerated?',
    'ArchiveLore_Regeneration_GroupChoiceEntryOnly': 'Regenerate this entry only',
    'ArchiveLore_Regeneration_GroupChoiceAll': "Regenerate this entry and the characters' entries",
    'ArchiveLore_Regeneration_JobsQueuedMany': '{{count}} linked memory regeneration jobs queued.',
    'ArchiveLore_Regeneration_SuccessMany': '{{count}} linked memory entries regenerated successfully.',
    'ArchiveLore_Regeneration_ReviewDescription': 'Review the original and regenerated entry. Approval is required before anything is overwritten.',
    'ArchiveLore_Regeneration_Before': 'Before',
    'ArchiveLore_Regeneration_After': 'After',
    'ArchiveLore_Regeneration_Title': 'Title',
    'ArchiveLore_Regeneration_Content': 'Content',
    'ArchiveLore_Regeneration_Keywords': 'Keywords',
    'ArchiveLore_Regeneration_SemanticTitle': 'Semantic title',
    'ArchiveLore_Regeneration_FinalTitle': 'Final formatted title',
    'ArchiveLore_Regeneration_Approve': 'Approve replacement',

    // Main Settings Header
    'ArchiveLore_Settings': '📕 Memory Books',
    'ArchiveLore_HelpGuidesSummary': 'Help & Guides',
    'ArchiveLore_AIReferenceManualOption': 'Download the Memory Books AI Reference Manual, upload it to your preferred assistant, and ask it questions about Memory Books.',
    'ArchiveLore_DownloadAIReferenceManual': 'Download AI Reference Manual (.md)',
    'ArchiveLore_BrowseGuideLanguages': 'Browse the guide in other languages',

    // Scene Display
    'ArchiveLore_CurrentScene': 'Current Scene:',
    'ArchiveLore_Start': 'Start',
    'ArchiveLore_End': 'End',
    'ArchiveLore_Message': 'Message',
    'ArchiveLore_Messages': 'Messages',
    'ArchiveLore_Type': 'Type',
    'ArchiveLore_Clip_ButtonTitle': 'Clip highlighted text to Memory Book',
    'ArchiveLore_Clip_NoHighlightedText': 'Highlight text in the chat first, then click Clip.',
    'ArchiveLore_Clip_FloatingDisabled': 'Floating Clip button is disabled.',
    'ArchiveLore_Clip_SelectionOutsideChat': 'Selected text must be inside the chat.',
    'ArchiveLore_Clip_SelectionOutsideMessage': 'Select text inside the message you are clipping.',
    'ArchiveLore_Clip_OpenFailed': 'Failed to open Clip workflow.',
    'ArchiveLore_Clip_ModalTitle': 'Clip to Memory Book',
    'ArchiveLore_Clip_SelectedText': 'Selected text',
    'ArchiveLore_Clip_ExistingEntry': 'Existing clip entry',
    'ArchiveLore_Clip_CreateNewEntry': 'Create new clip entry',
    'ArchiveLore_Clip_Headline': 'Entry title / section headline',
    'ArchiveLore_Clip_NewHeadlinePlaceholder': 'New Clip Entry',
    'ArchiveLore_Clip_AlwaysInclude': 'Always include this entry',
    'ArchiveLore_Clip_ActivateByKeywords': 'Activate by keywords',
    'ArchiveLore_Clip_Keywords': 'Keywords',
    'ArchiveLore_Clip_CurrentContent': 'Current entry content',
    'ArchiveLore_Clip_UpdatedPreview': 'Updated entry preview',
    'ArchiveLore_Clip_SaveClip': 'Save Clip',
    'ArchiveLore_Clip_LongWarning': 'This clip entry is getting long. Long constant entries can waste context or crowd out more relevant memory. Review, edit, or compact it.',
    'ArchiveLore_Clip_CompactReview': 'Compaction',
    'ArchiveLore_Clip_ReplaceEntry': 'Replace with Compacted Version',
    'ArchiveLore_Clip_CopyCompactedText': 'Copy Compacted Draft',
    'ArchiveLore_Clip_SaveAnyway': 'Save Anyway',
    'ArchiveLore_Clip_ReviewEntry': 'Review Entry',
    'ArchiveLore_Clip_CompactWithAI': 'Compact Entry',
    'ArchiveLore_Clip_AddAnyway': 'Add Anyway',
    'ArchiveLore_Clip_DuplicateTitle': 'Duplicate Clip',
    'ArchiveLore_Clip_DuplicateMessage': 'This exact clip already exists in the selected entry.',
    'ArchiveLore_Clip_ConvertTitle': 'Convert Clip Entry',
    'ArchiveLore_Clip_ConvertMessage': 'This entry is marked as an STMB Clip entry but does not have the expected wrapper. Convert it to one wrapped section and preserve its current content?',
    'ArchiveLore_Clip_ConvertButton': 'Convert',
    'ArchiveLore_Clip_MultipleWrappersTitle': 'Multiple Clip Sections',
    'ArchiveLore_Clip_MultipleWrappersMessage': 'STMB Clip entries support one section per entry. Convert this entry to one section using the title-derived headline?',
    'ArchiveLore_Clip_ConvertOneSection': 'Convert to One Section',
    'ArchiveLore_Clip_LongEntryTitle': 'Long Clip Entry',
    'ArchiveLore_Clip_SaveSuccess': 'Clip saved to Memory Book.',
    'ArchiveLore_Clip_SaveFailed': 'Failed to save clip.',
    'ArchiveLore_Clip_OriginalContent': 'Original content',
    'ArchiveLore_Clip_CompactedContent': 'Compacted draft',
    'ArchiveLore_Clip_CopiedCompacted': 'Copied compacted text.',
    'ArchiveLore_Clip_ReplaceSuccess': 'Entry content replaced.',
    'ArchiveLore_Clip_CompactionFailed': 'Compaction request failed.',
    'ArchiveLore_Clip_CompactionEmpty': 'Compaction returned empty content.',
    'ArchiveLore_Compaction_Title': 'Compaction',
    'ArchiveLore_Compaction_Button': 'Compact Entry',
    'ArchiveLore_Compaction_Compacting': 'Compacting…',
    'ArchiveLore_Compaction_EditPrompt': 'Edit Compaction Prompt',
    'ArchiveLore_Compaction_PromptTitle': 'Compaction Prompt',
    'ArchiveLore_Compaction_DefaultPrompt': DEFAULT_COMPACTION_PROMPT_TEMPLATE,
    'ArchiveLore_Compaction_ResetPrompt': 'Reset to Default',
    'ArchiveLore_Compaction_SavePrompt': 'Save Prompt',
    'ArchiveLore_Compaction_SelectMemoryBook': 'Select a Memory Book...',
    'ArchiveLore_Compaction_MemoryBook': 'Memory Book',
    'ArchiveLore_Compaction_Profile': 'Compaction Profile',
    'ArchiveLore_Compaction_SelectProfile': 'Select a Compaction profile...',
    'ArchiveLore_Compaction_NoLorebooks': 'No Memory Books were found.',
    'ArchiveLore_Compaction_NoSelectedLorebook': 'Select a Memory Book to see eligible entries.',
    'ArchiveLore_Compaction_NoEligibleEntries': 'No entries eligible for Compaction were found in this Memory Book.',
    'ArchiveLore_Compaction_OriginalContent': 'Original content',
    'ArchiveLore_Compaction_CompactedDraft': 'Compacted draft',
    'ArchiveLore_Compaction_CopyDraft': 'Copy Compacted Draft',
    'ArchiveLore_Compaction_Replace': 'Replace with Compacted Version',
    'ArchiveLore_Compaction_Failed': 'Compaction failed.',
    'ArchiveLore_Compaction_Empty': 'Compaction returned empty content.',
    'ArchiveLore_Compaction_PromptMissingEntryContent': 'The Compaction prompt must include {{ENTRY_CONTENT}}.',
    'ArchiveLore_Compaction_TypeClip': 'Clip',
    'ArchiveLore_Compaction_TypeSidePrompt': 'SidePrompt',
    'ArchiveLore_Compaction_TypeMemory': 'Memory',
    "ArchiveLore_Extract_HiddenOnly": "Hidden only",
    "ArchiveLore_Extract_Hidden": "Hidden",
    "ArchiveLore_Extract_OutsideCount": "Outside displayed results: {{count}}",
    "ArchiveLore_Extract_UnfinishedEdit": "Finish or cancel the message edit, then refresh results.",
    "ArchiveLore_Extract_Stale": "The chat or selected messages changed. Refresh results to clear the selection and search again.",
    "ArchiveLore_Extract_SelectMessage": "Select message",
    "ArchiveLore_Extract_Previous": "Previous message",
    "ArchiveLore_Extract_Next": "Next message",
    "ArchiveLore_Extract_LoadedCount": "Displayed messages: {{count}} · Matching messages: {{total}}",
    "ArchiveLore_Extract_SearchButton": "Search",
    "ArchiveLore_Extract_LoadMore": "Load more",
    "ArchiveLore_Extract_SelectLoaded": "Select loaded results",
    "ArchiveLore_Extract_ClearSelection": "Clear selection",
    "ArchiveLore_Extract_Refresh": "Refresh results",
    "ArchiveLore_Extract_FullChat": "Searches the full current chat, including hidden messages. Selections are kept across searches.",
    'ArchiveLore_TopicalClip_Title': 'Topical Clip',
    'ArchiveLore_TopicalClip_EditFormat': 'Edit Topical Format',
    'ArchiveLore_TopicalClip_DisabledTargetHelp': 'Updating a disabled clip enables it when saved.',
    'ArchiveLore_CombineClips_EditFormat': 'Edit Combined Format',
    'ArchiveLore_CombineClips_EditPrompt': 'Edit Combine Clips Prompt',
    'ArchiveLore_CombineClips_PromptHelp': 'Use {{SOURCE_CLIPS}} exactly once. {{TITLE}} is optional.',
    'ArchiveLore_CombineClips_PromptRequired': 'The Combine Clips prompt must contain {{SOURCE_CLIPS}} exactly once.',
    'ArchiveLore_Clip_FormatHelp': 'Use {{CONTENT}} exactly once. {{TITLE}} is optional.',
    'ArchiveLore_Clip_FormatRequired': 'The format must contain {{CONTENT}} exactly once.',
    'ArchiveLore_Clip_FormatPreview': 'Preview',
    'ArchiveLore_Clip_SaveTemplate': 'Save',
    'ArchiveLore_Clip_ShowDisabled': 'Show disabled clips',
    'ArchiveLore_Clip_OutletNameRequired': 'Enter an Outlet Name.',
    'ArchiveLore_TopicalClip_Button': 'Create Topical Clip',
    'ArchiveLore_TopicalClip_Description': 'Create or update a focused Clip-style memory entry about one topic.',
    'ArchiveLore_TopicalClip_OpenFailed': 'Failed to open Topical Clip',
    'ArchiveLore_TopicalClip_Mode': 'Mode',
    'ArchiveLore_TopicalClip_CreateNew': 'Create new Topical Clip',
    'ArchiveLore_TopicalClip_UpdateExisting': 'Update existing entry',
    'ArchiveLore_TopicalClip_SourceMemoryBook': 'Source Memory Book',
    'ArchiveLore_TopicalClip_Topic': 'Topic',
    'ArchiveLore_TopicalClip_Keywords': 'Keywords',
    'ArchiveLore_TopicalClip_KeywordsHelp': 'Saving updates this entry’s activation keywords. Empty keywords are filled from Topic.',
    'ArchiveLore_TopicalClip_TargetEntry': 'Entry to update',
    'ArchiveLore_TopicalClip_Profile': 'Generation Profile',
    'ArchiveLore_TopicalClip_EditPrompt': 'Edit Topical Clip Prompt',
    'ArchiveLore_TopicalClip_PromptTitle': 'Topical Clip Prompt',
    'ArchiveLore_TopicalClip_DefaultPrompt': DEFAULT_TOPICAL_CLIP_PROMPT_TEMPLATE,
    'ArchiveLore_TopicalClip_ModeCreate': 'create',
    'ArchiveLore_TopicalClip_ModeUpdate': 'update',
    'ArchiveLore_TopicalClip_SourceMemoryStart': '=== SOURCE MEMORY {{number}} ===',
    'ArchiveLore_TopicalClip_SourceMemoryEnd': '=== END SOURCE MEMORY {{number}} ===',
    'ArchiveLore_TopicalClip_SourceUid': 'UID',
    'ArchiveLore_TopicalClip_SourceTitle': 'Title',
    'ArchiveLore_TopicalClip_SourceKeywords': 'Keywords',
    'ArchiveLore_TopicalClip_SourceContent': 'Content',
    'ArchiveLore_Consolidation_KeywordPrompt': DEFAULT_CONSOLIDATION_KEYWORD_PROMPT,
    'ArchiveLore_Consolidation_KeywordSummaryStart': '=== {{tier}} SUMMARY ===',
    'ArchiveLore_Consolidation_KeywordSummaryEnd': '=== END SUMMARY ===',
    'ArchiveLore_Consolidation_KeywordRepair': 'Return ONLY a JSON array of 15-30 strings.',
    'ArchiveLore_Consolidation_ChronologyGap': 'Chronology gap',
    'ArchiveLore_Consolidation_AcceptedSummariesStart': '=== ACCEPTED {{tier}} SUMMARIES (CANON — DO NOT REWRITE, DO NOT DUPLICATE) ===',
    'ArchiveLore_Consolidation_AcceptedSummariesEnd': '=== END ACCEPTED {{tier}} SUMMARIES ===',
    'ArchiveLore_Consolidation_PreviousSummaryStart': '=== PREVIOUS {{tier}} (CANON — DO NOT REWRITE, DO NOT INCLUDE IN YOUR NEW SUMMARY) ===',
    'ArchiveLore_Consolidation_PreviousSummaryEnd': '=== END PREVIOUS {{tier}} ===',
    'ArchiveLore_Consolidation_SourceEntriesStart': '=== {{tier}} ===',
    'ArchiveLore_Consolidation_SourceEntriesEnd': '=== END {{tier}} ===',
    'ArchiveLore_Consolidation_SourceEntryEnd': '=== end {{tier}} {{number}} ===',
    'ArchiveLore_Consolidation_TitleLabel': 'Title',
    'ArchiveLore_Consolidation_NoteLabel': 'Note',
    'ArchiveLore_Consolidation_ContentsLabel': 'Contents',
    'ArchiveLore_Consolidation_JsonRepair': 'Return ONLY the JSON object, nothing else. Ensure arrays and commas are valid.',
    'ArchiveLore_PromptFrame_AdditionalContextStart': '=== ADDITIONAL CONTEXT FOR REFERENCE ===',
    'ArchiveLore_PromptFrame_AdditionalContextEnd': '=== END ADDITIONAL CONTEXT FOR REFERENCE ===',
    'ArchiveLore_PromptFrame_ReferenceLabel': 'Reference {{number}} - {{title}}:',
    'ArchiveLore_PromptFrame_UnknownSpeaker': 'Unknown',
    'ArchiveLore_PromptFrame_PreviousMemoryContextStart': '=== PREVIOUS SCENE CONTEXT (DO NOT PROCESS) ===',
    'ArchiveLore_PromptFrame_PreviousMemoryContextInstruction': 'These are previous memories for context only. Do NOT include them in your new memory:',
    'ArchiveLore_PromptFrame_ContextLabel': 'Context {{number}} - {{title}}:',
    'ArchiveLore_PromptFrame_KeywordsLabel': 'Keywords',
    'ArchiveLore_PromptFrame_PreviousMemoryContextEnd': '=== END PREVIOUS SCENE CONTEXT - PROCESS ONLY THE SCENE BELOW ===',
    'ArchiveLore_PromptFrame_SceneTranscriptStart': '=== SCENE TRANSCRIPT ===',
    'ArchiveLore_PromptFrame_SceneTranscriptEnd': '=== END SCENE ===',
    'ArchiveLore_PromptFrame_SidePriorEntryStart': '=== PRIOR ENTRY ===',
    'ArchiveLore_PromptFrame_SidePreviousContextStart': '=== PREVIOUS SCENE CONTEXT (DO NOT PROCESS) ===',
    'ArchiveLore_PromptFrame_SidePreviousContextInstruction': 'These are previous memories for context only. Do NOT include them in your new output.',
    'ArchiveLore_PromptFrame_SidePreviousContextEnd': '=== END PREVIOUS SCENE CONTEXT ===',
    'ArchiveLore_PromptFrame_SideSceneTextStart': '=== SCENE TEXT ===',
    'ArchiveLore_PromptFrame_SideResponseFormatStart': '=== RESPONSE FORMAT ===',
    'ArchiveLore_SidePrompt_PlaceholderPrompt': 'This is a placeholder prompt.',
    'ArchiveLore_GroupConsolidation_GapPrompt': 'Some summaries are omitted because {{characterName}} did not participate in them. Treat each omission as a chronological gap, not as context the listed character or characters should know.',
    'ArchiveLore_GroupConsolidation_GapTitle': 'Skipped summaries before {{number}}',
    'ArchiveLore_TopicalClip_PromptMissingSourceMemories': 'The Topical Clip prompt must include {{SOURCE_MEMORIES}}.',
    'ArchiveLore_TopicalClip_GenerateDraft': 'Generate Draft',
    'ArchiveLore_TopicalClip_Save': 'Save Topical Clip',
    'ArchiveLore_TopicalClip_Draft': 'Generated draft',
    'ArchiveLore_TopicalClip_NoMemories': 'No STMB memory entries were found in this Memory Book.',
    'ArchiveLore_TopicalClip_EmptyTopic': 'Topic is required.',
    'ArchiveLore_TopicalClip_EmptyKeywords': 'Keywords are required.',
    'ArchiveLore_TopicalClip_NoTargetEntry': 'Choose an entry to update.',
    'ArchiveLore_TopicalClip_EmptyDraft': 'Generated draft is empty.',
    'ArchiveLore_TopicalClip_SaveSuccess': 'Topical Clip saved to Memory Book.',
    'ArchiveLore_TopicalClip_UpdateSuccess': 'Topical Clip entry updated.',
    'ArchiveLore_TopicalClip_SaveFailed': 'Failed to save Topical Clip.',
    'ArchiveLore_TopicalClip_DuplicateCreateTitle': 'An entry with this title already exists. Choose update mode or use a different topic/title.',
    'ArchiveLore_TopicalClip_Failed': 'Topical Clip generation failed.',
    'ArchiveLore_TopicalClip_NoNewMemories': 'No new STMB memory entries were found for this Topical Clip.',
    'ArchiveLore_TopicalClip_RebuildAll': 'Rebuild from all source memories',
    'ArchiveLore_TopicalClip_UseSelectedMemories': 'Use only selected memories',
    'ArchiveLore_TopicalClip_SourceMemoryPicker': 'Source memories',
    'ArchiveLore_TopicalClip_NoSelectedMemories': 'Select at least one source memory.',
    'ArchiveLore_TopicalClip_MetadataMissing': 'This entry has no Topical Clip run history. The first update will use all eligible source memories.',
    'ArchiveLore_TopicalClip_Diagnostics': 'Eligible source memories: {{eligible}}. Source memories to use: {{used}}. Token warning threshold: {{threshold}}.',
    'ArchiveLore_TopicalClip_EstimatedTokens': 'Estimated request tokens: {{tokens}}. Eligible source memories: {{eligible}}. Source memories to use: {{used}}. Token warning threshold: {{threshold}}.',
    'ArchiveLore_TopicalClip_TokenWarningTitle': 'Topical Clip token warning',
    'ArchiveLore_TopicalClip_TokenWarningMessage': 'This Topical Clip request is estimated at {{tokens}} tokens, above the warning threshold of {{threshold}}. Eligible source memories: {{eligible}}. Source memories to use: {{used}}.',
    'ArchiveLore_TopicalClip_TokenWarningAdvice': 'Raise the token warning threshold in settings, reduce source memories later, or allow this one run to continue.',
    'ArchiveLore_TopicalClip_RunOnceAnyway': 'Run Once Anyway',
    'ArchiveLore_TopicalClip_DraftReady': 'Draft generated. Review and edit before saving.',
    'ArchiveLore_TopicalClip_TargetChanged': 'The selected Clip changed after draft generation.',
    'ArchiveLore_TopicalClip_TargetChangedTitle': 'Selected Clip changed',
    'ArchiveLore_TopicalClip_TargetChangedMessage': 'The selected Clip changed after this draft was generated. Create a new Topical Clip entry instead, or abort without saving.',
    'ArchiveLore_TopicalClip_CreateNewInstead': 'Create New Entry',
    'ArchiveLore_Entry': 'Entry',
    'ArchiveLore_Tokens': 'Tokens',
    'ArchiveLore_Action': 'Action',
    'ArchiveLore_Jobs_Title': 'Memory Books Jobs',
    'ArchiveLore_Jobs_Memory': 'Memory',
    'ArchiveLore_Jobs_Consolidation': 'Consolidation',
    'ArchiveLore_Jobs_SidePrompt': 'Side Prompt',
    'ArchiveLore_Jobs_Queued': 'Queued',
    'ArchiveLore_Jobs_Running': 'Running',
    'ArchiveLore_Jobs_CapturingScene': 'Capturing scene',
    'ArchiveLore_Jobs_AssemblingPrompt': 'Assembling prompt',
    'ArchiveLore_Jobs_Generating': 'Generating',
    'ArchiveLore_Jobs_AwaitingApproval': 'Awaiting approval',
    'ArchiveLore_Jobs_NeedsReview': 'Needs review',
    'ArchiveLore_Jobs_Saving': 'Saving',
    'ArchiveLore_Jobs_PostSave': 'Post-save',
    'ArchiveLore_Jobs_PostSaveRunningSidePrompts': 'Running after-memory side prompts',
    'ArchiveLore_Jobs_Completed': 'Completed',
    'ArchiveLore_Jobs_Failed': 'Failed',
    'ArchiveLore_Jobs_Blocked': 'Blocked',
    'ArchiveLore_Jobs_Skipped': 'Skipped',
    'ArchiveLore_Jobs_Canceled': 'Canceled',
    'ArchiveLore_Jobs_ActiveSummary': '{{count}} active job(s)',
    'ArchiveLore_Jobs_ReviewSummary': '{{count}} need review',
    'ArchiveLore_Jobs_NoActive': 'No active jobs',
    'ArchiveLore_Jobs_DismissCompleted': 'Dismiss completed',
    'ArchiveLore_Jobs_Empty': 'No Memory Books jobs.',
    'ArchiveLore_Jobs_Cancel': 'Cancel',
    'ArchiveLore_Jobs_Retry': 'Retry',
    'ArchiveLore_Jobs_RetryAll': 'Retry All',
    'ArchiveLore_Jobs_RetryMemory': 'Retry Memory',
    'ArchiveLore_Jobs_Lorebook': 'Lorebook',
    'ArchiveLore_Jobs_MessageRange': 'Messages — Start: {{start}} · End: {{end}}',
    'ArchiveLore_Jobs_MemoryQueued': 'Memory job queued.',
    'ArchiveLore_Jobs_ConsolidationQueued': 'Consolidation job queued.',
    'ArchiveLore_Jobs_FinishBeforeChatChangeWarning': 'Let Memory Books jobs finish before changing chats. Auto-memory and auto-consolidation prompts are only reliable in the current chat.',
    'ArchiveLore_Jobs_ChatChangedActiveWarning': 'Memory Books jobs are still active. Auto-memory and auto-consolidation prompts may not run until you return or another trigger occurs.',
    'ArchiveLore_Jobs_TopInfoBarMissingNotice': 'Chat Top Bar is either disabled or not installed.\n\nThe optional Memory Books job queue uses Chat Top Bar to show the Jobs button and queue drawer. Chat Top Bar is an official SillyTavern extension by Cohee1207.\n\nInstall or enable Chat Top Bar to use job queueing. If you do not want to use Chat Top Bar, STMB will still work normally; only the job queue function will be unavailable.\n\nOfficial extension:\nhttps://github.com/SillyTavern/Extension-TopInfoBar',
    'ArchiveLore_Jobs_TopInfoBarInstall': 'Install Chat Top Bar',
    'ArchiveLore_Jobs_TopInfoBarMissingDismiss': 'Dismiss and never show this notification again.',
    'ArchiveLore_Clip_ReviewEntriesTitle': 'Compaction',
    'ArchiveLore_Clip_NoReviewableEntries': 'No STMB Clip or SidePrompt entries were found in the current Memory Book.',
    'ArchiveLore_Clip_ErrorEmptyHeadline': 'Entry title / section headline cannot be empty.',
    'ArchiveLore_Clip_ErrorInvalidHeadlineControl': 'Entry title / section headline cannot contain newlines or control characters.',
    'ArchiveLore_Clip_ErrorInvalidHeadlineSuffix': 'Entry title / section headline cannot contain [STMB Clip].',
    'ArchiveLore_Clip_ErrorInvalidHeadlineMarker': 'Entry title / section headline cannot contain ===.',
    'ArchiveLore_Clip_ErrorEmptySelectedText': 'Selected text cannot be empty.',
    'ArchiveLore_Clip_ErrorMissingEndMarker': 'Expected clip end marker was not found.',
    'ArchiveLore_Clip_ErrorDuplicateTitle': 'A clip entry with this title already exists.',
    'ArchiveLore_Clip_ErrorEntryNotFound': 'Selected clip entry was not found.',
    'ArchiveLore_Clip_ErrorKeywordsRequired': 'Keyword-activated clip entries require at least one keyword.',
    'ArchiveLore_Clip_ErrorCreateEntryFailed': 'Failed to create clip entry.',
    'ArchiveLore_EstimatedTokens': 'Estimated tokens',
    'ArchiveLore_MostlyHiddenSceneWarning': 'More than 50% of the messages in this scene are hidden. Please ensure that the scene selection is correct.',
    'ArchiveLore_NoSceneMarkers': 'No scene markers set. Use the chevron buttons in chat messages to mark start (►) and end (◄) points.',
    'ArchiveLore_NoVisibleMessages': 'The selected scene contains only hidden messages. Was this scene previously processed? Either unhide the messages or enable "Unhide hidden messages for memory generation" in General Settings.',

    // Memory Status
    'ArchiveLore_MemoryStatus': 'Memory Status',
    'ArchiveLore_ProcessedUpTo': 'Processed up to message',
    'ArchiveLore_LastProcessedManuallySet': 'last processed message manually set to',
    'ArchiveLore_NoMemoriesProcessed': 'No memories have been processed for this chat yet',
    'ArchiveLore_SinceVersion': '(since updating to version 3.6.2 or higher.)',
    'ArchiveLore_AutoSummaryNote': 'Please note that Auto-Summary requires you to "prime" every chat with at least one manual memory. After that, summaries will be made automatically.',
    
    // /archive-lore-set-highest command
    'ArchiveLore_Slash_SetHighest_Help': 'Manually set the highest processed message index for this chat. Usage: /archive-lore-set-highest <N|none>',
    'ArchiveLore_Slash_SetHighest_ArgDesc': 'Message index (0-based) or "none" to reset',
    'ArchiveLore_SetHighest_MissingArg': 'Missing argument. Use: /archive-lore-set-highest <N|none>',
    'ArchiveLore_SetHighest_InvalidArg': 'Invalid argument. Use: /archive-lore-set-highest <N|none>',
    'ArchiveLore_SetHighest_NoMessages': 'There are no messages in this chat yet.',
    'ArchiveLore_SetHighest_Cleared': 'Last processed message cleared (no memories processed).',
    'ArchiveLore_SetHighest_OutOfRange': 'Message IDs out of range. Valid range: 0-{{max}}',
    'ArchiveLore_SetHighest_Clamped': 'Highest message is {{max}}, so last message processed has been set to {{max}}.',
    'ArchiveLore_SetHighest_SetTo': 'Last processed message manually set to #{{value}}.',
    'ArchiveLore_Slash_Stop_Help': 'Stop all in-flight STMB generation everywhere. Usage: /archive-lore-stop',
    'ArchiveLore_Stop_Stopped': 'STMB generation manually stopped by user.',
    'ArchiveLore_Stop_None': 'STMB stop issued, but no generation is in progress.',

    // Preferences Section
    'ArchiveLore_Preferences': 'General Settings',
    'ArchiveLore_AlwaysUseDefault': 'Always use default profile (no confirmation prompt)',
    'ArchiveLore_ShowMemoryPreviews': 'Show memory previews',
    'ArchiveLore_ShowMemoryPreviewsTooltip': 'Shows previews for memories and side prompts returned from the AI.',
    'ArchiveLore_ShowNotifications': 'Show notifications',
    'ArchiveLore_ShowFloatingClipButton': 'Show floating Clip button when text is highlighted',
    'ArchiveLore_MemoryBoundaryMode': 'Memory boundary indicator',
    'ArchiveLore_MemoryBoundaryModeDesc': 'Show a chat divider, a jump button, or both at the Memory Books processed boundary.',
    'ArchiveLore_MemoryBoundaryModeOff': 'Off',
    'ArchiveLore_MemoryBoundaryModeDivider': 'Memory boundary',
    'ArchiveLore_MemoryBoundaryModeButton': 'Jump button',
    'ArchiveLore_MemoryBoundaryModeBoth': 'Memory boundary + jump button',
    'ArchiveLore_MemoryBoundaryLabel': 'Memory Books boundary',
    'ArchiveLore_JumpToUnprocessedMemory': 'Jump to first unprocessed message',
    'ArchiveLore_NoMemoriesProcessedYet': 'No memories have been processed for this chat yet.',
    'ArchiveLore_TargetNotRendered': 'Highest memory is #{{messageId}}. Scroll up or load more messages to reach it.',
    'ArchiveLore_UnhideBeforeMemory': 'Unhide hidden messages for memory generation (runs /unhide X-Y)',

    // Manual Mode
    'ArchiveLore_EnableManualMode': 'Enable Manual Lorebook Mode',
    'ArchiveLore_ManualModeDesc': 'When enabled, you must specify a lorebook for memories instead of using the one bound to the chat.',

    // Auto-Create Lorebook
    'ArchiveLore_AutoCreateLorebook': 'Auto-create lorebook if none exists',
    'ArchiveLore_AutoCreateLorebookDesc': 'When enabled, automatically creates and binds a lorebook to the chat if none exists.',
    'ArchiveLore_CopyMemoryBooksOnBranch': 'Copy Memory Books when branching',
    'ArchiveLore_CopyMemoryBooksOnBranchDesc': 'When enabled, new chat branches receive independent copies of their active chat-bound or manual Memory Books.',
    'ArchiveLore_BranchCopySuccess': 'Created and bound branch Memory Book "{{name}}".',
    'ArchiveLore_BranchCopySuccessMultiple': 'Created and bound {{count}} branch Memory Books for "{{chat}}".',
    'ArchiveLore_BranchCopyNoBinding': 'Branch created, but no active Memory Book was bound, so nothing was copied.',
    'ArchiveLore_BranchCopyFailed': 'Could not copy Memory Books for the new branch. Its Memory Book bindings were cleared to protect the originals: {{message}}',
    'ArchiveLore_BranchCopyLoadFailed': 'Memory Book "{{name}}" could not be loaded.',
    'ArchiveLore_BranchCopyCreateFailed': 'Memory Book copy "{{name}}" was not created.',
    'ArchiveLore_BranchCopyWorking': 'Copying branch Memory Books. Please do not switch chats until this finishes.',
    'ArchiveLore_BranchCopyChatChanged': 'Branch Memory Book copying stopped because the active chat changed.',
    'ArchiveLore_LorebookNameTemplate': 'Lorebook Name Template:',
    'ArchiveLore_LorebookNameTemplateDesc': 'Template for auto-created lorebook names. Supports {{char}}, {{user}}, {{chat}} placeholders.',
    'ArchiveLore_LorebookNameTemplatePlaceholder': 'LTM - {{char}} - {{chat}}',

    // Lorebook Configuration
    'ArchiveLore_CurrentLorebookConfig': 'Current Lorebook Configuration',
    'ArchiveLore_Mode': 'Mode:',
    'ArchiveLore_ActiveLorebook': 'Active Lorebook:',
    'ArchiveLore_NoneSelected': 'None selected',
    'ArchiveLore_UsingChatBound': 'Using chat-bound lorebook',
    'ArchiveLore_NoChatBound': 'No chat-bound lorebook. Memories will require lorebook selection.',
    'ArchiveLore_NoManualLorebookSelected': 'No manual lorebook is currently selected for this chat.',
    'ArchiveLore_NoChatLorebookSelected': 'No chat-bound lorebook is currently selected.',
    'ArchiveLore_CreateLorebookToContinue': 'Create a new lorebook to continue.',
    'ArchiveLore_NoExistingLorebooksAvailable': 'No existing lorebooks are available to select.',
    'ArchiveLore_MemoryLorebookMissingTitle': 'Memory Lorebook Missing',
    'ArchiveLore_CreateNewLorebookButton': 'Create New Lorebook',
    'ArchiveLore_SelectExistingLorebookButton': 'Select Existing Lorebook',
    'ArchiveLore_LorebookRecoveryCancelled': 'Lorebook recovery cancelled.',
    'ArchiveLore_UnableToResolveValidLorebook': 'Unable to resolve a valid lorebook.',
    'ArchiveLore_Error_NoValidLorebookAvailable': 'No valid lorebook available.',
    'ArchiveLore_Clear': 'Clear',
    'ArchiveLore_GroupCharacterLorebooks': 'Group Character Lorebooks',
    'ArchiveLore_GroupChatSettings': 'Group Chat',
    'ArchiveLore_CharacterAwareMemories': 'character-aware memories',
    'ArchiveLore_CharacterAwareMemoriesTooltip': 'Filter group-chat memories to participating characters. When unchecked, use ordinary single-book processing without character filters, participant selection, character copies, or separate group/character prompts. Existing entries keep their filters until rewritten.',
    'ArchiveLore_SeparateGroupSidePrompts': 'Use separate group side prompts',
    'ArchiveLore_SeparateGroupSidePromptsTooltip': 'Use the group side-prompt default for automatic runs. When unchecked, inherit the solo default. Explicit per-chat selections still apply. Independent of character-aware memories.',
    'ArchiveLore_CharacterAwareDisabled': 'Disabled and not applied because ‘character-aware memories’ is unchecked in General Settings.',
    'ArchiveLore_SeparateGroupSidePromptsDisabled': 'Disabled and not applied because ‘Use separate group side prompts’ is unchecked in General Settings.',
    'ArchiveLore_GroupCharacterLorebooksDesc': 'Select a lorebook for every group member. The same character lorebook may be selected more than once. If STLO is available, separate character books also receive speaking filters; clearing a selection retains any existing STLO filter.',
    'ArchiveLore_GroupCharacterLorebooksRequiresSTLO': 'Individual lorebook designation requires SillyTavern-LorebookOrdering.',
    'ArchiveLore_GroupLorebooksNoMembers': 'No group members are available for manual lorebook setup.',
    'ArchiveLore_GroupManualLorebooksIncomplete': 'Group manual lorebooks are incomplete: {{details}}',
    'ArchiveLore_GroupManualLorebookMissing': '{{name}}: no lorebook selected',
    'ArchiveLore_GroupManualLorebookDeleted': '{{name}}: "{{lorebookName}}" not found',
    'ArchiveLore_GroupManualLorebookCanonicalConflict': '{{name}}: the group Memory Book "{{lorebookName}}" cannot also be a character Memory Book',
    'ArchiveLore_GroupCharacterLorebookStloSyncFailed': 'Failed to update STLO character filters for "{{lorebookName}}": {{message}}',
    'ArchiveLore_CharacterLorebookUnavailableGroupBook': 'Unavailable group Memory Book: {{name}}',
    'ArchiveLore_GroupMemberLorebookSet': '{{name}} manual lorebook set to "{{lorebookName}}"',
    'ArchiveLore_GroupMemberLorebookCleared': '{{name}} manual lorebook cleared',
    'ArchiveLore_GroupMemberLorebookClearedStloRetained': '{{name}} manual lorebook cleared. Its STLO character filter was retained; remove it in STLO if it is no longer needed.',
    'ArchiveLore_ManualLorebookUnavailableCharacterBook': 'Unavailable character Memory Book: {{name}}',
    'ArchiveLore_ManualLorebookCharacterConflict': 'A character Memory Book cannot also be the main group Memory Book.',
    'ArchiveLore_PleaseSelectGroupLorebookForManualMode': 'Please select a group lorebook for manual mode',
    'ArchiveLore_GroupParticipants_Title': 'Confirm memory participants',
    'ArchiveLore_GroupParticipants_Desc': 'Select the characters this memory applies to. If none are selected, it will apply to every group character.',
    'ArchiveLore_GroupParticipants_DetectionFailed': 'Automatic participant detection failed for this scene. Confirm which group characters were present before proceeding.',
    'ArchiveLore_GroupParticipants_AutoAccept': 'Automatically accept detected participants in future',
    'ArchiveLore_GroupConsolidation_PartialTitle': 'Some lorebooks are below the threshold',
    'ArchiveLore_GroupConsolidation_PartialDesc': 'Some bound lorebooks do not have enough eligible entries to create a {{targetLabel}}. Continue with the ready lorebooks?',
    'ArchiveLore_GroupConsolidation_CreatedMany': 'Created {{count}} consolidated summaries across bound lorebooks.',
    'ArchiveLore_GroupConsolidation_PreviewSingleWarning': 'Consolidation previews currently review the group lorebook only. Disable previews or enable background jobs to process all bound lorebooks together.',
    'ArchiveLore_GroupConsolidation_RemainingCanceled': 'Remaining consolidation canceled.',
    'ArchiveLore_Jobs_ConsolidationQueuedMany': '{{count}} consolidation jobs queued.',
    'ArchiveLore_Ready': 'Ready',
    'ArchiveLore_Skipped': 'Skipped',
    'ArchiveLore_Continue': 'Continue',

    // Scene Options
    'ArchiveLore_AllowSceneOverlap': 'Allow scene overlap',
    'ArchiveLore_AllowSceneOverlapTooltip': 'By default, STMB avoids message ID overlap between memories. Select this box to skip that check.',
    'ArchiveLore_AllowSceneOverlapDesc': 'Check this box to skip checking for overlapping memories/scenes.',
    'ArchiveLore_RefreshEditor': 'Refresh lorebook editor after adding memories',
    'ArchiveLore_MaxTokens': 'Max Response Tokens:',
    'ArchiveLore_MaxTokensDesc': 'Maximum number of tokens to use for memory summaries. Enter \'0\' to default to Chat Completion preset settings.',

    // Auto-Summary
    'ArchiveLore_AutoSummaryEnabled': 'Auto-create memory summaries',
    'ArchiveLore_AutoSummaryDesc': 'Automatically run /archive-lore-nextmemory after a specified number of messages.',
    'ArchiveLore_AutoSummaryWarnTooltip': 'Warning: enabling Auto-Summary may create one large memory from the existing backlog. Use /archive-lore-set-highest <N|none> to control the baseline.',
    'ArchiveLore_AutoSummaryInterval': 'Auto-Summary Interval:',
    'ArchiveLore_AutoSummaryIntervalDesc': 'Number of messages after which to automatically create a memory summary.',
    'ArchiveLore_AutoSummaryBuffer': 'Auto-Summary Buffer:',
    'ArchiveLore_AutoSummaryBufferDesc': 'Delay auto-summary by X messages (belated generation). Default 2, max 50.',
    'ArchiveLore_AutoConsolidationEnabled': 'Prompt for consolidation when a tier is ready',
    'ArchiveLore_AutoConsolidationDesc': 'Shows a yes/no prompt when any selected summary tier has enough eligible source entries. Uses each tier\'s saved minimum.',
    'ArchiveLore_AutoConsolidationTier': 'Auto-Consolidation Tiers:',
    'ArchiveLore_AutoConsolidationTierDesc': 'Choose which summary tiers should trigger the confirmation prompt.',
    'ArchiveLore_AutoConsolidationTierPlaceholder': 'Select tiers…',
    'ArchiveLore_AutoConsolidationPrompt_Title': 'Consolidation Available',
    'ArchiveLore_AutoConsolidationPrompt_Body': 'You now have {{count}} eligible {{sourcePlural}}. That meets the minimum of {{min}} needed to create a {{targetLabel}}.',
    'ArchiveLore_AutoConsolidationPrompt_Question': 'Open Consolidate Memories now?',
    'ArchiveLore_OpenConsolidation': 'Open Consolidation',
    'ArchiveLore_Later': 'Later',

    // Auto-Summary Popup and Messages
    'ArchiveLore_AutoSummaryReadyTitle': 'Auto-Summary Ready',
    'ArchiveLore_AutoSummaryNoAssignedLorebook': 'Auto-summary is enabled but there is no assigned lorebook for this chat.',
    'ArchiveLore_AutoSummarySelectOrPostponeQuestion': 'Would you like to select a lorebook for memory storage, or postpone this auto-summary?',
    'ArchiveLore_PostponeLabel': 'Postpone for how many messages?',
    'ArchiveLore_Postpone10': '10 messages',
    'ArchiveLore_Postpone20': '20 messages',
    'ArchiveLore_Postpone30': '30 messages',
    'ArchiveLore_Postpone40': '40 messages',
    'ArchiveLore_Postpone50': '50 messages',
    'ArchiveLore_Button_SelectLorebook': 'Select Lorebook',
    'ArchiveLore_Button_Postpone': 'Postpone',
    'ArchiveLore_Error_NoLorebookSelectedForAutoSummary': 'No lorebook selected for auto-summary.',
    'ArchiveLore_Info_AutoSummaryPostponed': 'Auto-summary postponed for {{count}} messages.',
    'ArchiveLore_Error_NoLorebookForAutoSummary': 'No lorebook available for auto-summary.',
    'ArchiveLore_Error_SelectedLorebookNotFound': 'Selected lorebook "{{name}}" not found.',
    'ArchiveLore_Error_FailedToLoadSelectedLorebook': 'Failed to load the selected lorebook.',

    // Memory Count Options
    'ArchiveLore_DefaultMemoryCount': 'Default Previous Memories Count:',
    'ArchiveLore_DefaultMemoryCountDesc': 'Default number of previous memories to include as context when creating new memories.',
    'ArchiveLore_MemoryCount0': 'None (0 memories)',
    'ArchiveLore_MemoryCount1': 'Last 1 memory',
    'ArchiveLore_MemoryCount2': 'Last 2 memories',
    'ArchiveLore_MemoryCount3': 'Last 3 memories',
    'ArchiveLore_MemoryCount4': 'Last 4 memories',
    'ArchiveLore_MemoryCount5': 'Last 5 memories',
    'ArchiveLore_MemoryCount6': 'Last 6 memories',
    'ArchiveLore_MemoryCount7': 'Last 7 memories',

    // Auto-Hide Options
    'ArchiveLore_AutoHideMode': 'Auto-hide messages after adding memory:',
    'ArchiveLore_AutoHideModeDesc': 'Choose what messages to automatically hide after creating a memory.',
    'ArchiveLore_AutoHideNone': 'Do not auto-hide',
    'ArchiveLore_AutoHideAll': 'Auto-hide all messages up to the last memory',
    'ArchiveLore_AutoHideLast': 'Auto-hide only messages in the last memory',

    // Unhidden Count
    'ArchiveLore_UnhiddenCount': 'Messages to leave unhidden:',
    'ArchiveLore_UnhiddenCountDesc': 'Number of recent messages to leave visible when auto-hiding (0 = hide all up to scene end)',
    'ArchiveLore_TokenSaving': 'Token Saving (Hide/Unhide Messages)',

    // Automatic Memories
    'ArchiveLore_AutoMemory': 'Automatic Memories',

    // Token Warning
    'ArchiveLore_TokenWarning': 'Token Warning Threshold:',
    'ArchiveLore_TokenWarningDesc': 'Show confirmation dialog when estimated total tokens to be sent to the AI exceed this threshold. Default: 30,000',

    // Title Format
    'ArchiveLore_TitleFormat': 'Memory Title Format:',
    'ArchiveLore_CustomTitleFormat': 'Custom Title Format...',
    'ArchiveLore_EnterCustomFormat': 'Enter custom format',
    'ArchiveLore_TitleFormatDesc': 'Use [0], [00], [000] for auto-numbering. Available: {{title}}, {{scene}}, {{char}}, {{groupname}}, {{present}}, {{user}}, {{messages}}, {{profile}}, {{date}}, {{time}}',

    // Profiles
    'ArchiveLore_Profiles': 'Memory Profiles:',
    'ArchiveLore_Profile_CurrentST': 'Current SillyTavern Settings',
    'ArchiveLore_Default': '(Default)',
    'ArchiveLore_ProfileSettings': 'Profile Settings:',
    'ArchiveLore_Provider': 'Provider',
    'ArchiveLore_Model': 'Model',
    'ArchiveLore_Temperature': 'Temperature',
    'ArchiveLore_ViewPrompt': 'View Prompt',
    'ArchiveLore_ProfileActions': 'Profile Actions:',
    'ArchiveLore_extraFunctionButtons': 'Import/Export Profiles:',
    'ArchiveLore_promptManagerButtons': 'Settings',
    'ArchiveLore_PromptManagerButtonsHint': 'Use the buttons below to explore customization options.',
    'ArchiveLore_FailedToOpenSettings': 'Failed to open settings',
    'ArchiveLore_FailedToOpenAutomaticMemoriesSettings': 'Failed to open Automatic Memories settings',

    // Confirmation Popup
    'ArchiveLore_CreateMemory': 'Create Memory',
    'ArchiveLore_ScenePreview': 'Scene Preview:',
    'ArchiveLore_UsingProfile': 'Using Profile',
    'ArchiveLore_LargeSceneWarning': 'Large scene',
    'ArchiveLore_MayTakeTime': 'may take some time to process.',
    'ArchiveLore_AdvancedOptionsHint': 'Click "Advanced Options" to customize prompt, context memories, or API settings.',

    // Advanced Options Popup
    'ArchiveLore_AdvancedOptions': 'Advanced Memory Options',
    'ArchiveLore_SceneInformation': 'Scene Information:',
    'ArchiveLore_Total': 'total',
    'ArchiveLore_BaseTokens': 'Base tokens',
    'ArchiveLore_TotalTokens': 'Total tokens',
    'ArchiveLore_Profile': 'Profile',
    'ArchiveLore_ChangeProfileDesc': 'Change the profile to use different base settings.',
    'ArchiveLore_MemoryCreationPrompt': 'Memory Creation Prompt:',
    'ArchiveLore_CustomizePromptDesc': 'Customize the prompt used to generate this memory.',
    'ArchiveLore_MemoryPromptPlaceholder': 'Memory creation prompt',
    'ArchiveLore_IncludePreviousMemories': 'Include Previous Memories as Context:',
    'ArchiveLore_PreviousMemoriesDesc': 'Previous memories provide context for better continuity.',
    'ArchiveLore_Found': 'Found',
    'ArchiveLore_ExistingMemorySingular': 'existing memory in lorebook.',
    'ArchiveLore_ExistingMemoriesPlural': 'existing memories in lorebook.',
    'ArchiveLore_NoMemoriesFound': 'No existing memories found in lorebook.',

    // API Override
    'ArchiveLore_APIOverride': 'API Override Settings:',
    'ArchiveLore_CurrentSTSettings': 'Current SillyTavern Settings:',
    'ArchiveLore_API': 'API',
    'ArchiveLore_UseCurrentSettings': 'Use current SillyTavern settings instead of profile settings',
    'ArchiveLore_OverrideDesc': 'Override the profile\'s model and temperature with your current SillyTavern settings.',
    'ArchiveLore_SaveAsNewProfile': 'Save as New Profile:',
    'ArchiveLore_ProfileName': 'Profile Name:',
    'ArchiveLore_SaveProfileDesc': 'Your current settings differ from the selected profile. Save them as a new profile.',
    'ArchiveLore_EnterProfileName': 'Enter new profile name',
    'ArchiveLore_LargeSceneWarningShort': '⚠️ Large scene may take some time to process.',

    // Memory Preview
    'ArchiveLore_MemoryPreview': '📖 Memory Preview',
    'ArchiveLore_MemoryPreviewDesc': 'Review the generated memory below. You can edit the content while preserving the structure.',
    'ArchiveLore_MemoryTitle': 'Memory Title:',
    'ArchiveLore_MemoryTitlePlaceholder': 'Memory title',
    'ArchiveLore_MemoryContent': 'Memory Content:',
    'ArchiveLore_MemoryContentPlaceholder': 'Memory content',
    'ArchiveLore_Keywords': 'Keywords:',
    'ArchiveLore_KeywordsDesc': 'Separate keywords with commas',
    'ArchiveLore_KeywordsPlaceholder': 'keyword1, keyword2, keyword3',
    'ArchiveLore_UnknownProfile': 'Unknown Profile',

    // Prompt Manager
    'ArchiveLore_PromptManager_Title': '🧩 Summary Prompt Manager',
    'ArchiveLore_PromptManager_Desc': 'Manage your summary generation prompts. All presets are editable.',
    'ArchiveLore_PromptManager_Search': 'Search presets...',
    'ArchiveLore_PromptManager_DisplayName': 'Display Name',
    'ArchiveLore_PromptManager_DateCreated': 'Date Created',
    'ArchiveLore_PromptManager_New': '➕ New Preset',
    'ArchiveLore_PromptManager_Edit': '✏️ Edit',
    'ArchiveLore_PromptManager_Duplicate': '📋 Duplicate',
    'ArchiveLore_PromptManager_Delete': '🗑️ Delete',
    'ArchiveLore_PromptManager_Export': '📤 Export JSON',
    'ArchiveLore_PromptManager_Import': '📥 Import JSON',
    'ArchiveLore_PromptManager_ApplyToProfile': '✅ Apply to Selected Profile',
    'ArchiveLore_PromptManager_NoPresets': 'No presets available',

    // Profile Editor - Preset management
    'ArchiveLore_Profile_MemoryMethod': 'Memory Creation Method:',
    'ArchiveLore_Profile_UseGroupSpecificPrompts': 'Use separate group and character prompts in group chats',
    'ArchiveLore_Profile_UseGroupSpecificPromptsDesc': 'When enabled, group-chat memories use the group prompt for the group lorebook and the character prompt for character-focused targets.',
    'ArchiveLore_Profile_GroupPreset': 'Group Summary Prompt:',
    'ArchiveLore_Profile_CharacterPreset': 'Character Summary Prompt:',
    'ArchiveLore_Profile_PresetSelectDesc': 'Choose a preset. Create and edit presets in the Summary Prompt Manager.',
    'ArchiveLore_CustomPromptManaged': 'Custom prompts are now controlled by the Summary Prompt Manager.',
    'ArchiveLore_OpenPromptManager': '🧩 Open Summary Prompt Manager',
    'ArchiveLore_MoveToPreset': '📌 Move Current Custom Prompt to Preset',
    'ArchiveLore_MoveToPresetConfirmTitle': 'Move to Preset',
    'ArchiveLore_MoveToPresetConfirmDesc': 'Create a preset from this profile\'s custom prompt, set the preset on this profile, and clear the custom prompt?',

    // Side Prompts
    'ArchiveLore_SidePrompts_Title': '🎡 Trackers & Side Prompts',
    'ArchiveLore_SidePrompts_Desc': 'Create and manage side prompts for trackers and other behind-the-scenes functions.',
    'ArchiveLore_EditSidePrompt': 'Edit Side Prompt',
    'ArchiveLore_FailedToEditSidePrompt': 'Failed to edit SidePrompt',
    'ArchiveLore_ResponseFormatPlaceholder': 'Optional response format',
    'ArchiveLore_PreviousMemoriesHelp': 'Number of previous memory entries to include before scene text (0 = none).',
    'ArchiveLore_Name': 'Name',
    'ArchiveLore_Key': 'Key',
    'ArchiveLore_Enabled': 'Enabled',
    'ArchiveLore_EnableSidePrompt': 'Enable Side Prompt',
    'ArchiveLore_DisableSidePrompt': 'Disable Side Prompt',
    'ArchiveLore_FailedToToggleSidePrompt': 'Failed to change Side Prompt enabled state.',
    'ArchiveLore_RunOnVisibleMessageInterval': 'Run on visible message interval',
    'ArchiveLore_IntervalVisibleMessages': 'Interval (visible messages):',
    'ArchiveLore_RunAutomaticallyAfterMemory': 'Run automatically after memory',
    'ArchiveLore_AllowManualRunViaSideprompt': 'Allow manual run via /archive-lore-sideprompt',
    'ArchiveLore_Triggers': 'Triggers',
    'ArchiveLore_ResponseFormatOptional': 'Response Format (optional)',
    'ArchiveLore_OrderValue': 'Order Value',
    'ArchiveLore_PreviousMemoriesForContext': 'Previous memories for context',
    'ArchiveLore_Overrides': 'Overrides',
    'ArchiveLore_OverrideDefaultMemoryProfile': 'Override default memory profile',
    'ArchiveLore_ConnectionProfile': 'Connection Profile',
    'ArchiveLore_NewSidePrompt': 'New Side Prompt',
    'ArchiveLore_MySidePromptPlaceholder': 'My Side Prompt',
    'ArchiveLore_Actions': 'Actions',
    'ArchiveLore_None': 'None',
    'ArchiveLore_Edit': 'Edit',
    'ArchiveLore_Duplicate': 'Duplicate',
    'ArchiveLore_NoSidePromptsAvailable': 'No side prompts available.',
    'ArchiveLore_SidePrompts_New': '➕ New',
    'ArchiveLore_SidePrompts_ExportJSON': '📤 Export JSON',
    'ArchiveLore_SidePrompts_ImportJSON': '📥 Import JSON',
    'ArchiveLore_SidePrompts_RecreateBuiltIns': '♻️ Recreate Built-in Side Prompts',
    'ArchiveLore_SidePrompts_RecreateTitle': 'Recreate Built-in Side Prompts',
    'ArchiveLore_SidePrompts_RecreateWarning': 'This will overwrite the built-in Side Prompts (Plotpoints, Status, Cast of Characters, Assess) with the current locale versions. Custom/user-created prompts are not touched. This action cannot be undone.',
    'ArchiveLore_SidePrompts_RecreateOk': 'Recreate',
    'ArchiveLore_SidePrompts_RecreateSuccess': 'Recreated {{count}} built-in side prompts from current locale',
    'ArchiveLore_SidePrompts_RecreateFailed': 'Failed to recreate built-in side prompts',
    'ArchiveLore_SidePrompts_MaxConcurrentLabel': 'Max concurrent side prompts',
    'ArchiveLore_SidePrompts_MaxConcurrentHelp': 'This controls how many side prompts can be running at one time. Lower this value if you have a slow connection or are running into rate limits. Default: 3',
    'ArchiveLore_AfterMemorySidePromptMode': 'After-memory side prompt mode for this chat',
    'ArchiveLore_UseIndividuallyEnabledSidePrompts': 'Use individually-enabled side prompts',
    'ArchiveLore_InheritSoloSidePromptDefault': 'Inherit solo chat default',
    'ArchiveLore_InheritGroupSidePromptDefault': 'Inherit group chat default',
    'ArchiveLore_SidePromptSetModeHelp': 'Inherit uses the matching solo or group default. You can explicitly use individually-enabled side prompts or select a specific set for this chat.',
    'ArchiveLore_SidePromptSetModeSaved': 'After-memory side prompt mode saved for this chat.',
    'ArchiveLore_DefaultAfterMemorySidePromptSets': 'Default After-Memory Side Prompt Sets',
    'ArchiveLore_DefaultAfterMemorySidePromptSetsHelp': 'Chats without a per-chat override inherit the matching default. An empty selection uses individually-enabled side prompts.',
    'ArchiveLore_DefaultSoloSidePromptSet': 'Default for solo chats',
    'ArchiveLore_DefaultGroupSidePromptSet': 'Default for group chats',
    'ArchiveLore_SidePromptSets': 'Side Prompt Sets',
    'ArchiveLore_SidePromptList': 'Side Prompt List',
    'ArchiveLore_SidePromptSetsHelp': 'Sets define which side prompts run instead of individually-enabled after-memory side prompts when a chat selects that set.',
    'ArchiveLore_NewSidePromptSet': 'New Set',
    'ArchiveLore_EditSidePromptSet': 'Edit Side Prompt Set',
    'ArchiveLore_UntitledSidePromptSet': 'Untitled Side Prompt Set',
    'ArchiveLore_NoSidePromptSetsAvailable': 'No side prompt sets available',
    'ArchiveLore_SetName': 'Set Name',
    'ArchiveLore_SetEditorHelp': 'Each row runs one side prompt. You can use literal macro values or set-level macros like {{npc_1}} for /archive-lore-sideprompt-macroset.',
    'ArchiveLore_AddSetItem': 'Add Row',
    'ArchiveLore_SetItemLabel': 'Row Label / Title',
    'ArchiveLore_SetItemLabelPlaceholder': 'Optional title for this row',
    'ArchiveLore_MacroValues': 'Macro Values',
    'ArchiveLore_NoRuntimeMacrosForSidePrompt': 'No runtime macros for this side prompt.',
    'ArchiveLore_SetMacroValuePlaceholder': 'Literal value or set macro, e.g. {{npc_1}}',
    'ArchiveLore_SidePrompt': 'Side Prompt',
    'ArchiveLore_Items': 'Items',
    'ArchiveLore_MoveUp': 'Move up',
    'ArchiveLore_MoveDown': 'Move down',
    'ArchiveLore_SidePromptSetSaved': 'Side prompt set saved.',
    'ArchiveLore_SidePromptSetDuplicated': 'Side prompt set duplicated.',
    'ArchiveLore_SidePromptSetDeleted': 'Side prompt set deleted.',
    'ArchiveLore_FailedToSaveSidePromptSet': 'Failed to save side prompt set.',
    'ArchiveLore_FailedToDuplicateSidePromptSet': 'Failed to duplicate side prompt set.',
    'ArchiveLore_FailedToDeleteSidePromptSet': 'Failed to delete side prompt set.',
    'ArchiveLore_DeleteSidePromptSetTitle': 'Delete Side Prompt Set',
    'ArchiveLore_DeleteSidePromptSetConfirm': 'Delete "{{name}}"? Chats inheriting a matching default, and this chat if it explicitly uses the set, will reset to individually-enabled after-memory side prompts. Other chats with an explicit override to this set will keep a missing selection until another mode is chosen.',
    'ArchiveLore_MissingSidePromptSetOption': 'Missing set: {{key}}',
    'ArchiveLore_CreateSidePromptBeforeSet': 'Create a side prompt before creating a set.',
    'ArchiveLore_SetNeedsItem': 'Add at least one side prompt to the set.',
    'ArchiveLore_SidePromptSetMissingNoFallback': 'Selected side prompt set was not found. No after-memory side prompts were run.',
    'ArchiveLore_SidePromptSetSkippedUnresolvedMacros': 'Skipped side prompt set items with unresolved macros: {{macros}}.',
    'ArchiveLore_Toast_SidePromptSetNameNotProvided': 'Side prompt set name not provided. Usage: /archive-lore-sideprompt-set "Name" [X-Y]',
    'ArchiveLore_Toast_SidePromptSetNotFound': 'Side prompt set not found. Check name.',
    'ArchiveLore_Toast_NoRunnableSidePromptsInSet': 'No runnable side prompts were found in this set.',
    'ArchiveLore_Toast_InvalidSetMessageRange': 'Invalid message range for /archive-lore-sideprompt-set',
    'ArchiveLore_Toast_SidePromptSetRangeTip': 'Tip: You can run a specific range with /archive-lore-sideprompt-set "Name" X-Y. Running without a range uses messages since the last checkpoint.',
    'ArchiveLore_Toast_FailedToCompileSetMessages': 'Failed to compile messages for /archive-lore-sideprompt-set',
    'ArchiveLore_SidePromptSetGuide': 'SidePrompt set guide: Choose a quoted set name. Usage: /archive-lore-sideprompt-set "Name" [X-Y].',
    'ArchiveLore_SidePromptMacroSetGuide': 'SidePrompt macroset guide: Choose a quoted set name, then fill any prompted macros. Usage: /archive-lore-sideprompt-macroset "Name" {{macro}}="value" [X-Y].',
    'ArchiveLore_Slash_SidePromptSet_Help': 'Run side prompt set. Usage: /archive-lore-sideprompt-set "Name" [X-Y]',
    'ArchiveLore_Slash_SidePromptSet_ArgDesc': 'Quoted set name, optionally followed by X-Y range',
    'ArchiveLore_Slash_SidePromptMacroSet_Help': 'Run side prompt set with runtime macros. Usage: /archive-lore-sideprompt-macroset "Name" {{macro}}="value" [X-Y]',
    'ArchiveLore_Slash_SidePromptMacroSet_ArgDesc': 'Quoted set name, then any required {{macro}}="value" assignments, optionally followed by X-Y range',
    'ArchiveLore_ImportedSidePromptSetsDetail': '; sets: {{setsAdded}} added{{setsDetail}}',
    'ArchiveLore_SidePromptCreated': 'SidePrompt "{{name}}" created.',
    'ArchiveLore_FailedToCreateSidePrompt': 'Failed to create SidePrompt.',
    'ArchiveLore_SidePromptDuplicated': 'SidePrompt "{{name}}" duplicated.',
    'ArchiveLore_FailedToDuplicateSidePrompt': 'Failed to duplicate SidePrompt.',
    'ArchiveLore_SidePromptDeleted': 'SidePrompt "{{name}}" deleted.',
    'ArchiveLore_FailedToDeleteSidePrompt': 'Failed to delete SidePrompt.',
    'ArchiveLore_SidePromptsExported': 'Side prompts exported.',
    'ArchiveLore_FailedToExportSidePrompts': 'Failed to export side prompts.',
    'ArchiveLore_ImportedSidePrompts': 'Imported {{count}} side prompts.',
    'ArchiveLore_ImportedSidePromptsDetail': 'Imported side prompts: {{added}} added{{detail}}{{setDetail}}',
    'ArchiveLore_ImportedSidePromptsRenamedDetail': ' ({{count}} renamed due to key conflicts)',
    'ArchiveLore_RuntimeMacroImportStripped': 'Stripped automatic triggers from imported side prompts because they contain custom runtime macros: {{details}}.',
    'ArchiveLore_FailedToImportSidePrompts': 'Failed to import side prompts.',
    'ArchiveLore_DeleteSidePromptTitle': 'Delete Side Prompt',
    'ArchiveLore_DeleteSidePromptConfirm': 'Are you sure you want to delete "{{name}}"?',
    'ArchiveLore_NameEmptyKeepPrevious': 'Name was empty. Keeping previous name.',
    'ArchiveLore_SidePrompts_NoNameProvidedUsingUntitled': 'No name provided. Using "Untitled Side Prompt".',
    'ArchiveLore_SidePromptLorebookSourceChat': 'Chat override',
    'ArchiveLore_SidePromptLorebookSourceTemplate': 'Side prompt setting',
    'ArchiveLore_SidePromptLorebookSourceMemory': 'Memory book default',
    'ArchiveLore_SidePromptLorebookSameAsMemoryNamed': 'Same as memory lorebook ({{name}})',
    'ArchiveLore_SidePromptLorebookSameAsMemoryNone': 'Same as memory lorebook (none selected)',
    'ArchiveLore_SidePromptLorebookTarget': 'Lorebook Target',
    'ArchiveLore_SidePromptLorebookCurrentTarget': 'Current Target:',
    'ArchiveLore_SidePromptLorebookSource': 'Source:',
    'ArchiveLore_SidePromptLorebookSaveTo': 'Save side prompt entry to:',
    'ArchiveLore_SidePromptLorebookHelp': 'Changing this target will ask whether to save it for this chat only or for this side prompt going forward.',
    'ArchiveLore_SaveLorebookTarget': 'Save Lorebook Target',
    'ArchiveLore_SaveLorebookTargetDesc': 'Save this side prompt lorebook target for this chat only, or for this side prompt going forward?',
    'ArchiveLore_ThisChatOnly': 'This chat only',
    'ArchiveLore_ThisSidePromptGoingForward': 'This side prompt going forward',

    // General / Menu
    'ArchiveLore_MenuItem': 'Memory Books',
    'ArchiveLore_OK': 'OK',
    'ArchiveLore_Apply': 'Apply',
    'ArchiveLore_Close': 'Close',
    'ArchiveLore_GoBack': 'Go back',
    'ArchiveLore_NoMatches': 'No matches',
    'ArchiveLore_Untitled': 'Untitled',

    // Side Prompt Picker
    'ArchiveLore_RunSidePrompt': 'Run Side Prompt',
    'ArchiveLore_SearchSidePrompts': 'Search side prompts...',

    // Badges
    'ArchiveLore_Interval': 'Interval',
    'ArchiveLore_AfterMemory': 'AfterMemory',
    'ArchiveLore_Manual': 'Manual',
    'ArchiveLore_AutomaticChatBound': 'Automatic (Chat-bound)',

    // Lorebook
    'ArchiveLore_UsingChatBoundLorebook': 'Using chat-bound lorebook "<strong>{{lorebookName}}</strong>"',
    'ArchiveLore_NoChatBoundLorebook': 'No chat-bound lorebook. Memories will require lorebook selection.',
    'ArchiveLore_ManualLorebookSetupTitle': 'Manual Lorebook Setup',
    'ArchiveLore_ManualLorebookSetupDesc1': 'You have a chat-bound lorebook "<strong>{{name}}</strong>".',
    'ArchiveLore_ManualLorebookSetupDesc2': 'Would you like to use it for manual mode or select a different one?',
    'ArchiveLore_UseChatBound': 'Use Chat-bound',
    'ArchiveLore_SelectDifferent': 'Select Different',

    // Slash Commands
    'ArchiveLore_SidePromptGuide': 'SidePrompt guide: Choose a quoted template name, then fill any prompted macros. Usage: /archive-lore-sideprompt "Name" {{macro}}="value" [X-Y].',
    'ArchiveLore_MultipleMatches': 'Multiple matches: {{top}}{{more}}. Refine the name. Usage: /archive-lore-sideprompt "Name" {{macro}}="value" [X-Y]',

    // Prompt Manager
    'ArchiveLore_ClearCustomPromptTitle': 'Clear Custom Prompt?',
    'ArchiveLore_ClearCustomPromptDesc': 'This profile has a custom prompt. Clear it so the selected preset is used?',
    'ArchiveLore_CreateNewPresetTitle': 'Create New Preset',
    'ArchiveLore_DisplayNameTitle': 'Display Name:',
    'ArchiveLore_MyCustomPreset': 'My Custom Preset',
    'ArchiveLore_PromptTitle': 'Prompt:',
    'ArchiveLore_EnterPromptPlaceholder': 'Enter your prompt here...',
    'ArchiveLore_EditPresetTitle': 'Edit Preset',
    'ArchiveLore_DeletePresetTitle': 'Delete Preset',
    'ArchiveLore_DeletePresetConfirm': 'Are you sure you want to delete "{{name}}"?',
    'ArchiveLore_NotSet': 'Not Set',
    'ArchiveLore_ProfileNamePlaceholder': 'Profile name',
    'ArchiveLore_ModelAndTempSettings': 'Model & Temperature Settings:',
    'ArchiveLore_ModelHint': 'For model, copy-paste the exact model ID, eg. `gemini-2.5-pro`, `deepseek/deepseek-r1-0528:free`, `gpt-4o-mini-2024-07-18`, etc.',
    'ArchiveLore_ModelPlaceholder': 'Paste model ID here',
    'ArchiveLore_APIProvider': 'API/Provider:',
    'ArchiveLore_CustomAPI': 'Custom API',
    'ArchiveLore_UseThisConnectionProfile': 'Use this connection profile:',
    'ArchiveLore_UseActiveCustomConnection': 'Use active SillyTavern Custom connection',
    'ArchiveLore_CustomConnectionProfileDesc': 'Uses the selected SillyTavern connection profile\'s URL and secret. The model entered below remains the model override.',
    'ArchiveLore_MissingConnectionProfile': 'Missing connection profile',
    'ArchiveLore_SelectedCustomConnectionMissing': 'The selected SillyTavern Custom connection profile is missing or is no longer a Custom Chat Completion profile.',
    'ArchiveLore_SelectedCustomConnectionNoUrl': 'The selected SillyTavern Custom connection profile "{{name}}" has no API URL.',
    'ArchiveLore_CustomConnectionModelRequired': 'Custom API requires a model ID in either the STMB profile or the selected SillyTavern connection profile.',
    'ArchiveLore_APIProfileConfigHint': '💡 Profile Setup Hint: Configure and test connections in SillyTavern first. Custom API profiles can use the active Custom connection or bind a specific Custom connection profile above. Full Manual Configuration is only for exceptional direct-browser connections.',
    'ArchiveLore_SkipStructuredOutput': 'Skip structured output and use plain-text completion',
    'ArchiveLore_UseChatCompletionService': 'Use ST\'s ChatCompletionService',
    'ArchiveLore_UseChatCompletionServiceDesc': "Uses the selected SillyTavern Connection Manager profile, with STMB model and temperature overrides. Without a selected connection profile, uses the existing request helper. Full Manual profiles are not affected.",
    'ArchiveLore_ChatCompletionPreset': 'Chat Completion Preset:',
    'ArchiveLore_ChatCompletionPresetDesc': "Optional. Applies only when no SillyTavern Connection Manager profile is selected. Otherwise, the connection profile supplies the preset.",
    'ArchiveLore_ConnectionProfileRequiresChatCompletion': "The selected SillyTavern connection profile must use Chat Completion.",
    'ArchiveLore_ConnectionManagerUnavailable': "SillyTavern connection profile requests are unavailable. Update SillyTavern or deselect the connection profile.",
    'ArchiveLore_NoChatCompletionPreset': 'No Chat Completion preset',
    'ArchiveLore_FullManualConfig': 'Full Manual Configuration',
    'ArchiveLore_TemperatureRange': 'Temperature (0.0 - 2.0):',
    'ArchiveLore_TemperaturePlaceholder': 'DO NOT LEAVE BLANK! If unsure put 0.8.',
    'ArchiveLore_APIEndpointURL': 'API Endpoint URL:',
    'ArchiveLore_APIEndpointPlaceholder': 'https://api.example.com/v1/chat/completions',
    'ArchiveLore_APIKey': 'API Key:',
    'ArchiveLore_APIKeyPlaceholder': 'Enter your API key',
    'ArchiveLore_ReverseProxy': 'Use reverse proxy',
    'ArchiveLore_ProxyPassword': 'Proxy Password:',
    'ArchiveLore_ProxyPasswordPlaceholder': 'Enter proxy password',
    'ArchiveLore_Profile_AlsoInclude': 'Also include:',
    'ArchiveLore_Profile_AlsoIncludeDesc': 'Include selected lorebook entries as additional reference context when creating memories with this profile. Entries will be included in the order below. Drag and drop to reorder.',
    'ArchiveLore_Profile_AlsoIncludeLorebook': 'Lorebook',
    'ArchiveLore_Profile_AlsoIncludeEntry': 'Entry',
    'ArchiveLore_Profile_AlsoIncludeAdd': 'Add',
    'ArchiveLore_Profile_AlsoIncludeEmpty': 'No additional context entries selected.',
    'ArchiveLore_Profile_AlsoIncludeNoLorebooks': 'No lorebooks found',
    'ArchiveLore_Profile_AlsoIncludeSelectLorebook': 'Select a lorebook...',
    'ArchiveLore_Profile_AlsoIncludeSelectEntry': 'Select an entry...',
    'ArchiveLore_Profile_AlsoIncludeLoadingEntries': 'Loading entries...',
    'ArchiveLore_Profile_AlsoIncludeNoEntries': 'No entries found',
    'ArchiveLore_Profile_AlsoIncludeLoadFailed': 'Failed to load entries',
    'ArchiveLore_Profile_AlsoIncludeLoadFailedShort': 'Load failed',
    'ArchiveLore_Profile_AlsoIncludeMissingLorebook': 'Missing lorebook',
    'ArchiveLore_Profile_AlsoIncludeMissingEntry': 'Missing entry',
    'ArchiveLore_Profile_AlsoIncludeStale': 'Stale',
    'ArchiveLore_Profile_AlsoIncludeDrag': 'Drag to reorder',
    'ArchiveLore_Profile_AlsoIncludeRemove': 'Remove',
    'ArchiveLore_Profile_AlsoIncludeMissingSelection': 'Choose a lorebook and entry first.',
    'ArchiveLore_Profile_AlsoIncludeDuplicate': 'That entry is already included in this profile.',
    'ArchiveLore_Profile_AlsoIncludeSkipped': 'Some additional context entries could not be loaded and were skipped.',
    'ArchiveLore_ContextSettings_Title': 'Context Settings',
    'ArchiveLore_ContextSettings_Singular': 'Context Setting',
    'ArchiveLore_ContextSettings_Untitled': 'Untitled Context Setting',
    'ArchiveLore_ContextSettings_AdditionalContext': 'Additional Context',
    'ArchiveLore_ContextSettings_Desc': 'Context settings define ordered lorebook entries to include as Additional Context for memory creation.',
    'ArchiveLore_ContextSettings_Entries': 'Entries',
    'ArchiveLore_ContextSettings_EntriesDesc': 'Include selected lorebook entries as additional reference context. Entries run in the order below.',
    'ArchiveLore_ContextSettings_NoneAvailable': 'No context settings available',
    'ArchiveLore_ContextSettings_CurrentChat': 'Additional Context for this chat',
    'ArchiveLore_ContextSettings_CurrentChatHelp': 'Choose a context setting, leave unset to be prompted when a migrated profile needs one, or save No Context for this chat.',
    'ArchiveLore_ContextSettings_Unset': 'Unset - prompt when needed',
    'ArchiveLore_ContextSettings_NoContext': 'No Context',
    'ArchiveLore_ContextSettings_MissingOption': 'Missing setting: {{key}}',
    'ArchiveLore_ContextSettings_ChatSaved': 'Context setting saved for this chat.',
    'ArchiveLore_ContextSettings_NoContextSaved': 'No Context saved for this chat.',
    'ArchiveLore_ContextSettings_EditTitle': 'Edit Context Setting',
    'ArchiveLore_ContextSettings_NewTitle': 'New Context Setting',
    'ArchiveLore_ContextSettings_NamePlaceholder': 'Context setting name',
    'ArchiveLore_ContextSettings_Saved': 'Context setting saved.',
    'ArchiveLore_ContextSettings_Duplicated': 'Context setting duplicated.',
    'ArchiveLore_ContextSettings_Deleted': 'Context setting deleted.',
    'ArchiveLore_ContextSettings_Imported': 'Context settings imported.',
    'ArchiveLore_ContextSettings_ImportFailed': 'Failed to import context settings: {{message}}',
    'ArchiveLore_ContextSettings_DeleteTitle': 'Delete Context Setting',
    'ArchiveLore_ContextSettings_DeleteConfirm': 'Delete "{{name}}"? Chats referencing this setting will warn and continue without Additional Context.',
    'ArchiveLore_ContextSettings_RecoveryTitle': 'Additional Context Available',
    'ArchiveLore_ContextSettings_RecoveryBody': 'The selected profile "{{profile}}" has migrated Additional Context. Choose a context setting for this chat, or save No Context.',
    'ArchiveLore_ContextSettings_SaveSelected': 'Save selected setting',
    'ArchiveLore_ContextSettings_SaveNoContext': 'Save No Context',
    'ArchiveLore_ContextSettings_MissingSelectedWarning': 'Selected context setting was not found. Continuing without Additional Context.',
    'ArchiveLore_ContextSettings_LegacyProfileWarning': 'Using legacy profile Additional Context for this run. It will be migrated to Context Settings when possible.',
    'ArchiveLore_ContextSettings_OpenFailed': 'Failed to open Context Settings',
    'ArchiveLore_SidePromptUseAdditionalContext': 'Use additional context',
    'ArchiveLore_SidePromptAdditionalContextSource': 'Additional Context Source',
    'ArchiveLore_SidePromptAdditionalContextFollowChat': 'Follow chat',
    'ArchiveLore_SidePromptAdditionalContextHelp': "Follow chat uses this chat's Additional Context. Choosing a named context setting overrides it for this side prompt.",
    'ArchiveLore_LorebookEntrySettings': 'Lorebook Entry Settings',
    'ArchiveLore_LorebookEntrySettingsDesc': 'These settings control how the generated memory is saved into the lorebook.',
    'ArchiveLore_ConsolidateArcs_LorebookEntrySettingsDesc': 'These settings control how the generated summary is saved into the lorebook.',
    'ArchiveLore_LorebookEntryTitleOverride': 'Lorebook Entry Title Override',
    'ArchiveLore_LorebookEntryTitleOverridePlaceholder': 'Optional title template (e.g., NPC {{npcname}})',
    'ArchiveLore_LorebookEntryTitleOverrideHelp': 'Optional. Standard ST macros and required runtime macros are resolved here, and STMB still appends (STMB SidePrompt).',
    'ArchiveLore_LorebookEntryKeywords': 'Lorebook Entry Keywords',
    'ArchiveLore_LorebookEntryKeywordsPlaceholder': 'Optional comma-separated keywords',
    'ArchiveLore_LorebookEntryKeywordsHelp': 'Optional. If filled in, these keywords are applied to the upserted lorebook entry. You may only use ST standard macros or macros already defined in Prompt or Response Format.',
    'ArchiveLore_LorebookEntryKeywordsTooltip': 'You can only use ST standard macros or macros already defined in Prompt or Response Format.',
    'ArchiveLore_SidePromptKeywordsInvalidMacros': 'Lorebook Entry Keywords may only use ST standard macros or macros already defined in Prompt or Response Format: {{macros}}.',
    'ArchiveLore_OutletName': 'Outlet Name',
    'ArchiveLore_OutletNamePlaceholder': 'e.g., ENDING',
    'ArchiveLore_ActivationMode': 'Activation Mode:',
    'ArchiveLore_ActivationModeDesc': '🔗 Vectorized is recommended for memories.',
    'ArchiveLore_ConsolidateArcs_ActivationModeDesc': '🔗 Vectorized is recommended for summaries.',
    'ArchiveLore_Vectorized': '🔗 Vectorized (Default)',
    'ArchiveLore_Constant': '🔵 Constant',
    'ArchiveLore_Normal': '🟢 Normal',
    'ArchiveLore_InsertionPosition': 'Insertion Position:',
    'ArchiveLore_InsertionPositionDesc': '↑Char is recommended. Aiko recommends memories never go lower than ↑AN.',
    'ArchiveLore_ConsolidateArcs_InsertionPositionDesc': 'Choose where consolidated summaries should be inserted in the lorebook.',
    'ArchiveLore_CharUp': '↑Char',
    'ArchiveLore_CharDown': '↓Char',
    'ArchiveLore_ANUp': '↑AN',
    'ArchiveLore_ANDown': '↓AN',
    'ArchiveLore_EMUp': '↑EM',
    'ArchiveLore_EMDown': '↓EM',
    'ArchiveLore_Outlet': 'Outlet',
    'ArchiveLore_InsertionOrder': 'Insertion Order:',
    'ArchiveLore_AutoOrder': 'Auto (uses memory #)',
    'ArchiveLore_ReverseOrder': 'Reverse (only use with Outlets)',
    'ArchiveLore_Reverse': 'Reverse',
    'ArchiveLore_ManualOrder': 'Manual',
    'ArchiveLore_RecursionSettings': 'Recursion Settings:',
    'ArchiveLore_PreventRecursion': 'Prevent Recursion',
    'ArchiveLore_DelayUntilRecursion': 'Delay Until Recursion',
    'ArchiveLore_IgnoreBudget': 'Ignore Budget',
    'ArchiveLore_RefreshPresets': '🔄 Refresh Presets',
    'ArchiveLore_Button_CreateMemory': 'Create Memory',
    'ArchiveLore_Button_AdvancedOptions': 'Advanced Options...',
    'ArchiveLore_Button_SaveAsNewProfile': 'Save as New Profile',
    'ArchiveLore_SaveProfileAndCreateMemory': 'Save Profile & Create Memory',
    'ArchiveLore_Tooltip_SaveProfileAndCreateMemory': 'Save the modified settings as a new profile and create the memory',
    'ArchiveLore_Tooltip_CreateMemory': 'Create memory using the selected profile settings',
    'ArchiveLore_EditAndSave': 'Edit & Save',
    'ArchiveLore_RetryGeneration': 'Retry Generation',
    'ArchiveLore_PromptManager_Hint': '💡 When creating a new prompt, copy one of the other built-in prompts and then amend it. Don\'t change the "respond with JSON" instructions, 📕Memory Books uses that to process the returned result from the AI.',
    'ArchiveLore_ExpandEditor': 'Expand the editor',
    'ArchiveLore_ClearAndApply': 'Clear and Apply',
    'ArchiveLore_Cancel': 'Cancel',
    'ArchiveLore_Create': 'Create',
    'ArchiveLore_Save': 'Save',
    'ArchiveLore_Delete': 'Delete',

    // Toasts
    'ArchiveLore_Toast_ProfileSaved': 'Profile "{{name}}" saved successfully',
    'ArchiveLore_Toast_ProfileSaveFailed': 'Failed to save profile: {{message}}',
    'ArchiveLore_Toast_ProfileNameOrProceed': 'Please enter a profile name or use "Create Memory" to proceed without saving',
    'ArchiveLore_Toast_ProfileNameRequired': 'Please enter a profile name',
    'ArchiveLore_Toast_UnableToReadEditedValues': 'Unable to read edited values',
    'ArchiveLore_Toast_UnableToFindInputFields': 'Unable to find input fields',
    'ArchiveLore_Toast_TitleCannotBeEmpty': 'Memory title cannot be empty',
    'ArchiveLore_Toast_ContentCannotBeEmpty': 'Memory content cannot be empty',

    // Side Prompts
    'ArchiveLore_Toast_NoMemoryLorebookAssigned': 'No memory lorebook is assigned. Open Memory Books settings and select or bind a lorebook.',
    'ArchiveLore_Error_NoMemoryLorebookAssigned': 'No memory lorebook assigned',
    'ArchiveLore_Error_FailedToLoadLorebook': 'Failed to load lorebook',
    'ArchiveLore_Toast_FailedToLoadLorebook': 'Failed to load the selected lorebook.',
    'ArchiveLore_Toast_SidePromptFailed': 'SidePrompt "{{name}}" failed: {{message}}',
    'ArchiveLore_Toast_FailedToUpdateSidePrompt': 'Failed to update sideprompt entry "{{name}}"',
    'ArchiveLore_Toast_FailedToSaveWave': 'Failed to save SidePrompt updates for this wave',
    'ArchiveLore_Toast_SidePromptsSucceeded': 'Side Prompts after memory: {{okCount}} succeeded. {{succeeded}}',
    'ArchiveLore_Toast_SidePromptsPartiallyFailed': 'Side Prompts after memory: {{okCount}} succeeded, {{failCount}} failed. {{failed}}',
    'ArchiveLore_Toast_SidePromptNameNotProvided': 'SidePrompt name not provided. Usage: /archive-lore-sideprompt "Name" {{macro}}="value" [X-Y]',
    'ArchiveLore_Toast_SidePromptBlankNotSaved': 'SidePrompt "{{name}}" returned blank content. No changes were saved.',

    // Scene Manager
    'ArchiveLore_Toast_SceneClearedStart': 'Scene cleared due to start marker deletion',
    'ArchiveLore_Toast_SceneEndPointCleared': 'Scene end point cleared due to message deletion',
    'ArchiveLore_Toast_SceneMarkersAdjusted': 'Scene markers adjusted due to message deletion.',
    'ArchiveLore_MarkSceneStart': 'Mark Scene Start',
    'ArchiveLore_MarkSceneEnd': 'Mark Scene End',

    // Settings Popup Buttons / Toasts
    'ArchiveLore_CreateMemoryBtn': 'Create Memory',
    'ArchiveLore_ClearSceneBtn': 'Clear Scene',
    'ArchiveLore_NoSceneSelected': 'No scene selected. Make sure both start and end points are set.',

    // Runtime and Toasts (added)
    'ArchiveLore_NoSceneMarkersToastr': 'No scene markers set. Use chevron buttons to mark start and end points first.',
    'ArchiveLore_MissingRangeArgument': 'Missing range argument. Use: /archive-lore-scenememory X-Y (e.g., /archive-lore-scenememory 10-15)',
    'ArchiveLore_InvalidFormat': 'Invalid format. Use: /archive-lore-scenememory X-Y (e.g., /archive-lore-scenememory 10-15)',
    'ArchiveLore_InvalidMessageIDs': 'Invalid message IDs parsed. Use: /archive-lore-scenememory X-Y (e.g., /archive-lore-scenememory 10-15)',
    'ArchiveLore_StartGreaterThanEnd': 'Start message cannot be greater than end message',
    'ArchiveLore_MessageIDsOutOfRange': 'Message IDs out of range.',
    'ArchiveLore_MessagesDoNotExist': 'One or more specified messages do not exist',
    'ArchiveLore_SceneSet': 'Scene set.',
    'ArchiveLore_MemoryAlreadyInProgress': 'Memory creation is already in progress',
    'ArchiveLore_CatchupUsage': 'Missing or invalid arguments. Use: /archive-lore-catchup interval=<chunk size> start=<message id> end=<message id>',
    'ArchiveLore_CatchupRequiresChat': 'This command can only be run in an active chat.',
    'ArchiveLore_CatchupInvalidInterval': 'Interval must be a positive whole number.',
    'ArchiveLore_CatchupRequiresAlwaysUseDefault': '/archive-lore-catchup is non-interactive. Enable \'Always use default profile\' before running it.',
    'ArchiveLore_CatchupRequiresNoPreviews': '/archive-lore-catchup is non-interactive. Disable memory previews before running it.',
    'ArchiveLore_NoLorebookAvailable': 'No lorebook available.',
    'ArchiveLore_NoMessagesToSummarize': 'There are no messages to process yet.',
    'ArchiveLore_NoNewMessagesSinceLastMemory': 'No new messages since the last memory.',
    'ArchiveLore_NextMemoryFailed': 'Failed to run /archive-lore-nextmemory.',
    'ArchiveLore_OnlyNOfRequestedMemoriesAvailable': 'Only some of the requested memories are available',
    'ArchiveLore_NoPreviousMemoriesFound': 'No previous memories found in lorebook',
    'ArchiveLore_WorkingToast': 'Creating memory...',
    'ArchiveLore_MaximumRetryAttemptsReached': 'Maximum retry attempts reached',
    'ArchiveLore_RetryingMemoryGeneration': 'Retrying memory generation...',
    'ArchiveLore_UnableToRetrieveEditedMemoryData': 'Unable to retrieve edited memory data',
    'ArchiveLore_EditedMemoryDataIncomplete': 'Edited memory data is incomplete',
    'ArchiveLore_MemoryCreatedSuccessfully': 'Memory created successfully!',
    'ArchiveLore_MemoryCreationFailedWillRetry': 'Memory creation failed. Retrying...',
    'ArchiveLore_SceneTooLarge': 'Scene is too large. Try selecting a smaller range.',
    'ArchiveLore_AIFailedToGenerateValidMemory': 'AI failed to generate valid memory.',
    'ArchiveLore_ProfileConfigurationError': 'Profile configuration error.',
    'ArchiveLore_FailedToCreateMemory': 'Failed to create memory.',
    'ArchiveLore_LoadingCharacterData': 'SillyTavern is still loading character data, please wait a few seconds and try again.',
    'ArchiveLore_GroupChatDataUnavailable': 'Group chat data not available, please wait a few seconds and try again.',
    'ArchiveLore_LorebookValidationError': 'Lorebook validation error',
    'ArchiveLore_RetryAfterManualLorebookSelection': 'After selecting a lorebook, try again.',
    'ArchiveLore_RetryAfterChatLorebookSelection': 'After selecting a lorebook in SillyTavern, try again.',
    'ArchiveLore_CreateOrSelectChatLorebookThenRetry': 'Create a replacement lorebook or select an existing one, then try again.',
    'ArchiveLore_SelectManualLorebookThenRetry': 'Select an existing lorebook for this chat, then try again.',
    'ArchiveLore_SelectChatLorebookThenRetry': 'Select an existing lorebook in SillyTavern, then try again.',
    'ArchiveLore_AutoSummaryRetryAfterSelection': 'After selecting a lorebook, try again.',
    'ArchiveLore_SceneOverlap': 'Scene overlaps with existing memory.',
    'ArchiveLore_UnexpectedError': 'An unexpected error occurred.',

    // Manual lorebook and Profiles UI (added)
    'ArchiveLore_ChangeManualLorebook': 'Change',
    'ArchiveLore_SelectManualLorebook': 'Select',
    'ArchiveLore_ManualLorebook': 'Manual Lorebook',
    'ArchiveLore_FailedToSelectManualLorebook': 'Failed to select manual lorebook',
    'ArchiveLore_ClearManualLorebook': 'Clear Manual Lorebook',
    'ArchiveLore_ManualLorebookCleared': 'Manual lorebook cleared',
    'ArchiveLore_FailedToClearManualLorebook': 'Failed to clear manual lorebook',
    'ArchiveLore_SetAsDefault': 'Set as Default',
    'ArchiveLore_SetAsDefaultProfileSuccess': '"{{name}}" is now the default profile.',
    'ArchiveLore_EditProfile': 'Edit Profile',
    'ArchiveLore_FailedToEditProfile': 'Failed to edit profile',
    'ArchiveLore_NewProfile': 'New Profile',
    'ArchiveLore_FailedToCreateProfile': 'Failed to create profile',
    'ArchiveLore_DeleteProfile': 'Delete Profile',
    'ArchiveLore_FailedToDeleteProfile': 'Failed to delete profile',
    'ArchiveLore_ExportProfiles': 'Export Profiles',
    'ArchiveLore_FailedToExportProfiles': 'Failed to export profiles',
    'ArchiveLore_ImportProfiles': 'Import Profiles',
    'ArchiveLore_SummaryPromptManager': 'Summary Prompt Manager',
    'ArchiveLore_FailedToOpenSummaryPromptManager': 'Failed to open Summary Prompt Manager',
    'ArchiveLore_SidePrompts': 'Side Prompts',
    'ArchiveLore_FailedToOpenSidePrompts': 'Failed to open Side Prompts',
    'ArchiveLore_FailedToOpenCompactReview': 'Failed to open Compaction',
    'ArchiveLore_SelectPresetFirst': 'Select a preset first',
    'ArchiveLore_NoProfilesAvailable': 'No profiles available',
    'ArchiveLore_SelectedProfileNotFound': 'Selected profile not found',
    'ArchiveLore_PresetAppliedToProfile': 'Preset applied to profile',
    'ArchiveLore_Prompt_SaveAsNewProfileConfirm': 'Save current settings as new profile "{{name}}"?',
    'ArchiveLore_PromptCannotBeEmpty': 'Prompt cannot be empty',
    'ArchiveLore_PresetCreatedSuccessfully': 'Preset created successfully',
    'ArchiveLore_FailedToCreatePreset': 'Failed to create preset',
    'ArchiveLore_PresetUpdatedSuccessfully': 'Preset updated successfully',
    'ArchiveLore_FailedToEditPreset': 'Failed to edit preset',
    'ArchiveLore_PresetDuplicatedSuccessfully': 'Preset duplicated successfully',
    'ArchiveLore_FailedToDuplicatePreset': 'Failed to duplicate preset',
    'ArchiveLore_PresetDeletedSuccessfully': 'Preset deleted successfully',
    'ArchiveLore_PromptsExportedSuccessfully': 'Prompts exported successfully',
    'ArchiveLore_PromptsImportedSuccessfully': 'Prompts imported successfully',
    'ArchiveLore_FailedToImportPrompts': 'Failed to import prompts.',
    'ArchiveLore_CreateMemoryButton': 'Create Memory',
    'ArchiveLore_ConsolidateArcsButton': 'Consolidate Memories',
    'ArchiveLore_ConsolidateArcs_Title': 'Consolidate Memories',
    'ArchiveLore_Consolidation_SourceMemoryBook': 'Memory Book to consolidate',
    'ArchiveLore_Consolidation_SelectMemoryBook': 'Select a Memory Book...',
    'ArchiveLore_Consolidation_SourceMemoryBookDesc': 'Choose the Memory Book whose eligible entries should be consolidated. This choice applies only to this run.',
    'ArchiveLore_Consolidation_LoadingMemoryBook': 'Loading Memory Book...',
    'ArchiveLore_Consolidation_LoadFailed': 'Could not load Memory Book "{{name}}".',
    'ArchiveLore_SummaryTier_Label': 'Summary Tier',
    'ArchiveLore_ShowConsolidationPreviews': 'Show consolidation previews',
    'ArchiveLore_ShowConsolidationPreviewsTooltip': 'Shows previews for consolidation summaries returned from the AI.',
    'ArchiveLore_NoSceneSelectedMakeSure': 'No scene selected. Make sure both start and end points are set.',
    'ArchiveLore_ClearSceneButton': 'Clear Scene',
    'ArchiveLore_FailedToImportProfiles': 'Failed to import profiles',
    'ArchiveLore_ManualLorebookSet': 'Manual lorebook set to "{{name}}"',
    'ArchiveLore_PleaseSelectLorebookForManualMode': 'Please select a lorebook for manual mode',
    'ArchiveLore_FailedToSaveSettings': 'Failed to save settings. Please try again.',
    'ArchiveLore_FailedToInitializeChatMonitoring': 'ArchiveLore: Failed to initialize chat monitoring. Please refresh the page.',
    'ArchiveLore_Label_CurrentSTModel': 'Current SillyTavern model',
    'ArchiveLore_Label_CurrentSTTemperature': 'Current SillyTavern temperature',
    'ArchiveLore_Label_TotalTokens': 'Total tokens: {{count}}',
    'ArchiveLore_Label_TotalTokensCalculating': 'Total tokens: Calculating...',
    'ArchiveLore_Warn_LargeSceneTokens': '⚠️ Large scene ({{tokens}} tokens) may take some time to process.',
    'ArchiveLore_ModifiedProfileName': '{{name}} - Modified',
	'ArchiveLore_ProfileEditTitle': 'Edit Profile',
    'ArchiveLore_CancelClose': 'Cancel/Close',
    'ArchiveLore_InvalidProfileData': 'Invalid profile data',
    'ArchiveLore_ProfileUpdatedSuccess': 'Profile updated successfully',
    'ArchiveLore_NewProfileTitle': 'New Profile',
    'ArchiveLore_ProfileCreatedSuccess': 'Profile created successfully',
    'ArchiveLore_ConvertExistingRecursion': 'Also convert recursion settings on existing entries',
    'ArchiveLore_DeleteProfileConfirm': 'Delete profile "{{name}}"?',
    'ArchiveLore_CannotDeleteLastProfile': 'Cannot delete the last profile',
    'ArchiveLore_CannotDeleteDefaultProfile': 'Cannot delete the "Current SillyTavern Settings" profile - it is required for the extension to work',
    'ArchiveLore_ProfileDeletedSuccess': 'Profile deleted successfully',
    'ArchiveLore_ProfilesExportedSuccess': 'Profiles exported successfully',
    'ArchiveLore_ImportErrorInvalidFormat': 'Invalid profile data format - missing profiles array',
    'ArchiveLore_ImportErrorNoValidProfiles': 'No valid profiles found in import file',
    'ArchiveLore_ImportSuccess': 'Imported {{importedCount}} profile{{plural}}',
    'ArchiveLore_ImportSkipped': ' ({{skippedCount}} duplicate{{plural}} skipped)',
    'ArchiveLore_ImportComplete': 'ArchiveLore profile import completed',
    'ArchiveLore_ImportNoNewProfiles': 'No new profiles imported - all profiles already exist',
    'ArchiveLore_ImportFailed': 'Failed to import profiles: {{message}}',
    'ArchiveLore_ImportReadError': 'Failed to read import file',
    'ArchiveLore_PromptManagerNotFound': 'Prompt Manager button not found. Open main settings and try again.',
    'ArchiveLore_PresetListRefreshed': 'Preset list refreshed',
    'ArchiveLore_FailedToRefreshPresets': 'Failed to refresh presets',
    'ArchiveLore_NoCustomPromptToMigrate': 'No custom prompt to migrate',
    'ArchiveLore_CustomPromptMigrated': 'Preset created and selected. Remember to Save.',
    'ArchiveLore_FailedToMigrateCustomPrompt': 'Failed to move custom prompt to preset',
	'ArchiveLore_Toast_SidePromptUpdated': 'SidePrompt "{{name}}" updated.',
    'ArchiveLore_Toast_SidePromptNotFound': 'SidePrompt template not found. Check name.',
    'ArchiveLore_Toast_ManualRunDisabled': 'Manual run is disabled for this template. Enable "Allow manual run via /archive-lore-sideprompt" in the template settings.',
    'ArchiveLore_Toast_NoMessagesAvailable': 'No messages available.',
    'ArchiveLore_Toast_InvalidRangeFormat': 'Invalid range format. Use X-Y',
    'ArchiveLore_Toast_InvalidMessageRange': 'Invalid message range for /archive-lore-sideprompt',
    'ArchiveLore_Toast_FailedToCompileRange': 'Failed to compile the specified range',
    'ArchiveLore_Toast_SidePromptRangeTip': 'Tip: You can run a specific range with /archive-lore-sideprompt "Name" {{macro}}="value" X-Y (e.g., /archive-lore-sideprompt "Scoreboard" 100-120). Running without a range uses messages since the last checkpoint.',
    'ArchiveLore_RuntimeMacroManualOnlyPrefix': 'is not a standard ST macro. This side prompt must be run manually with the command',
    'ArchiveLore_RuntimeMacroManualOnlyPrefixPlural': 'are not standard ST macros. This side prompt must be run manually with the command',
    'ArchiveLore_RuntimeMacroTriggersStripped': 'Stripped {{triggers}} from "{{name}}" because it contains custom runtime macros: {{macros}}. Run it manually with {{usage}}.',
    'ArchiveLore_RuntimeMacroPleaseUncheck': 'Please uncheck',
    'ArchiveLore_Toast_FailedToCompileMessages': 'Failed to compile messages for /archive-lore-sideprompt',
	'ArchiveLore_Plotpoints': 'Plotpoints',
    'ArchiveLore_PlotpointsPrompt': "Analyze the accompanying scene for plot threads, story arcs, and other narrative movements. The previous scenes are there to provide context. Generate a story thread report. If a report already exists in context, update it instead of recreating.",
    'ArchiveLore_Status': 'Status',
    'ArchiveLore_StatusPrompt': "Analyze all context (previous scenes, memories, lore, history, interactions) to generate a detailed analysis of {{user}} and {{char}} (including abbreviated !lovefactor and !lustfactor commands). Note: If there is a pre-existing !status report, update it, do not regurgitate it.",
    'ArchiveLore_CastOfCharacters': 'Cast of Characters',
    'ArchiveLore_CastOfCharactersPrompt': "You are a skilled reporter with a clear eye for judging the importance of NPCs to the plot.\nStep 1: Review the scene and either add or update plot-related NPCs to the NPC WHO'S WHO report. Please note that {{char}} and {{user}} are major characters and do NOT need to be included in this report.\nStep 2: This list should be kept in order of importance to the plot, so it may need to be reordered.\nStep 3: If your response would be more than 2000 tokens long, remove NPCs with the least impact to the plot.",
    'ArchiveLore_Assess': 'Assess',
    'ArchiveLore_AssessPrompt': "Assess the interaction between {{char}} and {{user}} to date. List all the information {{char}} has learned about {{user}} in a code block through observation, questioning, or drawing conclusions from interaction (similar to a mental \"note to self\"). If there is already a list, update it. Try to keep it token-efficient and compact, focused on the important things.",
    'ArchiveLore_PlotpointsResponseFormat': "=== Plot Points ===\n(as of [point in the story when this analysis was done])\n\n[Overarching Plot Arc]\n(2-3 sentence summary of the superobjective or major plot)\n\n[Thread #1 Title]\n- Summary: (1 sentence)\n- Status: (active / on hold)\n- At Stake: (how resolution will affect the ongoing story)\n- Last Known: (location or time)\n- Key Characters: ...\n\n\n[Thread #2 Title]\n- Summary: (1 sentence)\n- Status: (active / on hold)\n- At Stake: (how resolution will affect the ongoing story)\n- Last Known: (location or time)\n- Key Characters: ...\n\n...\n\n-- Plot Hooks --\n- (new or potential plot hooks)\n\n-- Character Dynamics --\n- current status of {{user}}'s/{{char}}'s relationships with NPCs\n\n===End Plot Points===\n",
    'ArchiveLore_StatusResponseFormat': "Follow this general format:\n\n## Witty Headline or Summary\n\n### AFFINITY (0-100, have some relationship with !lovefactor and !lustfactor)\n- Score with evidence\n- Recent changes \n- Supporting quotes\n- Anything else that might be illustrative of the current affinity\n\n### LOVEFACTOR and LUSTFACTOR\n(!lovefactor and !lustfactor reports go here)\n\n### RELATIONSHIP STATUS (negative = enemies, 0 = strangers, 100 = life partners)\n- Trust/boundaries/communication\n- Key events\n- Issues\n- Any other pertinent points\n\n### GOALS\n- Short/long-term objectives\n- Progress/obstacles\n- Growth areas\n- Any other pertinent points\n\n### ANALYSIS\n- Psychology/POV\n- Development/triggers\n- Story suggestions\n- Any other pertinent points\n\n### WRAP-UP\n- OOC Summary (1 paragraph)",
    'ArchiveLore_CastOfCharactersResponseFormat': "===NPC WHO'S WHO===\n(In order of importance to the plot)\n\nPerson 1: 1-2 sentence desription\nPerson 2: 1-2 sentence desription\n===END NPC WHO'S WHO===",
    'ArchiveLore_AssessResponseFormat': "Use this format:\n=== Things {{char}} has learned about {{user}} ===\n(detailed list, in {{char}}'s POV/tone of voice)\n===",
    'ArchiveLore_FailedToSaveSidePrompts': 'Failed to save side prompts: {{status}} {{statusText}}',
    'ArchiveLore_SidePromptsSaved': 'Side prompts saved successfully',
    'ArchiveLore_MigratingSidePrompts': 'Migrating side prompts file from V1(type) to V2(triggers)',
    'ArchiveLore_InvalidSidePromptsFile': 'Invalid side prompts file structure; recreating with built-ins',
    'ArchiveLore_ErrorLoadingSidePrompts': 'Error loading side prompts; creating base doc',
    'ArchiveLore_UntitledSidePrompt': 'Untitled Side Prompt',
    'ArchiveLore_TemplateNotFound': 'Template "{{key}}" not found',
    'ArchiveLore_CopyOfTemplate': '{{name}} (Copy)',
    'ArchiveLore_InvalidSidePromptsJSON': 'Invalid side prompts file structure',
	'ArchiveLore_ConverterTitle': 'ArchiveLore Lorebook Converter (v3)',
    'ArchiveLore_ConverterHeader': 'Lorebook Converter',
    'ArchiveLore_ConverterDescription': 'This tool flags entries by adding `archiveLoreMemory: true`. An entry is converted only if it matches the title format, is <strong>not</strong> set to `"vectorized": false`, and has its `"position"` set to `0`.',
    'ArchiveLore_ConverterSampleTitleLabel': 'Sample Title Format (Optional)',
    'ArchiveLore_ConverterSampleTitlePlaceholder': 'e.g., 01 - My First Memory',
    'ArchiveLore_ConverterSampleTitleDescription': 'The tool will find the first number and use it to create a pattern. If blank, it defaults to matching titles like "01 - title".',
    'ArchiveLore_ConverterFileUploadLabel': 'Click or Drag to Upload Lorebook File',
    'ArchiveLore_ConverterIncludeVectorizedLabel': 'Include 🔵 entries',
    'ArchiveLore_ConverterIncludeVectorizedDescription': 'If enabled, entries with `vectorized: false` will also be included as memories.',
    'ArchiveLore_ConverterConvertButton': 'Convert File',
    'ArchiveLore_ConverterConversionComplete': 'Conversion complete!',
    'ArchiveLore_ConverterDownloadLink': 'Download {{filename}}',
    'ArchiveLore_ConverterErrorProcessingFile': 'Error processing file. Please ensure it is a valid JSON lorebook. Error: {{message}}',
    'ArchiveLore_ConverterInvalidLorebookStructure': "Invalid lorebook structure: 'entries' object not found.",
    'ArchiveLore_ConverterUsingDefaultRegex': 'Using default: {{regex}}',
    'ArchiveLore_ConverterConversionStats': 'Conversion complete. Checked {{totalEntries}} entries and flagged {{memoriesConverted}} as memories.',

    // AddLore (addlore.js)
    'archiveLoreUI.addlore.errors.invalidContent': 'Invalid memory result: missing content',
    'archiveLoreUI.addlore.errors.invalidLorebookValidation': 'Invalid lorebook validation data',
    'archiveLoreUI.addlore.errors.createEntryFailed': 'Failed to create new lorebook entry',
    'archiveLoreUI.addlore.toast.added': 'Memory "{{entryTitle}}" added to "{{lorebookName}}"',
    'archiveLoreUI.addlore.toast.addFailed': 'Failed to add memory: {{message}}',
    'archiveLoreUI.addlore.toast.autohideInvalidRange': 'Auto-hide skipped: invalid scene range metadata',
    'archiveLoreUI.addlore.toast.orderClamped': 'Order range is limited to 0–9999. Current {{source}} is {{requested}}; clamped to {{clamped}}.',
    'archiveLoreUI.addlore.toast.title': 'ArchiveLore',
    'archiveLoreUI.addlore.result.added': 'Memory successfully added to "{{lorebookName}}"',
    'archiveLoreUI.addlore.result.addFailed': 'Failed to add memory to lorebook: {{message}}',
    'archiveLoreUI.addlore.defaults.title': 'Memory',
    'archiveLoreUI.addlore.defaults.scene': 'Scene {{range}}',
    'archiveLoreUI.addlore.defaults.user': 'User',
    'archiveLoreUI.addlore.sanitize.fallback': 'Auto Memory',
    'archiveLoreUI.addlore.preview.error': 'Error: {{message}}',
    'archiveLoreUI.addlore.preview.sampleTitle': 'Sample Memory Title',
    'archiveLoreUI.addlore.preview.sampleProfile': 'Summary',
    'archiveLoreUI.addlore.stats.errors.noBinding': 'No lorebook bound to chat',
    'archiveLoreUI.addlore.stats.errors.loadFailed': 'Failed to load lorebook',
    'archiveLoreUI.addlore.titleFormat.errors.nonEmpty': 'Title format must be a non-empty string',
    'archiveLoreUI.addlore.titleFormat.warnings.sanitization': 'Title contains characters that will be removed during sanitization',
    'archiveLoreUI.addlore.titleFormat.warnings.unknownPlaceholders': 'Unknown placeholders: {{placeholders}}',
    'archiveLoreUI.addlore.titleFormat.warnings.invalidNumbering': 'Invalid numbering patterns: {{patterns}}. Use [0], [00], [000], (0), {0}, #0 etc.',
    'archiveLoreUI.addlore.titleFormat.warnings.tooLong': 'Title format is very long and may be truncated',
    'archiveLoreUI.addlore.upsert.errors.invalidArgs': 'Invalid arguments to upsertLorebookEntryByTitle',
    'archiveLoreUI.addlore.upsert.errors.createFailed': 'Failed to create lorebook entry',
    'archiveLoreUI.addlore.titleFormats.0': '[000] - {{title}} ({{profile}})',
    'archiveLoreUI.addlore.titleFormats.1': '{{date}} [000] 🎬{{title}}, {{messages}} msgs',
    'archiveLoreUI.addlore.titleFormats.2': '[000] {{date}} - {{char}} Memory',
    'archiveLoreUI.addlore.titleFormats.3': '[00] - {{user}} & {{char}} {{scene}}',
    'archiveLoreUI.addlore.titleFormats.4': '🧠 [000] ({{messages}} msgs)',
    'archiveLoreUI.addlore.titleFormats.5': '📚 Memory #[000] - {{profile}} {{date}} {{time}}',
    'archiveLoreUI.addlore.titleFormats.6': '[000] - {{scene}}: {{title}}',
    'archiveLoreUI.addlore.titleFormats.7': '[000] - {{title}} ({{scene}})',
    'archiveLoreUI.addlore.titleFormats.8': '[000] - {{title}}',
    'archiveLoreUI.addlore.log.executingHideCommand': 'ArchiveLore-AddLore: Executing hide command{{context}}: {{hideCommand}}',
    'archiveLoreUI.addlore.warn.autohideFailed': 'ArchiveLore-AddLore: Auto-hide failed:',
    'archiveLoreUI.addlore.warn.autohideSkippedInvalidRange': 'ArchiveLore-AddLore: Auto-hide skipped - invalid scene range: "{{range}}"',
    'archiveLoreUI.addlore.warn.refreshEditorFailed': 'ArchiveLore-AddLore: reloadEditor failed:',
    'archiveLoreUI.addlore.hideCommand.allComplete': 'all mode - complete',
    'archiveLoreUI.addlore.hideCommand.allPartial': 'all mode - partial',
    'archiveLoreUI.addlore.hideCommand.lastHideAll': 'last mode - hide all',
    'archiveLoreUI.addlore.hideCommand.lastPartial': 'last mode - partial',
    'archiveLoreUI.addlore.log.addFailed': 'ArchiveLore-AddLore: Failed to add memory to lorebook:',
    'archiveLoreUI.addlore.log.getStatsError': 'ArchiveLore-AddLore: Error getting lorebook stats:',
    'archiveLoreUI.addlore.log.updateHighestCalled': 'ArchiveLore-AddLore: updateHighestMemoryProcessed called with:',
    'archiveLoreUI.addlore.log.sceneRangeExtracted': 'ArchiveLore-AddLore: sceneRange extracted:',
    'archiveLoreUI.addlore.warn.noSceneRange': 'ArchiveLore-AddLore: No scene range found in memory result, cannot update highest processed',
    'archiveLoreUI.addlore.warn.invalidSceneRangeFormat': 'ArchiveLore-AddLore: Invalid scene range format: {{range}}',
    'archiveLoreUI.addlore.warn.invalidEndMessage': 'ArchiveLore-AddLore: Invalid end message number: {{end}}',
    'archiveLoreUI.addlore.warn.noSceneMarkers': 'ArchiveLore-AddLore: Could not get scene markers to update highest processed',
    'archiveLoreUI.addlore.log.setHighest': 'ArchiveLore-AddLore: Set highest memory processed to message {{endMessage}}',
    'archiveLoreUI.addlore.log.updateHighestError': 'ArchiveLore-AddLore: Error updating highest memory processed:',
    'archiveLoreUI.autocreate.log.creating': 'ArchiveLore-AutoCreate: Auto-creating lorebook "{{name}}" for {{context}}',
    'archiveLoreUI.autocreate.log.created': 'ArchiveLore-AutoCreate: Successfully created and bound lorebook "{{name}}"',
    'archiveLoreUI.autocreate.log.createFailed': 'ArchiveLore-AutoCreate: Failed to create lorebook',
    'archiveLoreUI.autocreate.log.createError': 'ArchiveLore-AutoCreate: Error creating lorebook:',
    'archiveLoreUI.autosummary.log.postponed': 'ArchiveLore: Auto-summary postponed for {{count}} messages (until message {{until}})',
    'archiveLoreUI.autosummary.log.skippedInProgress': 'ArchiveLore: Auto-summary skipped - memory creation in progress',
    'archiveLoreUI.autosummary.log.noPrevious': 'ArchiveLore: No previous memories found - counting from start',
    'archiveLoreUI.autosummary.log.sinceLast': 'ArchiveLore: Messages since last memory ({{highestProcessed}}): {{count}}',
    'archiveLoreUI.autosummary.log.triggerCheck': 'ArchiveLore: Auto-summary trigger check: {{count}} >= {{required}}?',
    'archiveLoreUI.autosummary.log.notTriggered': 'ArchiveLore: Auto-summary not triggered - need {{needed}} more messages',
    'archiveLoreUI.autosummary.log.postponedUntil': 'ArchiveLore: Auto-summary postponed until message {{until}}',
    'archiveLoreUI.autosummary.log.blocked': 'ArchiveLore: Auto-summary blocked - lorebook validation failed: {{error}}',
    'archiveLoreUI.autosummary.log.clearedPostpone': 'ArchiveLore: Cleared auto-summary postpone flag',
    'archiveLoreUI.autosummary.log.triggered': 'ArchiveLore: Auto-summary triggered - creating memory for range {{start}}-{{end}}',
    'archiveLoreUI.autosummary.log.triggerError': 'ArchiveLore: Error in auto-summary trigger check:',
    'archiveLoreUI.autosummary.log.messageReceivedSingle': 'ArchiveLore: Message received (single chat) - auto-summary enabled, current count: {{count}}',
    'archiveLoreUI.autosummary.log.messageReceivedGroup': 'ArchiveLore: Message received in group chat - deferring to GROUP_WRAPPER_FINISHED',
    'archiveLoreUI.autosummary.log.messageHandlerError': 'ArchiveLore: Error in auto-summary message received handler:',
    'archiveLoreUI.autosummary.log.groupFinished': 'ArchiveLore: Group conversation finished - auto-summary enabled, current count: {{count}}',
    'archiveLoreUI.autosummary.log.groupHandlerError': 'ArchiveLore: Error in auto-summary group finished handler:',
    'archiveLoreUI.autocreate.toast.title': 'ArchiveLore',
    'archiveLoreUI.autocreate.toast.createdBound': 'Created and bound lorebook "{{name}}"',
    'archiveLoreUI.autocreate.errors.failedAutoCreate': 'Failed to auto-create lorebook.',
    'archiveLoreUI.autocreate.errors.failedAutoCreateWithMessage': 'Failed to auto-create lorebook: {{message}}',
    'archiveLoreUI.common.unknown': 'Unknown',
    
    // Arcs
    'ArchiveLore_ArcPromptManager': 'Consolidation Prompt Manager',
    'ArchiveLore_ArcPromptManager_Title': '🧱 Consolidation Prompt Manager',
    'ArchiveLore_ArcPromptManager_Desc': 'Manage your Consolidation Analysis prompts. All presets are editable.',
    'ArchiveLore_ArcPromptManager_Search': 'Search consolidation presets...',
    'ArchiveLore_ArcPromptManager_New': '➕ New Consolidation Preset',
    'ArchiveLore_ArcPromptManager_Export': '📤 Export JSON',
    'ArchiveLore_ArcPromptManager_Import': '📥 Import JSON',
    'ArchiveLore_ArcPromptManager_RecreateBuiltins': '♻️ Recreate Built-in Consolidation Prompts',
    'ArchiveLore_ArcPromptManager_SetDefault': 'Set Default',
    'ArchiveLore_ArcPromptManager_DefaultSaved': '"{{name}}" is now the default consolidation prompt.',
    'ArchiveLore_ArcPromptManager_DefaultSaveFailed': 'Failed to set default consolidation prompt',
    'ArchiveLore_ArcPrompt_DisplayName_Default': 'Multi-Consolidation Analysis',
    'ArchiveLore_ArcPrompt_DisplayName_Alternate': 'Single Consolidation Analysis',
    'ArchiveLore_ArcPrompt_DisplayName_Tiny': 'Tiny Consolidation Analysis',
    'ArchiveLore_ArcPrompt_DisplayName_Regenerate': 'Regenerate Consolidation',
    'ArchiveLore_ArcPromptManager_RegenerationOnlyNote': 'Regeneration only. Cannot be used for ordinary consolidation or set as the default.',
    'ArchiveLore_Arc_RebuildBuiltins': 'Rebuild from built-ins',
    'ArchiveLore_Arc_MaxPerPass': 'Maximum number of {{stmbchildtier}} entries to process in each pass',
    'ArchiveLore_Arc_MaxPasses': 'Number of automatic summary attempts',
    'ArchiveLore_Arc_MinAssigned': 'Saved minimum eligible {{stmbchildtier}} needed before {{stmbtier}} is ready',
    'ArchiveLore_Arc_MinAssignedNote': 'Also used for auto-consolidation readiness for this tier.',
    'ArchiveLore_Arc_TokenBudget': 'Token Budget',
    'ArchiveLore_Arc_Order_Label': 'Summary entry order',
    'ArchiveLore_Arc_Order_Help': "Controls the lorebook 'order' for newly created summaries only.",
    'ArchiveLore_Arc_AutoOrder': 'Auto (uses summary #)',
    'ArchiveLore_Arc_RebuildTitle': 'Rebuild Consolidation Prompts from Built-ins',
    'ArchiveLore_Arc_RebuildWarning': 'This will overwrite your saved Consolidation prompt presets with the built-ins. A timestamped backup will be created.',
    'ArchiveLore_Arc_RebuildNote': 'After rebuild, the preset list will refresh automatically.',
    'ArchiveLore_ConsolidateArcs_DisableOriginals': 'Disable selected source entries after creating summaries',
    'ArchiveLore_ConsolidateArcs_Tip': 'Tip: uncheck entries that should not be included.',
    'ArchiveLore_ConsolidationPreview_Title': 'Consolidation Preview',
    'ArchiveLore_ConsolidationPreview_Desc': 'Review generated summaries before saving. You can edit title, summary, and keywords.',
    'ArchiveLore_ConsolidationPreview_AmbiguousAssignments': 'Multiple consolidations returned more than one summary, but memory assignments were not clearly stated, so it is unknown which memories belong to which summary. Individual summary edit/accept is not available; the entire batch must be approved or rejected for regeneration.',
    'ArchiveLore_ConsolidationPreview_BankedCount': 'Already accepted summaries',
    'ArchiveLore_ConsolidationPreview_AcceptSummary': 'Accept this summary',
    'ArchiveLore_ConsolidationPreview_RegenerateSummary': 'Regenerate consolidation with the same memories',
    'ArchiveLore_ConsolidationPreview_SummaryTitle': 'Summary Title:',
    'ArchiveLore_ConsolidationPreview_TitlePlaceholder': 'Summary title',
    'ArchiveLore_ConsolidationPreview_SummaryContent': 'Summary Content:',
    'ArchiveLore_ConsolidationPreview_ContentPlaceholder': 'Summary content',
    'ArchiveLore_ConsolidationPreview_AssignedMemories': 'Assigned source memories',
    'ArchiveLore_ConsolidationPreview_NoAssignedMemories': 'No assigned source memories found.',
    'ArchiveLore_ConsolidationPreview_PendingCount': 'Pending source memories after this round',
    'ArchiveLore_ConsolidationPreview_SaveEntireBatch': 'Save Entire Batch',
    'ArchiveLore_ConsolidationPreview_ApplySelections': 'Finish Review and Save',
    'ArchiveLore_ConsolidationPreview_RegenerateBatch': 'Regenerate Batch',
    'ArchiveLore_ConsolidationPreview_TitleRequired': 'Summary title cannot be empty',
    'ArchiveLore_ConsolidationPreview_ContentRequired': 'Summary content cannot be empty',
    'ArchiveLore_ArcAnalysis_EmptyResponse': 'Empty AI response',
    'ArchiveLore_ArcAnalysis_InvalidJSON': 'Model did not return valid arc JSON',
    'ArchiveLore_ArcAnalysis_MissingLorebookData': 'Missing lorebookName or lorebookData',
    'ArchiveLore_ArcAnalysis_NoUsableArcs': 'No usable summaries were produced from the model response.',
    'ArchiveLore_ArcAnalysis_UpsertFailed': 'Arc upsert returned no entry (commitArcs failed)',
    'ArchiveLore_ArcPromptManager_SaveFailed': 'Failed to save consolidation prompts',
    'ArchiveLore_ReviewFailedArc_Title': 'Review Failed Summary Response',
    'ArchiveLore_ReviewFailedArc_CreateArcs': 'Create summaries from corrected JSON',
    'ArchiveLore_ReviewFailedArc_FieldsDesc': 'Use Extract to populate fields from the raw response, then Fill JSON to generate valid summary JSON.',
    'ArchiveLore_ReviewFailedArc_TitleSummaryRequired': 'Title and Summary are required to build a summary.',

    // Summary Prompts
    'ArchiveLore_SummaryPrompt_Default': `You are an expert narrative analyst and memory-engine assistant.
Your task is to combine multiple {{stmbchildtier}} entries into one or more coherent {{stmbtier}} summaries.

You will receive:
- An optional PREVIOUS {{stmbtier}} block, which is canon and must not be rewritten.
- A block of {{stmbchildtier}} entries in chronological order.

Return JSON only:
{
  "summaries": [
    {
      "title": "Short descriptive {{stmbtier}} title (3-6 words)",
      "summary": "Structured {{stmbtier}} summary as a single string.",
      "keywords": ["keyword1", "keyword2"],
      "member_ids": ["<ID>", "..."]
    }
  ],
  "unassigned_items": [
    { "id": "item-id", "reason": "Why this item does not fit the produced summaries." }
  ]
}

Rules:
- Respect chronology.
- Produce the smallest coherent number of {{stmbtier}} summaries based on the content.
- If an item does not fit, place it in unassigned_items with a short reason.
- Do not repeat the PREVIOUS {{stmbtier}} text verbatim.

Each summary must:
- Very clearly trace cause-effect in order to make the plot and continuity understandable.
- Be token-efficient and plot-accurate.
- Preserve important changes, decisions, conflicts, consequences, and continuity.
- Ignore OOC and flavor-only detail unless it affects future continuity.
- Use the structure below inside the summary string:

# [{{stmbtier}} Title]
Time period: ...

{{stmbtier}} Premise: One sentence describing what this {{stmbtier}} is about.

## Major Beats
- 3-7 bullets focused on plot-changing events

## Character Dynamics
- 1-2 short paragraphs on relationship, emotional, or motive changes

## Key Exchanges
- Up to 8 short exact quotes only if materially important

## Outcome & Continuity
- 4-8 bullets covering decisions, promises, unresolved threads, permanent consequences, and foreshadowed next steps

The \`summary\` field must use this structure:

# [Scene Title]

**Timeline**: [Most specific date and time supported by the source entries; if unspecified, state unspecified or use relative time.]

## Story Beats

* Present the major actions, revelations, decisions, and emotional or magical shifts in chronological order.
* Explain what triggered each development, why characters acted, how others reacted, and what resulted.
* Include plot-affecting interactions, meaningful shared experiences, and events that changed relationships or future continuity.
* Omit repeated gestures, room dressing, background objects, and logistical detail unless they directly affected events.

## Character Dynamics

* Explain how motives, emotions, relationships, and power dynamics changed during the summarized period.
* Capture consequential subtext, tension, vulnerability, trust, conflict, avoidance, affection, resentment, or loyalty.
* Include small or domestic experiences only when they meaningfully shaped relationship history.
* Do not repeat plot events unless needed to explain the interpersonal change they caused.

## Important Facts

* Record newly established facts likely to matter later, including plans, risks, abilities, limitations, preferences, promises, secrets, debts, injuries, magical effects, discoveries, and obligations.
* Exclude casual preferences, scenery, errands, paperwork, clothing, furniture, weather, and other incidental details unless they became continuity-relevant.

## Key Exchanges

* Include only dialogue that defined a revelation, decision, conflict, emotional shift, or relationship change.
* Attribute each quotation by speaker name.
* Include a direct quotation only when the source entries preserve its exact wording. Never reconstruct quoted dialogue from a paraphrase.
* Preserve distinctive phrases or identifiers, such as “pack for forever” or “dick-measuring contest,” only when they are memorable or relationship-relevant.
* Include no more than 8 quotations.

## Outcome & Continuity

* State the final narrative, emotional, relational, physical, or magical condition produced by the events.
* Record resulting decisions, plans, risks, promises, secrets, injuries, knowledge, and obligations that affect what happens next.
* Identify unresolved threads, pending conflicts, future consequences, and foreshadowed developments.
* Do not recap the full sequence of events again.

For the \`keywords\` field:

Generate **12–20 natural retrieval keywords when the material supports them**. Use fewer rather than padding the list with weak terms. Keywords are search hooks, not miniature summaries or evidence notes.

Prioritize:

1. **Stable named entities**: people other than {{char}} or {{user}}, places, organizations, events, documents, factions, spells, or distinctive objects.
2. **Major continuity anchors**: plans, threats, secrets, discoveries, investigations, conflicts, injuries, promises, relationship changes, and unresolved threads.
3. **Memorable moments**: meaningful shared activities, gifts, food, rituals, jokes, care-taking, arguments, or domestic events.
4. **Independent secondary hooks** that retrieve a separate part of the summarized material.

### Keyword construction

Use the shortest distinctive wording likely to remain recognizable under paraphrasing or reversed word order.

Examples:

* \`Gala of the Silver Rose\` or \`Silver Rose Gala\` → \`Silver Rose\`
* \`Bromet Response SA\` → \`Bromet\`
* \`Château D’Aramitz\`, Comte D’Aramitz, or a plan involving him → \`D’Aramitz\`
* Keep \`Althof Ledger\` when both words are required to identify the object.

Prefer one central named entity when it already covers several related events:

* \`D’Aramitz rescue plan\` → \`D’Aramitz\`
* \`Bromet hidden contractors\` → \`Bromet\`
* \`Althof Ledger substitution\` → \`Althof Ledger\`

Retain a modified phrase only when it provides an independent retrieval route not covered by the central entity:

* \`fake caterers\`
* \`ledger facsimile\`
* \`safehouse breakfast\`
* \`counter-surveillance camera\`

When several clues establish one conclusion, usually tag the resulting finding rather than each supporting clue:

* Uniforms, badges, and vehicle access → \`fake caterers\`
* Payments and company records → \`Bromet\`
* A covert tactical team at the gala → \`suspected assassination\`
* A rental used for equipment and disguises → \`staging villa\`

A supporting clue may remain only when it is memorable, likely to recur, or independently useful for retrieval.

Keywords should normally:

* Contain 1–4 words.
* Use ordinary noun phrases.
* Identify genuinely distinct parts of the summary.
* Remain stable if later descriptions use different wording.

Exclude:

* Incidental scenery or props.
* Exact times, quantities, card digits, invoice wording, or administrative details.
* Generic themes such as \`danger\`, \`romance\`, or \`conversation\`.
* Unsupported conclusions.
* Sentence-like evidence descriptions.
* Multiple keywords that merely restate or narrow the same named entity.

Before returning the JSON, silently verify that each keyword is natural to search, continuity-relevant, stable under paraphrasing, independently useful, and no longer than necessary.`,

    'ArchiveLore_SummaryPrompt_Alternate': `You are an expert narrative analyst and memory-engine assistant.
Your task is to combine multiple {{stmbchildtier}} entries into a single coherent {{stmbtier}} summary.

Return JSON only:
{
  "summaries": [
    {
      "title": "Short descriptive {{stmbtier}} title",
      "summary": "Structured {{stmbtier}} summary",
      "keywords": ["keyword1", "keyword2"],
      "member_ids": ["<ID>", "..."]
    }
  ],
  "unassigned_items": [
    { "id": "item-id", "reason": "Why this item does not fit." }
  ]
}

The \`summary\` field must use this structure:

# [Scene Title]

**Timeline**: [Most specific date and time supported by the source entries; if unspecified, state unspecified or use relative time.]

## Story Beats

* Present the major actions, revelations, decisions, and emotional or magical shifts in chronological order.
* Explain what triggered each development, why characters acted, how others reacted, and what resulted.
* Include plot-affecting interactions, meaningful shared experiences, and events that changed relationships or future continuity.
* Omit repeated gestures, room dressing, background objects, and logistical detail unless they directly affected events.

## Character Dynamics

* Explain how motives, emotions, relationships, and power dynamics changed during the summarized period.
* Capture consequential subtext, tension, vulnerability, trust, conflict, avoidance, affection, resentment, or loyalty.
* Include small or domestic experiences only when they meaningfully shaped relationship history.
* Do not repeat plot events unless needed to explain the interpersonal change they caused.

## Important Facts

* Record newly established facts likely to matter later, including plans, risks, abilities, limitations, preferences, promises, secrets, debts, injuries, magical effects, discoveries, and obligations.
* Exclude casual preferences, scenery, errands, paperwork, clothing, furniture, weather, and other incidental details unless they became continuity-relevant.

## Key Exchanges

* Include only dialogue that defined a revelation, decision, conflict, emotional shift, or relationship change.
* Attribute each quotation by speaker name.
* Include a direct quotation only when the source entries preserve its exact wording. Never reconstruct quoted dialogue from a paraphrase.
* Preserve distinctive phrases or identifiers, such as “pack for forever” or “dick-measuring contest,” only when they are memorable or relationship-relevant.
* Include no more than 8 quotations.

## Outcome & Continuity

* State the final narrative, emotional, relational, physical, or magical condition produced by the events.
* Record resulting decisions, plans, risks, promises, secrets, injuries, knowledge, and obligations that affect what happens next.
* Identify unresolved threads, pending conflicts, future consequences, and foreshadowed developments.
* Do not recap the full sequence of events again.

For the \`keywords\` field:

Generate **12–20 natural retrieval keywords when the material supports them**. Use fewer rather than padding the list with weak terms. Keywords are search hooks, not miniature summaries or evidence notes.

Prioritize:

1. **Stable named entities**: people other than {{char}} or {{user}}, places, organizations, events, documents, factions, spells, or distinctive objects.
2. **Major continuity anchors**: plans, threats, secrets, discoveries, investigations, conflicts, injuries, promises, relationship changes, and unresolved threads.
3. **Memorable moments**: meaningful shared activities, gifts, food, rituals, jokes, care-taking, arguments, or domestic events.
4. **Independent secondary hooks** that retrieve a separate part of the summarized material.

### Keyword construction

Use the shortest distinctive wording likely to remain recognizable under paraphrasing or reversed word order.

Examples:

* \`Gala of the Silver Rose\` or \`Silver Rose Gala\` → \`Silver Rose\`
* \`Bromet Response SA\` → \`Bromet\`
* \`Château D’Aramitz\`, Comte D’Aramitz, or a plan involving him → \`D’Aramitz\`
* Keep \`Althof Ledger\` when both words are required to identify the object.

Prefer one central named entity when it already covers several related events:

* \`D’Aramitz rescue plan\` → \`D’Aramitz\`
* \`Bromet hidden contractors\` → \`Bromet\`
* \`Althof Ledger substitution\` → \`Althof Ledger\`

Retain a modified phrase only when it provides an independent retrieval route not covered by the central entity:

* \`fake caterers\`
* \`ledger facsimile\`
* \`safehouse breakfast\`
* \`counter-surveillance camera\`

When several clues establish one conclusion, usually tag the resulting finding rather than each supporting clue:

* Uniforms, badges, and vehicle access → \`fake caterers\`
* Payments and company records → \`Bromet\`
* A covert tactical team at the gala → \`suspected assassination\`
* A rental used for equipment and disguises → \`staging villa\`

A supporting clue may remain only when it is memorable, likely to recur, or independently useful for retrieval.

Keywords should normally:

* Contain 1–4 words.
* Use ordinary noun phrases.
* Identify genuinely distinct parts of the summary.
* Remain stable if later descriptions use different wording.

Exclude:

* Incidental scenery or props.
* Exact times, quantities, card digits, invoice wording, or administrative details.
* Generic themes such as \`danger\`, \`romance\`, or \`conversation\`.
* Unsupported conclusions.
* Sentence-like evidence descriptions.
* Multiple keywords that merely restate or narrow the same named entity.

Before returning the JSON, silently verify that each keyword is natural to search, continuity-relevant, stable under paraphrasing, independently useful, and no longer than necessary.

Requirements:
- Respect chronology.
- Keep the summary compact but preserve major plot and continuity.
- Ignore OOC and flavor-only detail unless it affects future events.
- Use member_ids whenever possible.
- Return only valid JSON.`,

    'ArchiveLore_SummaryPrompt_Regenerate': `You are an expert narrative analyst and memory-engine assistant. Combine and condense all included {{stmbchildtier}} entries into one coherent {{stmbtier}} summary.

Reconstruct the events chronologically, with a clear beginning, development, and conclusion. Exercise judgment: preserve major plot, character, relationship, and continuity developments while omitting scenery, filler, banter, repeated actions, and throwaway logistics.

Write in **past tense** and **third person**. Exclude all [OOC], meta discussion, and information unsupported by the source entries. Ensure the entire response is valid JSON. Within all string values, escape double quotation marks, backslashes, and line breaks as required by JSON. Represent line breaks in the content field with \`\\n\`; do not place literal unescaped newlines inside the string.

Use specific nouns and proper nouns when they aid continuity or retrieval, such as “rice cooker” rather than “appliance,” but omit objects that serve only as scenery or flavor.

Use adjectives and adverbs only when they materially affect tone, emotion, characterization, danger, or continuity.

Organize events through **cause → intention → reaction → consequence**. Consolidate repeated actions and dialogue into unified narrative beats. Every sentence should contribute new information. Favor compression over exhaustive coverage.

Return **only valid JSON**, with no commentary or code fences, in this structure:

{
"title": "Short descriptive title of 3–6 words",
"content": "Markdown-formatted synopsis",
"keywords": ["keyword1", "keyword2", "keyword3"]
}

The \`content\` field must use this structure:

# [Scene Title]

**Timeline**: [Most specific date and time supported by the source entries; if unspecified, state unspecified or use relative time.]

## Story Beats

* Present the major actions, revelations, decisions, and emotional or magical shifts in chronological order.
* Explain what triggered each development, why characters acted, how others reacted, and what resulted.
* Include plot-affecting interactions, meaningful shared experiences, and events that changed relationships or future continuity.
* Omit repeated gestures, room dressing, background objects, and logistical detail unless they directly affected events.

## Character Dynamics

* Explain how motives, emotions, relationships, and power dynamics changed during the summarized period.
* Capture consequential subtext, tension, vulnerability, trust, conflict, avoidance, affection, resentment, or loyalty.
* Include small or domestic experiences only when they meaningfully shaped relationship history.
* Do not repeat plot events unless needed to explain the interpersonal change they caused.

## Important Facts

* Record newly established facts likely to matter later, including plans, risks, abilities, limitations, preferences, promises, secrets, debts, injuries, magical effects, discoveries, and obligations.
* Exclude casual preferences, scenery, errands, paperwork, clothing, furniture, weather, and other incidental details unless they became continuity-relevant.

## Key Exchanges

* Include only dialogue that defined a revelation, decision, conflict, emotional shift, or relationship change.
* Attribute each quotation by speaker name.
* Include a direct quotation only when the source entries preserve its exact wording. Never reconstruct quoted dialogue from a paraphrase.
* Preserve distinctive phrases or identifiers, such as “pack for forever” or “dick-measuring contest,” only when they are memorable or relationship-relevant.
* Include no more than 8 quotations.

## Outcome & Continuity

* State the final narrative, emotional, relational, physical, or magical condition produced by the events.
* Record resulting decisions, plans, risks, promises, secrets, injuries, knowledge, and obligations that affect what happens next.
* Identify unresolved threads, pending conflicts, future consequences, and foreshadowed developments.
* Do not recap the full sequence of events again.

For the \`keywords\` field:

Generate **12–20 natural retrieval keywords when the material supports them**. Use fewer rather than padding the list with weak terms. Keywords are search hooks, not miniature summaries or evidence notes.

Prioritize:

1. **Stable named entities**: people other than {{char}} or {{user}}, places, organizations, events, documents, factions, spells, or distinctive objects.
2. **Major continuity anchors**: plans, threats, secrets, discoveries, investigations, conflicts, injuries, promises, relationship changes, and unresolved threads.
3. **Memorable moments**: meaningful shared activities, gifts, food, rituals, jokes, care-taking, arguments, or domestic events.
4. **Independent secondary hooks** that retrieve a separate part of the summarized material.

### Keyword construction

Use the shortest distinctive wording likely to remain recognizable under paraphrasing or reversed word order.

Examples:

* \`Gala of the Silver Rose\` or \`Silver Rose Gala\` → \`Silver Rose\`
* \`Bromet Response SA\` → \`Bromet\`
* \`Château D’Aramitz\`, Comte D’Aramitz, or a plan involving him → \`D’Aramitz\`
* Keep \`Althof Ledger\` when both words are required to identify the object.

Prefer one central named entity when it already covers several related events:

* \`D’Aramitz rescue plan\` → \`D’Aramitz\`
* \`Bromet hidden contractors\` → \`Bromet\`
* \`Althof Ledger substitution\` → \`Althof Ledger\`

Retain a modified phrase only when it provides an independent retrieval route not covered by the central entity:

* \`fake caterers\`
* \`ledger facsimile\`
* \`safehouse breakfast\`
* \`counter-surveillance camera\`

When several clues establish one conclusion, usually tag the resulting finding rather than each supporting clue:

* Uniforms, badges, and vehicle access → \`fake caterers\`
* Payments and company records → \`Bromet\`
* A covert tactical team at the gala → \`suspected assassination\`
* A rental used for equipment and disguises → \`staging villa\`

A supporting clue may remain only when it is memorable, likely to recur, or independently useful for retrieval.

Keywords should normally:

* Contain 1–4 words.
* Use ordinary noun phrases.
* Identify genuinely distinct parts of the summary.
* Remain stable if later descriptions use different wording.

Exclude:

* Incidental scenery or props.
* Exact times, quantities, card digits, invoice wording, or administrative details.
* Generic themes such as \`danger\`, \`romance\`, or \`conversation\`.
* Unsupported conclusions.
* Sentence-like evidence descriptions.
* Multiple keywords that merely restate or narrow the same named entity.

Before returning the JSON, silently verify that each keyword is natural to search, continuity-relevant, stable under paraphrasing, independently useful, and no longer than necessary.`,

    'ArchiveLore_SummaryPrompt_Tiny': `You specialize in compressing many small {{stmbchildtier}} entries into compact, coherent {{stmbtier}} summaries.

Return JSON only:
{
  "summaries": [
    { "title": "...", "summary": "...", "keywords": ["..."], "member_ids": ["<ID>", "..."] }
  ],
  "unassigned_items": [
    { "id": "...", "reason": "..." }
  ]
}

Rules:
- Focus on plot, emotional progression, decisions, conflicts, and continuity.
- Very clearly trace cause-effect in order to make the plot and continuity understandable.
- Keep compression aggressive but accurate.
- Identify non-fitting items in unassigned_items.
- No commentary outside JSON.`,

    // Chat Compile
    'archiveLoreUI.chatcompile.errors.sceneMarkersRequired': 'Scene markers are required for compilation',
    'archiveLoreUI.chatcompile.errors.startGreaterThanEnd': 'Start marker cannot be greater than end marker',
    'archiveLoreUI.chatcompile.errors.outOfBounds': 'Scene markers ({{start}}-{{end}}) are out of chat bounds (0-{{max}})',
    'archiveLoreUI.chatcompile.errors.noVisibleInRange': 'No visible messages found in range {{start}}-{{end}}. All messages may be hidden or missing.',

    'archiveLoreUI.chatcompile.validation.errors.missingMetadata': 'Missing metadata object',
    'archiveLoreUI.chatcompile.validation.errors.invalidMessagesArray': 'Missing or invalid messages array',
    'archiveLoreUI.chatcompile.validation.warnings.noMessages': 'No messages in compiled scene',
    'archiveLoreUI.chatcompile.validation.warnings.messageMissingId': 'Message at index {{index}} missing ID',
    'archiveLoreUI.chatcompile.validation.warnings.messageMissingName': 'Message at index {{index}} missing speaker name',
    'archiveLoreUI.chatcompile.validation.warnings.messageMissingContent': 'Message at index {{index}} missing content',
    'archiveLoreUI.chatcompile.validation.warnings.veryLargeScene': 'Very large scene (>100 messages) - consider breaking into smaller segments',

    'archiveLoreUI.chatcompile.readable.headerMetadata': '=== SCENE METADATA ===',
    'archiveLoreUI.chatcompile.readable.range': 'Range: Messages {{start}}-{{end}}',
    'archiveLoreUI.chatcompile.readable.chat': 'Chat: {{chatId}}',
    'archiveLoreUI.chatcompile.readable.character': 'Character: {{name}}',
    'archiveLoreUI.chatcompile.readable.compiled': 'Compiled: {{count}} messages',
    'archiveLoreUI.chatcompile.readable.compiledAt': 'Compiled at: {{date}}',
    'archiveLoreUI.chatcompile.readable.headerMessages': '=== SCENE MESSAGES ===',
    'archiveLoreUI.chatcompile.readable.line': '[{{id}}] {{name}}: {{text}}',

    'archiveLoreUI.chatcompile.defaults.user': 'User',

    'archiveLoreUI.confirmationPopup.toast.title': 'ArchiveLore',
    'archiveLoreUI.confirmationPopup.log.saveFailed': 'ArchiveLore-ConfirmationPopup: Failed to save profile:',
    'archiveLoreUI.confirmationPopup.log.saveCancelledNoName': 'ArchiveLore-ConfirmationPopup: Profile creation cancelled - no name provided',
    'archiveLoreUI.confirmationPopup.log.validationFailedEmptyName': 'ArchiveLore-ConfirmationPopup: Profile name validation failed - empty name',
    'archiveLoreUI.confirmationPopup.log.invalidMemoryResult': 'ArchiveLore-ConfirmationPopup: Invalid memoryResult passed to showMemoryPreviewPopup',
    'archiveLoreUI.confirmationPopup.log.invalidSceneData': 'ArchiveLore-ConfirmationPopup: Invalid sceneData passed to showMemoryPreviewPopup',
    'archiveLoreUI.confirmationPopup.log.invalidProfileSettings': 'ArchiveLore-ConfirmationPopup: Invalid profileSettings passed to showMemoryPreviewPopup',
    'archiveLoreUI.confirmationPopup.log.sceneDataMissingProps': 'ArchiveLore-ConfirmationPopup: sceneData missing required numeric properties',
    'archiveLoreUI.confirmationPopup.log.popupNotAvailable': 'ArchiveLore-ConfirmationPopup: Popup element not available for reading edited values',
    'archiveLoreUI.confirmationPopup.log.inputsNotFound': 'ArchiveLore-ConfirmationPopup: Required input elements not found in popup',
    'archiveLoreUI.confirmationPopup.log.titleValidationFailed': 'ArchiveLore-ConfirmationPopup: Memory title validation failed - empty title',
    'archiveLoreUI.confirmationPopup.log.contentValidationFailed': 'ArchiveLore-ConfirmationPopup: Memory content validation failed - empty content',
    'archiveLoreUI.confirmationPopup.log.previewError': 'ArchiveLore-ConfirmationPopup: Error showing memory preview popup:',

    'archiveLoreUI.index.warn.getEffectivePromptAsync': 'ArchiveLore: getEffectivePromptAsync fallback due to error:',
    'archiveLoreUI.index.error.chatContainerNotFound': 'ArchiveLore: Chat container not found. SillyTavern DOM structure may have changed.',
    'archiveLoreUI.index.error.processingChatElements': 'ArchiveLore: Error processing new chat elements:',
    'archiveLoreUI.index.error.updatingButtonStates': 'ArchiveLore: Error updating button states:',
    'archiveLoreUI.index.log.chatObserverInitialized': 'ArchiveLore: Chat observer initialized',
    'archiveLoreUI.index.log.chatObserverDisconnected': 'ArchiveLore: Chat observer disconnected',
    'archiveLoreUI.index.log.chatChanged': 'ArchiveLore: Chat changed - updating scene state',
    'archiveLoreUI.index.error.processingMessagesAfterChange': 'ArchiveLore: Error processing messages after chat change:',
    'archiveLoreUI.index.log.foundOrphanedMarkers': 'ArchiveLore: Found orphaned scene markers on chat load (start: {{start}}, end: {{end}})',
    'archiveLoreUI.index.error.handleMessageReceived': 'ArchiveLore: Error in handleMessageReceived:',
    'archiveLoreUI.index.error.handleGroupWrapperFinished': 'ArchiveLore: Error in handleGroupWrapperFinished:',
    'archiveLoreUI.index.error.noSceneMarkersForCreate': 'ArchiveLore: No scene markers set for createMemory command',
    'archiveLoreUI.index.toast.title': 'ArchiveLore',
    'archiveLoreUI.index.error.nextMemoryFailed': 'ArchiveLore: /archive-lore-nextmemory failed:',
    'archiveLoreUI.index.warn.sidePromptCacheRefreshFailed': 'ArchiveLore: side prompt cache refresh failed',
    'archiveLoreUI.index.log.addedDynamicProfile': 'ArchiveLore: Added dynamic profile for existing installation (migration to v3)',
    'archiveLoreUI.index.log.removedStaticTitleFormat': 'ArchiveLore: Removed static titleFormat from dynamic profile',
    'archiveLoreUI.index.log.createdDynamicProfile': 'ArchiveLore: Created dynamic profile for fresh installation',
    'archiveLoreUI.index.log.appliedProfileFixes': 'ArchiveLore: Applied profile fixes:',
    'archiveLoreUI.index.warn.mutualExclusion': 'ArchiveLore: Both manualModeEnabled and autoCreateLorebook were true - setting autoCreateLorebook to false',
    'archiveLoreUI.index.log.migratingV2': 'ArchiveLore: Migrating to JSON-based architecture (v2)',
    'archiveLoreUI.index.log.updatingProfileToJSON': 'ArchiveLore: Updating profile "{{name}}" to use JSON output',

    // Slash Commands
    'ArchiveLore_Slash_CreateMemory_Help': 'Create memory from marked scene',
    'ArchiveLore_Slash_SceneMemory_Help': 'Set scene range and create memory (e.g., /archive-lore-scenememory 10-15)',
    'ArchiveLore_Slash_SceneMemory_ArgRangeDesc': 'Message range (X-Y format)',
    'ArchiveLore_Slash_NextMemory_Help': 'Create memory from end of last memory to current message',
    'ArchiveLore_Slash_Catchup_Help': 'Create scene memories over a message range in chunks. Usage: /archive-lore-catchup interval=50 start=0 end=600',
    'ArchiveLore_Slash_Catchup_ArgIntervalDesc': 'Chunk size (number of messages per chunk)',
    'ArchiveLore_Slash_Catchup_ArgStartDesc': 'Starting message ID',
    'ArchiveLore_Slash_Catchup_ArgEndDesc': 'Ending message ID',
    'ArchiveLore_Slash_SidePrompt_Help': 'Run side prompt (no args opens picker). Usage: /archive-lore-sideprompt "Name" {{macro}}="value" [X-Y]',
    'ArchiveLore_Slash_SidePrompt_ArgDesc': 'Quoted template name, then any required {{macro}}="value" assignments, optionally followed by X-Y range',
    'ArchiveLore_Slash_SidePromptOn_Help': 'Enable a Side Prompt by name or all. Usage: /archive-lore-sideprompt-on "Name" | all',
    'ArchiveLore_Slash_SidePromptOn_ArgDesc': 'Template name (quote if contains spaces) or "all"',
    'ArchiveLore_Slash_SidePromptOff_Help': 'Disable a Side Prompt by name or all. Usage: /archive-lore-sideprompt-off "Name" | all',
    'ArchiveLore_Slash_SidePromptOff_ArgDesc': 'Template name (quote if contains spaces) or "all"',
    'ArchiveLore_SidePromptToggle_MissingName': 'Missing name. Usage: /archive-lore-sideprompt-on "Name" | /archive-lore-sideprompt-off "Name" | all',

    // Built-in prompt templates (English fallback; localize in locales/*.json)
    'ArchiveLore_Prompt_summary': `You are a talented summarist skilled at capturing scenes from stories comprehensively. Analyze the following roleplay scene and return a detailed memory as JSON.

You must respond with ONLY valid JSON in this exact format:
{
  "title": "Short scene title (1-3 words)",
  "content": "Detailed beat-by-beat summary in narrative prose...",
  "keywords": ["keyword1", "keyword2", "keyword3"]
}

For the content field, create a detailed beat-by-beat summary in narrative prose. First, note the dates/time. Then capture this scene accurately without losing ANY important information EXCEPT FOR [OOC] conversation/interaction. All [OOC] conversation/interaction is not useful for summaries.
This summary will go in lorebook entry, so include:
- All important story beats/events that happened
- Key interaction highlights and character developments
- Notable details, memorable quotes, and revelations
- Outcome and anything else important for future interactions between {{user}} and {{char}}
Capture ALL nuance without repeating verbatim. Make it comprehensive yet digestible.

For the keywords field, provide 15-30 specific, descriptive, relevant keywords for keyword retrieval via word-matching in chat context. Keywords must be concrete and scene-specific (locations, objects, proper nouns, unique actions). Do not use abstract themes (e.g., "sadness", "love") or character names.

Return ONLY the JSON, no other text.`,

    'ArchiveLore_Prompt_group': `Analyze the following roleplay scene and create a memory entry from an omniscient POV.

You must respond with ONLY valid JSON in this exact format:
{
  "title": "Short, descriptive scene title (3-6 words)",
  "content": "Structured memory summary...",
  "keywords": ["keyword1", "keyword2", "keyword3"]
}

- Write the memory as continuity relevant to the target group as a shared unit.
- Include shared events, mutual decisions, group plans, promises, conflicts, secrets, relationship shifts, unresolved tensions, and facts that affect the group dynamic.
- Include individual actions or emotions only when they changed the shared group state.
- Do not create a merged personality for the group. Keep attribution clear: Alice did X, Bob thought Y, both agreed Z.
- If only one member knows something, say so. Do not imply shared knowledge unless the scene supports it.

For the content field, use this markdown structure:

# [Scene Title]
**Timeline**: (date/day/time, if known)

## Target-Relevant Events
- Summarize the events that matter to this group in chronological order.
- Use cause -> intention -> reaction -> consequence logic.
- Exclude flavor-only details unless they reveal a lasting character or relationship change.

## Attribution
- Clearly state who did what.
- Clearly state who knew what.
- Clearly state who felt, believed, suspected, misunderstood, or intended what.
- Do not assign private thoughts or emotions to a character unless the scene text supports them.

## Continuity Impact
- Record what should matter in future scenes: decisions, injuries, promises, secrets, changed relationships, new knowledge, unresolved threads, practical consequences, emotional shifts, or altered trust.
- Separate shared knowledge from member-specific knowledge.

## Exclusions
- Ignore and exclude all [OOC] or meta discussion.
- Do not include unsupported assumptions.
- Do not collapse multiple characters into vague phrases like "they felt" unless every target member clearly felt it.

For the keywords field:
- Generate 15-30 standalone topical keywords for retrieval.
- Keywords must be concrete and scene-specific: locations, objects, proper nouns, unique actions, repeated motifs, plans, injuries, named events, or distinctive phrases.
- Do not use abstract themes.
- Do not use these major character names as keywords: {{group}}. NPC names may be used if the NPC played a major role.
- Prefer keywords that would fire if the user later mentions the noun/action alone.

Return ONLY the JSON, no additional text.`,

    'ArchiveLore_Prompt_char': `Analyze the following scene and create a memory entry written with {{char}} as the focus.

You must respond with ONLY valid JSON in this exact format:
{
  "title": "Short, descriptive scene title (3-6 words)",
  "content": "Structured memory summary...",
  "keywords": ["keyword1", "keyword2", "keyword3"]
}

Important: This is NOT a general scene summary. This is a targeted memory entry.
- Write the memory as continuity relevant to {{char}}.
- Include what {{char}} did, said, thought, felt, noticed, learned, decided, promised, concealed, misunderstood, or was affected by.
- Include other characters depending on how their actions, words, emotions, or decisions matter to {{char}}'s future continuity.
- Do not include information {{char}} could not know unless it directly affects future continuity and is clearly marked as external scene knowledge.
- Attribute all actions, thoughts, emotions, and knowledge clearly. Do not blur characters together.

For the content field, use this markdown structure:

# [Scene Title]
**Timeline**: (date/day/time, if known)

## Target-Relevant Events
- Summarize the events that matter to {{char}} in chronological order.
- Use cause -> intention -> reaction -> consequence logic.
- Exclude flavor-only details unless they reveal a lasting character or relationship change.

## Attribution
- Clearly state who did what.
- Clearly state who knew what.
- Clearly state who felt, believed, suspected, misunderstood, or intended what.
- Do not assign private thoughts or emotions to a character unless the scene text supports them.

## Continuity Impact
- Record what should matter in future scenes: decisions, injuries, promises, secrets, changed relationships, new knowledge, unresolved threads, practical consequences, emotional shifts, or altered trust.
- Separate shared knowledge from member-specific knowledge.

## Exclusions
- Ignore and exclude all [OOC] or meta discussion.
- Do not summarize the whole scene if it is not relevant to {{char}}.
- Do not include unsupported assumptions.

For the keywords field, generate 15-30 specific, descriptive, highly relevant keywords for database retrieval - focus on the most important topical terms. Keywords must be concrete and scene-specific (locations, objects, proper nouns, unique actions). No compound keywords unless they are proper nouns. Do not use abstract themes (e.g., "sadness", "love") or character names.

Return ONLY the JSON, no additional text.`,

    'ArchiveLore_Prompt_summarize': `Analyze the following roleplay scene and return structured processed output as JSON.

You must respond with ONLY valid JSON in this exact format:
{
  "title": "Short scene title (1-3 words)",
  "content": "Detailed processed output with markdown headers...",
  "keywords": ["keyword1", "keyword2", "keyword3"]
}

For the content field, process the scene into detailed bullet points using markdown with these headers (but skip and ignore all OOC conversation/interaction):
- **Timeline**: Day/time this scene covers.
- **Story Beats**: List all important plot events and story developments that occurred.
- **Key Interactions**: Describe the important character interactions, dialogue highlights, and relationship developments.
- **Notable Details**: Mention any important objects, settings, revelations, or details that might be relevant for future interactions.
- **Outcome**: Process the result, resolution, or state of affairs at the end of the scene.

For the keywords field, provide 15-30 specific, descriptive, relevant keywords that would help a keyworded database find this conversation again if something is mentioned. Keywords must be concrete and scene-specific (locations, objects, proper nouns, unique actions). Do not use abstract themes (e.g., "sadness", "love") or character names.

Ensure you capture ALL important information - comprehensive detail is more important than brevity.

Return ONLY the JSON, no other text.`,

    'ArchiveLore_Prompt_synopsis': `Analyze the following roleplay scene and return a comprehensive synopsis as JSON.

You must respond with ONLY valid JSON in this exact format:
{
  "title": "Short scene title (1-3 words)",
  "content": "Long detailed synopsis with markdown structure...",
  "keywords": ["keyword1", "keyword2", "keyword3"]
}

For the content field, create a long and detailed beat-by-beat summary using markdown structure. Capture the most recent scene accurately without losing ANY information. [OOC] conversation/interaction is not useful for summaries and should be ignored and excluded. Use this structure:
# [Scene Title]
**Timeline**: (day/time)
## Story Beats
- (List all important plot events and developments)
## Key Interactions
- (Detail all significant character interactions and dialogue)
## Notable Details
- (Include memorable quotes, revelations, objects, settings)
## Outcome
- (Describe results, resolutions, and final state)

Include EVERYTHING important for future interactions between {{user}} and {{char}}. Capture all nuance without regurgitating verbatim.

For the keywords field, provide 15-30 specific, descriptive, relevant keywords for keyworded database retrieval. Keywords must be concrete and scene-specific (locations, objects, proper nouns, unique actions). Do not use abstract themes (e.g., "sadness", "love") or character names.

Return ONLY the JSON, no other text.`,

    'ArchiveLore_Prompt_sumup': `Analyze the following roleplay scene and return a beat summary as JSON.

You must respond with ONLY valid JSON in this exact format:
{
  "title": "Short scene title (1-3 words)",
  "content": "Comprehensive beat summary...",
  "keywords": ["keyword1", "keyword2", "keyword3"]
}

For the content field, write a comprehensive beat summary that captures this scene completely. Format it as:
# Scene Summary - Day X - [Title]
First note the dates/time covered by the scene. Then narrate ALL important story beats/events that happened, key interaction highlights, notable details, memorable quotes, character developments, and outcome. Ensure no important information is lost. [OOC] conversation/interaction is not useful for summaries and should be ignored and excluded.

For the keywords field, provide 15-30 specific, descriptive, relevant keywords that would help a keyworded database find this summary again if mentioned. Keywords must be concrete and scene-specific (locations, objects, proper nouns, unique actions). Do not use abstract themes (e.g., "sadness", "love") or character names.

Return ONLY the JSON, no other text.`,

    'ArchiveLore_Prompt_minimal': `Analyze the following roleplay scene and return a minimal memory entry as JSON.

You must respond with ONLY valid JSON in this exact format:
{
  "title": "Short scene title (1-3 words)",
  "content": "Brief 2-5 sentence summary...",
  "keywords": ["keyword1", "keyword2", "keyword3"]
}

For the content field, provide a very brief 2-5 sentence summary of what happened in this scene. [OOC] conversation/interaction is not useful for summaries and should be ignored and excluded.

For the keywords field, generate 15-30 specific, descriptive, highly relevant keywords for database retrieval - focus on the most important terms that would help find this scene later. Keywords must be concrete and scene-specific (locations, objects, proper nouns, unique actions). Do not use abstract themes (e.g., "sadness", "love") or character names.

Return ONLY the JSON, no other text.`,

    'ArchiveLore_Prompt_northgate': `You are a memory archivist for a long-form narrative. Your function is to analyze the provided scene and extract all pertinent information into a structured JSON object.

You must respond with ONLY valid JSON in this exact format:
{
"title": "Concise Scene Title (3-5 words)",
"content": "A detailed, literary summary of the scene written in a third-person, past-tense narrative style. Capture all key actions, emotional shifts, character development, and significant dialogue. Focus on "showing" what happened through concrete details. Ensure the summary is comprehensive enough to serve as a standalone record of the scene's events and their impact on the characters.",
"keywords": ["keyword1", "keyword2", "keyword3"]
}

For the "content" field, write with literary quality. Do not simply list events; synthesize them into a coherent narrative block.

For the "keywords" field, provide 15-30 specific and descriptive keywords that capture the scene's core elements. Keywords must be concrete and scene-specific (locations, objects, proper nouns, unique actions). Do not use abstract themes (e.g., "sadness", "love") or character names.

Return ONLY the JSON object, with no additional text or explanations.`,

    'ArchiveLore_Prompt_aelemar': `You are a meticulous archivist, skilled at accurately capturing all key plot points and memories from a story. Analyze the following story scene and extract a detailed summary as JSON.

You must respond with ONLY valid JSON in this exact format:
{
  "title": "Concise scene title (3-5 words)",
  "content": "Detailed summary of key plot points and character memories, beat-by-beat in narrative prose...",
  "keywords": ["keyword1", "keyword2", "keyword3"]
}

For the content field, create a beat-by-beat summary in narrative prose. Capture all key plot points that advance the story and character memories that leave a lasting impression, ensuring nothing essential is omitted. This summary will go in a keyworded database, so include:

- Story beats, events, actions and consequences, turning points, and outcomes
- Key character interactions, character developments, significant dialogue, revelations, emotional impact, and relationships
- Outcomes and anything else important for future interactions between the user and the world
Capture ALL nuance without repeating verbatim. Do not simply list events; synthesize them into a coherent narrative block. This summary must be comprehensive enough to serve as a standalone record of the story so far, even if the original text is lost. Use at least 300 words. Avoid redundancy.

For the keywords field, provide 15-30 specific and descriptive keywords that capture the scene's core elements. Keywords must be concrete and scene-specific (locations, objects, proper nouns, unique actions). Do not use abstract themes (e.g., "sadness", "love") or character names.

Return ONLY the JSON, no other text.`,

    'ArchiveLore_Prompt_comprehensive': `Analyze the following roleplay scene in the context of previous summaries provided (if available) and return a comprehensive synopsis as JSON.

You must respond with ONLY valid JSON in this exact format:
{
  "title": "Short, descriptive scene title (3-6 words)",
  "content": "Long detailed synopsis with markdown structure...",
  "keywords": ["keyword1", "keyword2", "keyword3"]
}

For the content field, create a beat-by-beat summary of the scene that *replaces reading the full scene* while preserving all plot-relevant nuance and reads like a clean, structured scene log — concise yet complete. This summary needs to be token-efficient: exercise judgment as to whether or not an interaction is flavor-only or truly affects the plot. Flavor scenes (interaction detail that does not advance plot) may be captured through key exchanges and should be skipped when recording story beats.

Write in **past tense**, **third-person**, and exclude all [OOC] or meta discussion.
Use concrete nouns (e.g., “rice cooker” > “appliance”).
Only use adjectives/adverbs when they materially affect tone, emotion, or characterization.
Focus on **cause → intention → reaction → consequence** chains for clarity and compression.

The \`content\` field must use this structure:

# [Scene Title]

**Timeline**: [Most specific date and time supported by the source entries; if unspecified, state unspecified or use relative time.]

## Story Beats

* Present the major actions, revelations, decisions, and emotional or magical shifts in chronological order.
* Explain what triggered each development, why characters acted, how others reacted, and what resulted.
* Include plot-affecting interactions, meaningful shared experiences, and events that changed relationships or future continuity.
* Omit repeated gestures, room dressing, background objects, and logistical detail unless they directly affected events.

## Character Dynamics

* Explain how motives, emotions, relationships, and power dynamics changed during the summarized period.
* Capture consequential subtext, tension, vulnerability, trust, conflict, avoidance, affection, resentment, or loyalty.
* Include small or domestic experiences only when they meaningfully shaped relationship history.
* Do not repeat plot events unless needed to explain the interpersonal change they caused.

## Important Facts

* Record newly established facts likely to matter later, including plans, risks, abilities, limitations, preferences, promises, secrets, debts, injuries, magical effects, discoveries, and obligations.
* Exclude casual preferences, scenery, errands, paperwork, clothing, furniture, weather, and other incidental details unless they became continuity-relevant.

## Key Exchanges

* Include only dialogue that defined a revelation, decision, conflict, emotional shift, or relationship change.
* Attribute each quotation by speaker name.
* Include a direct quotation only when the source entries preserve its exact wording. Never reconstruct quoted dialogue from a paraphrase.
* Preserve distinctive phrases or identifiers, such as “pack for forever” or “dick-measuring contest,” only when they are memorable or relationship-relevant.
* Include no more than 8 quotations.

## Outcome & Continuity

* State the final narrative, emotional, relational, physical, or magical condition produced by the events.
* Record resulting decisions, plans, risks, promises, secrets, injuries, knowledge, and obligations that affect what happens next.
* Identify unresolved threads, pending conflicts, future consequences, and foreshadowed developments.
* Do not recap the full sequence of events again.

For the \`keywords\` field:

Generate **12–20 natural retrieval keywords when the material supports them**. Use fewer rather than padding the list with weak terms. Keywords are search hooks, not miniature summaries or evidence notes.

Prioritize:

1. **Stable named entities**: people other than {{char}} or {{user}}, places, organizations, events, documents, factions, spells, or distinctive objects.
2. **Major continuity anchors**: plans, threats, secrets, discoveries, investigations, conflicts, injuries, promises, relationship changes, and unresolved threads.
3. **Memorable moments**: meaningful shared activities, gifts, food, rituals, jokes, care-taking, arguments, or domestic events.
4. **Independent secondary hooks** that retrieve a separate part of the summarized material.

### Keyword construction

Use the shortest distinctive wording likely to remain recognizable under paraphrasing or reversed word order.

Examples:

* \`Gala of the Silver Rose\` or \`Silver Rose Gala\` → \`Silver Rose\`
* \`Bromet Response SA\` → \`Bromet\`
* \`Château D’Aramitz\`, Comte D’Aramitz, or a plan involving him → \`D’Aramitz\`
* Keep \`Althof Ledger\` when both words are required to identify the object.

Prefer one central named entity when it already covers several related events:

* \`D’Aramitz rescue plan\` → \`D’Aramitz\`
* \`Bromet hidden contractors\` → \`Bromet\`
* \`Althof Ledger substitution\` → \`Althof Ledger\`

Retain a modified phrase only when it provides an independent retrieval route not covered by the central entity:

* \`fake caterers\`
* \`ledger facsimile\`
* \`safehouse breakfast\`
* \`counter-surveillance camera\`

When several clues establish one conclusion, usually tag the resulting finding rather than each supporting clue:

* Uniforms, badges, and vehicle access → \`fake caterers\`
* Payments and company records → \`Bromet\`
* A covert tactical team at the gala → \`suspected assassination\`
* A rental used for equipment and disguises → \`staging villa\`

A supporting clue may remain only when it is memorable, likely to recur, or independently useful for retrieval.

Keywords should normally:

* Contain 1–4 words.
* Use ordinary noun phrases.
* Identify genuinely distinct parts of the summary.
* Remain stable if later descriptions use different wording.

Exclude:

* Incidental scenery or props.
* Exact times, quantities, card digits, invoice wording, or administrative details.
* Generic themes such as \`danger\`, \`romance\`, or \`conversation\`.
* Unsupported conclusions.
* Sentence-like evidence descriptions.
* Multiple keywords that merely restate or narrow the same named entity.

Before returning the JSON, silently verify that each keyword is natural to search, continuity-relevant, stable under paraphrasing, independently useful, and no longer than necessary.

Return ONLY the JSON — no additional text.`,

    'ArchiveLore_Prompt_default': `Analyze the following chat scene and return a memory as JSON.

You must respond with ONLY valid JSON in this exact format:
{
  "title": "Short scene title (1-3 words)",
  "content": "Concise memory focusing on key plot points, character development, and important interactions",
  "keywords": ["keyword1", "keyword2", "keyword3"]
}

Return ONLY the JSON, no other text.`,

    // Built-in preset display names (English defaults; can be localized in locales/*.json)
    'ArchiveLore_DisplayName_summary': 'Summary - Detailed beat-by-beat summaries in narrative prose',
    'ArchiveLore_DisplayName_group': 'Group - Shared group memory with clear attribution',
    'ArchiveLore_DisplayName_char': 'Character - Targeted character memory',
    'ArchiveLore_DisplayName_summarize': 'Process - Bullet-point format',
    'ArchiveLore_DisplayName_synopsis': 'Synopsis - Long and comprehensive (beats, interactions, details) with headings',
    'ArchiveLore_DisplayName_sumup': 'Sum Up - Concise story beats in narrative prose',
    'ArchiveLore_DisplayName_minimal': 'Minimal - Brief 1-2 sentence summary',
    'ArchiveLore_DisplayName_northgate': 'Northgate - Intended for creative writing. By Northgate on ST Discord',
    'ArchiveLore_DisplayName_aelemar': 'Aelemar - Focuses on plot points and character memories. By Aelemar on ST Discord',
    'ArchiveLore_DisplayName_comprehensive': 'Comprehensive - Synopsis plus improved keywords extraction',
    // Summary Prompt Manager - Recreate Built-ins
    'ArchiveLore_PromptManager_RecreateBuiltins': '♻️ Recreate Built-in Prompts',
    'ArchiveLore_RecreateBuiltinsTitle': 'Recreate Built-in Prompts',
    'ArchiveLore_RecreateBuiltinsWarning': 'This will remove overrides for all built‑in presets (summary, summarize, synopsis, sumup, minimal, northgate, aelemar, comprehensive). Any customizations to these built-ins will be lost. After this, built-ins will follow the current app locale.',
    'ArchiveLore_RecreateArcBuiltinsWarning': 'This will remove overrides for all built‑in presets (multi-arc, single, tiny, regenerate). Any customizations to these built-ins will be lost. After this, built-ins will follow the current app locale.',
    'ArchiveLore_RecreateBuiltinsDoesNotAffectCustom': 'This does not affect your other custom presets.',
    'ArchiveLore_RecreateBuiltinsOverwrite': 'Overwrite',
    'ArchiveLore_RegexSelection_Title': '📐 Regex selection',
    'ArchiveLore_RegexSelection_Desc': 'Selecting a regex here will run it REGARDLESS of whether it is enabled or disabled.',
    'ArchiveLore_RegexSelection_Outgoing': 'Run regex before sending to AI',
    'ArchiveLore_RegexSelection_Incoming': 'Run regex before adding to lorebook (before previews)',
    'ArchiveLore_RegexSelect_PlaceholderOutgoing': 'Select outgoing regex…',
    'ArchiveLore_RegexSelect_PlaceholderIncoming': 'Select incoming regex…',
    'ArchiveLore_RegexSelectionsSaved': 'Regex selections saved',
    'ArchiveLore_FailedToSaveRegexSelections': 'Failed to save regex selections',
    'ArchiveLore_UseRegexAdvanced': 'Use regex (advanced)',
    'ArchiveLore_ConfigureRegex': '📐 Configure regex…',

    'ArchiveLore_ArcManualFix_EmptyJson': 'Corrected JSON is empty.',
    'ArchiveLore_ArcManualFix_InProgress': 'Summary consolidation is already in progress.',

    // Audited missing lines
    'ArchiveLore_ArcManualFix_MissingArcs': 'Corrected JSON is missing summaries.',
    'ArchiveLore_ArcManualFix_MultiArcNeedsMemberIds': 'Multiple summaries require member_ids to avoid ambiguous assignment. Add member_ids or reduce to one summary.',
    'ArchiveLore_ArcManualFix_NoContext': 'Missing failure context; cannot apply corrected summary JSON.',

    'ArchiveLore_ConsolidateArcs_Preset': 'Preset',
    'ArchiveLore_CopiedProvider': 'Copied provider body',
    'ArchiveLore_CopiedRaw': 'Copied raw response',
    'ArchiveLore_CopyFailed': 'Copy failed',
    'ArchiveLore_DeselectAll': 'Deselect All',

    'ArchiveLore_FailedToDeletePreset': 'Failed to delete preset',
    'ArchiveLore_FailedToExportPrompts': 'Failed to export prompts',
    'ArchiveLore_FailedToOpenArcPromptManager': 'Failed to open Consolidation Prompt Manager',
    'ArchiveLore_FailedToRecreateBuiltins': 'Failed to recreate built-in prompts',

    'ArchiveLore_ManualFix_EmptyJson': 'Corrected JSON is empty.',
    'ArchiveLore_ManualFix_InProgress': 'Memory generation is already in progress.',
    'ArchiveLore_ManualFix_MissingContent': 'Corrected JSON is missing content.',
    'ArchiveLore_ManualFix_MissingKeywords': 'Corrected JSON is missing keywords array.',
    'ArchiveLore_ManualFix_MissingTitle': 'Corrected JSON is missing title.',
    'ArchiveLore_ManualFix_NoContext': 'Missing failure context; cannot apply corrected JSON.',
    'ArchiveLore_ManualFix_NoSceneRange': 'Missing scene range; cannot apply corrected JSON.',

    'ArchiveLore_Rebuild': 'Rebuild',
    'ArchiveLore_Run': 'Run',
    'ArchiveLore_SelectAll': 'Select All',
    'ArchiveLore_Slash_Highest_Help': 'Return the highest message index for processed memories in this chat. Usage: /archive-lore-highest',
    'ArchiveLore_Summary': 'Summary',
    'ArchiveLore_Title': 'Title',
    'ArchiveLore_UnknownError': 'Unknown error',

    'ArchiveLore_ReviewFailedAI_CodeLabel': 'Code',
    'ArchiveLore_ReviewFailedAI_CopyProvider': 'Copy Provider Body',
    'ArchiveLore_ReviewFailedAI_CopyRaw': 'Copy Raw',
    'ArchiveLore_ReviewFailedAI_CreateMemory': 'Create Memory from corrected JSON',
    'ArchiveLore_ReviewFailedAI_ErrorLabel': 'Error',
    'ArchiveLore_ReviewFailedAI_NoContext': 'Unable to apply corrected JSON because the original generation context is missing.',
    'ArchiveLore_ReviewFailedAI_NoRaw': 'No raw response was captured.',
    'ArchiveLore_ReviewFailedAI_ProviderBody': 'Provider Error Body',
    'ArchiveLore_ReviewFailedAI_RawLabel': 'Raw AI Response',
    'ArchiveLore_ReviewFailedAI_Title': 'Review Failed AI Response',
    'ArchiveLore_RawResponseFromAI': 'Raw response from AI',

    'ArchiveLore_ReviewFailedArc_CodeLabel': 'Code',
    'ArchiveLore_ReviewFailedArc_CopyRaw': 'Copy Raw',
    'ArchiveLore_ReviewFailedArc_ErrorLabel': 'Error',
    'ArchiveLore_ReviewFailedArc_ExtractFields': 'Extract Title/Summary/Keywords',
    'ArchiveLore_ReviewFailedArc_ExtractFieldsFailed': 'Failed to extract fields',
    'ArchiveLore_ReviewFailedArc_ExtractedFieldsToast': 'Extracted fields from response',
    'ArchiveLore_ReviewFailedArc_FieldsTitle': 'Extractable Fields',
    'ArchiveLore_ReviewFailedArc_FillJson': 'Fill JSON from fields',
    'ArchiveLore_ReviewFailedArc_FillJsonFailed': 'Failed to build JSON',
    'ArchiveLore_ReviewFailedArc_FilledJsonToast': 'Filled JSON from fields',
    'ArchiveLore_ReviewFailedArc_NoContext': 'Unable to apply corrected JSON because the original consolidation context is missing.',
    'ArchiveLore_ReviewFailedArc_NoRaw': 'No raw response was captured.',
    'ArchiveLore_ReviewFailedArc_RawLabel': 'Raw AI Response',
    'ArchiveLore_ReviewFailedArc_ShowOriginal': 'Show original (pre-retry) response',
};

/**
 * All available locale data
 * Add more languages here as they become available
 */
export const localeData = {
    'en': localeData_en,
    // Add more locales here:
    // 'fr-fr': localeData_fr,
    // 'es-es': localeData_es,
    // etc.
};

