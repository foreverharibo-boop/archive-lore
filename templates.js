// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

import { Handlebars } from '../../../../lib.js';

/**
 * Main settings template
 */
export const settingsTemplate = Handlebars.compile(`
    <h2 data-i18n="ArchiveLore_Settings">📕 Memory Books</h2>

        <details class="archive-lore-help-drawer info-block hint">
            <summary>
                <i class="fa-solid fa-circle-question" aria-hidden="true"></i>
                <span data-i18n="ArchiveLore_HelpGuidesSummary">Help &amp; Guides</span>
            </summary>
            <div class="archive-lore-help-drawer-content">
                <p class="archive-lore-help-drawer-copy" data-i18n="ArchiveLore_AIReferenceManualOption">Download the Memory Books AI Reference Manual, upload it to your preferred assistant, and ask it questions about Memory Books.</p>
                <a class="menu_button menu_button_icon interactable archive-lore-help-drawer-link justifyCenter"
                    href="{{aiReferenceManualUrl}}" download="{{aiReferenceManualFilename}}">
                    <i class="fa-solid fa-download" aria-hidden="true"></i>
                    <span data-i18n="ArchiveLore_DownloadAIReferenceManual">Download AI Reference Manual (.md)</span>
                </a>
                <small class="archive-lore-help-languages">
                    <a href="https://github.com/aikohanasaki/SillyTavern-MemoryBooks/tree/main/userguides"
                        target="_blank" rel="noopener noreferrer"
                        data-i18n="ArchiveLore_BrowseGuideLanguages">Browse the guide in other languages</a>
                </small>
            </div>
        </details>

        {{#if hasScene}}
        <div id="archive-lore-scene" class="padding10 marginBot10">
            <div class="marginBot5" data-i18n="ArchiveLore_CurrentScene">Current Scene:</div>
            <div class="padding10 marginTop5 archive-lore-box">
                <pre><code id="archive-lore-scene-block"><span data-i18n="ArchiveLore_Start">Start</span>: <span data-i18n="ArchiveLore_Message">Message</span> #{{sceneData.sceneStart}} ({{sceneData.startSpeaker}})
{{sceneData.startExcerpt}}

<span data-i18n="ArchiveLore_End">End</span>: <span data-i18n="ArchiveLore_Message">Message</span> #{{sceneData.sceneEnd}} ({{sceneData.endSpeaker}})
{{sceneData.endExcerpt}}

<span data-i18n="ArchiveLore_Messages">Messages</span>: {{sceneData.messageCount}} | <span data-i18n="ArchiveLore_EstimatedTokens">Estimated tokens</span>: {{#if lazyScene}}<span data-al-scene-tokens>{{sceneData.estimatedTokens}}</span>{{else}}{{sceneData.estimatedTokens}}{{/if}}</code></pre>
                {{#if sceneData.hasMostlyHiddenMessages}}
                <small class="warning">⚠️ <span data-i18n="ArchiveLore_MostlyHiddenSceneWarning">More than 50% of the messages in this scene are hidden. Please ensure that the scene selection is correct.</span></small>
                {{/if}}
            </div>
        </div>
        {{else}}
        <div class="info-block warning">
            <span data-i18n="ArchiveLore_NoSceneMarkers">No scene markers set. Use the chevron buttons in chat messages to mark start (►) and end (◄) points.</span>
        </div>
        {{/if}}

        {{#if hasHighestMemoryProcessed}}
        <div id="archive-lore-memory-status" class="info-block">
            <span>📊 <span data-i18n="ArchiveLore_MemoryStatus">Memory Status</span>:
                {{#if highestMemoryProcessedManuallySet}}<span data-i18n="ArchiveLore_LastProcessedManuallySet">last processed message manually set to</span> #{{highestMemoryProcessed}}.
                {{else}}<span data-i18n="ArchiveLore_ProcessedUpTo">Processed up to message</span> #{{highestMemoryProcessed}}.
            {{/if}}</span>
        </div>
        {{else}}
        <div id="archive-lore-memory-status" class="info-block">
            <span>📊 <span data-i18n="ArchiveLore_MemoryStatus">Memory Status</span>: <span data-i18n="ArchiveLore_NoMemoriesProcessed">No memories have been processed for this chat yet</span> <small data-i18n="ArchiveLore_SinceVersion">(since updating to version 3.6.2 or higher.)</small></span>
            <br />
        </div>
        {{/if}}

        <h3 class="archive-lore-section-title" data-i18n="ArchiveLore_CurrentLorebookConfig">Current Lorebook Configuration</h3>

        <div class="info-block">
            <small class="opacity50p" data-i18n="ArchiveLore_Mode">Mode:</small>
            <h5 id="archive-lore-mode-badge">{{lorebookMode}}</h5>

            <small class="opacity50p" data-i18n="ArchiveLore_ActiveLorebook">Active Lorebook:</small>
            <h5 id="archive-lore-active-lorebook" class="{{#unless currentLorebookName}}opacity50p{{/unless}}">
                {{#if currentLorebookName}}
                    {{currentLorebookName}}
                {{else}}
                    <span data-i18n="ArchiveLore_NoneSelected">None selected</span>
                {{/if}}
            </h5>

            <div id="archive-lore-automatic-info" class="marginTop5" style="display: block;">
                <small class="opacity50p">
                    {{#if archiveLoreRoute}}
                        저장·검색 대상 · {{#if archiveLoreRoute.name}}{{archiveLoreRoute.name}}{{else}}연결된 로어북 없음{{/if}}
                    {{else}}
                    {{#if chatBoundLorebookName}}
                        <span data-i18n="ArchiveLore_UsingChatBound">Using chat-bound lorebook</span> "{{chatBoundLorebookName}}"
                    {{else}}
                        <span data-i18n="ArchiveLore_NoChatBound">No chat-bound lorebook. Memories will require lorebook selection.</span>
                    {{/if}}
                    {{/if}}
                </small>
            </div>
        </div>

        <h3 class="archive-lore-section-title" data-i18n="ArchiveLore_Profiles">Memory Profiles:</h3>

            <div class="world_entry_form_control">
            <h4 data-i18n="ArchiveLore_TitleFormat">Memory Title Format:</h4>
            <select id="archive-lore-title-format-select" class="text_pole">
                {{#each titleFormats}}
                <option value="{{value}}" {{#if isSelected}}selected{{/if}}>{{#if label}}{{label}}{{else}}{{value}}{{/if}}</option>
                {{/each}}
                <option value="custom" {{#if isCustomTitleFormat}}selected{{/if}} data-i18n="ArchiveLore_CustomTitleFormat">Custom Title Format...</option>
            </select>
            <input type="text" id="archive-lore-custom-title-format" class="text_pole marginTop5 {{#unless showCustomInput}}displayNone{{/unless}}"
                data-i18n="[placeholder]ArchiveLore_EnterCustomFormat" placeholder="Enter custom format" value="{{titleFormat}}">
        </div>

        <div class="world_entry_form_control">
            <select id="archive-lore-profile-select" class="text_pole">
                {{#each profiles}}
                <option value="{{@index}}" {{#if isDefault}}selected{{/if}}>{{name}}{{#if isDefault}} (Default){{/if}}</option>
                {{/each}}
            </select>
        </div>

        <div id="archive-lore-profile-summary" class="padding10 marginBot10">
            <div class="marginBot5" data-i18n="ArchiveLore_ProfileSettings">Profile Settings:</div>
            <div><span data-i18n="ArchiveLore_Provider">Provider</span>: <span id="archive-lore-summary-api">{{selectedProfile.connection.api}}</span></div>
            <div><span data-i18n="ArchiveLore_Model">Model</span>: <span id="archive-lore-summary-model">{{selectedProfile.connection.model}}</span></div>
            <div><span data-i18n="ArchiveLore_Temperature">Temperature</span>: <span id="archive-lore-summary-temp">{{selectedProfile.connection.temperature}}</span></div>
            <div><span data-i18n="ArchiveLore_TitleFormat">Title Format</span>: <span id="archive-lore-summary-title">{{selectedProfile.titleFormat}}</span></div>
            <details class="marginTop10">
                <summary data-i18n="ArchiveLore_ViewPrompt">View Prompt</summary>
                <div class="padding10 marginTop5 archive-lore-box">
                    <pre><code id="archive-lore-summary-prompt">{{selectedProfile.effectivePrompt}}</code></pre>
                </div>
            </details>
        </div>

        <h4 class="archive-lore-section-title" data-i18n="ArchiveLore_ProfileActions">Profile Actions:</h4>
        <div class="buttons_block marginTop5 justifyCenter gap10px whitespacenowrap" id="archive-lore-profile-buttons">
            <!-- Profile buttons will be dynamically inserted here -->
        </div>

        <h4 class="archive-lore-section-title" data-i18n="ArchiveLore_extraFunctionButtons">Extra Function Buttons:</h4>
        <div class="buttons_block marginTop5 justifyCenter gap10px whitespacenowrap" id="archive-lore-extra-function-buttons">
            <!-- extra function buttons will be dynamically inserted here -->
        </div>

        <h4 class="archive-lore-section-title" data-i18n="ArchiveLore_promptManagerButtons">Settings</h4>

        <div class="info-block">
            <small class="opacity50p" data-i18n="ArchiveLore_PromptManagerButtonsHint">Use the buttons below to explore customization options.</small>
            <div class="buttons_block marginTop5 justifyCenter gap10px whitespacenowrap" id="archive-lore-prompt-manager-buttons">
                <!-- prompt manager buttons will be dynamically inserted here -->
            </div>
        </div>

`);

