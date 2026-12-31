// SPDX-License-Identifier: AGPL-3.0-only
import {retryableFollowup} from './lore-followup-recovery.js';
import {sha256Bytes} from './lore-sha256.js';
import { NS, entryAvailable, estimateTokens, matchesRange, parseJson, sourceRange } from './lore-core.js';
import { getRollbackEntryRange } from './memoryRollback.js';
import {coreBodyDigest,legacyCoreFingerprint as fingerprint,coreReferenceMatches,coreSource} from './lore-overall-core-evidence.js';

const LEGACY_OVERALL_CORE_PROMPT=`Write the durable overall story outline for a fictional chat of any genre. Preserve the premise and central stakes, then the few turning points that materially changed the story, then its current direction and unresolved central thread. Keep those points in chronological story order. Merge related developments into the same turning point. Omit minor events, repeated scenes, and routine details. Preserve the actual names, roles and direction of relationships. Do not turn plans into completed events or speculate. Rewrite one self-contained outline rather than appending a recap of the newest scene. Use the language of the saved memories. Aim for 3–6 brief paragraphs.`;
const PREVIOUS_OVERALL_CORE_PROMPT=`Write one self-contained overall story outline for a fictional chat of any genre, using only the supplied saved memories and previous outline. Preserve what explains how the story reached its present situation, not a list of scenes.

Begin with the premise, central stakes and enduring constraints. In chronological story order, retain the major turning points: the established cause or pressure, the actor's consequential choice or action, its outcome, and what changed afterward. Link developments belonging to the same thread. Preserve institutional, material or personal dependencies when they explain later choices. Do not invent a causal connection merely because events occur together or in sequence; leave an unknown cause unknown.

Preserve meaningful changes in goals, behavior, trust, relationships, power, knowledge or circumstances when supported by the source. Keep the trigger and consequence of each important change, including reversals. Retain explicitly stated feelings or motives when they explain a consequential choice, attributing them to the person who states or experiences them. Separate confirmed narrative facts, a character's explanation, another person's interpretation, accusations and unresolved possibilities. An action alone does not establish an unstated emotion, intention or relationship. When words and conduct differ, describe both without declaring the stated reason a pretext or supplying a hidden motive. Explicitly established internal experience may be stated as such, without extending it to other people or a mutual feeling.

Preserve who did what, who had authority, who was affected, and the direction of relationships. Distinguish an intention, threat, allegation or proposal from an action or confirmed outcome. Keep completed or cancelled developments resolved. Use story time rather than collection order for dated history or recollections; do not invent dates, durations or chronology. If source details conflict, preserve the supported broad fact without choosing an unsupported precise value.

Finish with the latest confirmed meaningful change, the resulting current situation and any central unresolved thread. Do not flatten a new change back into a repetitive description of the old dynamic or invent closure, reconciliation, hostility or romance. Only cover supplied records, not unseen later dialogue.

Rewrite the whole outline instead of appending the newest scene. Preserve still-relevant earlier turning points and resolve obsolete details when later evidence establishes a change. Treat the previous outline as a compressed record, not independent proof; correct it where the supplied memories contradict it. When shortening, remove routine details and repeated scenes before losing causal links, important changes or attribution and uncertainty. Use the language of the saved memories. Write complete, concise sentences in connected paragraphs.`;

