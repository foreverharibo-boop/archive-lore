// Archive Lore — AGPL-3.0-only. Shared default for normal and simple collection.
import { COLLECT_PROMPT } from './lore-prompts.js';

export const ARCHIVE_COLLECTION_PRESET_KEY = 'archive_lore_collection';
export const ARCHIVE_COLLECTION_PROMPT = `${COLLECT_PROMPT}\n\nMEMORY BOOK OUTPUT ADAPTER\nReturn one JSON object with title, content and keywords. Keep supported story time and location in the content when needed for continuity; there are no separate date/time/location fields in this format. Never return entries or side changes. If date-grouped instructions follow, use their output schema and one memory per supplied group instead.`;

// Only missing stock selections fall back automatically; missing custom selections stay errors.
const retiredPresetKeys = new Set(['summary', 'group', 'char', 'summarize', 'synopsis', 'sumup', 'minimal', 'northgate', 'aelemar', 'comprehensive']);
export function resolveCollectionPresetKey(key, availableKeys = []) {
    if (availableKeys.includes(key)) return key;
    return !key || retiredPresetKeys.has(key) ? ARCHIVE_COLLECTION_PRESET_KEY : key;
}
