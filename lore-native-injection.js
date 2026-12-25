// Archive Lore © 2026 foreverharibo-boop — AGPL-3.0-only.
import { entryId, formatInjection, isCore } from './lore-core.js';
import { fitRecentInjection, formatRecentEvents } from './lore-recent-injection.js';
import { MEMORY_WRAPPERS } from './lore-memory-wrappers.js';
import { projectedText, withoutStateLinks } from './lore-state-recall.js';
import { countCoreTokens } from './lore-injection-usage.js';

function groups(units) {
    const result=new Map();
    for(const unit of units){
        if(!result.has(unit.entryId))result.set(unit.entryId,[]);
        result.get(unit.entryId).push(unit);
    }
    return result;
}

// Reserve independent wrappers while fitting: unrelated WI can split a run.
// Once activation order is known, adjacent sections can share their wrappers.
function formatSearchGroups(units, seen=new Set()) {
    return [...groups(units).values()].map(group=>formatInjection(group,seen)).join('\n\n');
}
const formats={
    search:formatSearchGroups,
    recent:units=>{const seen=new Set();return [...groups(units).values()].map(group=>formatRecentEvents(group,seen)).join('\n\n');},
};

function scanEntry(row,content) {
    return {...structuredClone(row.entry),world:row.book,content,
        position:row.entry.position ?? 1,order:row.entry.order ?? 100,
        // Recall already chose this entry. Do not roll a second selection or
        // inherit native sticky/cooldown effects into a later turn.
        disable:false,constant:row.entry.constant===true,vectorized:row.entry.vectorized===true,key:[],keysecondary:[],
        useProbability:false,probability:100,ignoreBudget:true,
        sticky:0,cooldown:0,delay:0,group:'',triggers:[],characterFilter:{},
        delayUntilRecursion:false,excludeRecursion:true,preventRecursion:true,
        automationId:'',_archiveLoreNative:true};
}

function placement(entry){
    const position=entry.position ?? 1;
    return {position,...(position===4?{depth:entry.depth ?? 4,role:entry.role ?? 0}:{}),
        ...(position===7?{outletName:entry.outletName}: {})};
}
function placementGroups(entries){
    const slots=new Map();
    for(const entry of entries){
        const key=JSON.stringify(placement(entry));
        if(!slots.has(key))slots.set(key,[]);
        slots.get(key).push(entry);
    }
    return [...slots.values()];
}

// Attach states to an actual recalled entry's transient content. Never publish
// synthetic book/UID pairs to native activation listeners or editor commands.
// Each placement gets only its linked states, deduplicated within that slot.
function stateAttachments(entries,units,projection){
    if(!projection)return [];
    const byId=groups(units);
    return placementGroups(entries).flatMap(slot=>{
        const text=projectedText(projection,slot.flatMap(entry=>byId.get(entryId(entry.world,entry.uid)) || []));
        if(!text)return [];
        const where=placement(slot[0]);
        // Native depth assembly stores raw depth/role on its first entry.
        // Materialize defaults on transient copies so matching sources and
        // states cannot split into undefined and explicit-default buckets.
        if(where.position===4)for(const entry of slot){entry.depth=where.depth;entry.role=where.role;}
        // Native assembly reverses descending order except for outlet lists.
        const ordered=[...slot].sort((a,b)=>b.order-a.order);
        const anchor=where.position===7?ordered.at(-1):ordered[0];
        return [{anchor,...where,content:text}];
    });
}