/** General collection and lorebook settings. */
export const generalSettingsTemplate = Handlebars.compile(`
    <h3 class="archive-lore-section-title" data-i18n="ArchiveLore_Preferences">General Settings</h3>
    <h4>로어북 생성 설정</h4>
        <div class="world_entry_form_control">
            <label class="checkbox_label">
                <input type="checkbox" id="archive-lore-auto-create-lorebook" {{#if autoCreateLorebook}}checked{{/if}}>
                <span data-i18n="ArchiveLore_AutoCreateLorebook">Auto-create lorebook if none exists</span>
            </label>
            <small class="opacity50p" data-i18n="ArchiveLore_AutoCreateLorebookDesc">When enabled, automatically creates and binds a lorebook to the chat if none exists.</small>
        </div>

        <div class="world_entry_form_control">
            <label for="archive-lore-lorebook-name-template">
                <h4 data-i18n="ArchiveLore_LorebookNameTemplate">Lorebook Name Template:</h4>
                <small class="opacity50p" data-i18n="ArchiveLore_LorebookNameTemplateDesc">Template for auto-created lorebook names. Supports {{char}}, {{user}}, {{chat}} placeholders.</small>
                <input type="text" id="archive-lore-lorebook-name-template" class="text_pole"
                    value="{{lorebookNameTemplate}}" data-i18n="[placeholder]ArchiveLore_LorebookNameTemplatePlaceholder"
                    placeholder="LTM - {{char}} - {{chat}}"
                    {{#unless autoCreateLorebook}}disabled{{/unless}}>
            </label>
        </div>



    <div class="world_entry_form_control">
        <label class="checkbox_label">
            <input type="checkbox" id="archive-lore-show-memory-previews" {{#if showMemoryPreviews}}checked{{/if}}>
            <span data-i18n="ArchiveLore_ShowMemoryPreviews;[title]ArchiveLore_ShowMemoryPreviewsTooltip" title="Shows previews for memories and side prompts returned from the AI.">Show memory previews</span>
        </label>
        <label class="checkbox_label">
            <input type="checkbox" id="archive-lore-show-consolidation-previews" {{#if showConsolidationPreviews}}checked{{/if}}>
            <span data-i18n="ArchiveLore_ShowConsolidationPreviews;[title]ArchiveLore_ShowConsolidationPreviewsTooltip" title="Shows previews for consolidation summaries returned from the AI.">Show consolidation previews</span>
        </label>
        <div id="al-general-display-options"></div>
        <div id="al-general-collection-options"></div>
        <label class="checkbox_label">
            <input type="checkbox" id="archive-lore-copy-memory-books-on-branch" {{#if copyMemoryBooksOnBranch}}checked{{/if}}>
            <span data-i18n="ArchiveLore_CopyMemoryBooksOnBranch">Copy lorebook when branching</span>
        </label>
        <small class="opacity50p" data-i18n="ArchiveLore_CopyMemoryBooksOnBranchDesc">New chat branches receive independent copies of their connected lorebook.</small>

    </div>


    <div class="world_entry_form_control">
        <h4 data-i18n="ArchiveLore_DefaultAfterMemorySidePromptSets">Default After-Memory Side Prompt Sets</h4>
        <small class="opacity50p" data-i18n="ArchiveLore_DefaultAfterMemorySidePromptSetsHelp">Chats without a per-chat override inherit the matching default. An empty selection uses individually-enabled side prompts.</small>
        <label for="archive-lore-default-solo-side-prompt-set">
            <span data-i18n="ArchiveLore_DefaultSoloSidePromptSet">Default for solo chats</span>
            <select id="archive-lore-default-solo-side-prompt-set" class="text_pole">
                {{#each defaultSoloSidePromptSetOptions}}
                    <option value="{{key}}" {{#if isSelected}}selected{{/if}}>{{name}}</option>
                {{/each}}
            </select>
        </label>
    </div>

    <div class="world_entry_form_control">
        <label for="archive-lore-max-tokens">
            <h4 data-i18n="ArchiveLore_MaxTokens">Max Response Tokens:</h4>
            <small class="opacity50p" data-i18n="ArchiveLore_MaxTokensDesc">Maximum number of tokens to use for memory summaries.</small>
            <input type="number" id="archive-lore-max-tokens" class="text_pole"
                value="{{maxTokens}}" min="0" step="1"
                placeholder="4000">
        </label>
    </div>

    <div class="world_entry_form_control">
        <label for="archive-lore-token-warning-threshold">
            <h4 data-i18n="ArchiveLore_TokenWarning">Token Warning Threshold:</h4>
            <small class="opacity50p" data-i18n="ArchiveLore_TokenWarningDesc">Show confirmation dialog when estimated input tokens exceed this threshold. Default: 30,000</small>
            <input type="number" id="archive-lore-token-warning-threshold" class="text_pole"
                value="{{tokenWarningThreshold}}" min="1000" max="200000" step="1000"
                placeholder="30000">
        </label>
    </div>

    <div class="world_entry_form_control">
        <label for="archive-lore-default-memory-count">
            <h4 data-i18n="ArchiveLore_DefaultMemoryCount">Default Previous Memories Count:</h4>
            <small class="opacity50p" data-i18n="ArchiveLore_DefaultMemoryCountDesc">Default number of previous memories to include as context when creating new memories.</small>
            <select id="archive-lore-default-memory-count" class="text_pole">
                <option value="0" {{#if (eq defaultMemoryCount 0)}}selected{{/if}} data-i18n="ArchiveLore_MemoryCount0">None (0 memories)</option>
                <option value="1" {{#if (eq defaultMemoryCount 1)}}selected{{/if}} data-i18n="ArchiveLore_MemoryCount1">Last 1 memory</option>
                <option value="2" {{#if (eq defaultMemoryCount 2)}}selected{{/if}} data-i18n="ArchiveLore_MemoryCount2">Last 2 memories</option>
                <option value="3" {{#if (eq defaultMemoryCount 3)}}selected{{/if}} data-i18n="ArchiveLore_MemoryCount3">Last 3 memories</option>
                <option value="4" {{#if (eq defaultMemoryCount 4)}}selected{{/if}} data-i18n="ArchiveLore_MemoryCount4">Last 4 memories</option>
                <option value="5" {{#if (eq defaultMemoryCount 5)}}selected{{/if}} data-i18n="ArchiveLore_MemoryCount5">Last 5 memories</option>
                <option value="6" {{#if (eq defaultMemoryCount 6)}}selected{{/if}} data-i18n="ArchiveLore_MemoryCount6">Last 6 memories</option>
                <option value="7" {{#if (eq defaultMemoryCount 7)}}selected{{/if}} data-i18n="ArchiveLore_MemoryCount7">Last 7 memories</option>
            </select>
        </label>
    </div>

    <hr class="marginTop10 marginBot10">

    <div class="world_entry_form_control flex-container">
        <div class="flex flexFlowRow alignItemsBaseline">
            <label class="checkbox_label">
                <input type="checkbox" id="archive-lore-use-regex" {{#if useRegex}}checked{{/if}}>
                <span data-i18n="ArchiveLore_UseRegexAdvanced">Use regex (advanced)</span>
            </label>
        </div>
        <div class="flex flexFlowRow buttons_block marginTop5 justifyCenter gap10px whitespacenowrap">
            <button id="archive-lore-configure-regex" class="menu_button whitespacenowrap" style="{{#unless useRegex}}display:none;{{/unless}}" data-i18n="ArchiveLore_ConfigureRegex">
                📐 Configure regex…
            </button>
        </div>
        <small class="opacity70p" data-i18n="ArchiveLore_RegexSelection_Desc">Selecting a regex here will run it REGARDLESS of whether it is enabled or disabled.</small>
    </div>

    <h3 class="archive-lore-section-title" data-i18n="ArchiveLore_TokenSaving">Token Saving (Hide/Unhide Messages)</h3>

    <div class="world_entry_form_control">
        <label for="archive-lore-auto-hide-mode">
            <h4 data-i18n="ArchiveLore_AutoHideMode">Auto-hide messages after adding memory:</h4>
            <small class="opacity50p" data-i18n="ArchiveLore_AutoHideModeDesc">Choose what messages to automatically hide after creating a memory.</small>
            <select id="archive-lore-auto-hide-mode" class="text_pole">
                <option value="none" {{#if (eq autoHideMode "none")}}selected{{/if}} data-i18n="ArchiveLore_AutoHideNone">Do not auto-hide</option>
                <option value="all" {{#if (eq autoHideMode "all")}}selected{{/if}} data-i18n="ArchiveLore_AutoHideAll">Auto-hide all messages up to the last memory</option>
                <option value="last" {{#if (eq autoHideMode "last")}}selected{{/if}} data-i18n="ArchiveLore_AutoHideLast">Auto-hide only messages in the last memory</option>
            </select>
        </label>
    </div>

    <div class="world_entry_form_control">
        <label for="archive-lore-unhidden-entries-count">
            <h4 data-i18n="ArchiveLore_UnhiddenCount">Messages to leave unhidden:</h4>
            <small class="opacity50p" data-i18n="ArchiveLore_UnhiddenCountDesc">Number of recent messages to leave visible when auto-hiding (0 = hide all up to scene end)</small>
            <input type="number" id="archive-lore-unhidden-entries-count" class="text_pole"
                value="{{unhiddenEntriesCount}}" min="0" max="50" step="1"
                placeholder="2">
        </label>
    </div>

    <div class="world_entry_form_control">
        <button type="button" id="archive-lore-apply-auto-hide-now" class="menu_button">저장된 수집 구간에 숨기기 지금 적용</button>
        <small class="opacity70p">설정 변경만으로는 즉시 숨기지 않습니다. 자동 숨기기는 기억 저장 후 실행됩니다. 이 버튼은 현재 설정을 이미 저장된 수집 구간에 적용하며 미수집 대화는 숨기지 않습니다.</small>
    </div>
`);