const PREVIOUS_STORY_CORE_PROMPT=`Write one self-contained overall story core for a fictional chat of any genre, using only the supplied saved memories and previous core. This is lasting background: explain the premise, why the story changed, and its present direction without recreating scenes or writing a dated event diary.

WHAT TO KEEP
Begin with the central participants' starting situation, central goals or stakes, and constraints that still shape the story. Do not inventory the cast or setting.
Keep turning points that durably changed goals, choices, relationships, authority, knowledge, living circumstances or the central problem. Connect the established cause or pressure, consequential choice or action, outcome, and changed conditions. Preserve dependencies that explain later choices.
Turning points need not be dramatic: in everyday stories, repeated contact leading to a new routine or an explicit commitment can matter. The change must be evidenced, not inferred from repetition alone.
Finish with the latest confirmed meaningful change, resulting current situation, and central unresolved goal, constraint or commitment affecting what comes next. Do not list every unfinished task or flatten a new change back into the old dynamic.

HOW TO COMBINE AND OMIT
Combine scenes advancing the same thread into one development. A new date or place does not require a new paragraph. Describe a repeated pattern and its confirmed change once, without listing multiple scenes to prove it. Retain an individual scene only for a consequential trigger or result.
For each detail ask: would omitting it make a later important choice, change or present condition hard to understand? If not, omit it or integrate it briefly into the larger development.
Normally omit food, clothing, routes, precise times, room numbers, dialogue wording, minor requests and routine care. Keep such a detail when it is itself an important cause, constraint, clue or lasting consequence, regardless of genre. Keep exact dates and place names only when needed to understand chronology, identity or important deadlines. Recency alone does not justify detail.

FACTS AND INTERPRETATION
Use confirmed source facts. Sequence or co-occurrence alone does not prove causation; leave unknown causes unknown. Preserve who acted, who was affected, who held authority or responsibility, and the direction and participants of relationships.
Actions alone do not establish unstated feelings, motives, trust, romance or mutual attachment. Keep explicitly established feelings or motives when they explain a consequential choice, attributing them to the person who states or experiences them. Do not extend one person's inner experience to another.
Distinguish confirmed narrative facts, personal claims, others' interpretations, accusations and possibilities. When words and conduct differ, describe the supported difference without calling the stated reason a pretext or supplying a hidden motive.
Distinguish plans, proposals, threats and promises from execution and confirmed outcomes. Keep completed or cancelled matters resolved; do not invent unknown outcomes, closure, reconciliation or hostility. If details conflict, retain the supported broad fact without inventing a precise value.

TIME AND UPDATES
Connect major changes in story-time order. Do not mistake a flashback or a later-collected historical record for a new present event. Never invent dates, durations or order, or include unseen later dialogue.
Rewrite the whole core instead of appending the latest scene. Preserve earlier causes and turning points that still explain the present; update changed conditions and remove repetition or obsolete detail. The previous core is a compressed reference, not independent proof: correct it when supplied memories contradict it. When input covers only part of the story, absence from that batch is not grounds to delete an established important thread.
Do not assume recent events or search memories will also be injected and omit essential context on that basis. The core must stand alone. Reduce overlap by explaining changes at the story level and omitting scene detail, not by deleting necessary causes or current conditions.

OUTPUT
Write the entire core body ONLY in English, regardless of the language of the dialogue, saved memories or previous core. Keep names and proper nouns consistent.
Use complete, concise sentences in connected paragraphs: premise, linked major changes, then current situation and central next direction. Do not use dated subheadings, event lists or character inventories. Do not add events to fill a paragraph count or token target.
Shorten repetition, routine detail and multiple examples of the same change first. Preserve important causal links, turning-point outcomes, attribution, uncertainty and the current situation.`;

