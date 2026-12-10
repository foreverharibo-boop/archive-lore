export function getCompressionTitle(title) {
  return String(title || '').trim()
    .replace(/^\[(?:ARC|CHAPTER|BOOK|LEGEND|SERIES|EPIC)\s+\d+\]\s*(?:[-–—]\s*)?/i, '').trim();
}

// Manual selection accepts active lorebook text, including older summaries.
export function isEligibleManualCompressionEntry(entry) {
  return !!entry && entry.uid != null && !entry.disable
    && typeof entry.content === 'string' && entry.content.trim().length > 0;
}

export function selectNonOverlappingCompressionEntries(entries, lorebookData, preferredUid = null) {
  const byId = new Map(Object.values(lorebookData?.entries || {}).map(entry => [String(entry.uid), entry]));
  const coverage = (entry, seen = new Set()) => {
    const id = String(entry.uid);
    if (seen.has(id)) return seen;
    seen.add(id);
    for (const source of entry.stmbSourceEntryUids || []) {
      const sourceId = String(source);
      const child = byId.get(sourceId);
      if (child) coverage(child, seen);
      else seen.add(sourceId);
    }
    return seen;
  };
  const coverageById = new Map(entries.map(entry => [String(entry.uid), coverage(entry)]));
  const ordered = [...entries].sort((a, b) =>
    Number(String(b.uid) === String(preferredUid)) - Number(String(a.uid) === String(preferredUid))
    || coverageById.get(String(b.uid)).size - coverageById.get(String(a.uid)).size);
  const used = new Set();
  const selected = new Set();
  for (const entry of ordered) {
    const ids = coverageById.get(String(entry.uid));
    if ([...ids].some(id => used.has(id))) continue;
    selected.add(String(entry.uid));
    for (const id of ids) used.add(id);
  }
  return entries.filter(entry => selected.has(String(entry.uid)));
}

// Korean UI copy for Archive Lore's manual compression results.
export function formatCompressionResult(created, remaining = 0, canceled = false) {
  let message = `압축 결과 ${created}개를 저장했어요.`;
  if (remaining > 0) message += ` 처리하지 않은 원본 항목은 ${remaining}개예요.`;
  if (canceled) message += ' 나머지 압축은 취소했어요.';
  return message;
}
