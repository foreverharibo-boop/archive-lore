// SPDX-License-Identifier: AGPL-3.0-only
import { NS, entryAvailable, estimateTokens, isCore, matchesRange, parseJson } from './lore-core.js';
import { getRollbackEntryRange } from './memoryRollback.js';
import { sha256Bytes } from './lore-sha256.js';

const LEGACY_OVERALL_CORE_PROMPT=`Write the durable overall story outline for a fictional chat of any genre. Preserve the premise and central stakes, then the few turning points that materially changed the story, then its current direction and unresolved central thread. Keep those points in chronological story order. Merge related developments into the same turning point. Omit minor events, repeated scenes, and routine details. Preserve the actual names, roles and direction of relationships. Do not turn plans into completed events or speculate. Rewrite one self-contained outline rather than appending a recap of the newest scene. Use the language of the saved memories. Aim for 3–6 brief paragraphs.`;
export const OVERALL_CORE_PROMPT=`Write one self-contained overall story outline for a fictional chat of any genre, using only the supplied saved memories and previous outline. Preserve what explains how the story reached its present situation, not a list of scenes.

Begin with the premise, central stakes and enduring constraints. In chronological story order, retain the major turning points: the established cause or pressure, the actor's consequential choice or action, its outcome, and what changed afterward. Link developments belonging to the same thread. Preserve institutional, material or personal dependencies when they explain later choices. Do not invent a causal connection merely because events occur together or in sequence; leave an unknown cause unknown.

Preserve meaningful changes in goals, behavior, trust, relationships, power, knowledge or circumstances when supported by the source. Keep the trigger and consequence of each important change, including reversals. Retain explicitly stated feelings or motives when they explain a consequential choice, attributing them to the person who states or experiences them. Separate confirmed narrative facts, a character's explanation, another person's interpretation, accusations and unresolved possibilities. An action alone does not establish an unstated emotion, intention or relationship. When words and conduct differ, describe both without declaring the stated reason a pretext or supplying a hidden motive. Explicitly established internal experience may be stated as such, without extending it to other people or a mutual feeling.

Preserve who did what, who had authority, who was affected, and the direction of relationships. Distinguish an intention, threat, allegation or proposal from an action or confirmed outcome. Keep completed or cancelled developments resolved. Use story time rather than collection order for dated history or recollections; do not invent dates, durations or chronology. If source details conflict, preserve the supported broad fact without choosing an unsupported precise value.

Finish with the latest confirmed meaningful change, the resulting current situation and any central unresolved thread. Do not flatten a new change back into a repetitive description of the old dynamic or invent closure, reconciliation, hostility or romance. Only cover supplied records, not unseen later dialogue.

Rewrite the whole outline instead of appending the newest scene. Preserve still-relevant earlier turning points and resolve obsolete details when later evidence establishes a change. Treat the previous outline as a compressed record, not independent proof; correct it where the supplied memories contradict it. When shortening, remove routine details and repeated scenes before losing causal links, important changes or attribution and uncertainty. Use the language of the saved memories. Write complete, concise sentences in connected paragraphs.`;

export function resolveOverallCorePrompt(value){
    if(typeof value!=='string' || !value.trim() || value.trim()===LEGACY_OVERALL_CORE_PROMPT)return OVERALL_CORE_PROMPT;
    return value;
}
export const OVERALL_CORE_TARGET_TOKENS=1000;
export const OVERALL_CORE_MAX_TOKENS=1500;
const FORMAT=`Use the previous outline and saved memory summaries as evidence only. Return only JSON {"outline":"the revised outline"}. Aim for ${OVERALL_CORE_TARGET_TOKENS} tokens, never exceed ${OVERALL_CORE_MAX_TOKENS} tokens. Use less when the story needs less space.`;
const RETRY=`The previous response could not be accepted. Regenerate this batch from the same evidence. Return exactly one JSON object with a nonempty "outline" string. Aim for ${OVERALL_CORE_TARGET_TOKENS} tokens, never exceed ${OVERALL_CORE_MAX_TOKENS} tokens, preserving causes, consequential choices, outcomes, important changes and current direction. Keep attribution and uncertainty; do not invent motives. Merge details instead of cutting sentences. Do not add explanations or other fields.`;
const RETRYABLE=new Set(['INVALID_JSON','INCOMPLETE_JSON','OUTPUT_TRUNCATED','CORE_EMPTY','CORE_TOO_LONG']);

