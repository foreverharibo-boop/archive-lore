// SPDX-License-Identifier: AGPL-3.0-only
import {fingerprintChatMessage} from './chatSelection.js';
import {stableHashString} from './stableHash.js';

const KEY='archiveLorePendingFollowups';
const records=data=>Array.isArray(data?.[KEY])?data[KEY]:[];
// Auto-hide changes is_system after collection. Only replay IDs included by
// the original compiler, never neighboring hidden messages or a copied book.
const fingerprint=message=>fingerprintChatMessage({...message,is_system:false});
const byUid=data=>new Map(Object.values(data.entries).map(e=>[String(e.uid),e]));
export function matchesAnchor(entry,anchor){
    return entry?.archiveLoreMemory===true && anchor.length>0 && entry.content?.length>=anchor.length &&
        stableHashString(entry.content.slice(0,anchor.length))===anchor.hash;
}
export function matchesSelection(row,chat){
    return Number.isInteger(row.start) && Number.isInteger(row.end) && row.start>=0 && row.end<chat.length &&
        Array.isArray(row.messages) && row.messages.length &&
        row.messages.every(m=>Number.isInteger(m?.id) && m.id>=row.start && m.id<=row.end &&
            chat[m.id] && fingerprint(chat[m.id])===m.hash);
}
export function pendingFor(data,book,chatKey,chat){
    if(!records(data).length)return [];
    const entries=byUid(data);
    return records(data).filter(row=>row?.book===book && row.chatKey===chatKey && row.key &&
        Array.isArray(row.tasks) && Array.isArray(row.anchors) && row.anchors.length &&
        row.anchors.every(a=>a && matchesAnchor(entries.get(a.uid),a)) &&
        matchesSelection(row,chat));
}

// Snapshot only the original selected message IDs and fingerprints. Queued
// collection can finish after another chat has become active.
export function captureFollowupSource(scene,chat){
    return scene.messages.map(({id})=>({id,hash:fingerprint(chat[id])}));
}

export function stageFollowups(data,original,{book,chatKey,chat,batch,scene,ids,sides,core=true,source}){
    const entries=byUid(data);
    const anchors=[...ids].map(uid=>{
        const entry=entries.get(String(uid));
        return {uid:String(uid),length:entry.content.length,hash:stableHashString(entry.content),at:entry.ARCHIVE_LORE_collectedAt};
    });
    const messages=source || captureFollowupSource(scene,chat);
    const tasks=Object.keys(sides).filter(id=>sides[id]);
    if(core)tasks.unshift('core');
    if(data.archiveLoreStateIndex?.enabled!==false)tasks.push('state');
    const {sceneStart:start,sceneEnd:end}=scene.metadata;
    const row={batchStart:batch.start,key:batch.id+'/'+end,batch:batch.id,book,chatKey,start,end,messages,anchors,tasks};
    // Validate before appending: undo followed by UID reuse must not revive work.
    const previous=chat?pendingFor(original,book,chatKey,chat):[];
    const rows=tasks.length?[...previous,row]:previous;
    const kept=records(original).filter(r=>r && (!chat || r.book!==book || r.chatKey!==chatKey));
    if(kept.length || rows.length)data[KEY]=[...kept,...rows];
    else delete data[KEY];
    return rows;
}

export function acknowledge(data,task,keys){
    if(!keys?.length)return;
    const done=new Set(keys);
    const remaining=records(data).flatMap(row=>{
        if(!done.has(row?.key))return [row];
        const tasks=row.tasks.filter(id=>id!==task);
        const next={...row,tasks};
        if(task==='core')delete next.coreDraft;
        return tasks.length?[next]:[];
    });
    if(remaining.length)data[KEY]=remaining;
    else delete data[KEY];
}

export function sideRecovery(rows,sides,currentBatch,compile){
    const result={},scenes=new Map();
    for(const [id,enabled] of Object.entries(sides)){
        if(!enabled)continue;
        const pending=rows.filter(r=>r.tasks.includes(id));
        if(!pending.length)continue;
        const extra=pending.filter(r=>r.batch!==currentBatch).flatMap(r=>r.messages.map(m=>m.id));
        const key=extra.join(',');
        if(extra.length && !scenes.has(key))scenes.set(key,compile([...new Set(extra)].sort((a,b)=>a-b)).messages);
        result[id]={id,book:pending.at(-1).book,start:pending.at(-1).batchStart,end:pending.at(-1).end,
            keys:pending.map(r=>r.key),messages:scenes.get(key) || []};
    }
    return result;
}

export function retryableFollowup(error){
    if(!error || error.name==='AbortError' || error.name==='TimeoutError' || error.category==='profile')return false;
    // Truncation already has a smaller-batch recovery path for state/core.
    if(error.code==='OUTPUT_TRUNCATED')return false;
    const message=String(error.message || '');
    const status=Number(error.status || error.statusCode || error.response?.status || message.match(/\b[45]\d\d\b/)?.[0]);
    if(status)return [500,502,503,504].includes(status);
    return ['EMPTY_RESPONSE','INVALID_SIDE','PROVIDER_TRUNCATION','PROVIDER_TRUNCATION_FLAG','ECONNRESET','EAI_AGAIN'].includes(error.code)
        || error.category==='response-format' || /failed to fetch|network ?error|connection (?:reset|failed)|temporarily unavailable|empty response|no (?:text|content) (?:in|returned)/i.test(message);
}

export async function runSideRequest(automatic,signal,request){
    try{return await request();}
    catch(error){
        signal?.throwIfAborted();
        if(!automatic || !retryableFollowup(error))throw error;
        return request();
    }
}
