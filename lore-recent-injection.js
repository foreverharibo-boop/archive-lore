// Archive Lore — AGPL-3.0-only.
import { estimateTokens, formatInjection, textUnits } from './lore-core.js';
import { fitFocusedInjection } from './lore-focus-injection.js';
import { wrapMemory } from './lore-memory-wrappers.js';
import { formatNarrativeNotes } from './lore-search-policy.js';

export function formatRecentEvents(units, seenNotes = new Set()) {
    if(!units.length)return '';
    return wrapMemory('recent',formatNarrativeNotes(units,seenNotes)+units.slice()
        .sort((a,b)=>Number.isFinite(a.recentOrder)&&Number.isFinite(b.recentOrder)?a.recentOrder-b.recentOrder
            :a.source.end-b.source.end || a.source.start-b.source.start || a.entryId.localeCompare(b.entryId) || a.index-b.index)
        .map(u=>`${u.title} (${u.inherited?'previous chat source ':''}messages ${u.source.start}–${u.source.end})\n${u.text}`).join('\n\n'));
}

const normalized=text=>String(text || '').trim().replace(/\s+/g,' ');
const covers=(a,b)=>a.entryId===b.entryId && !!normalized(b.text) && normalized(a.text).includes(normalized(b.text));
const overlaps=(a,b)=>{
    if(a.entryId!==b.entryId)return false;
    if(covers(a,b)||covers(b,a))return true;
    const sentences=new Set(textUnits(normalized(a.text),Number.MAX_SAFE_INTEGER));
    // Only whole exact sentences, never fuzzy semantic or word overlap. Very
    // short replies repeated within one entry do not identify the same event.
    return textUnits(normalized(b.text),Number.MAX_SAFE_INTEGER).some(text=>text.length>=24&&sentences.has(text));
};
function groupParts(unit){
    const found=new Map(),pending=[unit];
    while(pending.length){const part=pending.pop(),key=JSON.stringify([part.entryId,part.index]);
        if(found.has(key))continue;found.set(key,part);pending.push(...(part.requiredContext || []));}
    return [...found.values()];
}

// Whole recent bundles have a soft reservation inside the existing HARD cap.
// Unspent recent capacity belongs to search. No extra inference or truncation.
export async function fitRecentInjection(searchUnits,recentUnits,config,countTokens=estimateTokens,formats={}) {
    const formatRecent=formats.recent || formatRecentEvents;
    if(!config.recentEventsEnabled)return fitFocusedInjection(searchUnits,config,countTokens,formats.search);
    const count=async text=>{
        if(!text)return 0;
        const n=await countTokens(text);
        if(!Number.isFinite(n)||n<0)throw Error('최근 기억 토큰 수를 확인하지 못했어.');
        return n;
    };
    const excluded=(unit,reason,extra={})=>({entryId:unit.entryId,title:unit.title,event:unit.index,source:unit.source,inherited:unit.inherited,sourceKey:unit.sourceKey,reason,...extra});
    // A recent copy must not replace a selected memory while dropping its current-story notes.
    const annotated=searchUnits.filter(unit=>groupParts(unit).some(part=>part.narrativeNotes?.length));
    recentUnits=recentUnits.filter(recent=>!annotated.some(unit=>groupParts(unit).some(part=>overlaps(recent,part))));
    const recentLimit=Math.floor(config.injectionTokens*config.recentEventsPercent/100),skipped=[];
    let kept=[];
    for(const unit of recentUnits) {
        if(kept.some(old=>old.text===unit.text)){skipped.push(excluded(unit,'duplicate'));continue;}
        const proposed=formatRecent([...kept,unit]);
        if(await count(proposed)<=recentLimit)kept.push(unit);
        else skipped.push(excluded(unit,'budget',{requiredTokens:await count(formatRecent([unit]))}));
    }
    let allowance=null,fitted;
    for(;;) {
        const recentText=formatRecent(kept),recentTokens=await count(recentText);
        const recentNoteIds=kept.flatMap(unit=>(unit.narrativeNotes || []).map(note=>note.id));
        const formatSearch=units=>(formats.search || formatInjection)(units,new Set(recentNoteIds));
        // A search group may be omitted only when ALL its facts and dependencies
        // are supplied by kept recent bundles. Otherwise preserve the whole group.
        const deduped=searchUnits.filter(unit=>!groupParts(unit).every(part=>kept.some(recent=>covers(recent,part))));
        allowance ??= Math.max(0,config.injectionTokens-recentTokens);
        fitted=await fitFocusedInjection(deduped,{...config,injectionTokens:allowance},count,formatSearch);
        const conflicts=kept.filter(recent=>fitted.units.some(part=>overlaps(recent,part)));
        if(conflicts.length){
            // Prefer the AI-selected complete group for partial overlaps. Removing
            // whole recent bundles frees budget without clipping causes/outcomes.
            for(const unit of conflicts)skipped.push(excluded(unit,'duplicate'));
            kept=kept.filter(unit=>!conflicts.includes(unit));allowance=null;continue;
        }
        const text=[recentText,fitted.text].filter(Boolean).join('\n\n');
        const memoryTokens=await count(text),guidanceTokens=await count(fitted.guidance);
        const tokens=Math.max(memoryTokens+guidanceTokens,await count([text,fitted.guidance].filter(Boolean).join('\n\n')),await count([fitted.guidance,text].filter(Boolean).join('\n\n')));
        if(tokens<=config.injectionTokens)return {...fitted,text,searchText:fitted.text,recentText,
            units:[...kept,...fitted.units],recentTokens,recentLimit,recentSkipped:skipped,
            memoryTokens,tokens};
        if(allowance===0)throw Error('기억 주입 토큰 상한을 지킬 수 없어 주입을 중단했어.');
        allowance=Math.max(0,allowance-Math.max(1,tokens-config.injectionTokens));
    }
}
