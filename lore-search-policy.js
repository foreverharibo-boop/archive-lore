// Archive Lore — AGPL-3.0-only
// Search-time views only: never rewrite source entries or embedding identities.
export const normalizeWord = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[\s\p{Pd}\u00ad\u200b\u2212]+/gu, '');
export function normalizeExcludedWords(value) {
    const words = Array.isArray(value) ? value : String(value || '').split(/\r?\n/);
    const seen = new Set();
    return words.filter(word => typeof word === 'string').map(word => word.trim()).filter(word => {
        const key = normalizeWord(word);
        if (!key || seen.has(key)) return false;
        seen.add(key); return true;
    });
}
export function normalizeNotes(value) {
    const seen = new Set();
    return (Array.isArray(value) ? value : []).filter(note => note && typeof note.id === 'string' && typeof note.text === 'string')
        .filter(note => { if (!note.id || seen.has(note.id)) return false; seen.add(note.id); return true; })
        .map(note => ({id:note.id,text:note.text,enabled:note.enabled !== false,...(note.scope ? {scope:note.scope} : {})}));
}
// One line is one name and its comma-separated aliases. Merge overlapping groups
// so a shared alias cannot remain blocked by the other scope after a mention.
export function normalizeMentionNames(value) {
    const lines=Array.isArray(value)?value:String(value || '').split(/\r?\n/),groups=[];
    for(const line of lines){
        if(typeof line!=='string')continue;
        let names=normalizeExcludedWords(line.split(/[,，]/u));
        if(!names.length)continue;
        for(let i=groups.length-1;i>=0;i--){
            const keys=new Set(names.map(normalizeWord));
            if(groups[i].some(name=>keys.has(normalizeWord(name))))names=normalizeExcludedWords([...groups.splice(i,1)[0],...names]);
        }
        groups.push(names);
    }
    return groups.map(names=>names.join(', '));
}
export const normalizeSearchPolicy = value => ({notes:normalizeNotes(value?.notes),mentionOnlyNames:normalizeMentionNames(value?.mentionOnlyNames ?? value?.excludedWords)});
export function resolveSearchPolicy(character, chat) {
    const common = normalizeSearchPolicy(character), local = normalizeSearchPolicy(chat);
    const mentionOnlyMemoryNames = normalizeMentionNames([...common.mentionOnlyNames,...local.mentionOnlyNames]);
    const narrativeNotes = [['character',common],['chat',local]].flatMap(([scope,policy]) => policy.notes
        .filter(note => note.enabled && note.text.trim()).map(note => ({...note,id:`${scope}:${note.id}`,scope})));
    return {narrativeNotes,mentionOnlyMemoryNames};
}
export function blockedMemoryWords(config, messages = []) {
    const visible=messages.filter(m=>m && !m.is_system && typeof m.mes==='string' && m.mes.trim());
    const last=visible.at(-1);
    // Only this turn can unlock a name. Speaker labels, older history, notes,
    // generated questions and retrieved memories never count as direct mentions.
    const previous=visible.at(-2);
    const active=last?.is_user && previous && !previous.is_user ? [previous,last] : visible.slice(-1);
    return normalizeMentionNames(config.mentionOnlyMemoryNames ?? config.excludedMemoryWords).flatMap(line=>{
        const aliases=normalizeExcludedWords(line.split(/[,，]/u));
        return active.some(m=>hasExcludedWord(m.mes,aliases)) ? [] : aliases;
    });
}
export function hasExcludedWord(text, words) {
    const normalized = normalizeWord(text);
    return normalizeExcludedWords(words).some(word => normalized.includes(normalizeWord(word)));
}
// Preserve exact surviving substrings. Abbreviations and decimals are not ends.
export function sentenceParts(text) {
    text = String(text ?? '');
    const parts = []; let start = 0;
    for (const match of text.matchAll(/[.!?。！？]+["'”’)]*|\n+/gu)) {
        const end = match.index + match[0].length;
        if (match[0] === '.') {
            const before = text.slice(start,end), after = text.slice(end);
            if (/\d\.$/.test(before) && /^\d/.test(after)) continue;
            if (/[A-Za-z]\.$/.test(before) && /^[A-Za-z]\./.test(after)) continue;
            if (/(?:\b(?:[A-Za-z]\.){2,}|\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|No|vs|etc|approx)\.)$/i.test(before)) continue;
            if (/\b[A-Z]\.$/.test(before) && /^\s+[A-Z][a-z]/.test(after)) continue;
        }
        parts.push(text.slice(start,end)); start = end;
    }
    if (start < text.length) parts.push(text.slice(start));
    return parts;
}
export function filterMemoryText(text, words = []) {
    text = String(text ?? '');
    if (!words.length) return text;
    return sentenceParts(text).filter(part => !hasExcludedWord(part,words)).join('');
}
export function filteredRecord(record, words) {
    if (!words.length) return record;
    return {...record,entry:{...record.entry,content:filterMemoryText(record.entry.content,words),
        comment:hasExcludedWord(record.entry.comment,words) ? '' : record.entry.comment}};
}
export function filterRecallChunks(chunks, entry, words, splitUnits) {
    if (!words.length) return chunks;
    const content=entry.content,boundary=content.indexOf('\n\n');
    // The same source body and unit numbering as embeddingChunks, without changing vector keys.
    const body=content.startsWith(`[${entry.comment}]\n`) && boundary>=0 ? content.slice(boundary+2) : content;
    let offset=0;
    const blocked=sentenceParts(body).flatMap(part=>{
        const start=offset;offset+=part.length;
        return hasExcludedWord(part,words) ? [{start,end:offset}] : [];
    });
    let cursor=0;
    const excluded=new Set();
    splitUnits(body).forEach((text,index)=>{
        const start=body.indexOf(text,cursor),end=start+text.length;cursor=end;
        if(blocked.some(span=>span.end>start && span.start<end))excluded.add(index);
    });
    return chunks.flatMap(chunk=>{
        const reviewUnits=(chunk.reviewUnits || chunk.units || []).filter(unit=>!excluded.has(unit.index));
        if(!reviewUnits.length)return [];
        return [{...chunk,units:reviewUnits,reviewUnits,title:hasExcludedWord(chunk.title,words)?'Memory':chunk.title,
            text:reviewUnits.map(unit=>unit.text).join('\n')}];
    });
}
export function availableNarrativeNotes(config, blockedWords = []) {
    if (config.mode === 'embedding') return [];
    return normalizeNotes(config.narrativeNotes).filter(note => note.enabled && note.text.trim())
        .map(note => ({...note,text:filterMemoryText(note.text,blockedWords)})).filter(note => note.text.trim());
}
export const NARRATIVE_RULES = `\nCURRENT STORY NOTES: narrativeNotes are user-maintained current story context, not new search topics or historical evidence. Chat-scoped notes take precedence over conflicting character-scoped notes. The current dialogue determines relevance. Do not seek an absent/estranged character merely because a note names them; direct mentions OR a clear contextual connection may justify retrieving their past. Do not erase true past events because the present relationship changed. Do not turn a note into an extra query by itself.`;
export const NOTE_SELECTION_RULES = `${NARRATIVE_RULES}\nFor EACH selection return noteIds: an array of exact narrativeNotes IDs (empty if none applies). Link only notes needed to interpret that selected event and its context/outcomes today. Prefer the chat note when notes conflict. Do not rewrite notes or invent IDs. The program attaches their original text and budgets the memory and notes together. Omit unrelated memories even in generous mode.`;
export function attachNarrativeNotes(accepted, response, notes, parse) {
    if (!notes.length) return accepted;
    const selections = parse(response,{allowSurroundingText:true})?.selections;
    const allowed = new Map(notes.map(note => [note.id,note]));
    if (!Array.isArray(selections)) throw Error('서사 메모 연결을 확인할 수 없어. selections와 noteIds를 반환해 줘.');
    const rows = new Map(selections.map(row => [row.id,row]));
    return accepted.map(unit => {
        const ids = rows.get(unit.id)?.noteIds;
        if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !allowed.has(id)))
            throw Error('서사 메모 번호가 올바르지 않아. 제공된 메모 ID만 noteIds 배열에 넣어 줘.');
        const narrativeNotes = [...new Set(ids)].map(id => allowed.get(id));
        return {...unit,narrativeNotes,requiredContext:(unit.requiredContext || []).map(context => ({...context,narrativeNotes}))};
    });
}
export function mergeUnitNotes(a, b) {
    const notes = [...(a?.narrativeNotes || []),...(b?.narrativeNotes || [])];
    return notes.length ? {narrativeNotes:[...new Map(notes.map(note => [note.id,note])).values()]} : {};
}
export function formatNarrativeNotes(units, seen = new Set()) {
    const notes = units.flatMap(unit => unit.narrativeNotes || []).filter(note => {
        if (seen.has(note.id)) return false; seen.add(note.id); return true;
    });
    if (!notes.length) return '';
    return '<current_story>\n' + notes.map(note => note.text).join('\n') + '\n</current_story>\n\n';
}
export const searchPolicySignature = config => JSON.stringify([config.narrativeNotes || [],normalizeMentionNames(config.mentionOnlyMemoryNames ?? config.excludedMemoryWords)]);
