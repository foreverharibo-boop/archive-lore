// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

export const MIN_SUMMARY_CHILDREN = 1;
const DEFAULT_MIN_CHILDREN = 5;

export const ARCHIVE_LORE_SUMMARY_TIERS = [
  { tier: 0, key: "memory", label: "Memory" },
  { tier: 1, key: "arc", label: "Arc" },
  { tier: 2, key: "chapter", label: "Chapter" },
  { tier: 3, key: "book", label: "Book" },
  { tier: 4, key: "legend", label: "Legend" },
  { tier: 5, key: "series", label: "Series" },
  { tier: 6, key: "epic", label: "Epic" },
];

const TIER_MAP = new Map(ARCHIVE_LORE_SUMMARY_TIERS.map((cfg) => [cfg.tier, cfg]));

function normalizeTier(tier) {
  const num = Number(tier);
  return Number.isFinite(num) ? Math.trunc(num) : 0;
}

export function getSummaryTierConfig(tier) {
  const normalizedTier = normalizeTier(tier);
  if (TIER_MAP.has(normalizedTier)) {
    return TIER_MAP.get(normalizedTier);
  }
  return {
    tier: normalizedTier,
    key: `tier${normalizedTier}`,
    label: `Tier ${normalizedTier}`,
  };
}

export function getSummaryTierLabel(tier) {
  return getSummaryTierConfig(tier).label;
}

export function getSummaryTypeKey(tier) {
  return getSummaryTierConfig(tier).key;
}

export function getSourceTierForTarget(targetTier) {
  return Math.max(0, normalizeTier(targetTier) - 1);
}

export function getDefaultSummaryTitleFormat(tier) {
  const cfg = getSummaryTierConfig(tier);
  if (cfg.tier <= 0) return "[000] - {{title}}";
  return `[${String(cfg.key || "tier").toUpperCase()} 000] - {{title}}`;
}

export function getDefaultSummaryMinChildren(tier) {
  return normalizeTier(tier) <= 0 ? 0 : DEFAULT_MIN_CHILDREN;
}

export function normalizeSummaryMinChildren(value, fallback = DEFAULT_MIN_CHILDREN) {
  const parsedValue = Number(value);
  if (Number.isFinite(parsedValue)) {
    return Math.max(MIN_SUMMARY_CHILDREN, Math.trunc(parsedValue));
  }

  const parsedFallback = Number(fallback);
  if (Number.isFinite(parsedFallback)) {
    return Math.max(MIN_SUMMARY_CHILDREN, Math.trunc(parsedFallback));
  }

  return DEFAULT_MIN_CHILDREN;
}

export function isSummaryEntry(entry) {
  return !!entry && entry.archiveLoreSummary === true;
}

export function getEntrySummaryTier(entry) {
  if (!entry || typeof entry !== "object") return 0;
  if (entry.archiveLoreCompression === true) return null;
  if (entry.archiveLoreSummary === true) {
    const tier = normalizeTier(entry.archiveLoreSummaryTier);
    return tier > 0 ? tier : 1;
  }
  if (entry.archiveLoreArc === true || String(entry.type || "").toLowerCase() === "arc") {
    return 1;
  }
  return 0;
}

export function isEligibleSummarySourceEntry(entry, sourceTier) {
  if (!entry || typeof entry !== "object") return false;
  if (entry.archiveLoreCompression === true) return false;
  if (entry.archiveLoreMemory !== true) return false;
  if (entry.disable) return false;
  return getEntrySummaryTier(entry) === normalizeTier(sourceTier);
}

export function migrateLorebookSummarySchema(lorebookData) {
  const entries = Object.values(lorebookData?.entries || {});
  let changed = false;
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;

    const isLegacyArc =
      entry.archiveLoreArc === true || String(entry.type || "").toLowerCase() === "arc";
    if (isLegacyArc) {
      if (entry.archiveLoreSummary !== true) {
        entry.archiveLoreSummary = true;
        changed = true;
      }
      if (normalizeTier(entry.archiveLoreSummaryTier) !== 1) {
        entry.archiveLoreSummaryTier = 1;
        changed = true;
      }
      if (entry.type !== "arc") {
        entry.type = "arc";
        changed = true;
      }
    }

    if (entry.disabledByArcId !== undefined && entry.disabledBySummaryId === undefined) {
      entry.disabledBySummaryId = entry.disabledByArcId ?? null;
      changed = true;
    }

    if ("archiveLoreArc" in entry) {
      delete entry.archiveLoreArc;
      changed = true;
    }
    if ("disabledByArcId" in entry) {
      delete entry.disabledByArcId;
      changed = true;
    }
  }
  return changed;
}