/**
 * Automatic memories settings popup template
 */
/**
 * Simplified confirmation popup template
 */
export const simpleConfirmationTemplate = Handlebars.compile(`
    <h3 data-i18n="ArchiveLore_CreateMemory">Create Memory</h3>
    <div id="archive-lore-scene" class="padding10 marginBot10">
        <div class="marginBot5" data-i18n="ArchiveLore_ScenePreview">Scene Preview:</div>
        <div class="padding10 marginTop5 archive-lore-box">
            <pre><code id="archive-lore-scene-block"><span data-i18n="ArchiveLore_Start">Start</span>: <span data-i18n="ArchiveLore_Message">Message</span> #{{sceneStart}} ({{startSpeaker}})
{{startExcerpt}}

<span data-i18n="ArchiveLore_End">End</span>: <span data-i18n="ArchiveLore_Message">Message</span> #{{sceneEnd}} ({{endSpeaker}})
{{endExcerpt}}

<span data-i18n="ArchiveLore_Messages">Messages</span>: {{messageCount}} | <span data-i18n="ArchiveLore_EstimatedTokens">Estimated tokens</span>: {{estimatedTokens}}</code></pre>
        </div>
    </div>

    <div class="world_entry_form_control">
        <h5><span data-i18n="ArchiveLore_UsingProfile">Using Profile</span>: <span class="success">{{profileName}}</span></h5>

        <div id="archive-lore-profile-summary" class="padding10 marginBot10">
            <div class="marginBot5" data-i18n="ArchiveLore_ProfileSettings">Profile Settings:</div>
            <div><span data-i18n="ArchiveLore_Model">Model</span>: <span id="archive-lore-summary-model">{{profileModel}}</span></div>
            <div><span data-i18n="ArchiveLore_Temperature">Temperature</span>: <span id="archive-lore-summary-temp">{{profileTemperature}}</span></div>
            <details class="marginTop10">
                <summary data-i18n="ArchiveLore_ViewPrompt">View Prompt</summary>
                <div class="padding10 marginTop5 archive-lore-box">
                    <pre><code id="archive-lore-summary-prompt">{{effectivePrompt}}</code></pre>
                </div>
            </details>
        </div>
    </div>

    {{#if showWarning}}
    <div class="info-block warning marginTop10">
        ⚠️ <span data-i18n="ArchiveLore_LargeSceneWarning">Large scene</span> ({{estimatedTokens}} tokens) <span data-i18n="ArchiveLore_MayTakeTime">may take some time to process.</span>
    </div>
    {{/if}}

    <div class="marginTop10 opacity50p fontsize90p" data-i18n="ArchiveLore_AdvancedOptionsHint">
        Click "Advanced Options" to customize prompt, context memories, or API settings.
    </div>
`);

