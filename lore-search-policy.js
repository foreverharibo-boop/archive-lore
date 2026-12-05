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
export const normalizeAliases = value => normalizeExcludedWords((Array.isArray(value)?value:[String(value ?? '')]).flatMap(name=>typeof name==='string'?name.split(/[,，\r\n]/u):[]));
export function normalizeStorySubjects(value) {
    const seen=new Set();
    return (Array.isArray(value)?value:[]).filter(row=>row && typeof row.id==='string' && row.id && !seen.has(row.id) && seen.add(row.id))
        .map(row=>({id:row.id,aliases:normalizeAliases(row.aliases),note:typeof row.note==='string'?row.note:'',
            mentionOnly:row.mentionOnly===true,enabled:row.enabled!==false,
            ...(row.legacy===true?{legacy:true}:{}),...(row.scope?{scope:row.scope}:{})}));
}
export function normalizeSearchPolicy(value) {
    if(Array.isArray(value?.subjects))return {version:2,subjects:normalizeStorySubjects(value.subjects)};
    // Preserve old separate notes without guessing which person they describe.
    const subjects=normalizeMentionNames(value?.mentionOnlyNames ?? value?.excludedWords).map((line,index)=>({id:`legacy-name:${index}`,aliases:normalizeAliases(line),note:'',mentionOnly:true,enabled:true}));
    subjects.push(...normalizeNotes(value?.notes).map(note=>({id:`legacy-note:${note.id}`,aliases:[],note:note.text,mentionOnly:false,enabled:note.enabled,legacy:true})));
    return {version:2,subjects};
}
export function resolveSearchPolicy(character, chat) {
    const common = normalizeSearchPolicy(character), local = normalizeSearchPolicy(chat);
    const shared=common.subjects.map(row=>({...row,id:`character:${row.id}`,scope:'character'}));
    const specific=local.subjects.map(row=>({...row,id:`chat:${row.id}`,scope:'chat'}));
    // Exact normalized alias overlap identifies the same target across scopes.
    // The chat card replaces its common note/toggle, retaining the common aliases.
    const overridden=new Set();
    for(const row of specific){
        const keys=new Set(row.aliases.map(normalizeWord));
        const matches=shared.filter(other=>other.aliases.some(name=>keys.has(normalizeWord(name))));
        for(const other of matches)overridden.add(other.id);
        row.aliases=normalizeAliases([...row.aliases,...matches.flatMap(other=>other.aliases)]);
    }
    const effective=[...shared.filter(row=>!overridden.has(row.id)),...specific].filter(row=>row.enabled);
    const storySubjects=effective.filter(row=>row.aliases.length);
    const narrativeNotes=effective.filter(row=>row.legacy && !row.aliases.length && row.note.trim())
        .map(row=>({id:row.id,text:row.note,enabled:true,scope:row.scope}));
    const mentionOnlyMemoryNames=normalizeMentionNames(storySubjects.filter(row=>row.mentionOnly).map(row=>row.aliases.join(', ')));
    return {storySubjects,narrativeNotes,mentionOnlyMemoryNames};
}
export function blockedMemoryWords(config, messages = []) {
    const last=messages.findLast(m=>m && !m.is_system && (m.is_user===true || typeof m.mes==='string' && m.mes.trim()));
    // Only the current user input unlocks a name. Never walk back through an
    // assistant reply or an empty input to reuse an older user mention.
    const active=last?.is_user===true && typeof last.mes==='string' ? [last] : [];
    const names=config.storySubjects?.length
        ? normalizeStorySubjects(config.storySubjects).filter(row=>row.enabled && row.mentionOnly).map(row=>row.aliases.join(', '))
        : config.mentionOnlyMemoryNames ?? config.excludedMemoryWords;
    return normalizeMentionNames(names).flatMap(line=>{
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
export function availableStorySubjects(config, blockedWords = []) {
    return normalizeStorySubjects(config.storySubjects).filter(row=>row.enabled && row.aliases.length && row.note.trim())
        .filter(row=>!row.aliases.some(name=>blockedWords.some(word=>normalizeWord(word)===normalizeWord(name))))
        .filter(row=>!hasExcludedWord(row.note,blockedWords));
}
export const STORY_SUBJECT_RULES = `\nCURRENT NAMED STORY CONTEXT: storyContext contains user-maintained current states with registered aliases. Chat-scoped states take precedence. Use them to interpret the current dialogue and distinguish past events from present relationships; they are not new search topics or evidence that a past event never happened. Do not search for a person merely because their name appears here. The program links these states to selected source text by alias after selection. Do not return noteIds for storyContext.`;
export const storyContext = subjects => subjects.map(row=>({aliases:row.aliases,text:row.note,scope:row.scope}));
export function attachStorySubjects(units, subjects) {
    if(!subjects.length)return units;
    return units.map(unit=>{
        const parts=[unit,...(unit.requiredContext || [])];
        const notes=subjects.filter(row=>parts.some(part=>hasExcludedWord(part.text,row.aliases)))
            .map(row=>({id:`subject:${row.id}`,text:row.note,scope:row.scope}));
        if(!notes.length)return unit;
        const attach=part=>({...part,...mergeUnitNotes(part,{narrativeNotes:notes})});
        return {...attach(unit),requiredContext:(unit.requiredContext || []).map(attach)};
    });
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
export const searchPolicySignature = config => JSON.stringify([config.narrativeNotes || [],normalizeMentionNames(config.mentionOnlyMemoryNames ?? config.excludedMemoryWords),normalizeStorySubjects(config.storySubjects)]);