export async function prepareNativeInjection(result,recall,config,countTokens) {
    const rows=recall?.records || [],byId=new Map(rows.map(row=>[row.id,row]));
    const originalUnits=result.units || [];
    if(originalUnits.some(unit=>!byId.has(unit.entryId)))
        throw Error('검색 기억의 원본 항목을 확인할 수 없어 주입을 중단했어.');
    const cores=rows.filter(row=>isCore(row.entry));
    let projection=result.stateProjection;
    const stateOmitted=[...(result.stateOmitted || [])];
    if(cores.map(row=>row.entry.content).join('\n\n')!==(result.core || ''))
        throw Error('코어 기억의 원본 항목을 확인할 수 없어 주입을 중단했어.');
    // A turn with no recalled excerpts can still carry verified states linked
    // to its core. Reject any other unaccounted-for injection text.
    if(!originalUnits.length && result.text && result.text!==projectedText(result.stateProjection,
        cores.map(row=>({entryId:row.id,text:row.entry.content,title:row.entry.comment}))))
        throw Error('검색 기억의 원본 항목을 확인할 수 없어 주입을 중단했어.');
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
    const recentText=formats.recent(recent);
    const searchText=formats.search(search);
    let fitted={...result,text:[recentText,searchText].filter(Boolean).join('\n\n'),searchText,recentText};
    const recentTokens=await count(recentText);
    if(config.recentEventsEnabled)fitted.recentTokens=recentTokens;
    // Most turns already fit. Only repack if the additional per-entry wrappers
    // actually exceed a limit; do not repeat the entire fitting pass every turn.
    if(config.recentEventsEnabled && recentTokens>Math.floor(allowance*config.recentEventsPercent/100))
        fitted=await fitRecentInjection(search,recent,config,count,formats);
    for(;;){
        const entries=[...groups(fitted.units)].map(([id,units])=>{
            const sections=[
                {kind:'recent',text:formatRecentEvents(units.filter(u=>u.lane==='recent'))},
                {kind:'search',text:formatInjection(units.filter(u=>u.lane!=='recent'))},
            ].filter(section=>section.text);
            return {...scanEntry(byId.get(id),sections.map(s=>s.text).join('\n\n')),
                _archiveLoreSections:sections.map(({kind,text})=>{
                    const {open,close}=MEMORY_WRAPPERS[kind];
                    return {kind,body:text.slice(open.length,-close.length)};
                })};
        });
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
            first._archiveLoreGuidance=fitted.guidance;
        }
        // Different depth/role slots can have different tokenizer boundaries.
        // Preserve the hard cap for both combined and separately placed text.
        const separate=(await Promise.all(entries.map(e=>count(e.content)))).reduce((a,b)=>a+b,0);
        const memoryTokens=await count(fitted.text),guidanceTokens=await count(fitted.guidance);
        const coreUnits=cores.map(row=>({entryId:row.id,text:row.entry.content,title:row.entry.comment}));
        const nativeEntries=[...cores.map(row=>scanEntry(row,row.entry.content)),...entries];
        const states=stateAttachments(nativeEntries,[...fitted.units,...coreUnits],projection);
        const stateText=states.map(entry=>entry.content).join('\n\n');
        const stateTokens=Math.max(await count(stateText),(await Promise.all(states.map(e=>count(e.content)))).reduce((a,b)=>a+b,0));
        const suffixes=new Map(states.map(state=>[state.anchor,state.content]));
        const attachedText=entry=>[entry.content,suffixes.get(entry)].filter(Boolean).join('\n\n');
        // Count actual joined memory bodies too; constant bodies remain outside
        // the recall budget, but their state suffixes are still charged to it.
        const attachedTokens=(await Promise.all(nativeEntries.map(entry=>count(entry.constant
            ? suffixes.get(entry) : attachedText(entry))))).reduce((a,b)=>a+b,0);
        const placedTokens=(await Promise.all(placementGroups([...entries,...states]).map(slot=>
            count(slot.map(e=>e.content).join('\n\n'))))).reduce((a,b)=>a+b,0);
        const total=Math.max(memoryTokens+guidanceTokens+stateTokens,separate+stateTokens,placedTokens,attachedTokens,
            await count([...entries.map(e=>e.content),stateText].filter(Boolean).join('\n\n')));
        if(total<=config.injectionTokens){
            const coreTokens=await countCoreTokens(coreUnits.map(unit=>unit.text),count);
            const overallCoreTokens=await count(cores.filter(row=>row.entry.archiveLoreOverallCore).map(row=>row.entry.content).join('\n\n'));
            const selected=new Set(fitted.units.map(u=>u.entryId));
            for(const {anchor,content} of states){
                anchor.content=attachedText(anchor);
                anchor._archiveLoreState=true;
                anchor._archiveLoreStateText=content;
            }
            return {entries:nativeEntries,
                result:{...result,...fitted,tokens:total,memoryTokens,guidanceTokens,selected,stateText,stateTokens,overallCoreTokens,stateProjection:projection,stateOmitted,
                    statePlacements:states.map(entry=>({...placement(entry),text:entry.content})),
                    nativeExcludedIds:[...new Set(originalUnits.map(unit=>unit.entryId).filter(id=>!selected.has(id)))],
                    coreTokens,injectionTotalTokens:total+coreTokens,
                    core:cores.map(row=>row.entry.content).join('\n\n'),
                    text:[fitted.text,stateText].filter(Boolean).join('\n\n'),
                    recentSkipped:[...(result.recentSkipped || []),...(fitted.recentSkipped || [])]}};
        }
        // Constant bodies always survive. Drop only their optional state links;
        // required links from recalled facts remain intact, including shared IDs.
        const coreState=coreUnits.findLast(unit=>Boolean(projectedText(projection,[unit])));
        if(coreState){
            const remaining=withoutStateLinks(projection,[coreState]);
            stateOmitted.push({entryId:coreState.entryId,reason:'constant-state-placement-budget'});
            projection=remaining;
            continue;
        }
        // Repack only already selected facts, preserving atomic dependencies.
        allowance=Math.max(0,allowance-Math.max(1,total-config.injectionTokens));
        fitted=await fitRecentInjection(search,recent,{...config,injectionTokens:allowance},count,formats);
    }
}