async function requestOutline(request,system,payload,signal,outputBudget){
    for(let attempt=0;attempt<2;attempt++){
        signal?.throwIfAborted();
        try {
            const raw=await request(system+(attempt?'\n\n'+RETRY:''),payload,signal,outputBudget);
            signal?.throwIfAborted();
            const parsed=typeof raw==='string'?parseJson(raw,{allowSurroundingText:true}):raw;
            if(typeof parsed?.outline!=='string' || !parsed.outline.trim())
                throw Object.assign(Error('전체 코어 응답에 요약 본문이 없어요.'),{code:'CORE_EMPTY'});
            const outline=parsed.outline.trim();
            if(estimateTokens(outline)>OVERALL_CORE_MAX_TOKENS)
                throw Object.assign(Error('전체 코어 응답이 저장 길이 상한을 초과했어요.'),{code:'CORE_TOO_LONG'});
            return outline;
        } catch(error){
            signal?.throwIfAborted();
            if(!RETRYABLE.has(error.code))throw error;
            if(attempt)throw Object.assign(Error(error.message+' 기존 코어는 보존했어요.',{cause:error}),{code:error.code});
        }
    }
}
const fingerprint=(entry,length)=>sha256Bytes(new TextEncoder().encode(JSON.stringify([
    entry.comment,length==null?entry.content:entry.content.slice(0,length),
])));

export function overallCoreEntry(entries,context){
    return entries.find(entry=>entry.archiveLoreOverallCore?.owner===context.key);
}

function validVersion(version,byUid){
    return version?.refs?.length && version.refs.every(({uid,digest,length})=>{
        const entry=byUid.get(uid);
        return typeof entry?.content==='string' && fingerprint(entry,length)===digest;
    });
}

export function materializeOverallCore(entry,entries,context){
    if(!entry.archiveLoreOverallCore)return entry;
    if(entry.archiveLoreOverallCore.owner!==context.key)return null;
    const byUid=new Map(entries.map(item=>[String(item.uid),item]));
    const versions=entry.archiveLoreOverallCore.versions || [];
    const index=versions.findIndex(item=>validVersion(item,byUid));
    if(index<0)return null;
    const {source:_legacyGuard,...metadata}=entry[NS] || {};
    return {...entry,[NS]:metadata,content:index===0?entry.content:versions[index].outline};
}

function memoryEntries(entries,context){
    return entries.flatMap(entry=>{
        const source=entry[NS]?.source;
        const owner=entry.archiveLoreRecentEvents?.key;
        const chatId=String(entry.STMB_chatId ?? '');
        const owned=owner?owner===context.key:chatId?chatId===String(context.chatId):
            source && matchesRange(source,context.messages);
        if(!owned || !(entry.stmemorybooks || entry.stmbSummary || entry.stmbCompression || source) ||
            isCore(entry) || entry.archiveLoreOverallCore || entry[NS]?.sideCategory ||
            entry.STMB_sidePromptHistory || !entryAvailable(entry,context.messages))return [];
        const range=getRollbackEntryRange(entry) || source;
        const ref={uid:String(entry.uid),digest:fingerprint(entry),length:entry.content.length,end:range?.end ?? null};
        return [{uid:ref.uid,title:entry.comment || '',text:entry.content,index:range?.start,ref}];
    }).sort((a,b)=>(a.index ?? Infinity)-(b.index ?? Infinity));
}

