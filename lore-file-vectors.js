// Archive Lore — AGPL-3.0-only. Uses only SillyTavern's authenticated built-in file API.
import {fileVectorAddresses,fileVectorRecord,readFileVector} from './lore-file-vector-format.js';
import {mapOrdered} from './lore-parallel.js';

const relative=address=>'user/files/'+address.name;
export function fileVectorStore({headers,hash,request=fetch}){
    const pending=new Map();
    async function jsonRequest(url,options={}){
        const timeout=AbortSignal.timeout(30000),signal=options.signal?AbortSignal.any([options.signal,timeout]):timeout;
        const response=await request(url,{...options,signal,headers:headers(),credentials:'same-origin',cache:'no-store'});
        if(!response.ok)throw Object.assign(Error(`실리태번 임베딩 파일 저장소 오류 (${response.status}). 기존 데이터는 유지했어.`),{status:response.status});
        return response.json();
    }
    const post=(url,body,signal)=>jsonRequest(url,{method:'POST',body:JSON.stringify(body),signal});
    async function resolve(keys,signal){
        signal?.throwIfAborted();
        const groups=await Promise.all(keys.map(key=>fileVectorAddresses(key,hash)));
        const urls=[...new Set(groups.flat().map(relative))],found=new Map();
        for(let i=0;i<urls.length;i+=64){
            const batch=urls.slice(i,i+64),result=await post('/api/files/verify',{urls:batch},signal);
            if(!result||batch.some(url=>typeof result[url]!=='boolean'))throw Error('임베딩 파일 목록 응답이 올바르지 않아.');
            for(const url of batch)found.set(url,result[url]);
        }
        return groups.map(group=>group.find(address=>found.get(relative(address)))||null);
    }
    const read=async(address,signal)=>readFileVector(address,await jsonRequest('/'+relative(address),{signal}));
    async function write(key,vector,{signal,ifAbsent=false}={}){
        signal?.throwIfAborted();
        const address=(await fileVectorAddresses(key,hash))[0],record=fileVectorRecord(address,vector);
        // Serialize same-input writes in this tab. Different inputs use separate
        // files, so concurrent browsers cannot overwrite each other's index.
        const previous=pending.get(address.name)||Promise.resolve();
        const work=previous.catch(()=>{}).then(async()=>{
            signal?.throwIfAborted();
            if(ifAbsent){const existing=(await resolve([key],signal))[0];if(existing){await read(existing,signal);return;}}
            const bytes=new TextEncoder().encode(JSON.stringify(record));let binary='';
            for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
            const result=await post('/api/files/upload',{name:address.name,data:btoa(binary)},signal);
            if(result?.path!=='/'+relative(address)&&result?.path!==relative(address))throw Error('임베딩 저장 경로를 확인하지 못했어.');
            // Never mark migration complete on an upload acknowledgement alone.
            const saved=await read(address,signal);
            if(!ifAbsent&&JSON.stringify(saved)!==JSON.stringify(vector))throw Error('임베딩 저장 확인 중 다른 쓰기가 감지됐어. 다시 시도해 줘.');
        });
        pending.set(address.name,work);
        try{await work;}finally{if(pending.get(address.name)===work)pending.delete(address.name);}
    }
    return {
        clear(){},
        async ready(){await post('/api/files/verify',{urls:[]});return true;},
        async getMany(keys,{signal}={}){
            const addresses=await resolve(keys,signal),unique=[...new Map(addresses.filter(Boolean).map(a=>[a.name,a])).values()];
            const vectors=await mapOrdered(unique,2,(address,_i,active)=>read(address,active),signal);
            const byName=new Map(unique.map((address,i)=>[address.name,vectors[i]]));
            return addresses.map(address=>address?byName.get(address.name):null);
        },
        async get(key,options){return (await this.getMany([key],options))[0];},
        async hasMany(keys,{signal}={}){return (await resolve(keys,signal)).map(Boolean);},
        async peekMany(keys,options){return this.hasMany(keys,options);},
        put:write,
        async migrate(local){
            let after;
            do{
                const page=await local.keys(after),found=await this.hasMany(page.keys);
                const missing=page.keys.filter((_key,i)=>!found[i]);
                await mapOrdered(missing,2,async key=>{const vector=await local.get(key);if(vector)await write(key,vector,{ifAbsent:true});});
                after=page.after;
            }while(after!==undefined);
        },
    };
}
