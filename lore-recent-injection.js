// Archive Lore — AGPL-3.0-only.
import { estimateTokens, formatInjection } from './lore-core.js';
import { fitFocusedInjection } from './lore-focus-injection.js';
import { wrapMemory } from './lore-memory-wrappers.js';

export function formatRecentEvents(units) {
    if(!units.length)return '';
    return wrapMemory('recent',units.slice()
        .sort((a,b)=>Number.isFinite(a.recentOrder)&&Number.isFinite(b.recentOrder)?a.recentOrder-b.recentOrder
            :a.source.end-b.source.end || a.source.start-b.source.start || a.entryId.localeCompare(b.entryId) || a.index-b.index)
        .map(u=>`${u.title} (${u.inherited?'previous chat source ':''}messages ${u.source.start}–${u.source.end})\n${u.text}`).join('\n\n'));
}

const normalized=text=>String(text || '').trim().replace(/\s+/g,' ');
const covers=(a,b)=>a.entryId===b.entryId && !!normalized(b.text) && normalized(a.text).includes(normalized(b.text));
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
    const recentLimit=Math.floor(config.injectionTokens*config.recentEventsPercent/100),skipped=[];
    const kept=[];
    for(const unit of recentUnits) {
        if(kept.some(old=>old.text===unit.text)){skipped.push(excluded(unit,'duplicate'));continue;}
        const proposed=formatRecent([...kept,unit]);
        if(await count(proposed)<=recentLimit)kept.push(unit);
        else skipped.push(excluded(unit,'budget',{requiredTokens:await count(formatRecent([unit]))}));
    }
    const pack=async kept=>{
        let allowance=null,fitted;
        for(;;) {
            const recentText=formatRecent(kept),recentTokens=await count(recentText);
            const formatSearch=units=>(formats.search || formatInjection)(units);
            // A search group may be omitted only when ALL its facts and dependencies
            // are supplied by kept recent bundles. Otherwise preserve the whole group.
            const deduped=searchUnits.filter(unit=>!groupParts(unit).every(part=>kept.some(recent=>covers(recent,part))));
            allowance ??= Math.max(0,config.injectionTokens-recentTokens);
            fitted=await fitFocusedInjection(deduped,{...config,injectionTokens:allowance},count,formatSearch);
            const text=[recentText,fitted.text].filter(Boolean).join('\n\n');
            const memoryTokens=await count(text),guidanceTokens=await count(fitted.guidance);
            const tokens=Math.max(memoryTokens+guidanceTokens,await count([text,fitted.guidance].filter(Boolean).join('\n\n')),await count([fitted.guidance,text].filter(Boolean).join('\n\n')));
            if(tokens<=config.injectionTokens)return {...fitted,text,searchText:fitted.text,recentText,
                units:[...kept,...fitted.units],recentTokens,recentLimit,recentSkipped:skipped,
                memoryTokens,tokens};
            if(allowance===0)throw Error('기억 주입 토큰 상한을 지킬 수 없어 주입을 중단했어.');
            allowance=Math.max(0,allowance-Math.max(1,tokens-config.injectionTokens));
        }
    };
    const baseline=await pack(kept);
    // Partial overlap is never a reason to discard a whole event. Only propose
    // removing recent bundles fully covered by actually fitted search prose.
    const redundant=kept.filter(recent=>baseline.units.some(part=>part.lane!=='recent' && covers(part,recent)));
    if(!redundant.length)return baseline;
    const proposed=await pack(kept.filter(unit=>!redundant.includes(unit)));
    // Rebudgeting can promote an earlier search group and evict the covering
    // group. Accept the proposal only if every reserved recent fact survives.
    if(!kept.every(recent=>proposed.units.some(part=>covers(part,recent))))return baseline;
    return {...proposed,recentSkipped:[...skipped,...redundant.map(unit=>excluded(unit,'duplicate'))]};
}
