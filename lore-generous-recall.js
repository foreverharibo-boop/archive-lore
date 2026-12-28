// Archive Lore — AGPL-3.0-only
import { parseJson } from './lore-core.js';
import { selectorMemories } from './lore-retrieval.js';
import { prepareReview } from './lore-review-budget.js';
import { fitFocusedInjection } from './lore-focus-injection.js';
import { normalizeSelectionFocus, orderFocusedUnits, MAX_EVENT_CONTEXT } from './lore-selection-focus.js';
import { mapOrdered } from './lore-parallel.js';
import { outcomeContext } from './lore-outcome-context.js';
import { linkedSelectionUnits, SELECTION_REFERENCE_LIMITS, selectionRepairFeedback, validateSelectionAttempt } from './lore-selection-repair.js?v=selection-protocol-v2';

import { selectionTask, selectionRequestPrompt } from './lore-selection-request.js?v=selection-protocol-v2';

const unitKey = u => JSON.stringify([u.entryId, u.index]);

export const GENEROUS_SELECTION_PROMPT = `
GENEROUS RELATED MEMORY MODE
Select related source units generously from the FIRST review. This mode overrides earlier indispensable-only, small-selection-count and terse-answer restrictions, preserving source fidelity and user exclusions. Do not reject useful background because the reply is possible without it, it is old, or other facts were already selected. Do not stop after 24 units; the program fits the selected pool to the token budget.
A different date/location alone does not disprove a concrete connection. Omit unrelated, redundant or uninterpretable units. Use the shared event-context, outcome and reference rules for each selected bundle.
Return ONLY JSON: {"selections":[{"id":"u0","priority":2,"contextIds":[],"outcomeIds":[]}]} with focusMatches when selectionFocus is supplied. Do NOT output inclusion/exclusion reasons, explanations, rejected IDs or a review of every unit; this overrides earlier reason requirements. For no related material return {"selections":[]}. There is no minimum fill quota or second review to fill unused space.`;

export function parseGenerousSelections(response, offered, selectionFocus = []) {
    const parsed = parseJson(response,{allowSurroundingText:true});
    const type = value => value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
    const fail = (message, field, code, actual, expected, rowIndex) => {
        throw Object.assign(Error(`넉넉한 주입 선별 형식 오류: ${message}`), {
            code:'SELECTION_FORMAT',category:'response-format',stage:'selection.validate',
            details:{field,...(rowIndex === undefined ? {} : {rowIndex}),problems:[{code,
                actualType:type(actual),
                ...(typeof actual === 'string' ? {actual:actual.slice(0,100)} :
                    typeof actual === 'number' || typeof actual === 'boolean' || actual === null ? {actual} : {}),expected}]},
        });
    };
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
        fail('응답의 최상위 값이 JSON 객체가 아니야.', '$', 'expected-object', parsed, 'object containing selections');
    const rows = parsed.selections;
    const allowed = new Map(offered.map(u => [u.id, u])), seen = new Set();
    if (!Array.isArray(rows))
        fail(rows === undefined ? '선택 목록(selections)이 빠졌어.' : '선택 목록(selections)이 배열이 아니야.',
            'selections', rows === undefined ? 'missing-selections' : 'expected-array', rows, 'array');
    for (const [rowIndex,row] of rows.entries()) {
        const label = `${rowIndex+1}번째 선택`;
        if (!row || typeof row !== 'object' || Array.isArray(row))
            fail(`${label}이 JSON 객체가 아니야.`, 'selections', 'expected-object', row, 'selection object', rowIndex);
        if (typeof row.id !== 'string')
            fail(`${label}의 기억 번호(id)가 없거나 문자열이 아니야.`, 'id', 'expected-string', row.id, 'exact source ID string', rowIndex);
        if (!allowed.has(row.id))
            fail(`${label}에 이번 요청에서 제공하지 않은 기억 번호가 있어.`, 'id', 'id-not-in-batch', row.id, 'ID from this batch only', rowIndex);
        if (seen.has(row.id))
            fail(`${label}에서 같은 기억 번호를 중복 선택했어.`, 'id', 'duplicate-id', row.id, 'unique selection ID', rowIndex);
        if (![2,3].includes(row.priority))
            fail(`${label}의 중요도(priority)는 숫자 2 또는 3이어야 해.`, 'priority', 'invalid-priority', row.priority, 'integer 2 or 3 (not a string)', rowIndex);
        seen.add(row.id);
        outcomeContext(row, allowed);
        linkedSelectionUnits(row, allowed, {field:'contextIds',limit:MAX_EVENT_CONTEXT});
    }
    return rows.map(row => ({
        ...allowed.get(row.id), priority:row.priority, selectionFormat:'generous',
        focusMatches:normalizeSelectionFocus(row.focusMatches).filter(id => selectionFocus.includes(id)),
        requiredContext:[...new Map([
            ...[...new Set(row.contextIds || [])].filter(id => id !== row.id).map(id => allowed.get(id)),
            ...outcomeContext(row, allowed),
        ].map(unit=>[unit.id,unit])).values()],
    }));
}