export const OVERALL_CORE_PROMPT=`Write one self-contained overall story core for a fictional chat of any genre, using only the supplied saved memories and previous core. This is lasting background: explain the premise, why the story changed, and its present direction without recreating scenes or writing a dated event diary.

WHAT TO KEEP
Begin with the central participants' starting situation, central goals or stakes, and constraints that still shape the story. Do not inventory the cast or setting.
Keep turning points that durably changed goals, choices, relationships, authority, knowledge, living circumstances or the central problem. Connect the established cause or pressure, consequential choice or action, outcome, and changed conditions. Preserve dependencies that explain later choices.
Turning points need not be dramatic: an explicitly established commitment or a supported change in everyday life can matter. Describe only the change the records establish.
Finish with the latest confirmed meaningful change, resulting current situation, and central unresolved goal, constraint or commitment affecting what comes next. Do not list every unfinished task or flatten a new change back into the old dynamic.

HOW TO COMBINE AND OMIT
Combine scenes advancing the same thread into one development. A new date or place does not require a new paragraph. Describe a repeated pattern and its confirmed change once, without listing multiple scenes to prove it. Retain an individual scene only for a consequential trigger or result.
For each detail ask: would omitting it make a later important choice, change or present condition hard to understand? If not, omit it or integrate it briefly into the larger development.
Normally omit food, clothing, routes, precise times, room numbers, dialogue wording, minor requests and routine care. Keep such a detail when it is itself an important cause, constraint, clue or lasting consequence, regardless of genre. Keep exact dates and place names only when needed to understand chronology, identity or important deadlines. Recency alone does not justify detail.

FACTS AND INTERPRETATION
Use confirmed source facts. Sequence or co-occurrence alone does not prove causation; leave unknown causes unknown. Preserve who acted, who was affected, who held authority or responsibility, and the direction and participants of relationships.
Actions alone do not establish unstated feelings, motives, trust, romance or mutual attachment. Keep explicitly established feelings or motives when they explain a consequential choice, attributing them to the person who states or experiences them. Do not extend one person's inner experience to another.
Relationship labels require explicit source confirmation of that status, not inferred chemistry. Care, flirtation, intimacy, an overnight stay or a planned visit do not by themselves establish dating, partnership, exclusivity or mutual love. The same rule applies to friendship, alliances, reconciliation and enmity. Preserve explicitly confirmed relationships; otherwise describe consequential conduct without upgrading it to a label or inventing rejection. Attribute unilateral claims to their speaker.
Preserve the scope and frequency of commitments. One invitation, promise or scheduled meeting remains one occasion, not a routine, standing arrangement or recurring obligation. Past repeated contact does not guarantee future regular contact. Describe a pattern only to the extent supported by recorded repetition or an explicit recurring agreement; keep agreed plans distinct from completed meetings.
Distinguish confirmed narrative facts, personal claims, others' interpretations, accusations and possibilities. When words and conduct differ, describe the supported difference without calling the stated reason a pretext or supplying a hidden motive.
Distinguish plans, proposals, threats and promises from execution and confirmed outcomes. Keep completed or cancelled matters resolved; do not invent unknown outcomes, closure, reconciliation or hostility. If details conflict, retain the supported broad fact without inventing a precise value.

TIME AND UPDATES
Connect major changes in story-time order. Do not mistake a flashback or a later-collected historical record for a new present event. Never invent dates, durations or order, or include unseen later dialogue.
Rewrite the whole core instead of appending the latest scene. Preserve earlier causes and turning points that still explain the present; update changed conditions and remove repetition or obsolete detail. The previous core is a compressed reference, not independent proof: correct it when supplied memories contradict it. If supplied evidence supports only specific conduct or a single commitment, replace an overstated relationship or routine in the previous core with those supported facts. Do not treat a previous interpretive label as confirmation. When input covers only part of the story, absence from that batch is not grounds to delete an established important thread.
Do not assume recent events or search memories will also be injected and omit essential context on that basis. The core must stand alone. Reduce overlap by explaining changes at the story level and omitting scene detail, not by deleting necessary causes or current conditions.

OUTPUT
Write the entire core body ONLY in English, regardless of the language of the dialogue, saved memories or previous core. Keep names and proper nouns consistent.
Use complete, concise sentences in connected paragraphs: premise, linked major changes, then current situation and central next direction. Do not use dated subheadings, event lists or character inventories. Do not add events to fill a paragraph count or token target.
Before returning, check each relationship label, mutual feeling and recurring arrangement against explicit status evidence or the stated scope of the records. Replace unsupported generalizations with the supported actions or promises; do not add a verification report.
Shorten repetition, routine detail and multiple examples of the same change first. Preserve important causal links, turning-point outcomes, attribution, uncertainty and the current situation.`;

