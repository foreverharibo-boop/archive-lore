// Archive Lore — AGPL-3.0-only. Shared by native ST uploads and the optional plugin.
import {embeddingIdentity} from './lore-vector-identity.js';

export const FILE_VECTOR_PREFIX='Archive-Lore-Embeddings-';
export function validVector(vector){
    return Array.isArray(vector)&&vector.length>0&&vector.length<=16384&&vector.every(Number.isFinite)&&vector.some(n=>n!==0);
}
export function rawVectorAddress(keyHash){
    if(!/^[a-f0-9]{64}$/.test(keyHash))throw Error('Invalid embedding hash');
    return {name:`${FILE_VECTOR_PREFIX}key-${keyHash}.json`,keyHash};
}
export async function fileVectorAddresses(key,hash){
    if(typeof key!=='string'||!key.length||key.length>100000)throw Error('Invalid embedding key');
    const identity=embeddingIdentity(key),addresses=[];
    if(identity){
        const id=await hash(identity);
        if(!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid embedding hash');
        addresses.push({name:`${FILE_VECTOR_PREFIX}input-${id}.json`,identity});
    }
    addresses.push(rawVectorAddress(await hash(key)));
    if(key.startsWith('embedding-v2:')){
        const raw=key.slice(13);
        addresses.push(rawVectorAddress(await hash(await hash(raw))),rawVectorAddress(await hash('exact-v1:'+raw)));
    }
    return addresses;
}
export function fileVectorRecord(address,vector){
    if(!validVector(vector))throw Error('임베딩 데이터 형식이 올바르지 않아.');
    return {version:1,...(address.identity?{identity:address.identity}:{keyHash:address.keyHash}),vector};
}
export function readFileVector(address,record){
    if(record?.version!==1||!validVector(record.vector)
        ||(address.identity?record.identity!==address.identity:record.keyHash!==address.keyHash))
        throw Error('저장된 임베딩을 확인하지 못했어. 기존 데이터는 유지했어.');
    return record.vector;
}