export async function draftOverallCore({entries,context,request,signal,threshold=30000,entryIds,prompt=OVERALL_CORE_PROMPT}){
    const system=resolveOverallCorePrompt(prompt)+'\n\n'+FORMAT;
    const existing=overallCoreEntry(entries,context)?.archiveLoreOverallCore;
    const byUid=new Map(entries.map(item=>[String(item.uid),item]));
    let prior=entryIds && existing?.versions?.find(version=>validVersion(version,byUid));
    const memory=memoryEntries(entries,context);
    if(!memory.length)throw Error('전체 코어에 사용할 이 채팅의 수집 기억이 없어요.');
    const refs=new Map((prior?.refs || []).map(ref=>[ref.uid,ref]));
    let selected=prior?memory.filter(row=>refs.get(row.uid)?.digest!==row.ref.digest):memory;
    const latestEnd=Math.max(-1,...[...refs.values()].map(ref=>ref.end ?? -1));
    if(prior && selected.some(row=>(refs.get(row.uid)?.end ?? row.index ?? Infinity)<latestEnd)){
        prior=null;
        refs.clear();
        selected=memory;
    }
    if(!selected.length)return null;
    const outputBudget=2000;
    const payloadBudget=Math.min(6500,threshold-outputBudget-estimateTokens(system+'\n\n'+RETRY)-160);
    if(payloadBudget<OVERALL_CORE_MAX_TOKENS+700)throw Error('전체 코어를 만들려면 토큰 경고 임계값을 높여 주세요.');
    let outline=prior?.outline || '';
    const pieces=[];
    for(const {title,text,ref} of selected){
        const addition=text.slice(refs.get(ref.uid)?.length || 0).trim();
        // Leave room for the previous outline even after a long source is split.
        const chars=Math.max(100,Math.floor((payloadBudget-OVERALL_CORE_MAX_TOKENS-300)/3));
        for(let start=0;start<addition.length;start+=chars)pieces.push({title,text:addition.slice(start,start+chars)});
        refs.set(ref.uid,ref);
    }
    for(let cursor=0;cursor<pieces.length;){
        signal?.throwIfAborted();
        const memories=[];
        while(cursor<pieces.length &&
            estimateTokens(JSON.stringify({previousOutline:outline,memories:[...memories,pieces[cursor]]}))<=payloadBudget)
            memories.push(pieces[cursor++]);
        if(!memories.length)throw Error('전체 코어의 입력 예산을 초과했어요.');
        outline=await requestOutline(request,system,{previousOutline:outline,memories},signal,outputBudget);
    }
    return {expected:existing || null,outline,refs:[...refs.values()]};
}

export function applyOverallCore(data,context,draft,newEntry,{simple=false}={}){
    const entries=Object.values(data.entries);
    const existing=overallCoreEntry(entries,context);
    if(JSON.stringify(existing?.archiveLoreOverallCore ?? null)!==JSON.stringify(draft.expected))
        throw Error('전체 코어가 다른 작업에서 변경됐어요. 다시 만들어 주세요.');
    const byUid=new Map(entries.map(item=>[String(item.uid),item]));
    if(!validVersion(draft,byUid) || draft.refs.some(ref=>byUid.get(ref.uid)?.content.length!==ref.length))
        throw Error('전체 코어의 근거 기억이 바뀌었어요. 다시 만들어 주세요.');
    const entry=existing || newEntry(data);
    if(!entry)throw Error('전체 코어 항목을 만들지 못했어요.');
    if(!existing)entry.comment='전체 코어';
    if(!existing || simple)Object.assign(entry,{key:[],keysecondary:[],constant:true,vectorized:false,disable:false,
        excludeRecursion:true,preventRecursion:true,position:1,order:100,useProbability:false,probability:100});
    // Older Archive Lore readers cannot check the owning chat or source entries.
    // Keep the record in their unavailable set rather than injecting it unscoped.
    Object.assign(entry,{content:draft.outline,[NS]:{...entry[NS],source:{start:-1,end:-1,hashes:[]}},
        archiveLoreOverallCore:{owner:context.key,versions:[{outline:draft.outline,refs:draft.refs},
            ...(draft.expected?.versions || []).filter(version=>validVersion(version,byUid)).slice(0,1)]}});
    return entry;
}
