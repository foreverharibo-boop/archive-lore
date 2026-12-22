// SPDX-License-Identifier: AGPL-3.0-only
export function createStateSaveStore({headers,hash,request=fetch}) {
    const address=async key=>`user/files/Archive-Lore-State-${await hash(key)}.json`;
    const digest=value=>hash(value ?? '');
    async function send(url,body){
        return await request(url,{headers:headers(),credentials:'same-origin',cache:'no-store',
            signal:AbortSignal.timeout(30000),...(body?{method:'POST',body:JSON.stringify(body)}:{})});
    }
    async function read(key){
        const path=await address(key),response=await send('/'+path);
        if(response.status===404)return null;
        if(!response.ok)throw Error('채팅에 저장한 상태를 불러오지 못했어요.');
        const record=await response.json();
        if(record?.version!==1 || record.key!==key || !Array.isArray(record.bases) ||
            record.doc?.version!==1 || !Array.isArray(record.doc.changes) || !Array.isArray(record.doc.processed))
            throw Error('이 채팅에 저장한 상태 파일을 확인하지 못했어요.');
        return record;
    }
    return {
        read,digest,
        async write(key,bases,doc){
            const saved=await read(key);
            if(saved){
                if(JSON.stringify(saved.doc)===JSON.stringify(doc))return;
                throw Error('이 채팅에 이미 저장한 상태가 있어요. 현재 상태를 먼저 확인해 주세요.');
            }
            const path=await address(key);
            const record={version:1,key,bases:await Promise.all([...new Set(bases)].map(digest)),doc};
            const bytes=new TextEncoder().encode(JSON.stringify(record));
            let binary='';
            for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
            const response=await send('/api/files/upload',{name:path.split('/').pop(),data:btoa(binary)});
            if(!response.ok)throw Error('원래 채팅의 상태를 저장하지 못했어요.');
            if(JSON.stringify(await read(key))!==JSON.stringify(record))
                throw Error('저장한 상태를 확인하지 못했어요. 다시 시도해 주세요.');
        },
        async remove(key,expected){
            if(JSON.stringify(await read(key))!==JSON.stringify(expected))return;
            const response=await send('/api/files/delete',{path:await address(key)});
            if(!response.ok && response.status!==404)throw Error('저장한 상태의 임시 파일을 정리하지 못했어요.');
        },
    };
}
