// Archive Lore — AGPL-3.0-only
import { estimateTokens, integer, reviewUnits } from './lore-core.js';
import { reviewCandidates, reviewBatches, selectorMemories, questionCandidateLists, roundRobinCandidates } from './lore-retrieval.js';
import { createReviewWindows } from './lore-review-windows.js';

export const DEFAULT_REVIEW_TOKENS = 8000;
export const normalizeReviewTokens = value => integer(value ?? DEFAULT_REVIEW_TOKENS, DEFAULT_REVIEW_TOKENS, 1000, 64000);
export const BOUNDED_REVIEW_PROMPT = `\n\nBOUNDED SOURCE REVIEW
The supplied memories are retrieved excerpts with nearby original context, NOT complete entries or the entire history. Source indices can contain gaps. Never infer that an omitted outcome did not happen, that an old obligation is still pending, or that another batch will provide missing evidence. Select only facts that can be faithfully understood from this batch. Preserve required attribution, conditions, negation and supported outcomes together; omit an event if essential context is missing. Keep original wording. Do not request or fabricate missing IDs. For a first/earliest event, verify that the event actually matches before comparing recorded dates. The earliest supplied match is not proof that no earlier event exists.`;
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
    let batches=[],sourceTokens=0,skippedCandidates=0,expandedContexts=0,focusedCandidates=0;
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
        if(tokens>limit || tokens-sourceTokens>allowance || next.some(batch=>estimateTokens(JSON.stringify(selectorMemories(batch)))>10000))return false;
        for(const unit of additions)selected.set(key(unit),unit);
        batches=next;sourceTokens=tokens;return true;
    }
    // Prioritize retrieved chunks, each with up to two source units either side.
    // Only the immediately adjacent chunks are eligible for context expansion.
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
    const seedShare=Math.max(1,Math.floor(limit/Math.max(1,queue.length)));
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
        // For chronological event searches, offer the beginning of the immediately
        // preceding chunk. This is evidence, not a claim that it is the same event.
        // Do this before expanding already successful windows in rank order.
        for(const {candidate,neighborhood} of accepted){
            const ranks=candidate.questionRanks||[];
            const best=Math.min(...ranks.filter(Number.isFinite));
            if(!queries.some((q,i)=>temporal(q)&&ranks[i]===best))continue;
            const prior=neighborhood.find(c=>c.index===candidate.index-1);if(!prior)continue;
            const opening=proseUnits(prior).slice(0,3);
            if(opening.length&&!opening.every(u=>selected.has(key(u)))&&admit(opening))expandedContexts++;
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
        reviewOrderPolicy:balanced?'question-balanced-compact-first-v3':'fused-score-first-v1',reviewOrder};
}