export function resolveOverallCorePrompt(value){
    // Match known defaults exactly; even small user edits remain authoritative.
    if(typeof value!=='string' || !value.trim() || [LEGACY_OVERALL_CORE_PROMPT,PREVIOUS_OVERALL_CORE_PROMPT,PREVIOUS_STORY_CORE_PROMPT].includes(value.trim()))return OVERALL_CORE_PROMPT;
    return value;
}
export const OVERALL_CORE_TARGET_TOKENS=1000;
export const OVERALL_CORE_MAX_TOKENS=1500;
// Generation room (including provider reasoning) is independent of saved length.
// Zero uses SillyTavern's response setting, matching memory collection.
export function overallCoreResponseLimit(configured, inherited) {
    const value=Number.parseInt(configured,10);
    if(Number.isFinite(value) && value>0)return value;
    const fallback=Number.parseInt(inherited,10);
    return Number.isFinite(fallback) && fallback>0 ? fallback : 4000;
}
export const overallCoreAutomatic=(settings={},simple=false)=>simple || settings.overallCoreAuto!==false;
const FORMAT=`Use the previous outline and saved memory summaries as evidence only. Return only JSON {"outline":"the revised outline"}. Aim for ${OVERALL_CORE_TARGET_TOKENS} tokens, never exceed ${OVERALL_CORE_MAX_TOKENS} tokens. Use less when the story needs less space.`;
const RETRY=`The previous response could not be accepted. Regenerate this batch from the same evidence. Return exactly one JSON object with a nonempty "outline" string. Aim for ${OVERALL_CORE_TARGET_TOKENS} tokens, never exceed ${OVERALL_CORE_MAX_TOKENS} tokens, preserving causes, consequential choices, outcomes, important changes and current direction. Keep attribution and uncertainty; do not invent motives. Merge details instead of cutting sentences. Do not add explanations or other fields.`;
const RETRYABLE=new Set(['INVALID_JSON','INCOMPLETE_JSON','OUTPUT_TRUNCATED','CORE_EMPTY','CORE_TOO_LONG']);

async function requestOutline(request,system,payload,signal,outputBudget,automatic){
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
            if(!RETRYABLE.has(error.code)){
                if(!attempt && automatic && retryableFollowup(error))continue;
                throw error;
            }
            if(attempt)throw Object.assign(Error(error.message+' 기존 코어는 보존했어요.',{cause:error}),{code:error.code});
        }
    }
}
export function overallCoreEntry(entries,context){
    // The caller supplies exactly one lorebook. Keep legacy duplicates stored,
    // but select one shared core for both refresh and every injection path.
    const recency=entry=>{
        const meta=entry.archiveLoreOverallCore;
        const refs=meta.versions?.[0]?.refs || [];
        return Date.parse(meta.updatedAt || '') || Math.max(0,...refs.map(ref=>{
            const source=entries.find(item=>String(item.uid)===ref.uid);
            return Date.parse(source?.ARCHIVE_LORE_collectedAt || source?.[NS]?.collectedAt || '') || 0;
        }));
    };
    const candidates=entries.filter(entry=>entry.archiveLoreOverallCore).sort((a,b)=>
        Number(b.archiveLoreOverallCore.bookScoped===true)-Number(a.archiveLoreOverallCore.bookScoped===true) ||
        recency(b)-recency(a) || Number(b.uid)-Number(a.uid));
    const byUid=new Map(entries.map(entry=>[String(entry.uid),entry]));
    return candidates.find(entry=>entry.archiveLoreOverallCore.versions?.some(version=>
        validVersion(version,byUid) && versionInBranch(version,byUid,context))) || candidates[0];
}

function validVersion(version,byUid){
    return version?.refs?.length && version.refs.every(ref=>coreReferenceMatches(byUid.get(ref.uid),ref));
}

export function materializeOverallCore(entry,entries,context){
    if(!entry.archiveLoreOverallCore)return entry;
    if(String(overallCoreEntry(entries,context)?.uid)!==String(entry.uid))return null;
    const byUid=new Map(entries.map(item=>[String(item.uid),item]));
    const versions=entry.archiveLoreOverallCore.versions || [];
    const index=versions.findIndex(item=>validVersion(item,byUid) && versionInBranch(item,byUid,context));
    if(index<0)return null;
    const {source:_legacyGuard,...metadata}=entry[NS] || {};
    return {...entry,[NS]:metadata,content:index===0?entry.content:versions[index].outline};
}

