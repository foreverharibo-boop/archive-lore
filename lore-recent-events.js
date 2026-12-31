// Archive Lore — AGPL-3.0-only. Exact saved prose, never a second summary.
import { fingerprintChatMessage } from './chatSelection.js';
import { stableHashString } from './stableHash.js';

export const EVENT_FIELD = 'archiveLoreRecentEvents';
const fingerprint = message => fingerprintChatMessage({...message,is_system:false});
export const contentFingerprint = content => stableHashString(String(content));

export function recentContextKey(context) {
    const id=context.getCurrentChatId?.() || context.chatId;
    const owner=context.groupId || context.characters?.[context.characterId]?.avatar;
    return id && owner ? JSON.stringify([owner,id]) : '';
}

export function captureEventSources(messages,key,indices) {
    return {key,messages:indices.map(index=>({index,hash:fingerprint(messages[index])}))};
}

function bookmarkPrompt(compact) {
    const format=compact
        ? '[[0,3,0,2]]. Each event is exactly four integers in this order [start, end, paragraphStart, paragraphEnd]'
        : '[{"start":0,"end":3,"paragraphStart":0,"paragraphEnd":2}]';
    return `
RECENT EVENT BOOKMARKS — additional metadata, not an abbreviated summary
Preserve the user's full requested detail and language in content. Organize that SAME content into self-contained event bundles; an event can span multiple paragraphs. Keep causes, conditions, attribution, negation and the known outcome together. Do not split a conflict from its resolution just to make smaller bundles. Do not shorten or repeat the prose for this metadata.
Also return "events": ${format}. start/end are inclusive SOURCE message numbers explicitly labelled in the supplied scene, never paragraph numbers, dates or positions in reference memories. Cite only messages in this collection range. paragraphStart/paragraphEnd are inclusive ZERO-BASED paragraph indices in the returned content; paragraphs are separated by a blank line. The event ranges of paragraphs must partition ALL content in order, with no gaps or overlap. Headers count as paragraphs when separated by a blank line; keep each header with its event. Events can cover several paragraphs. Each event must be independently understandable. A later recollection of an old incident is not a newly occurring incident: cite its actual source only when present in this scene; otherwise leave events empty rather than invent provenance. If reliable bookmarks are impossible, return events: [] and keep the full content.
For an entries array add events to EACH entry, never only to the top-level object. For date-grouped output add events to EACH memory using only that memory's allowed source range. All other required JSON fields remain unchanged.`;
}
export const EVENT_BOOKMARK_PROMPT=bookmarkPrompt(false);
export const COMPACT_BOOKMARK_PROMPT=bookmarkPrompt(true);

export function withEventSchema(schema,{compact=false}={}) {
    const copy=structuredClone(schema),memory=copy.value.properties.memories?.items || copy.value;
    memory.required=[...memory.required,'events'];
    memory.properties.events={type:'array',items:compact?{
        type:'array',items:{type:'integer'},minItems:4,maxItems:4,
        description:'Inclusive message start, message end, paragraph start and paragraph end, in order.',
    }:{type:'object',additionalProperties:false,
        required:['start','end','paragraphStart','paragraphEnd'],properties:Object.fromEntries(
            ['start','end','paragraphStart','paragraphEnd'].map(key=>[key,{type:'integer'}]))}};
    return copy;
}

// Retain offsets into the original string, including all internal whitespace.
function paragraphs(content) {
    const spans=[];let start=0;
    for(const match of content.matchAll(/\r?\n[\t ]*\r?\n(?:[\t ]*\r?\n)*/g)) {
        if(content.slice(start,match.index).trim())spans.push({start,end:match.index});
        start=match.index+match[0].length;
    }
    if(content.slice(start).trim())spans.push({start,end:content.length});
    return spans;
}