/**
 * Advanced options popup template
 */
export const advancedOptionsTemplate = Handlebars.compile(`
    <h3 data-i18n="ArchiveLore_AdvancedOptions">Advanced Memory Options</h3>
    <div class="world_entry_form_control">
        <h4 data-i18n="ArchiveLore_SceneInformation">Scene Information:</h4>
        <div class="padding10 marginBot15" style="background-color: var(--SmartThemeBlurTintColor); border-radius: 5px;">
            <div class="fontsize90p"><span data-i18n="ArchiveLore_Messages">Messages</span> {{sceneStart}}-{{sceneEnd}} ({{messageCount}} <span data-i18n="ArchiveLore_Total">total</span>)</div>
            <div class="fontsize90p"><span data-i18n="ArchiveLore_BaseTokens">Base tokens</span>: {{estimatedTokens}}</div>
            <div class="fontsize90p" id="archive-lore-total-tokens-display"><span data-i18n="ArchiveLore_TotalTokens">Total tokens</span>: {{estimatedTokens}}</div>
        </div>
    </div>

    <div class="world_entry_form_control">
        <label for="archive-lore-profile-select-advanced">
            <h4 data-i18n="ArchiveLore_Profile">Profile:</h4>
            <small data-i18n="ArchiveLore_ChangeProfileDesc">Change the profile to use different base settings.</small>
            <select id="archive-lore-profile-select-advanced" class="text_pole">
                {{#each profiles}}
                <option value="{{@index}}" {{#if isDefault}}selected{{/if}}>{{name}}{{#if isDefault}} (Default){{/if}}</option>
                {{/each}}
            </select>
        </label>
    </div>

    <div class="world_entry_form_control">
        <label for="archive-lore-effective-prompt-advanced">
            <h4 data-i18n="ArchiveLore_MemoryCreationPrompt">Memory Creation Prompt:</h4>
            <small data-i18n="ArchiveLore_CustomizePromptDesc">Customize the prompt used to generate this memory.</small>
            <i class="editor_maximize fa-solid fa-maximize right_menu_button" data-for="archive-lore-effective-prompt-advanced" title="Expand the editor" data-i18n="[title]ArchiveLore_ExpandEditor"></i>
            <textarea id="archive-lore-effective-prompt-advanced" class="text_pole textarea_compact" rows="6" data-i18n="[placeholder]ArchiveLore_MemoryPromptPlaceholder" placeholder="Memory creation prompt">{{effectivePrompt}}</textarea>
        </label>
    </div>

    <div class="world_entry_form_control">
        <label for="archive-lore-context-memories-advanced">
            <h4 data-i18n="ArchiveLore_IncludePreviousMemories">Include Previous Memories as Context:</h4>
            <small>
                <span data-i18n="ArchiveLore_PreviousMemoriesDesc">Previous memories provide context for better continuity.</span>
                {{#if availableMemories}}
                <br><span data-i18n="ArchiveLore_Found">Found</span> {{availableMemories}} {{#if (eq availableMemories 1)}}<span data-i18n="ArchiveLore_ExistingMemorySingular">existing memory in lorebook.</span>{{else}}<span data-i18n="ArchiveLore_ExistingMemoriesPlural">existing memories in lorebook.</span>{{/if}}
                {{else}}
                <br><span data-i18n="ArchiveLore_NoMemoriesFound">No existing memories found in lorebook.</span>
                {{/if}}
            </small>
            <select id="archive-lore-context-memories-advanced" class="text_pole">
                <option value="0" {{#if (eq defaultMemoryCount 0)}}selected{{/if}} data-i18n="ArchiveLore_MemoryCount0">None (0 memories)</option>
                <option value="1" {{#if (eq defaultMemoryCount 1)}}selected{{/if}} data-i18n="ArchiveLore_MemoryCount1">Last 1 memory</option>
                <option value="2" {{#if (eq defaultMemoryCount 2)}}selected{{/if}} data-i18n="ArchiveLore_MemoryCount2">Last 2 memories</option>
                <option value="3" {{#if (eq defaultMemoryCount 3)}}selected{{/if}} data-i18n="ArchiveLore_MemoryCount3">Last 3 memories</option>
                <option value="4" {{#if (eq defaultMemoryCount 4)}}selected{{/if}} data-i18n="ArchiveLore_MemoryCount4">Last 4 memories</option>
                <option value="5" {{#if (eq defaultMemoryCount 5)}}selected{{/if}} data-i18n="ArchiveLore_MemoryCount5">Last 5 memories</option>
                <option value="6" {{#if (eq defaultMemoryCount 6)}}selected{{/if}} data-i18n="ArchiveLore_MemoryCount6">Last 6 memories</option>
                <option value="7" {{#if (eq defaultMemoryCount 7)}}selected{{/if}} data-i18n="ArchiveLore_MemoryCount7">Last 7 memories</option>
            </select>
        </label>
    </div>

    <div class="world_entry_form_control">
        <h4 data-i18n="ArchiveLore_APIOverride">API Override Settings:</h4>

        <div class="padding10 marginBot10" style="background-color: var(--SmartThemeBlurTintColor); border-radius: 5px; filter: brightness(1.2);">
            <div class="marginBot5" data-i18n="ArchiveLore_ProfileSettings">Profile Settings:</div>
            <div class="fontsize90p"><span data-i18n="ArchiveLore_Model">Model</span>: <span class="success" id="archive-lore-profile-model-display">{{profileModel}}</span></div>
            <div class="fontsize90p"><span data-i18n="ArchiveLore_Temperature">Temperature</span>: <span class="success" id="archive-lore-profile-temp-display">{{profileTemperature}}</span></div>
        </div>

        <div class="padding10 marginBot10" style="background-color: var(--SmartThemeBlurTintColor); border-radius: 5px;">
            <div class="marginBot5" data-i18n="ArchiveLore_CurrentSTSettings">Current SillyTavern Settings:</div>
            <div class="fontsize90p"><span data-i18n="ArchiveLore_Model">Model</span>: <span style="color: var(--SmartThemeQuoteColor);">{{currentModel}}</span></div>
            <div class="fontsize90p"><span data-i18n="ArchiveLore_Temperature">Temperature</span>: <span style="color: var(--SmartThemeQuoteColor);">{{currentTemperature}}</span></div>
            <div class="fontsize90p"><span data-i18n="ArchiveLore_API">API</span>: <span style="color: var(--SmartThemeQuoteColor);">{{currentApi}}</span></div>
        </div>

        <label class="checkbox_label">
            <input type="checkbox" id="archive-lore-override-settings-advanced">
            <span data-i18n="ArchiveLore_UseCurrentSettings">Use current SillyTavern settings instead of profile settings</span>
        </label>
        <small class="opacity50p marginTop5" data-i18n="ArchiveLore_OverrideDesc">
            Override the profile's model and temperature with your current SillyTavern settings.
        </small>
    </div>

    <div class="world_entry_form_control displayNone" id="archive-lore-save-profile-section-advanced">
        <h4 data-i18n="ArchiveLore_SaveAsNewProfile">Save as New Profile:</h4>
        <label for="archive-lore-new-profile-name-advanced">
            <h4 data-i18n="ArchiveLore_ProfileName">Profile Name:</h4>
            <small data-i18n="ArchiveLore_SaveProfileDesc">Your current settings differ from the selected profile. Save them as a new profile.</small>
            <input type="text" id="archive-lore-new-profile-name-advanced" class="text_pole" data-i18n="[placeholder]ArchiveLore_EnterProfileName" placeholder="Enter new profile name" value="{{suggestedProfileName}}">
        </label>
    </div>

    {{#if showWarning}}
    <div class="info-block warning marginTop10" id="archive-lore-token-warning-advanced">
        <span data-i18n="ArchiveLore_LargeSceneWarningShort">⚠️ Large scene may take some time to process.</span>
    </div>
    {{/if}}
`);