const sourceChat=key=>{try{return JSON.parse(key).at(-1);}catch{return key;}};
function refInBranch(ref,entry,parent,messages){
    const origin=sourceChat(ref.originKey || entry?.archiveLoreRecentEvents?.key) || String(ref.chatId || entry?.ARCHIVE_LORE_chatId || '');
    if(!origin)return false;
    if(origin!==parent)return true;
    if(ref.source)return matchesRange(ref.source,messages);
    // Older core versions retain their inclusive source end even if that
    // daily entry was later appended beyond the fork point.
    const end=ref.end ?? getRollbackEntryRange(entry)?.end;
    return Number.isSafeInteger(end) && end>=0 && end<messages.length;
}
function versionInBranch(version,byUid,context){
    const parent=context.branchCopies?.[context.book];
    return !parent || version.refs.every(ref=>refInBranch(ref,byUid.get(ref.uid),parent,context.messages));
}

export function trimOverallCoresForBranch(data,{parentChatId,messages=[]}){
    const entries=Object.values(data.entries || {}),byUid=new Map(entries.map(entry=>[String(entry.uid),entry]));
    const refs=entries.flatMap(entry=>(entry.archiveLoreOverallCore?.versions || []).flatMap(version=>version.refs || []));
    for(const entry of entries){
        if(entry.archiveLoreOverallCore || !(entry.archiveLoreMemory || entry.archiveLoreSummary || entry.archiveLoreCompression || entry[NS]?.source))continue;
        const range=getRollbackEntryRange(entry) || entry[NS]?.source;
        const ref={uid:String(entry.uid),end:range?.end};
        if(refInBranch(ref,entry,parentChatId,messages))continue;
        // Preserve the source body, but never read a parent's future when
        // rebuilding the copied core, even after the child transcript grows.
        const safe=refs.filter(old=>old.uid===ref.uid && refInBranch(old,entry,parentChatId,messages) &&
            coreReferenceMatches(entry,old)).sort((a,b)=>b.length-a.length)[0];
        entry.archiveLoreOverallCoreLimit=safe?{length:safe.length,digest:safe.digest,bodyDigest:safe.bodyDigest,end:safe.end,
            ...(safe.spans?{spans:structuredClone(safe.spans)}:{})}:{length:0};
    }
    for(const entry of entries){
        const meta=entry.archiveLoreOverallCore;
        if(!meta)continue;
        const versions=meta.versions || [];
        const kept=versions.filter(version=>validVersion(version,byUid) &&
            version.refs.every(ref=>refInBranch(ref,byUid.get(ref.uid),parentChatId,messages)));
        if(kept.length && kept[0]!==versions[0])entry.content=kept[0].outline;
        entry.archiveLoreOverallCore={...meta,versions:kept};
    }
    return data;
}

