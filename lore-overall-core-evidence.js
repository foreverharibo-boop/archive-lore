// SPDX-License-Identifier: AGPL-3.0-only
import {sha256Bytes} from './lore-sha256.js';
import {simpleDateRestorations} from './lore-simple-date-memory.js';

export const coreBodyDigest=text=>sha256Bytes(new TextEncoder().encode(text));
export const legacyCoreFingerprint=(entry,length)=>coreBodyDigest(JSON.stringify([
    entry.comment,length==null?entry.content:entry.content.slice(0,length),
]));

function checkedSpans(entry,spans){
    if(!Array.isArray(spans) || !spans.length)return null;
    let end=0;
    for(const span of spans){
        if(!Number.isSafeInteger(span.from) || !Number.isSafeInteger(span.to) || span.from<end || span.to<=span.from ||
            span.to>entry.content.length || coreBodyDigest(entry.content.slice(span.from,span.to))!==span.digest)return null;
        end=span.to;
    }
    return spans;
}

export function coreReferenceMatches(entry,ref){
    if(typeof entry?.content!=='string')return false;
    if(ref.spans){
        const spans=checkedSpans(entry,ref.spans);
        const text=spans?.map(s=>entry.content.slice(s.from,s.to)).join('\n\n');
        return !!spans && text.length===ref.length && coreBodyDigest(text)===ref.bodyDigest;
    }
    if(!Number.isSafeInteger(ref.length) || ref.length<0 || ref.length>entry.content.length)return false;
    return ref.bodyDigest?coreBodyDigest(entry.content.slice(0,ref.length))===ref.bodyDigest:
        legacyCoreFingerprint(entry,ref.length)===ref.digest;
}

// A copied daily memory may contain both a forbidden parent future and later
// legitimate child additions. Read only separately verified slices of its body.
export function coreSource(entry,proofs=[],depth=0){
    if(typeof entry?.content!=='string')return null;
    const limit=entry.archiveLoreOverallCoreLimit;
    if(!limit)return entry;
    const ranges=[];
    if(limit.length>0 && coreReferenceMatches(entry,limit))ranges.push(...(limit.spans || [{from:0,to:limit.length}]));
    for(const ref of proofs)if(ref.uid===String(entry.uid) && coreReferenceMatches(entry,ref)){
        if(ref.spans)ranges.push(...ref.spans);
        else if(ref.length>0 && ref.length<=limit.length)ranges.push({from:0,to:ref.length});
    }
    const state=entry.ARCHIVE_LORE_simpleDateMemory;
    if(depth<32 && state?.undo?.before?.length){
        try{
            const restored=simpleDateRestorations(entry);
            for(let i=0;i<restored.length;i++){
                const source=coreSource(restored[i].entry,[],depth+1),offset=state.undo.before[i].from;
                if(source)for(const span of source.coreSourceSpans || [{from:0,to:source.content.length}])
                    if(span.to>span.from)ranges.push({from:offset+span.from,to:offset+span.to});
            }
            const last=Math.max(...state.undo.before.map(row=>row.to));
            // The real append writer places exactly two newlines before fresh
            // collected text. The verified undo fingerprint covers the tail.
            if(entry.content.slice(last,last+2)==='\n\n' && last+2<entry.content.length)
                ranges.push({from:last+2,to:entry.content.length});
        }catch{/* Unverified edits never authorize a previously excluded tail. */}
    }
    const merged=[];
    for(const range of ranges.sort((a,b)=>a.from-b.from || a.to-b.to)){
        const last=merged.at(-1);
        if(last && range.from<=last.to)last.to=Math.max(last.to,range.to);
        else merged.push({from:range.from,to:range.to});
    }
    if(!merged.length)return null;
    const spans=merged.map(span=>({...span,digest:coreBodyDigest(entry.content.slice(span.from,span.to))}));
    return {...entry,content:spans.map(s=>entry.content.slice(s.from,s.to)).join('\n\n'),coreSourceSpans:spans,
        ARCHIVE_LORE_end:spans.some(s=>s.to>(limit.spans?.at(-1)?.to ?? limit.length))?entry.ARCHIVE_LORE_end:limit.end};
}

// Existing title+body checksums cannot distinguish an already-edited title
// from an edited body. Upgrade only while the legacy evidence still verifies.
export function upgradeOverallCoreEvidence(data){
    const entries=Object.values(data.entries || {}),byUid=new Map(entries.map(e=>[String(e.uid),e]));
    let changed=false;
    for(const core of entries)for(const version of core.archiveLoreOverallCore?.versions || []){
        for(const ref of version.refs || []){
            if(ref.bodyDigest || !coreReferenceMatches(byUid.get(ref.uid),ref))continue;
            ref.bodyDigest=coreBodyDigest(byUid.get(ref.uid).content.slice(0,ref.length));changed=true;
        }
    }
    return changed;
}

export function createCoreEvidenceUpgrade(host){
    const pending=new Map();
    return {
        invalidate:name=>pending.delete(name),
        ensure(name){
            if(!name)return Promise.resolve();
            if(pending.has(name))return pending.get(name);
            const work=Promise.resolve().then(()=>host.writeLane(name,async()=>{
                const data=structuredClone(await host.loadBook(name));
                if(upgradeOverallCoreEvidence(data))await host.saveBook(name,data);
            })).catch(error=>{if(pending.get(name)===work)pending.delete(name);throw error;});
            pending.set(name,work);return work;
        },
    };
}