// Conflicting ranges cannot both identify an independent event. Reject only
// those overlapping bundles; never splice a cause away from its outcome.
function disjointEvents(events){
    const unique=[...new Map(events.map(event=>[JSON.stringify(event),event])).values()];
    return unique.filter((event,i)=>!unique.some((other,j)=>i!==j && event.from<other.to && other.from<event.to));
}

export function validBookmarkEvents(content,events){
    return disjointEvents((events || []).filter(event=>event && Number.isSafeInteger(event.start) && event.start>=0
        && Number.isSafeInteger(event.end) && event.end>=event.start && Array.isArray(event.hashes)
        && event.hashes.length===event.end-event.start+1 && event.hashes.every(hash=>typeof hash==='string'&&hash)
        && Number.isSafeInteger(event.from) && Number.isSafeInteger(event.to)
        && event.from>=0 && event.to>event.from && event.to<=content.length));
}

export function bookmarkEvents(content,events,snapshot,start,end) {
    const base={version:1,key:snapshot?.key || '',contentHash:contentFingerprint(content),events:[]};
    if(!snapshot?.key || !Array.isArray(events) || !events.length)return {...base,status:'missing'};
    const parts=paragraphs(content),sources=new Map((snapshot.messages || []).map(m=>[m.index,m.hash]));
    let rejected=0;
    for(const event of events) {
        // Accept older named fields as well as the compact collection form.
        const [from,to,a,b]=Array.isArray(event)
            ? (event.length===4?event:[])
            : [event?.start,event?.end,event?.paragraphStart,event?.paragraphEnd];
        if(![a,b,from,to,start,end].every(Number.isSafeInteger) || a<0 || b<a || b>=parts.length
            || start<0 || from<start || to>end || to<from){rejected++;continue;}
        const hashes=[];
        for(let i=from;i<=to;i++) {
            // A skipped/hidden message was not offered to the collecting AI.
            if(typeof sources.get(i)!=='string' || !sources.get(i))break;
            hashes.push(sources.get(i));
        }
        if(hashes.length!==to-from+1){rejected++;continue;}
        base.events.push({start:from,end:to,hashes,from:parts[a].start,to:parts[b].end});
    }
    const valid=disjointEvents(base.events).sort((a,b)=>a.from-b.from);
    rejected+=base.events.length-valid.length;
    const uncovered=parts.filter(part=>!valid.some(event=>event.from<=part.start&&event.to>=part.end)).length;
    return {...base,events:valid,status:valid.length?'ready':'invalid',
        ...(rejected||uncovered?{partial:true,rejectedEvents:rejected,uncoveredParagraphs:uncovered}:{})};
}

export function attachEventBookmarks(result,response,snapshot) {
    if(Array.isArray(result.dateMemories)) {
        result.dateMemories=result.dateMemories.map((memory,i)=>attachEventBookmarks(memory,response.memories?.[i],snapshot));
        return result;
    }
    const [start,end]=String(result.metadata.sceneRange).split('-').map(Number);
    result.metadata[EVENT_FIELD]=bookmarkEvents(result.content,response?.events,snapshot,start,end);
    return result;
}

// Relocate a sequence only when the whole unchanged source occurs exactly once.
// Deletion/edits/swipes invalidate that event; pure index shifts do not.
function locate(event,hashes,positionsByHash) {
    if(!event || !Number.isSafeInteger(event.start) || !Number.isSafeInteger(event.end) || !Array.isArray(event.hashes) || !event.hashes.length || event.hashes.length!==event.end-event.start+1)return null;
    const matches=i=>event.hashes.every((hash,j)=>hashes[i+j]===hash);
    const positions=[];
    for(const i of positionsByHash.get(event.hashes[0]) || [])if(matches(i))positions.push(i);
    return positions.length===1 ? {start:positions[0],end:positions[0]+event.hashes.length-1} : null;
}