function memoryEntries(entries,context){
    const proofs=entries.flatMap(entry=>(entry.archiveLoreOverallCore?.versions || []).flatMap(version=>version.refs || []));
    const rows=entries.flatMap(entry=>{
        entry=coreSource(entry,proofs);
        if(!entry)return [];
        const source=entry[NS]?.source;
        const owner=entry.archiveLoreRecentEvents?.key;
        const chatId=String(entry.ARCHIVE_LORE_chatId ?? '');
        const sameChat=owner?owner===context.key:chatId?chatId===String(context.chatId):!source || matchesRange(source,context.messages);
        if(!(entry.archiveLoreMemory || entry.archiveLoreSummary || entry.archiveLoreCompression || source) ||
            entry.archiveLoreOverallCore || entry[NS]?.sideCategory ||
            entry.ARCHIVE_LORE_sidePromptHistory || entry.disable || !entry.content?.trim())return [];
        if(source && (sameChat || (!owner && !chatId)) && !entryAvailable(entry,context.messages))return [];
        const range=getRollbackEntryRange(entry) || source;
        const ref={uid:String(entry.uid),digest:fingerprint(entry),bodyDigest:coreBodyDigest(entry.content),length:entry.content.length,end:range?.end ?? null,
            ...(entry.coreSourceSpans?{spans:entry.coreSourceSpans}:{}),
            originKey:owner || (sameChat?context.key:''),chatId,
            ...(range && sameChat && range.start>=0 && range.end<context.messages.length
                ?{source:sourceRange(context.messages,range.start,range.end)}:{})};
        const parent=context.branchCopies?.[context.book];
        if(parent && !refInBranch(ref,entry,parent,context.messages))return [];
        return [{uid:ref.uid,title:entry.comment || '',text:entry.content,index:range?.start,ref,
            room:owner || chatId,time:Date.parse(entry.ARCHIVE_LORE_collectedAt || entry[NS]?.collectedAt || '') || 0}];
    });
    const rooms=new Map();
    for(const row of rows){
        const prior=rooms.get(row.room);
        rooms.set(row.room,{time:Math.min(prior?.time ?? Infinity,row.time || Infinity),uid:Math.min(prior?.uid ?? Infinity,Number(row.uid))});
    }
    return rows.sort((a,b)=>{
        if(a.room===b.room)return (a.index ?? Infinity)-(b.index ?? Infinity) || Number(a.uid)-Number(b.uid);
        const left=rooms.get(a.room),right=rooms.get(b.room);
        return (Number.isFinite(left.time)?left.time:0)-(Number.isFinite(right.time)?right.time:0) || left.uid-right.uid || a.room.localeCompare(b.room);
    });
}

export async function draftOverallCore({entries,context,request,signal,threshold=30000,maxResponseTokens=4000,entryIds,prompt=OVERALL_CORE_PROMPT,simple=false,automatic=simple || !!entryIds,checkpoint,onPartial}){
    const system=resolveOverallCorePrompt(prompt)+'\n\n'+FORMAT;
    const existingEntry=overallCoreEntry(entries,context),existing=existingEntry?.archiveLoreOverallCore;
    const byUid=new Map(entries.map(item=>[String(item.uid),item]));
    let prior=entryIds && existing?.versions?.find(version=>validVersion(version,byUid) && versionInBranch(version,byUid,context));
    if(prior && prior===existing.versions[0])prior={...prior,outline:existingEntry.content};
    const memory=memoryEntries(entries,context);
    if(!memory.length)throw Error('전체 코어에 사용할 이 로어북의 수집 기억이 없어요.');
    const refs=new Map((prior?.refs || []).map(ref=>[ref.uid,ref]));
    let selected=prior?memory.filter(row=>{
        const old=refs.get(row.uid);
        return old?.bodyDigest?old.bodyDigest!==row.ref.bodyDigest:old?.digest!==row.ref.digest;
    }):memory;
    const lastKnown=Math.max(-1,...memory.map((row,index)=>refs.has(row.uid)?index:-1));
    if(prior && selected.some(row=>memory.indexOf(row)<lastKnown)){
        prior=null;
        refs.clear();
        selected=memory;
    }
    if(!selected.length)return null;
    const outputBudget=overallCoreResponseLimit(maxResponseTokens);
    const payloadBudget=Math.min(entryIds ? 12000 : 6500,threshold-outputBudget-estimateTokens(system+'\n\n'+RETRY)-160);
    if(payloadBudget<OVERALL_CORE_MAX_TOKENS+700)throw Error(`전체 코어를 만들려면 토큰 경고 임계값을 높여 주세요. 설정한 최대 응답 ${outputBudget}토큰과 코어 입력을 함께 담을 여유가 필요해요.`);
    let outline=prior?.outline || '';
    const pieces=[];
    for(const {title,text,ref} of selected){
        const addition=text.slice(refs.get(ref.uid)?.length || 0).trim();
        // Leave room for the previous outline even after a long source is split.
        // Keep existing checkpoint proofs valid when packing more pieces.
        const chars=Math.max(100,Math.floor((Math.min(6500,payloadBudget)-OVERALL_CORE_MAX_TOKENS-300)/3));
        for(let start=0;start<addition.length;start+=chars)pieces.push({title,text:addition.slice(start,start+chars)});
        refs.set(ref.uid,ref);
    }
    // A failed later batch may resume only against the identical input
    // prefix, prompt and prior outline. Never publish a partial outline.
    const proof=count=>sha256Bytes(new TextEncoder().encode(JSON.stringify([
        context.book,context.key,system,prior?.outline || '',pieces.slice(0,count),
    ])));
    let done=0;
    if(automatic && Number.isInteger(checkpoint?.count) && checkpoint.count>0 && checkpoint.count<pieces.length &&
        typeof checkpoint.outline==='string' && checkpoint.outline.trim() && estimateTokens(checkpoint.outline)<=OVERALL_CORE_MAX_TOKENS &&
        proof(checkpoint.count)===checkpoint.proof){
        done=checkpoint.count;
        outline=checkpoint.outline;
    }
    for(let cursor=done;cursor<pieces.length;){
        signal?.throwIfAborted();
        const memories=[];
        while(cursor<pieces.length &&
            estimateTokens(JSON.stringify({previousOutline:outline,memories:[...memories,pieces[cursor]]}))<=payloadBudget)
            memories.push(pieces[cursor++]);
        if(!memories.length)throw Error('전체 코어의 입력 예산을 초과했어요.');
        try {
            outline=await requestOutline(request,system,{previousOutline:outline,memories},signal,outputBudget,automatic);
            done=cursor;
        } catch(error){
            if(automatic && done && onPartial && !signal?.aborted && error.name!=='AbortError'){
                try {await onPartial({count:done,outline,proof:proof(done)});}
                catch(saveError){console.warn('[Archive Lore] Core checkpoint',saveError);}
            }
            throw error;
        }
    }
    return {expected:existing || null,expectedContent:existingEntry?.content ?? null,outline,refs:[...refs.values()]};
}

