// SPDX-License-Identifier: AGPL-3.0-only
import {sha256Bytes} from './lore-sha256.js';

const text=value=>typeof value==='string'?value.trim().replace(/[<>\r\n]/g,' '):'';
export const stateBody=state=>text(state.status)+'. '+text(state.description);
const basis=state=>sha256Bytes(new TextEncoder().encode(JSON.stringify(
    [state.subject,state.status,state.description].map(value=>String(value ?? '')))));

// Optional, source-bound cache. Legacy records and invalid caches use the full
// current text; recalling a memory never generates or repairs summaries with AI.
function compactText(state,value){
    if(typeof value!=='string')return '';
    const summary=text(value);
    if(!summary || !/[a-z]/i.test(summary) || /\p{Script=Hangul}/u.test(summary) ||
        summary.length>=stateBody(state).length)return '';
    return summary;
}
export function compactState(state,value){
    const summary=compactText(state,value);
    return summary?{version:1,basis:basis(state),text:summary}:null;
}
export function compactStateText(state){
    const cached=state.recall;
    if(cached?.version!==1 || cached.basis!==basis(state))return '';
    return compactText(state,cached.text);
}

export const COMPACT_STATE_INSTRUCTION = 'Also return an injection string in English: a compact rendering of this person\'s current role and confirmed lasting state, ideally 15-35 words, shorter than status plus description. The subject name is supplied separately; retain other named identities needed to disambiguate roles. Preserve identity distinctions, relationship direction, negation, uncertainty, and confirmed changes such as death, departure, return, recovery or loss of office. Never turn last-confirmed whereabouts into a claim of current presence. Omit repetition and explanatory background, not facts needed to interpret old memories safely. Do not invent, infer, or copy superseded facts. Never cut a sentence or weaken a fact just to meet the word target. Keep the full original fields separately. If no shorter faithful rendering is possible, return injection as null.';
