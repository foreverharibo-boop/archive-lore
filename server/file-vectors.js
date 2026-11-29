// Archive Lore — AGPL-3.0-only. Same format as native /api/files uploads.
import fs from 'node:fs';
import {atomic,inside,json,hash} from './storage.js';
import {fileVectorAddresses,fileVectorRecord,readFileVector,rawVectorAddress,FILE_VECTOR_PREFIX} from '../lore-file-vector-format.js';
import {embeddingIdentity} from '../lore-vector-identity.js';

export function diskFileVectorStore(owner,legacyRoot){
    const files=inside(owner,'user','files');fs.mkdirSync(files,{recursive:true,mode:0o700});
    const marker=inside(legacyRoot,'migration-user-files-v1.json');
    if(!fs.existsSync(marker)){
        const vectors=inside(legacyRoot,'vectors');
        if(fs.existsSync(vectors))for(const entry of fs.readdirSync(vectors,{withFileTypes:true})){
            if(!entry.isFile()||! /^[a-f0-9]{64}\.json$/.test(entry.name))continue;
            const address=rawVectorAddress(entry.name.slice(0,-5)),dest=inside(files,address.name);
            if(fs.existsSync(dest)){readFileVector(address,json(dest));continue;}
            const record=fileVectorRecord(address,json(inside(vectors,entry.name)));
            atomic(dest,record);readFileVector(address,json(dest));
        }
        // Existing aliases preserve exact-input reuse after a lorebook rename.
        const aliases=inside(legacyRoot,'vector-aliases');
        if(fs.existsSync(aliases))for(const entry of fs.readdirSync(aliases,{withFileTypes:true})){
            if(!entry.isFile()||! /^[a-f0-9]{64}\.json$/.test(entry.name))continue;
            const key=json(inside(aliases,entry.name))?.key,identity=embeddingIdentity(key);
            if(!identity)continue;
            const source=inside(vectors,hash(key)+'.json');if(!fs.existsSync(source))continue;
            const address={name:`${FILE_VECTOR_PREFIX}input-${hash(identity)}.json`,identity},dest=inside(files,address.name);
            if(!fs.existsSync(dest))atomic(dest,fileVectorRecord(address,json(source)));
            readFileVector(address,json(dest));
        }
        atomic(marker,{version:1});
    }
    async function resolve(key,present){
        for(const address of await fileVectorAddresses(key,hash))if(present?present.has(address.name):fs.existsSync(inside(files,address.name)))return address;
        return null;
    }
    return {
        async get(key){const address=await resolve(key);return address?readFileVector(address,json(inside(files,address.name))):null;},
        async getMany(keys,{signal}={}){const values=[];for(const key of keys){signal?.throwIfAborted();values.push(await this.get(key));}return values;},
        async hasMany(keys){const present=new Set(fs.readdirSync(files));return Promise.all(keys.map(async key=>!!await resolve(key,present)));},
        async put(key,vector){const address=(await fileVectorAddresses(key,hash))[0];atomic(inside(files,address.name),fileVectorRecord(address,vector));},
    };
}