export function applyOverallCore(data,context,draft,newEntry,{simple=false}={}){
    const entries=Object.values(data.entries);
    const existing=overallCoreEntry(entries,context);
    if(JSON.stringify(existing?.archiveLoreOverallCore ?? null)!==JSON.stringify(draft.expected) ||
        (existing?.content ?? null)!==draft.expectedContent)
        throw Error('전체 코어가 다른 작업에서 변경됐어요. 다시 만들어 주세요.');
    const byUid=new Map(entries.map(item=>[String(item.uid),item]));
    if(!validVersion(draft,byUid) || draft.refs.some(ref=>coreSource(byUid.get(ref.uid),draft.refs)?.content.length!==ref.length))
        throw Error('전체 코어의 근거 기억이 바뀌었어요. 다시 만들어 주세요.');
    const entry=existing || newEntry(data);
    if(!entry)throw Error('전체 코어 항목을 만들지 못했어요.');
    if(!existing)entry.comment='전체 코어';
    if(!existing || simple)Object.assign(entry,{key:[],keysecondary:[],constant:true,vectorized:false,disable:false,
        excludeRecursion:true,preventRecursion:true,position:1,order:100,useProbability:false,probability:100});
    // Older Archive Lore readers cannot check the owning chat or source entries.
    // Keep the record in their unavailable set rather than injecting it unscoped.
    Object.assign(entry,{content:draft.outline,[NS]:{...entry[NS],source:{start:-1,end:-1,hashes:[]}},
        archiveLoreOverallCore:{owner:context.key,bookScoped:true,updatedAt:new Date().toISOString(),versions:[{outline:draft.outline,refs:draft.refs},
            ...(draft.expected?.versions || []).filter(version=>validVersion(version,byUid)).slice(0,1)]}});
    return entry;
}
