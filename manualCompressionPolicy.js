export function getCompressionTitle(title) {
  return String(title || '').trim()
    .replace(/^\[(?:ARC|CHAPTER|BOOK|LEGEND|SERIES|EPIC)\s+\d+\]\s*(?:[-–—]\s*)?/i, '').trim();
}

// The model sees pass-local labels (001, 002, ...). Keep literal UID support
// for older prompts without letting a later UID overwrite a numbered label.
export function compressionIdResolver(sourceIds) {
  const ids = sourceIds.map(String);
  const lookup = new Map(ids.map(id => [id, id]));
  ids.forEach((id, index) => {
    const number = String(index + 1);
    lookup.set(number.padStart(3, '0'), id);
    if (!lookup.has(number)) lookup.set(number, id);
  });
  return raw => lookup.get(String(raw).trim());
}

// Joining the text locally preserves the paragraphs even when their combined
// size exceeds the model's context. Only represented sources may be disabled.
export function mergeCompressionSummaries(parts, sourceIds) {
  if (parts.length < 2) return parts;
  const positions = new Map(sourceIds.map((id, index) => [String(id), index]));
  const firstSource = part => part.memberIds.reduce((first, id) =>
    Math.min(first, positions.get(String(id)) ?? Infinity), Infinity);
  const ordered = [...parts].sort((a, b) => firstSource(a) - firstSource(b));
  const used = new Set(ordered.flatMap(part => part.memberIds.map(String)));
  const titles = [ordered[0], ordered.at(-1)].map(part => getCompressionTitle(part.title)).filter(Boolean);
  const keywords = ordered.flatMap(part => part.keywords || [])
    .filter(word => typeof word === 'string' && word.trim()).map(word => word.trim());
  return [{
    order: ordered[0].order,
    title: [...new Set(titles)].join(' → ') || ordered[0].title,
    summary: ordered.map(part => part.summary.trim()).join('\n\n'),
    keywords: [...new Set(keywords)],
    memberIds: [...positions.keys()].filter(id => used.has(id)),
    memberIdsClear: ordered.every(part => part.memberIdsClear),
  }];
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
    for (const source of entry.archiveLoreSourceEntryUids || []) {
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