export function recentEventCandidates(records,context) {
    const units=[],skipped=[],hashes=context.messages.map(fingerprint);
    const groups=new Map();
    const positionsByHash=new Map();
    hashes.forEach((hash,i)=>{if(!positionsByHash.has(hash))positionsByHash.set(hash,[]);positionsByHash.get(hash).push(i);});
    for(const row of records) {
        const entry=row.entry,meta=entry[EVENT_FIELD];
        if(entry.constant || entry.disable)continue;
        const note=reason=>skipped.push({entryId:row.id,title:entry.comment || '',reason});
        if(!meta){note('legacy');continue;}
        // Older all-or-nothing writers sometimes retained a verified prefix in
        // an invalid record. Validate that prefix individually without rewriting it.
        if(meta.version!==1 || !['ready','invalid'].includes(meta.status) || typeof meta.key!=='string' || !meta.key || !context.key
            || (!Array.isArray(meta.events) || !meta.events.length)){note('invalid-bookmarks');continue;}
        if(meta.contentHash!==contentFingerprint(entry.content)){note('edited-memory');continue;}
        if(meta.partial || meta.status==='invalid')note('partial-bookmarks');
        const nonConflicting=new Set(validBookmarkEvents(entry.content,meta.events));
        const inherited=meta.key!==context.key,group=JSON.stringify([row.book,meta.key]);
        let sourceRoom;try{sourceRoom=JSON.parse(meta.key).at(-1);}catch{sourceRoom=meta.key;}
        const branchParent=inherited && context.branchCopies?.[row.book]===sourceRoom;
        const time=Date.parse(entry.ARCHIVE_LORE_collectedAt || entry.archiveLore?.collectedAt || '') || 0;
        const uid=Number(entry.uid),order=Number.isSafeInteger(uid)&&uid>=0?uid:0;
        const previous=groups.get(group) || {time:0,order:0};
        groups.set(group,{time:Math.max(previous.time,time),order:Math.max(previous.order,order)});
        for(const [index,event] of meta.events.entries()) {
            const item={entryId:row.id,title:entry.comment || '',event:index};
            if(!event || !nonConflicting.has(event) || !Number.isSafeInteger(event.start) || event.start<0 || !Number.isSafeInteger(event.end) || event.end<event.start
                || !Array.isArray(event.hashes) || event.hashes.length!==event.end-event.start+1
                || event.hashes.some(hash=>typeof hash!=='string'||!hash)
                || !Number.isSafeInteger(event.from)||!Number.isSafeInteger(event.to)||event.from<0||event.to<=event.from||event.to>entry.content.length){
                skipped.push({...item,reason:'invalid-bookmarks'});continue;
            }
            const source=inherited?{start:event.start,end:event.end}:locate(event,hashes,positionsByHash);
            if(branchParent && !locate(event,hashes,positionsByHash)){skipped.push({...item,reason:'branch-cutoff'});continue;}
            if(!source){skipped.push({...item,reason:'changed-source'});continue;}
            if(!inherited && !context.messages.slice(source.start,source.end+1).some(m=>m?.is_system===true)){
                skipped.push({...item,source,reason:'visible'});continue;
            }
            units.push({...item,id:`recent:${row.id}:${index}`,index,book:row.book,
                text:entry.content.slice(event.from,event.to),source,lane:'recent',inherited,sourceKey:meta.key,sourceGroup:group});
        }
    }
    units.sort((a,b)=>{
        if(a.inherited!==b.inherited)return a.inherited?1:-1;
        if(a.inherited && a.sourceGroup!==b.sourceGroup){
            const ga=groups.get(a.sourceGroup),gb=groups.get(b.sourceGroup);
            return gb.time-ga.time || gb.order-ga.order || a.sourceGroup.localeCompare(b.sourceGroup);
        }
        return b.source.end-a.source.end || b.source.start-a.source.start || a.entryId.localeCompare(b.entryId) || a.index-b.index;
    });
    units.forEach((unit,index)=>{unit.recentOrder=units.length-index;delete unit.sourceGroup;});
    return {units,skipped};
}
