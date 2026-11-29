// Archive Lore — AGPL-3.0-only
import { estimateTokens } from './lore-core.js';
import { SELECTION_FOCUS, normalizeSelectionFocus } from './lore-selection-focus.js';

export function selectionTask(config, latestUser, dialogue, questions) {
    return config.mode==='questions' && questions?.length ? {questions} : {latestUser,dialogue};
}

// One shared protocol replaces the stacked context, outcome and reference rules.
// Keep local source validation and the original response shape unchanged.
export function selectionRequestPrompt(config, repair=false) {
    const focus=normalizeSelectionFocus(config.selectionFocus);
    return config.prompts.select+`
Use questions as the task when supplied; otherwise use latestUser and dialogue. Questions are not evidence. Respect their exclusions and qualifiers.
BOUNDED SOURCE REVIEW: excerpts can omit context. Compare actual events and recorded dates for first/latest requests; a keyword or rank proves no order. Retain useful partial evidence without claiming an unproven first/latest event.
EVENT OUTCOME CONTINUITY: preserve attribution, conditions, negation and uncertainty with each event. Include its supported resolution/later changes; never retain a setup by dropping a known outcome. Missing outcomes are unknown, costs do not prove possession, and plans do not prove completion.
REFERENCE VALIDATION: exact IDs from this batch only, including linked context in other entries when supported. Keep events distinct. At most 48 anchors, 32 contextIds and 8 outcomeIds per anchor; arrays of ID strings only. Limits are ceilings, not quotas; do not split an event to evade them. Omit an event that cannot fit faithfully. Retain original meaning within injectionBudgetTokens.
Return only {"selections":[{"id":"source ID","priority":3,${config.generousRecall?'':'"reason":"brief relevance",'}"contextIds":[],"outcomeIds":[]${focus.length?',"focusMatches":[]':''}}]}. Priority 3: direct evidence/continuity; 2: connected background, independently eligible. Use {"selections":[]} when none is useful.`+
        (config.generousRecall?'\nSelect distinct useful related context generously; Do NOT output inclusion/exclusion reasons. No quota or second review to fill space.':'')+
        (focus.length?'\nEmphasize relevant '+SELECTION_FOCUS.filter(x=>focus.includes(x.id)).map(x=>`${x.id}: ${x.instruction}`).join(' ')+' Return only supported checked IDs in focusMatches; unselected aspects remain eligible.':'')+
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
    return {...data,memoryFormat:'Entries share title/date; units are [id, sourceIndex, exactText]. Index gaps mean omitted text.',memories:[...groups.values()]};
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
        task:size(JSON.stringify(wire.questions?.length&&!wire.dialogue?{questions:wire.questions}:{latestUser:wire.latestUser,dialogue:wire.dialogue})),
        total:size(system+'\n'+payload)};
}
