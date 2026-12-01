// Archive Lore © 2026 foreverharibo-boop — AGPL-3.0-only.
import { entryId, formatInjection, isCore } from './lore-core.js';
import { fitRecentInjection, formatRecentEvents } from './lore-recent-injection.js';

function groups(units) {
    const result=new Map();
    for(const unit of units){
        if(!result.has(unit.entryId))result.set(unit.entryId,[]);
        result.get(unit.entryId).push(unit);
    }
    return result;
}

// Each entry needs its own context wrapper: WI may place entries in different
// slots/orders. Reuse the original formatters and count these extra wrappers.
const formats={
    search:units=>[...groups(units).values()].map(formatInjection).join('\n\n'),
    recent:units=>[...groups(units).values()].map(formatRecentEvents).join('\n\n'),
};

function scanEntry(row,content) {
    return {...structuredClone(row.entry),world:row.book,content,
        position:row.entry.position ?? 1,order:row.entry.order ?? 100,
        // Recall already chose this entry. Do not roll a second selection or
        // inherit native sticky/cooldown effects into a later turn.
        disable:false,constant:true,vectorized:false,key:[],keysecondary:[],
        useProbability:false,probability:100,ignoreBudget:true,
        sticky:0,cooldown:0,delay:0,group:'',triggers:[],characterFilter:{},
        delayUntilRecursion:false,excludeRecursion:true,preventRecursion:true,
        automationId:'',_archiveLoreNative:true};
}

export async function prepareNativeInjection(result,recall,config,countTokens) {
    const rows=recall?.records || [],byId=new Map(rows.map(row=>[row.id,row]));
    const originalUnits=result.units || [];
    if(originalUnits.some(unit=>!byId.has(unit.entryId)) || (result.text && !originalUnits.length))
        throw Error('검색 기억의 원본 항목을 확인할 수 없어 주입을 중단했어.');
    const cores=rows.filter(row=>isCore(row.entry));
    if(cores.map(row=>row.entry.content).join('\n\n')!==(result.core || ''))
        throw Error('코어 기억의 원본 항목을 확인할 수 없어 주입을 중단했어.');
    const counts=new Map();
    const count=async text=>{
        if(!text)return 0;
        if(counts.has(text))return counts.get(text);
        const value=await countTokens(text);
        if(!Number.isFinite(value)||value<0)throw Error('로어북 주입 토큰 수를 확인할 수 없어.');
        counts.set(text,value);
        return value;
    };
    let allowance=config.injectionTokens;
    const search=originalUnits.filter(u=>u.lane!=='recent'),recent=originalUnits.filter(u=>u.lane==='recent');
    const searchText=formats.search(search),recentText=formats.recent(recent);
    let fitted={...result,text:[recentText,searchText].filter(Boolean).join('\n\n'),searchText,recentText};
    const recentTokens=await count(recentText);
    if(config.recentEventsEnabled)fitted.recentTokens=recentTokens;
    // Most turns already fit. Only repack if the additional per-entry wrappers
    // actually exceed a limit; do not repeat the entire fitting pass every turn.
    if(config.recentEventsEnabled && recentTokens>Math.floor(allowance*config.recentEventsPercent/100))
        fitted=await fitRecentInjection(search,recent,config,count,formats);
    for(;;){
        const entries=[...groups(fitted.units)].map(([id,units])=>scanEntry(byId.get(id),[
            formatRecentEvents(units.filter(u=>u.lane==='recent')),
            formatInjection(units.filter(u=>u.lane!=='recent')),
        ].filter(Boolean).join('\n\n')));
        if(entries.length && fitted.guidance){
            // Keep one guidance block in the first selected placement group.
            // ST sorts order descending, then unshifts (reversing ties too).
            // Outlets use push instead. Other preset slots retain their placement.
            const anchor=entries[0];
            const sameSlot=entry=>entry.position===anchor.position &&
                (entry.position!==4 || ((entry.depth??4)===(anchor.depth??4) && (entry.role??0)===(anchor.role??0))) &&
                (entry.position!==7 || entry.outletName===anchor.outletName);
            const ordered=entries.filter(sameSlot).sort((a,b)=>b.order-a.order);
            const first=anchor.position===7?ordered[0]:ordered[ordered.length-1];
            first.content=fitted.guidance+'\n\n'+first.content;
        }
        // Different depth/role slots can have different tokenizer boundaries.
        // Preserve the hard cap for both combined and separately placed text.
        const separate=(await Promise.all(entries.map(e=>count(e.content)))).reduce((a,b)=>a+b,0);
        const memoryTokens=await count(fitted.text),guidanceTokens=await count(fitted.guidance);
        const total=Math.max(memoryTokens+guidanceTokens,separate,await count(entries.map(e=>e.content).join('\n\n')));
        if(total<=config.injectionTokens){
            const selected=new Set(fitted.units.map(u=>u.entryId));
            return {entries:[...cores.map(row=>scanEntry(row,row.entry.content)),...entries],
                result:{...result,...fitted,tokens:total,memoryTokens,guidanceTokens,selected,
                    recentSkipped:[...(result.recentSkipped || []),...(fitted.recentSkipped || [])]}};
        }
        // Repack only already selected facts, preserving atomic dependencies.
        allowance=Math.max(0,allowance-Math.max(1,total-config.injectionTokens));
        fitted=await fitRecentInjection(search,recent,{...config,injectionTokens:allowance},count,formats);
    }
}

export function installNativeInjection(lists,entries,{books,excluded=new Set(),defer=false,generation=0}) {
    const pending=new Map(entries.filter(e=>books.includes(e.world)&&!excluded.has(e.world)).map(e=>[entryId(e.world,e.uid),{
        ...e,disable:defer,_archiveLoreGeneration:generation,
    }]));
    const ids=new Set(pending.keys());
    for(const list of Object.values(lists))if(Array.isArray(list))for(let i=0;i<list.length;i++){
        const id=entryId(list[i].world,list[i].uid);
        if(!ids.has(id))continue;
        // A source can appear in multiple native lists; activate it only once.
        list[i]=pending.has(id)?structuredClone(pending.get(id)):{...list[i],disable:true};
        pending.delete(id);
    }
    // Explicit Archive book selections need not also be bound as native books.
    if(pending.size){
        lists.chatLore ||= [];
        lists.chatLore.push(...[...pending.values()].map(e=>structuredClone(e)));
    }
}

// Add the already-budgeted recall to the native activation map after each scan
// pass. It goes through ST's real position assembly and WORLD_INFO_ACTIVATED,
// without consuming the separate budget of ordinary keyword-triggered lore.
export function activateNativeInjection(scan,entries,generation=0) {
    const eligible=new Map(scan.sortedEntries.filter(e=>e._archiveLoreNative&&e._archiveLoreGeneration===generation)
        .map(e=>[entryId(e.world,e.uid),e]));
    for(const entry of entries){
        const source=eligible.get(entryId(entry.world,entry.uid));
        if(source)scan.activated.entries.set(`${entry.world}.${entry.uid}`,{
            ...structuredClone(entry),hash:source.hash,decorators:[],
        });
    }
}
