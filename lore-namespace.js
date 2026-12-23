// Archive Lore — AGPL-3.0-only. Legacy names are read only at migration boundaries.
export const COLLECTION_NAMESPACE='ArchiveLore';
const fields={STMemoryBooks:COLLECTION_NAMESPACE,stmemorybooks:'archiveLoreMemory',
    stmbSummary:'archiveLoreSummary',stmbSummaryTier:'archiveLoreSummaryTier',stmbArc:'archiveLoreArc',
    stmbCompression:'archiveLoreCompression',stmbCompaction:'archiveLoreCompaction',stmbSourceEntryUids:'archiveLoreSourceEntryUids'};
export const LEGACY_PROMPT_FILES=['summary-prompts','side-prompts','arc-prompts','context-settings'];
const inverseFields=Object.fromEntries(Object.entries(fields).map(([old,current])=>[current,old]));
const keyName=key=>Object.hasOwn(fields,key)?fields[key]:(key.startsWith('STMB_')?'ARCHIVE_LORE_'+key.slice(5):key);

export function convertLegacyData(value){
    if(Array.isArray(value))return value.map(convertLegacyData);
    if(!value || typeof value!=='object')return value;
    const next={};
    for(const [key,item] of Object.entries(value)){
        const target=keyName(key);
        if(key==='STMemoryBooks')next[key]=structuredClone(item);
        // A conflicting old field is retained for recovery, never allowed to
        // replace a field already written by the independent extension.
        if(target!==key && Object.hasOwn(value,target)){
            if(JSON.stringify(item)!==JSON.stringify(value[target]))next[key]=structuredClone(item);
            continue;
        }
        Object.defineProperty(next,target,{value:convertLegacyData(item),enumerable:true,writable:true,configurable:true});
    }
    return next;
}

export function convertLegacyMacros(value){
    if(typeof value==='string')return value.replace(/\{\{\s*(memtier\d+|memclips|memside)\s*\}\}/g,'{{archive_lore_$1}}');
    if(Array.isArray(value))return value.map(convertLegacyMacros);
    if(!value || typeof value!=='object')return value;
    return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,convertLegacyMacros(item)]));
}
// Keep the existing canonical representation for stored recovery fingerprints.
// This changes no hash algorithm or validation: content edits still fail the
// exact comparison, while an identifier-only migration preserves old receipts.
export function legacyFingerprintData(value){
    if(Array.isArray(value))return value.map(legacyFingerprintData);
    if(!value || typeof value!=='object')return value;
    return Object.fromEntries(Object.entries(value).map(([key,item])=>{
        const target=Object.hasOwn(inverseFields,key)?inverseFields[key]:(key.startsWith('ARCHIVE_LORE_')?'STMB_'+key.slice(13):key);
        const conflict=target!==key && Object.hasOwn(value,target) && JSON.stringify(value[target])!==JSON.stringify(item);
        return [conflict?key:target,legacyFingerprintData(item)];
    }));
}
export function legacyArchiveSettings(root){
    const old=root?.STMemoryBooks;
    return !!old && !!(root.archiveLore || Object.keys(old.moduleSettings || {}).some(key=>key.startsWith('archiveLore')));
}
export function namespaceSettings(root){
    if(Object.hasOwn(root,COLLECTION_NAMESPACE))return false;
    if(!legacyArchiveSettings(root))return false;
    root[COLLECTION_NAMESPACE]=convertLegacyMacros(convertLegacyData(root.STMemoryBooks));
    return true;
}
export function archiveBook(data,name=''){
    return /^Archive Lore\s*[-·]/i.test(name) || Object.keys(data || {}).some(key=>key.startsWith('archiveLore')) ||
        Object.values(data?.entries || {}).some(entry=>Object.keys(entry || {}).some(key=>key.startsWith('archiveLore')));
}
export function namespaceChat(metadata,{claimed=false,ownedBook=false}={}){
    if(!metadata?.STMemoryBooks || (!claimed && !ownedBook && !Object.keys(metadata).some(key=>key.startsWith('archiveLore'))))return false;
    const existing=metadata[COLLECTION_NAMESPACE];
    if(existing && Object.entries(existing).some(([key,value])=>!['sceneStart','sceneEnd'].includes(key)||value!=null))return false;
    metadata[COLLECTION_NAMESPACE]=convertLegacyData(metadata.STMemoryBooks);
    return true;
}
export function namespaceLocale(data){
    const prefixes=['addlore','autocreate','autosummary','common','chatcompile','confirmationPopup','index'];
    return Object.fromEntries(Object.entries(data).map(([key,value])=>[
        key.startsWith('STMemoryBooks')?key.replace('STMemoryBooks','ArchiveLore'):
            prefixes.some(prefix=>key.startsWith(prefix+'.'))?'archiveLoreUI.'+key:key,value]));
}

// Never overwrite an existing destination, and do not mark migration complete
// until the server can read back every copied file and the settings snapshot.
export async function migrateNamespaceFiles({read,write,legacy}){
    if(!legacy)return;
    for(const suffix of LEGACY_PROMPT_FILES){
        const target=`archive-lore-${suffix}.json`;
        const current=await read(target);
        if(current!==null)continue;
        const previous=await read(`stmb-${suffix}.json`);
        if(previous===null)continue;
        const next=convertLegacyMacros(convertLegacyData(previous));
        await write(target,next);
        if(JSON.stringify(await read(target))!==JSON.stringify(next))throw Error('프롬프트 이전 저장을 확인하지 못했어요. 기존 자료는 보존했어요.');
    }
}
