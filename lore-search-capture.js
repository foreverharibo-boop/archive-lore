// Archive Lore — AGPL-3.0-only
import {redact} from './lore-telemetry.js';

// Explicit one-shot capture, separate from the bounded normal diagnostic ring.
// One report per session/user; no persistence or additional provider requests.
export function createSearchCapture({maxBytes=64*1024*1024}={}) {
    let pending=null, saved=null, failure=null;
    return {
        arm(chatKey){
            if(typeof chatKey!=='string'||!chatKey)throw Error('채팅방을 먼저 열어 줘.');
            pending=chatKey;saved=null;failure=null;
            return {armed:true};
        },
        capture(chatKey,makeReport,secrets=[]){
            if(pending!==chatKey)return;
            pending=null;
            try{
                const report=redact({format:'archive-lore-search-v1',capturedAt:new Date().toISOString(),...makeReport()},secrets);
                const text=JSON.stringify(report);
                if(new TextEncoder().encode(text).length>maxBytes)throw Error('검색 진단이 64 MiB를 초과했어. 원문을 자르지 않고 저장을 중단했어.');
                saved={chatKey,text};
            }catch(error){failure={chatKey,message:String(error.message)};}
        },
        export(chatKey){
            if(saved?.chatKey===chatKey)return saved.text;
            if(failure?.chatKey===chatKey)throw Error(failure.message);
            throw Error(pending===chatKey?'진단 준비 후 같은 채팅에서 검색을 한 번 실행해 줘.':'이 채팅의 검색 진단이 없어. 먼저 다음 검색 진단 준비를 눌러 줘.');
        },
        clear(){pending=null;saved=null;failure=null;},
    };
}

export function searchReport({config,policy,questions,queryTexts,lanes,groups,variantGroups=[],variantTexts=[],chunks,missing,ranked,candidates}) {
    const identity=c=>JSON.stringify([c.id,c.index]);
    const chosen=new Set(candidates.map(identity));
    const scores=new Map(ranked.map((c,i)=>[identity(c),{
        rank:i+1,score:c.score,questionRanks:c.questionRanks,questionScores:c.questionScores,
        questionVariantRanks:c.questionVariantRanks,questionVariantScores:c.questionVariantScores,earliestQuestions:c.earliestQuestions,
        focusRank:c.focusRank,focusScore:c.focusScore,contextRank:c.contextRank,contextScore:c.contextScore,
        questionsRank:c.questionsRank,questionsScore:c.questionsScore,emphasisRank:c.emphasisRank,
        emphasisScore:c.emphasisScore,anchorRank:c.anchorRank,anchorScore:c.anchorScore,
    }]));
    return {
        settings:{mode:config.mode,provider:config.embeddingProvider,model:config.embeddingModel,
            candidateCount:config.candidateCount,reviewTokens:config.reviewTokens,injectionTokens:config.injectionTokens},
        policy,questions,queryTexts,queryVectors:lanes,questionGroups:groups.questions||[],
        questionVariantGroups:variantGroups,questionVariantTexts:variantTexts,
        candidates:candidates.map(c=>({id:c.id,index:c.index})),
        chunks:chunks.map(c=>({id:c.id,index:c.index,title:c.title,text:c.text,vector:c.vector,
            dimensions:c.vector.length,offered:chosen.has(identity(c)),...(scores.get(identity(c))||{rank:null})})),
        missing:missing.map(c=>({id:c.entryId,index:c.chunk,text:c.text})),
    };
}