export async function generousRecall({candidates, chunks, config, latestUser, dialogue, questions,
    ask, countTokens, signal, log=async()=>{}, notify=()=>{}, fit=units=>fitFocusedInjection(units,config,countTokens), stateHints=()=>({})}) {
    // Use the same candidates and input batching as normal selection. A smaller
    // final injection never triggers more candidates, reviews or explanations.
    const plan=prepareReview(candidates,chunks,config.reviewTokens,questions?.length?questions:[latestUser]),{offered,batches,...reviewStats}=plan;
    await log('selection.plan',{...reviewStats,policy:'generous-related-v2',selectorRevision:'selection-protocol-v2',selectionFocus:config.selectionFocus,
        units:offered.length,batches:batches.length,concurrency:config.selectionConcurrency});
    const results=await mapOrdered(batches,config.selectionConcurrency,async(batch,index,signal)=>{
        notify('관련 기억을 넉넉하게 고르는 중');
        let repair;
        for(let attempt=0;attempt<2;attempt++){
            signal.throwIfAborted();
            const response=await ask(selectionRequestPrompt(config,!!repair),
                {...selectionTask(config,latestUser,dialogue,questions),selectionFormat:'generous',selectionLimits:SELECTION_REFERENCE_LIMITS,memories:selectorMemories(batch),batch:index+1,batchCount:batches.length,...stateHints(batch),
                    ...(repair?{selectionRepair:repair}:{}),
                    injectionBudgetTokens:config.injectionTokens,...(config.selectionFocus.length?{selectionFocus:config.selectionFocus}:{})},signal,6000);
            try {
                let {accepted,contextOverflowRecovered}=validateSelectionAttempt(parseGenerousSelections,response,batch,config.selectionFocus);
                await log('selection.validated',{policy:'generous-related-v2',batch:index+1,batchCount:batches.length,attempt:attempt+1,contextOverflowRecovered,offered:batch,accepted});
                return accepted;
            } catch(error) {
                signal.throwIfAborted();
                await log('selection.invalid',{policy:'generous-related-v2',batch:index+1,batchCount:batches.length,attempt:attempt+1,code:error.code,message:error.message,details:error.details,response,offered:batch});
                if(attempt===1){error.category='response-format';error.stage='selection.validate';throw error;}
                repair=selectionRepairFeedback(error,response,selectorMemories(batch));
            }
        }
    },signal);
    const selected=new Map();
    for(const units of results)for(const unit of units){
        // Preserve accepted units and required context across overlapping batches.
        const prior=selected.get(unit.id);
        if(!prior){selected.set(unit.id,unit);continue;}
        const context=new Map();
        for(const part of [...prior.requiredContext,...unit.requiredContext])context.set(unitKey(part),part);
        selected.set(unit.id,{...(prior.priority>=unit.priority?prior:unit),requiredContext:[...context.values()]});
    }
    const ordered=orderFocusedUnits([...selected.values()].sort((a,b)=>b.priority-a.priority),config.selectionFocus);
    const fitted=await fit(ordered);
    signal.throwIfAborted();
    await log('injection.budget',{policy:'generous-related-v2',limit:config.injectionTokens,tokens:fitted.tokens,
        kept:fitted.units,dropped:ordered.filter(u=>!fitted.units.some(k=>k.id===u.id))});
    return {...fitted,candidateTotal:candidates.length};
}
