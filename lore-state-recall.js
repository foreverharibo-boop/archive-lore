// SPDX-License-Identifier: AGPL-3.0-only
import { formatStates, linkStates } from './lore-state-index.js';

const key = unit => JSON.stringify([unit.entryId,unit.index,unit.lane,unit.text]);
export function stateProjection(view, units, cores) {
    const states=new Map(),links={};
    const scan=unit=>{
        const linked=linkStates(view.states,[unit],view.books);
        if (linked.length) links[key(unit)]=linked.map(state=>state.id);
        for (const {id,subject,facet,status,description,recall} of linked) states.set(id,{id,subject,facet,status,description,recall});
    };
    units.forEach(scan);
    cores.forEach(scan);
    return {states:[...states.values()],links};
}
export function projectedText(projection,units) {
    if (!projection) return '';
    const ids=new Set(units.flatMap(unit=>projection.links[key(unit)] || []));
    return formatStates(projection.states.filter(state=>ids.has(state.id)));
}

export function withoutStateLinks(projection,units) {
    const omitted=new Set(units.map(key));
    const links=Object.fromEntries(Object.entries(projection.links).filter(([id])=>!omitted.has(id)));
    const retained=new Set(Object.values(links).flat());
    return {...projection,links,states:projection.states.filter(state=>retained.has(state.id))};
}

export async function fitWithStates({units,cores,view,budget,fit,count}) {
    const started=Date.now();
    let allowance=budget;
    const activeCores=cores;
    let stateCores=cores;
    const dropped=[],stateOmitted=[];
    for (;;) {
        const result=await fit(units,allowance);
        const projection=stateProjection(view,result.units,stateCores);
        const stateText=projectedText(projection,[...result.units,...activeCores]);
        if (!stateText) return {...result,activeCores,stateProjection:projection,stateOmitted,stateFitMs:Date.now()-started,stateDropped:dropped};
        const stateTokens=await count(stateText);
        const text=[result.text,stateText].filter(Boolean).join('\n\n');
        // All constant entry bodies are outside the recall budget. Their
        // state annotations are optional when they exceed the recall budget.
        const combined=[text,result.guidance].filter(Boolean).join('\n\n');
        const tokens=Math.max(result.tokens+stateTokens,await count(combined));
        if (tokens<=budget) return {...result,text,tokens,stateTokens,stateText,stateProjection:projection,activeCores,stateOmitted,
            stateFitMs:Date.now()-started,stateDropped:dropped};
        const coreIndex=stateCores.findLastIndex(unit=>Boolean(projectedText(projection,[unit])));
        if(coreIndex>=0){
            const unit=stateCores[coreIndex];
            stateOmitted.push({entryId:unit.entryId,states:projection.links[key(unit)],reason:'constant-state-budget'});
            stateCores=stateCores.filter((_,i)=>i!==coreIndex);
            continue;
        }
        for(const unit of result.units.filter(unit=>projectedText(projection,[unit]))) {
            if(!dropped.some(item=>item.entryId===unit.entryId&&item.index===unit.index))
                dropped.push({entryId:unit.entryId,index:unit.index,states:projection.links[key(unit)]});
        }
        if (allowance===0) throw Error('상태 인덱스 주입 토큰 상한을 지킬 수 없어요.');
        allowance=Math.max(0,allowance-Math.max(1,tokens-budget));
    }
}