export function installNativeInjection(lists,entries,{books,excluded=new Set(),defer=false,generation=0}) {
    const pending=new Map(entries.filter(e=>books.includes(e.world)&&!excluded.has(e.world)).map(e=>[entryId(e.world,e.uid),{
        ...e,disable:defer,
        // Legacy hosts need a temporary constant to enter the native scan.
        // Modern hosts activate explicitly and retain the original UI strategy.
        constant:defer?e.constant:true,vectorized:defer?e.vectorized:false,
        _archiveLoreGeneration:generation,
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
    const recalled=new Set();
    for(const entry of entries){
        const source=eligible.get(entryId(entry.world,entry.uid));
        if(source){
            const activated={...structuredClone(entry),hash:source.hash,decorators:[]};
            scan.activated.entries.set(`${entry.world}.${entry.uid}`,activated);
            recalled.add(activated);
        }
    }
    compactWrappers(scan.activated.entries,recalled);
}

// Keep every real book/UID and every selected excerpt in its native entry.
// Only wrapper edges are shared, in ST's final order, across adjacent recall.
function compactWrappers(activated,recalled) {
    const slots=new Map();
    for(const entry of [...activated.values()].sort((a,b)=>b.order-a.order)){
        const key=JSON.stringify(entry.position===4?['depth',entry.depth??4,entry.role??0]:
            entry.position===7?['outlet',entry.outletName]:
            [entry.position===5||entry.position===6?'examples':entry.position]);
        if(!slots.has(key))slots.set(key,[]);
        slots.get(key).push(entry);
    }
    for(const slot of slots.values()){
        if(slot[0].position!==7)slot.reverse();
        const rendered=[];
        let previous=null;
        for(const entry of slot){
            // Examples are parsed individually by ST; missing depth can also
            // produce separate host messages. Keep those wrappers independent.
            // Ordinary WI and core records are boundaries, even if empty.
            if(!recalled.has(entry)||!entry._archiveLoreSections || entry.position===5 || entry.position===6 ||
                (entry.position===4 && entry.depth==null)){previous=null;continue;}
            if(entry._archiveLoreGuidance)previous=null;
            const sections=entry._archiveLoreSections.map(({kind,body})=>{
                const section={kind,body,...MEMORY_WRAPPERS[kind],position:entry.position};
                if(previous?.kind===kind && previous.position===entry.position){
                    previous.close='\n';
                    section.open='';
                }
                previous=section;
                return section;
            });
            rendered.push({entry,sections});
            // A state block is outside memory wrappers and ends their group.
            if(entry._archiveLoreStateText)previous=null;
        }
        for(const {entry,sections} of rendered){
            const body=sections.map(s=>s.open+s.body+s.close).join('\n\n');
            entry.content=[entry._archiveLoreGuidance,body,entry._archiveLoreStateText].filter(Boolean).join('\n\n');
        }
    }
}
