// Archive Lore — AGPL-3.0-only. Migration copies legacy data; it never deletes it.
import {extension_settings,getContext,saveMetadataDebounced} from '../../../extensions.js';
import {getRequestHeaders,saveSettings,settingsReady,eventSource,event_types} from '../../../../script.js';
import {world_names,worldInfoCache,loadWorldInfo} from '../../../world-info.js';
import {sha256} from '../../../../lib.js';
import {archiveToast} from './lore-scoped-toast.js';
import {namespaceSettings,namespaceChat,migrateNamespaceFiles,archiveBook,convertLegacyData} from './lore-namespace.js';

const owned=new Set();
async function readFile(name){
    const response=await fetch('/user/files/'+encodeURIComponent(name),{headers:getRequestHeaders(),cache:'no-store',credentials:'same-origin'});
    if(response.status===404)return null;
    if(!response.ok)throw Error(`이전 자료를 확인하지 못했어요 (${response.status}). 원본은 보존했어요.`);
    const data=await response.json();
    if(!data || typeof data!=='object' || Array.isArray(data))throw Error('이전 파일의 형식을 확인하지 못했어요. 원본은 보존했어요.');
    return data;
}
async function writeFile(name,data){
    const bytes=new TextEncoder().encode(JSON.stringify(data));let binary='';
    for(const byte of bytes)binary+=String.fromCharCode(byte);
    const response=await fetch('/api/files/upload',{method:'POST',headers:getRequestHeaders(),body:JSON.stringify({name,data:btoa(binary)})});
    if(!response.ok)throw Error('이전 자료의 사본을 저장하지 못했어요. 원본은 보존했어요.');
}
async function persistSettings(){
    let listener;
    const signal=AbortSignal.timeout(60000);
    const saved=new Promise((resolve,reject)=>{
        listener=resolve;eventSource.on(event_types.SETTINGS_UPDATED,listener);
        signal.addEventListener('abort',()=>reject(Error('설정 이전 저장을 확인하지 못했어요. 원본은 보존했어요.')),{once:true});
        Promise.resolve(saveSettings()).catch(reject);
    });
    try{
        await saved;
        const response=await fetch('/api/settings/get',{method:'POST',headers:getRequestHeaders(),body:'{}',signal});
        if(!response.ok)throw Error('설정 이전 결과를 확인하지 못했어요. 원본은 보존했어요.');
        const result=await response.json(),actual=JSON.parse(result.settings).extension_settings?.ArchiveLore;
        if(JSON.stringify(actual)!==JSON.stringify(extension_settings.ArchiveLore))throw Error('설정 이전 결과가 일치하지 않아요. 원본은 보존했어요.');
    }finally{eventSource.removeListener(event_types.SETTINGS_UPDATED,listener);}
}
export function adoptArchiveChat({claimed=false}={}){
    const c=getContext();
    const legacyUpgrade=extension_settings.ArchiveLore?.namespaceMigrationSource==='legacy-archive';
    if(namespaceChat(c.chatMetadata,{claimed:claimed&&legacyUpgrade,ownedBook:owned.has(c.chatMetadata?.world_info)}))saveMetadataDebounced();
}
async function migrateBooks(){
    for(const name of [...world_names]){
        const old=await loadWorldInfo(name);
        if(!old || !archiveBook(old,name))continue;
        owned.add(name);
        const next=convertLegacyData(old);
        if(JSON.stringify(next)===JSON.stringify(old))continue;
        // Keep one immutable pre-migration backup per book, outside the book.
        const backup=`archive-lore-namespace-backup-${sha256(name)}.json`;
        if(await readFile(backup)===null){await writeFile(backup,old);if(JSON.stringify(await readFile(backup))!==JSON.stringify(old))throw Error('로어북 이전 백업을 확인하지 못했어요.');}
        const response=await fetch('/api/worldinfo/get',{method:'POST',headers:getRequestHeaders(),body:JSON.stringify({name}),cache:'no-store'});
        if(!response.ok || JSON.stringify(await response.json())!==JSON.stringify(old))throw Error('로어북이 다른 곳에서 변경되어 식별자 이전을 멈췄어요. 다시 열면 재시도해요.');
        const saved=await fetch('/api/worldinfo/edit',{method:'POST',headers:getRequestHeaders(),body:JSON.stringify({name,data:next})});
        if(!saved.ok)throw Error('로어북 식별자 이전 저장에 실패했어요. 원본 백업을 보존했어요.');
        const verify=await fetch('/api/worldinfo/get',{method:'POST',headers:getRequestHeaders(),body:JSON.stringify({name}),cache:'no-store'});
        if(!verify.ok || JSON.stringify(await verify.json())!==JSON.stringify(next))throw Error('로어북 이전 저장을 확인하지 못했어요. 기존 자료의 백업은 보존했어요.');
        worldInfoCache.set(name,structuredClone(next));
        await eventSource.emit(event_types.WORLDINFO_UPDATED,name,next);
    }
    adoptArchiveChat();
}
export async function initializeArchiveNamespace(){
    const copied=namespaceSettings(extension_settings);
    const settings=extension_settings.ArchiveLore;
    // Save provenance before asynchronous work. Co-installation on a later
    // launch must never import Memory Books' own prompt files.
    if(copied)settings.namespaceMigrationSource='legacy-archive';
    if(settings && settings.namespaceVersion!==1){
        await migrateNamespaceFiles({read:readFile,write:writeFile,legacy:settings.namespaceMigrationSource==='legacy-archive'});
        const finish=async()=>{
            const before=settings.namespaceVersion;settings.namespaceVersion=1;
            try{await persistSettings();}catch(error){if(before===undefined)delete settings.namespaceVersion;else settings.namespaceVersion=before;throw error;}
        };
        // Extension scripts load before the host permits settings saves. Never
        // block extension activation waiting for an event it must itself unblock.
        if(settingsReady)await finish();
        else{
            const ready=async()=>{
                eventSource.removeListener(event_types.SETTINGS_LOADED,ready);
                try{await finish();}catch(error){archiveToast.error(error.message,'아카이브 로어');}
            };
            eventSource.on(event_types.SETTINGS_LOADED,ready);
        }
    }
    adoptArchiveChat();
    eventSource.makeFirst(event_types.CHAT_CHANGED,()=>adoptArchiveChat());
    // The host may populate its book list after extension initialization.
    let migrating=null;
    const run=()=>migrating ||= migrateBooks().catch(error=>archiveToast.error(error.message,'아카이브 로어')).finally(()=>{migrating=null;});
    eventSource.on(event_types.APP_READY,run);
    await run();
}
