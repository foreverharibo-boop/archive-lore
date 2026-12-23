// SPDX-License-Identifier: AGPL-3.0-only
import { formatStates, linkStates } from './lore-state-index.js';

const key = unit => JSON.stringify([unit.entryId,unit.index,unit.lane,unit.text]);
export function stateProjection(view, units, cores) {
    const states=new Map(),links={};
    const scan=unit=>{
        const linked=linkStates(view.states,[unit],view.books);
        if (linked.length) links[key(unit)]=linked.map(state=>state.id);
        for (const {id,subject,facet,status,description} of linked) states.set(id,{id,subject,facet,status,description});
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

export async function fitWithStates({units,cores,view,budget,fit,count}) {
    const started=Date.now();
    let allowance=budget;
    let activeCores=cores;
    const dropped=[];
    for (;;) {
        const result=await fit(units,allowance);
        const projection=stateProjection(view,result.units,activeCores);
        const stateText=projectedText(projection,[...result.units,...activeCores]);
        if (!stateText) return {...result,activeCores,stateFitMs:Date.now()-started,stateDropped:dropped};
        const stateTokens=await count(stateText);
        const text=[result.text,stateText].filter(Boolean).join('\n\n');
        // Overall Core has its own length limit. Its linked states still use
        // the Archive recall budget, regardless of the core's separate budget.
        const linkedCore=activeCores.filter(unit=>!unit.overallCore && projectedText(projection,[unit])).map(unit=>unit.text).join('\n\n');
        const coreTokens=linkedCore?await count(linkedCore):0;
        const combined=[linkedCore,text,result.guidance].filter(Boolean).join('\n\n');
        const tokens=Math.max(result.tokens+stateTokens+coreTokens,await count(combined));
        if (tokens<=budget) return {...result,text,tokens,stateTokens,stateText,stateProjection:projection,activeCores,
            stateFitMs:Date.now()-started,stateDropped:dropped};
        for(const unit of result.units.filter(unit=>projectedText(projection,[unit]))) {
            if(!dropped.some(item=>item.entryId===unit.entryId&&item.index===unit.index))
                dropped.push({entryId:unit.entryId,index:unit.index,states:projection.links[key(unit)]});
        }
        if (allowance===0) {
            // Core entries have their own host budget. Remove only cores whose
            // required state cannot fit in the existing Archive Lore budget.
            const index=activeCores.findLastIndex(unit=>Boolean(projectedText(projection,[unit])));
            if(index<0)return {...result,activeCores};
            dropped.push({entryId:activeCores[index].entryId,states:projection.links[key(activeCores[index])]});
            activeCores=activeCores.filter((_,i)=>i!==index);
            continue;
        }
        allowance=Math.max(0,allowance-Math.max(1,tokens-budget));
    }
}
