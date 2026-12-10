// SPDX-License-Identifier: AGPL-3.0-only
// Preserve ownership metadata on existing entries; no narrator UI or routing.
const cleanString = value => String(value ?? '').trim();
const uniqueStrings = values => [...new Set((Array.isArray(values) ? values : []).map(cleanString).filter(Boolean))];
export function collectNarratorSourceMetadata(entries, sourceIds) {
    const ids = new Set(uniqueStrings(sourceIds));
    const ownerIds = [];
    const participantIds = [];
    for (const entry of Array.isArray(entries) ? entries : []) {
        if (!ids.has(cleanString(entry?.uid))) continue;
        ownerIds.push(...uniqueStrings(entry?.STMB_narratorOwnerIds));
        participantIds.push(...uniqueStrings(entry?.STMB_narratorParticipantIds));
    }
    const result = {};
    const owners = uniqueStrings(ownerIds);
    const participants = uniqueStrings(participantIds);
    if (owners.length > 0) result.STMB_narratorOwnerIds = owners;
    if (participants.length > 0) result.STMB_narratorParticipantIds = participants;
    return result;
}
