// Archive Lore — AGPL-3.0-only. Read only chats named by the linked book's provenance.
import {STATE_KEY} from './lore-state-index.js';

export function createLegacyStateReader({headers,request=fetch,pendingStore}){
    return async(name,data,context)=>{
        const refs=new Map();
        let current;
        try{current=JSON.parse(context.key);}catch{}
        for(const entry of Object.values(data.entries || {})){
            let key=entry.archiveLoreRecentEvents?.key,parts;
            try{parts=JSON.parse(key);}catch{}
            if(!Array.isArray(parts) && entry.ARCHIVE_LORE_chatId && current?.length===2){parts=[current[0],entry.ARCHIVE_LORE_chatId];key=JSON.stringify(parts);}
            if(!Array.isArray(parts)||parts.length!==2||parts.some(v=>typeof v!=='string'||!v||/[\\/]/.test(v)))continue;
            const at=Date.parse(entry.ARCHIVE_LORE_collectedAt || entry.archiveLore?.collectedAt || '') || 0;
            const old=refs.get(key);refs.set(key,{key,parts,at:Math.max(old?.at || 0,at)});
        }
        const results=[];
        for(const ref of [...refs.values()].sort((a,b)=>a.at-b.at)){
            let metadata;
            if(ref.key===context.key)metadata=context.metadata;
            else{
                const response=await request('/api/chats/get',{method:'POST',headers:headers(),credentials:'same-origin',
                    signal:AbortSignal.timeout(30000),body:JSON.stringify({ch_name:'',file_name:ref.parts[1],avatar_url:ref.parts[0]})});
                if(response.status===404)continue;
                if(!response.ok)throw Error('이전 채팅의 상태 인덱스를 확인하지 못했어요. 기존 자료는 보존했어요.');
                const rows=await response.json();metadata=Array.isArray(rows)?rows[0]?.chat_metadata:undefined;
            }
            const pending=await pendingStore?.read(ref.key);
            if(metadata?.[STATE_KEY])results.push({key:ref.key,doc:metadata[STATE_KEY]});
            if(pending?.doc)results.push({key:ref.key,doc:pending.doc});
        }
        if(context.metadata?.[STATE_KEY] && !refs.has(context.key))results.push({key:context.key,doc:context.metadata[STATE_KEY],
            mappings:context.metadata.ArchiveLore?.branchLorebookCopies?.mappings || []});
        return results.map(item=>({...item,mappings:(context.metadata.ArchiveLore?.branchLorebookCopies?.mappings || item.mappings || []).filter(m=>m.copyName===name)}));
    };
}
