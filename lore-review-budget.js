// Archive Lore — AGPL-3.0-only
import { estimateTokens, integer, reviewUnits } from './lore-core.js';
import { reviewCandidates, reviewBatches, selectorMemories, questionCandidateLists, roundRobinCandidates } from './lore-retrieval.js';
import { createReviewWindows, connectedReviewPacket } from './lore-review-windows.js';

export const DEFAULT_REVIEW_TOKENS = 8000;
export const normalizeReviewTokens = value => integer(value ?? DEFAULT_REVIEW_TOKENS, DEFAULT_REVIEW_TOKENS, 1000, 64000);
export const BOUNDED_REVIEW_PROMPT = `\n\nBOUNDED SOURCE REVIEW
The supplied memories are bounded original excerpts, NOT complete entries or the entire history. Source indices can contain gaps; even a continuous span may omit essential context. Never infer that an omitted outcome did not happen, that an old obligation is still pending, or that another batch will provide missing evidence. Preserve attribution, conditions, negation and supported outcomes together; omit an event if essential context is missing. Keep original wording; do not request or fabricate IDs.
For first/earliest/latest questions, compare the actual events AND their recorded dates across this batch before selecting. A matching keyword or high search rank does not establish event order. Include relevant earlier evidence even when its wording differs; distinguish an event's date from the date of a later recollection. Never label a merely similar event as the requested first/latest event in reason. If order is unproven, retain useful dated evidence as partial evidence and state that limit; the earliest supplied match does not prove no earlier event exists.`;
const key = unit => JSON.stringify([unit.entryId, unit.index]);
const proseUnits = chunk => reviewUnits([chunk]).filter(u=>u.text.trim()&&!/^\s*(?:#+\s*)?\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\s*$/.test(u.text));

// Count original text across ALL planned batches, including boundary overlap.
// Instructions, recent dialogue and JSON labels are not original-memory tokens.
export function reviewSourceTokens(batches) {
    return batches.reduce((total,batch)=>total+batch.reduce((sum,u)=>sum+estimateTokens(u.text),0),0);
}

export function prepareReview(candidates, chunks, tokenLimit, queries = []) {
    const limit=normalizeReviewTokens(tokenLimit),selected=new Map(),identities=new Map(),accepted=[];
    // Candidate reservations preserve recall coverage, not review priority. Anchor
    // matches are inserted first by chooseCandidates even with weak vector ranks.
    // Fused-score order is the dialogue/default priority and a stable tie order
    // for question lists. Question mode gets the balanced admission pass below.
    const ranked=[...candidates].sort((a,b)=>(Number.isFinite(b.score)?b.score:0)-(Number.isFinite(a.score)?a.score:0));
    const questionLists=questionCandidateLists(ranked),balanced=questionLists.some(list=>list.length);
    const reviewOrder=[];
    let batches=[],sourceTokens=0,skippedCandidates=0,expandedContexts=0,focusedCandidates=0,batchLimit=Infinity;
    const focusWindow=createReviewWindows(chunks,queries,{compact:balanced});
    const identify=units=>units.map(unit=>{
        const id=key(unit);
        if(!identities.has(id))identities.set(id,{...unit,id:`u${identities.size}`});
        return identities.get(id);
    });
    function admit(units,allowance=limit) {
        const additions=identify(units).filter(unit=>!selected.has(key(unit)));
        if(!additions.length)return true;
        // Cheap lower bound before constructing batches; never split a source window to fit.
        if(reviewSourceTokens([[...selected.values(),...additions]])>limit)return false;
        const next=reviewBatches([...selected.values(),...additions]);
        const tokens=reviewSourceTokens(next);
        if(tokens>limit || tokens-sourceTokens>allowance || next.length>batchLimit || next.some(batch=>estimateTokens(JSON.stringify(selectorMemories(batch)))>10000))return false;
        for(const unit of additions)selected.set(key(unit),unit);
        batches=next;sourceTokens=tokens;return true;
    }
    // Prioritize retrieved chunks, each with up to two source units either side.
    // Local expansion uses adjacent chunks; chronological openings below are a
    // separate, bounded same-entry exception.
    const windows=new Map(),included=new Set(),includedEntries=new Set();
    const candidateKey=c=>JSON.stringify([c.id,c.index]);
    function sourceWindow(candidate){
        const id=candidateKey(candidate);if(windows.has(id))return windows.get(id);
        const neighborhood=reviewCandidates([candidate],chunks);
        const units=reviewUnits(neighborhood);
        const core=new Set((candidate.reviewUnits||candidate.units||[]).map(u=>u.index));
        const first=units.findIndex(u=>u.entryId===candidate.id&&core.has(u.index));
        const last=units.findLastIndex(u=>u.entryId===candidate.id&&core.has(u.index));
        const fallback=first<0?null:units.slice(Math.max(0,first-2),last+3);
        const focused=focusWindow(candidate,units,fallback);
        const value={neighborhood,window:focused.units,compact:focused.compact,focused:focused.focused};
        windows.set(id,value);return value;
    }
    const temporal = q => /\b(?:first(?!\s+name)|earliest|oldest|initial)\b|처음|최초|가장\s*(?:먼저|이른)/iu.test(q);
    const queue=balanced?[...new Map([...roundRobinCandidates(questionLists),...ranked].map(c=>[candidateKey(c),c])).values()]:ranked;
    // Reserve about half for connected context rather than exhausting the cap
    // on disconnected previews. Shares stay soft for indivisible source units.
    const seedShare=Math.max(1,Math.floor(limit/(Math.max(1,queue.length)*2)));
    function previews(candidate){
        const data=sourceWindow(candidate);
        if(data.compact?.length)return data.compact;
        const core=proseUnits(candidate);
        // Whole source units only. A large indivisible sentence may exceed its
        // initial share and is reconsidered after all candidates have a chance.
        if(!core.length)return data.window?[data.window]:[];
        const packet=[];
        for(const unit of core.slice(0,5)){
            if(packet.length&&reviewSourceTokens([[...packet,unit]])>seedShare)break;
            packet.push(unit);
        }
        return [packet];
    }
    function attempt(candidate,allowance,question,final,compact=false){
        const id=candidateKey(candidate);if(included.has(id))return true;
        const {neighborhood,window,focused}=sourceWindow(candidate);
        const options=compact?previews(candidate):(window?[window]:[]);
        const ok=options.some(units=>units.length&&admit(units,allowance));
        if(ok){included.add(id);includedEntries.add(candidate.id);accepted.push({candidate,neighborhood});if(focused)focusedCandidates++;}
        if(ok||final){
            reviewOrder.push({entryId:candidate.id,index:candidate.index,title:candidate.title,score:candidate.score,
                questionRanks:candidate.questionRanks,questionScores:candidate.questionScores,question,
                status:ok?'reviewed':window?'budget':'missing-source',focused:!!focused,compact:ok&&compact});
            if(!ok)skippedCandidates++;
        }
        return !!ok;
    }
    if(balanced){
        questionLists.forEach((list,q)=>{
            for(const candidate of list)if(attempt(candidate,seedShare,q+1,false,true))break;
        });
        // Breadth before depth: offer one short packet from every distinct entry,
        // then remaining chunks, without spending released shares on full windows.
        for(const candidate of queue)if(!includedEntries.has(candidate.id))attempt(candidate,seedShare,null,false,true);
        for(const candidate of queue)attempt(candidate,seedShare,null,false,true);
        // Shares are soft. Retry an indivisible larger packet with remaining
        // space only after every candidate's initial compact offer.
        const questionShare=Math.floor(limit/questionLists.filter(list=>list.length).length);
        questionLists.forEach((list,q)=>{
            if(reviewOrder.some(row=>row.question===q+1))return;
            for(const candidate of list)if(attempt(candidate,questionShare,q+1,false,true))break;
        });
        for(const candidate of queue)if(!includedEntries.has(candidate.id))attempt(candidate,limit,null,false,true);
        for(const candidate of queue)attempt(candidate,limit,null,false,true);
        // Context must fit the selector batches already needed for the previews.
        // Small source sentences still carry JSON/ID overhead; the source-token
        // cap alone does not prevent an extra selector call.
        batchLimit=Math.max(1,batches.length);
        // Chronological searches may retrieve an aftermath several chunks after
        // the cause. Offer one bounded opening of the SAME entry, not an arbitrary
        // three-sentence prefix of the preceding chunk. Dates order review chances
        // only; they do not establish that these are matching or earliest events.
        const entrySources=new Map();
        for(const chunk of chunks){
            if(!entrySources.has(chunk.id))entrySources.set(chunk.id,[]);
            entrySources.get(chunk.id).push(chunk);
        }
        const openingLists=questionLists.map((list,q)=>temporal(queries[q]||'')?
            list.filter(c=>included.has(candidateKey(c)) &&
                c.questionRanks[q]===Math.min(...c.questionRanks.filter(Number.isFinite))).sort((a,b)=>{
                const date=c=>String(c.title||'').match(/\d{4}-\d{2}-\d{2}/u)?.[0]||'9999';
                return date(a).localeCompare(date(b));
            }):[]);
        const opened=new Set(),contextLimit=Math.min(900,Math.floor(limit/4));
        for(const candidate of roundRobinCandidates(openingLists)){
            if(opened.has(candidate.id))continue;opened.add(candidate.id);
            const sources=entrySources.get(candidate.id)||[candidate];
            const units=reviewUnits(sources).sort((a,b)=>a.index-b.index);
            // Do not invent the opening when only a partial source is available.
            if(units[0]?.index!==0)continue;
            const opening=connectedReviewPacket(units,0,contextLimit);
            if(opening.length&&!opening.every(u=>selected.has(key(u)))&&admit(opening))expandedContexts++;
        }
        // Expand each admitted preview into a consecutive local span before
        // optional broad windows. Existing explicitly linked outcomes remain in
        // the preview; this pass never removes them to make a packet fit.
        for(const {candidate,neighborhood} of accepted){
            const units=reviewUnits(neighborhood).sort((a,b)=>a.index-b.index);
            const core=new Set((candidate.reviewUnits||candidate.units||[]).map(u=>u.index));
            const anchor=units.findIndex(u=>core.has(u.index)&&selected.has(key(u)));
            if(anchor<0)continue;
            const packet=connectedReviewPacket(units,Math.max(0,anchor-2),contextLimit);
            if(packet.some(u=>core.has(u.index)&&selected.has(key(u)))&&!packet.every(u=>selected.has(key(u)))&&admit(packet))expandedContexts++;
        }
        for(const {candidate} of accepted){const {window}=sourceWindow(candidate);if(window)admit(window);}
    }
    for(const candidate of queue)attempt(candidate,limit,null,true);
    // Spend remaining space on nearby context only after ranked hits have had a chance.
    for(const {candidate,neighborhood} of accepted){
        for(const chunk of neighborhood.filter(c=>c.index!==candidate.index)){
            const units=reviewUnits([chunk]);
            if(units.every(u=>selected.has(key(u))))continue;
            if(admit(units))expandedContexts++;
        }
    }
    return {offered:[...selected.values()],batches,reviewTokenLimit:limit,reviewSourceTokens:sourceTokens,
        skippedCandidates,reviewedCandidates:accepted.length,expandedContexts,focusedCandidates,
        reviewScope:focusedCandidates?'query-focused-outcomes-v2':'retrieved-nearby-v1',
        reviewOrderPolicy:balanced?'question-balanced-connected-v4':'fused-score-first-v1',reviewOrder};
}
