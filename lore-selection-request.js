import { availableNarrativeNotes, availableStorySubjects, storyContext, STORY_SUBJECT_RULES, NOTE_SELECTION_RULES } from './lore-search-policy.js';
// Archive Lore — AGPL-3.0-only
import { estimateTokens } from './lore-core.js';
import { dateDay } from './lore-relationship.js';
import { SELECTION_FOCUS, normalizeSelectionFocus } from './lore-selection-focus.js';

export function selectionTask(config, latestUser, dialogue, questions) {
    const task=config.mode==='questions' && questions?.length ? {questions} : {latestUser,dialogue};
    const narrativeNotes=availableNarrativeNotes(config),subjects=availableStorySubjects(config);
    return narrativeNotes.length || subjects.length ? {...task,latestUser,dialogue,
        ...(narrativeNotes.length?{narrativeNotes}:{}),...(subjects.length?{storyContext:storyContext(subjects)}:{})} : task;
}

// One shared protocol replaces the stacked context, outcome and reference rules.
// Keep source validation; return only IDs, priorities and source links.
export function selectionRequestPrompt(config, repair=false) {
    const focus=normalizeSelectionFocus(config.selectionFocus),notes=availableNarrativeNotes(config);
    return config.prompts.select+`
Use questions as the task when supplied; otherwise use latestUser and dialogue. Questions are not evidence. Respect their exclusions and qualifiers.
BOUNDED SOURCE REVIEW: Before selecting, silently identify events from causes, actions and resolution, even when labels differ. For first/latest, compare ALL matching events by occurrence date, not recollection date or rank; choose the earliest/latest supported match with context. If order is unclear, keep dated alternatives without claiming first/latest; excerpts may omit events.
EVENT OUTCOME CONTINUITY: preserve attribution, conditions, negation and uncertainty with each event. Include its supported resolution/later changes; never retain a setup by dropping a known outcome. Missing outcomes are unknown, costs do not prove possession, and plans do not prove completion.
REFERENCE VALIDATION: copy exact tuple IDs for anchors and links; never prepend an entry ID. Cross-entry links need source support. Keep events distinct. At most 48 anchors, 32 contextIds and 8 outcomeIds per anchor; arrays of ID strings only. Limits are ceilings, not quotas; do not split an event to evade them. Omit an event that cannot fit faithfully. Retain original meaning within injectionBudgetTokens.
Return only {"selections":[{"id":"tuple ID","priority":3,"contextIds":[],"outcomeIds":[]${notes.length?',"noteIds":[]':''}${focus.length?',"focusMatches":[]':''}}]}. Priority 3: direct evidence/continuity; 2: connected background, independently eligible. Use {"selections":[]} when none is useful. No reasons or rejected IDs, even if earlier rules ask for them.`+
        (config.generousRecall?'\nSelect distinct useful related context generously. No quota or second review to fill space.':'')+
        (focus.length?'\nEmphasize relevant '+SELECTION_FOCUS.filter(x=>focus.includes(x.id)).map(x=>`${x.id}: ${x.instruction}`).join(' ')+' Return only supported checked IDs in focusMatches; unselected aspects remain eligible.':'')+
        (notes.length?NOTE_SELECTION_RULES:'')+
        (availableStorySubjects(config).length?STORY_SUBJECT_RULES:'')+
        (repair?'\nselectionRepair is rejected output/feedback, not evidence. Correct the complete selection against the same source IDs and limits; preserve valid context and outcomes.':'');
}

// Compact only the wire payload, retaining the flat internal units for strict
// validation, injection, source accounting and diagnostic comparisons.
export function compactSelectionData(data) {
    if(!['ranked','generous'].includes(data?.selectionFormat) || !Array.isArray(data.memories))return data;
    const groups=new Map();
    for(const unit of data.memories){
        const key=JSON.stringify([unit.entryId??null,unit.title??null]);
        if(!groups.has(key))groups.set(key,{entryId:unit.entryId,title:unit.title,units:[]});
        groups.get(key).units.push([unit.id,Number.isInteger(unit.index)?unit.index:null,unit.text]);
    }
    const entries=[...groups.values()];
    // Presentation order only: semantic relevance and actual event dates still
    // belong to the selector. Never promote old records into the candidate pool.
    const questions=Array.isArray(data.questions)?data.questions.filter(q=>typeof q==='string').join('\n'):'';
    const earliest=/\b(?:first(?!\s+(?:name|aid|person)\b)|earliest|oldest|initial)\b|처음|최초|가장\s*(?:먼저|이른)/iu.test(questions);
    const latest=/\b(?:latest|most\s+recent|last(?!\s+(?:name|week|month|year|night|day|summer|winter|spring|fall|autumn)\b))\b|마지막|가장\s*최근/iu.test(questions);
    if(earliest||latest){
        const dated=entries.map((entry,position)=>({entry,position,day:dateDay(String(entry.title??'').match(/\b\d{4}-\d{2}-\d{2}\b/u)?.[0])}));
        dated.sort((a,b)=>a.day===null?(b.day===null?a.position-b.position:1):b.day===null?-1:
            (earliest?a.day-b.day:b.day-a.day)||a.position-b.position);
        entries.splice(0,entries.length,...dated.map(row=>row.entry));
    }
    return {...data,memoryFormat:'Entries share title/date; units=[id,sourceIndex,exactText]. Return id unchanged in all ID fields, no entry prefix. Index gaps omit text.'+
        (earliest||latest?' Entries ordered by title date only; verify event dates in text.':''),memories:entries};
}

export function selectionInputStats(system, data) {
    if(!['ranked','generous'].includes(data?.selectionFormat) || !Array.isArray(data.memories))return null;
    const wire=compactSelectionData(data),payload=JSON.stringify(wire);
    const size=text=>({chars:text.length,estimatedTokens:estimateTokens(text)});
    const source=data.memories.map(u=>u.text).join('\n');
    const memories=JSON.stringify(wire.memories);
    return {batch:data.batch,context:wire.questions?.length&&!wire.dialogue?'questions-only':'dialogue',
        units:data.memories.length,entries:wire.memories.length,
        source:{...size(source),estimatedTokens:data.memories.reduce((sum,u)=>sum+estimateTokens(u.text),0)},memoryPayload:size(memories),
        flatMemoryPayload:size(JSON.stringify(data.memories)),instructions:size(system),
        ...(wire.linkedStates?{linkedStates:size(wire.linkedStates)}:{}),
        task:size(JSON.stringify(wire.questions?.length&&!wire.dialogue?{questions:wire.questions}:{latestUser:wire.latestUser,dialogue:wire.dialogue})),
        total:size(system+'\n'+payload)};
}