/**
 * Memory preview dialog template
 */
export const memoryPreviewTemplate = Handlebars.compile(`
    <h3 data-i18n="ArchiveLore_MemoryPreview">📖 Memory Preview</h3>
    <div class="world_entry_form_control">
        <small class="marginBot10" data-i18n="ArchiveLore_MemoryPreviewDesc">Review the generated memory below. You can edit the content while preserving the structure.</small>
    </div>

    <div class="world_entry_form_control">
        <label for="archive-lore-preview-title">
            <h4 data-i18n="ArchiveLore_MemoryTitle">Memory Title:</h4>
            <input type="text" id="archive-lore-preview-title" class="text_pole" value="{{#if title}}{{title}}{{else}}Memory{{/if}}" data-i18n="[placeholder]ArchiveLore_MemoryTitlePlaceholder" placeholder="Memory title" {{#if titleReadonly}}readonly disabled{{/if}}>
        </label>
    </div>

    <div class="world_entry_form_control">
        <label for="archive-lore-preview-content">
            <h4 data-i18n="ArchiveLore_MemoryContent">Memory Content:</h4>
            <i class="editor_maximize fa-solid fa-maximize right_menu_button" data-for="archive-lore-preview-content" title="Expand the editor" data-i18n="[title]ArchiveLore_ExpandEditor"></i>
            <textarea id="archive-lore-preview-content" class="text_pole textarea_compact" rows="8" data-i18n="[placeholder]ArchiveLore_MemoryContentPlaceholder" placeholder="Memory content">{{#if content}}{{content}}{{else}}{{/if}}</textarea>
        </label>
    </div>

    <div class="world_entry_form_control">
        <label for="archive-lore-preview-keywords">
            <h4 data-i18n="ArchiveLore_Keywords">Keywords:</h4>
            <small class="opacity50p" data-i18n="ArchiveLore_KeywordsDesc">Separate keywords with commas</small>
            <input type="text" id="archive-lore-preview-keywords" class="text_pole" value="{{#if keywordsText}}{{keywordsText}}{{else}}{{/if}}" data-i18n="[placeholder]ArchiveLore_KeywordsPlaceholder" placeholder="keyword1, keyword2, keyword3">
        </label>
    </div>

    <div class="world_entry_form_control">
        <h4 data-i18n="ArchiveLore_SceneInformation">Scene Information:</h4>
        <div class="padding10 marginBot10 archive-lore-box">
            <div class="fontsize90p"><span data-i18n="ArchiveLore_Messages">Messages</span>: {{#if sceneStart}}{{sceneStart}}{{else}}?{{/if}}-{{#if sceneEnd}}{{sceneEnd}}{{else}}?{{/if}} ({{#if messageCount}}{{messageCount}}{{else}}?{{/if}} <span data-i18n="ArchiveLore_Total">total</span>)</div>
            <div class="fontsize90p"><span data-i18n="ArchiveLore_Profile">Profile</span>: {{#if profileName}}{{profileName}}{{else}}<span data-i18n="ArchiveLore_UnknownProfile">Unknown Profile</span>{{/if}}</div>
        </div>
    </div>
`);

