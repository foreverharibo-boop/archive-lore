// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Constants for ArchiveLore extension
 */

// Memory generation settings
export const MEMORY_GENERATION = {
    MAX_RETRIES: 2,
    RETRY_DELAY_MS: 2000,
    TOKEN_WARNING_THRESHOLD_DEFAULT: 50000,
    DEFAULT_MEMORY_COUNT: 0,
};

// Scene management settings
export const SCENE_MANAGEMENT = {
    VALIDATION_DELAY_MS: 500,
};

// Auto-summary settings
export const AUTO_SUMMARY = {
    MIN_INTERVAL: 5,
    DEFAULT_INTERVAL: 50,
    MAX_INTERVAL: 250,
};

// Settings debounce
export const UI_SETTINGS = {
    INPUT_DEBOUNCE_MS: 1000,
    CHAT_OBSERVER_DEBOUNCE_MS: 50,
};

// Maximum wait for pending progress saves, reads, and an idle chat (milliseconds).
export const PROGRESS_TIMEOUT_MS = 60_000;

export const MEMORY_TIER_CACHE_REFRESH_EVENT = 'archive_lore_memory_tier_cache_refresh';
export const CONSOLIDATION_REGENERATION_PRESET_KEY = 'arc_regenerate';
export const GROUP_CHAT_CONSOLIDATION_PRESET_KEY = 'arc_group_chat';

// File names
export const FILE_NAMES = {
    PROMPTS_FILE: 'archive-lore-summary-prompts.json',
    SIDE_PROMPTS_FILE: 'archive-lore-side-prompts.json',
    ARC_PROMPTS_FILE: 'archive-lore-arc-prompts.json',
    CONTEXT_SETTINGS_FILE: 'archive-lore-context-settings.json',
};

// Schema version
export const SCHEMA = {
    CURRENT_VERSION: 1,
};

// Display name localization defaults and i18n keys for built-in presets
export const DISPLAY_NAME_DEFAULTS = {
    archive_lore_collection: 'Archive Lore · Memory Collection',
    summary: 'Summary - Detailed beat-by-beat summaries in narrative prose',
    group: 'Group - Shared group memory with clear attribution',
    char: 'Character - Targeted character memory',
    summarize: 'Summarize - Bullet-point format',
    synopsis: 'Synopsis - Long and comprehensive (beats, interactions, details) with headings',
    sumup: 'Sum Up - Concise story beats in narrative prose',
    minimal: 'Minimal - Brief 1-2 sentence summary',
    northgate: 'Northgate - Intended for creative writing. By Northgate on ST Discord',
    aelemar: 'Aelemar - Focuses on plot points and character memories. By Aelemar on ST Discord',
    comprehensive: 'Comprehensive - Synopsis plus improved keywords extraction',
};

export const DISPLAY_NAME_I18N_KEYS = {
    archive_lore_collection: 'ArchiveLore_Collection_Default',
    summary: 'ArchiveLore_DisplayName_summary',
    group: 'ArchiveLore_DisplayName_group',
    char: 'ArchiveLore_DisplayName_char',
    summarize: 'ArchiveLore_DisplayName_summarize',
    synopsis: 'ArchiveLore_DisplayName_synopsis',
    sumup: 'ArchiveLore_DisplayName_sumup',
    minimal: 'ArchiveLore_DisplayName_minimal',
    northgate: 'ArchiveLore_DisplayName_northgate',
    aelemar: 'ArchiveLore_DisplayName_aelemar',
    comprehensive: 'ArchiveLore_DisplayName_comprehensive',
};

// First-pass additional constants for common defaults and thresholds
export const CHARS_PER_TOKEN = 4;
export const MAX_PREVIEW_CHARS = 100000;

// First-pass boolean and string defaults to be targeted for consolidation
export const BOOLEAN_DEFAULTS = {
    DEFAULT_USE_PROBABILITY: true,
};

export const STRING_DEFAULTS = {
    DEFAULT_OUTLET_NAME: '',
};