/**
 * Consolidation preview dialog template
 */
export const consolidationPreviewTemplate = Handlebars.compile(`
    <h3 data-i18n="ArchiveLore_ConsolidationPreview_Title">Consolidation Preview</h3>
    <div class="world_entry_form_control">
        <small class="marginBot10" data-i18n="ArchiveLore_ConsolidationPreview_Desc">Review generated summaries before saving. You can edit title, summary, and keywords.</small>
    </div>

    {{#if ambiguousAssignments}}
    <div class="info-block warning marginBot10" data-i18n="ArchiveLore_ConsolidationPreview_AmbiguousAssignments">
        Multiple consolidation returned more than one summary but the memory assignments were not clearly stated and it is not known which memories belong to which summary. Individual summary edit/accept is not available--the entire batch must be approved or rejected for regeneration.
    </div>
    {{/if}}

    {{#if lockedCount}}
    <div class="info-block marginBot10">
        <span data-i18n="ArchiveLore_ConsolidationPreview_BankedCount">Already accepted summaries</span>: {{lockedCount}}
    </div>
    {{/if}}

    <div class="archive-lore-consolidation-preview-list">
        {{#each summaries}}
        <div class="world_entry_form_control archive-lore-consolidation-preview-card" data-summary-index="{{index}}">
            <h4>{{tierLabel}} {{displayNumber}}</h4>

            {{#if ../allowIndividualActions}}
            <div class="flex flexFlowRow gap10px marginBot10">
                <label class="checkbox_label">
                    <input type="radio" name="archive-lore-consolidation-action-{{index}}" value="accept" checked>
                    <span data-i18n="ArchiveLore_ConsolidationPreview_AcceptSummary">Accept this summary</span>
                </label>
                <label class="checkbox_label">
                    <input type="radio" name="archive-lore-consolidation-action-{{index}}" value="reject">
                    <span data-i18n="ArchiveLore_ConsolidationPreview_RegenerateSummary">Regenerate consolidation with the same memories</span>
                </label>
            </div>
            {{/if}}

            <label>
                <h4 data-i18n="ArchiveLore_ConsolidationPreview_SummaryTitle">Summary Title:</h4>
                <input type="text" class="text_pole archive-lore-consolidation-preview-title" value="{{title}}" data-i18n="[placeholder]ArchiveLore_ConsolidationPreview_TitlePlaceholder" placeholder="Summary title">
            </label>

            <label>
                <h4 data-i18n="ArchiveLore_ConsolidationPreview_SummaryContent">Summary Content:</h4>
                <i class="editor_maximize fa-solid fa-maximize right_menu_button" data-for="archive-lore-consolidation-preview-content-{{index}}" title="Expand the editor" data-i18n="[title]ArchiveLore_ExpandEditor"></i>
                <textarea id="archive-lore-consolidation-preview-content-{{index}}" class="text_pole textarea_compact archive-lore-consolidation-preview-content" rows="8" data-i18n="[placeholder]ArchiveLore_ConsolidationPreview_ContentPlaceholder" placeholder="Summary content">{{summary}}</textarea>
            </label>

            <label>
                <h4 data-i18n="ArchiveLore_Keywords">Keywords:</h4>
                <small class="opacity50p" data-i18n="ArchiveLore_KeywordsDesc">Separate keywords with commas</small>
                <input type="text" class="text_pole archive-lore-consolidation-preview-keywords" value="{{keywordsText}}" data-i18n="[placeholder]ArchiveLore_KeywordsPlaceholder" placeholder="keyword1, keyword2, keyword3">
            </label>

            <details class="marginTop10">
                <summary data-i18n="ArchiveLore_ConsolidationPreview_AssignedMemories">Assigned source memories</summary>
                <div class="padding10 marginTop5 archive-lore-box">
                    {{#if sources.length}}
                    {{#each sources}}
                    <div class="marginBot10">
                        <strong>{{title}}</strong>
                        <div class="opacity70p fontsize90p">{{excerpt}}</div>
                    </div>
                    {{/each}}
                    {{else}}
                    <div class="opacity70p" data-i18n="ArchiveLore_ConsolidationPreview_NoAssignedMemories">No assigned source memories found.</div>
                    {{/if}}
                </div>
            </details>
        </div>
        {{/each}}
    </div>

    {{#if pendingCount}}
    <div class="info-block marginTop10">
        <span data-i18n="ArchiveLore_ConsolidationPreview_PendingCount">Pending source memories after this round</span>: {{pendingCount}}
    </div>
    {{/if}}
`);
