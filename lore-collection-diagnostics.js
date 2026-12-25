// Archive Lore — AGPL-3.0-only
import { redact } from './lore-telemetry.js';

// Numeric usage only. Never retain provider reasoning, prompts or request headers.
export function collectionResponseMetadata(full) {
    const result={};
    const visit=data=>{
        if(!data || typeof data!=='object')return;
        const reason=data.choices?.[0]?.finish_reason ?? data.candidates?.[0]?.finishReason ?? data.finish_reason ?? data.finishReason ?? data.stop_reason ?? data.delta?.stop_reason;
        if(typeof reason==='string' && reason)result.finishReason=reason.slice(0,100);
        for(const [key,value] of Object.entries({
            input:data.usage?.prompt_tokens ?? data.usage?.input_tokens ?? data.usageMetadata?.promptTokenCount ?? data.message?.usage?.input_tokens,
            output:data.usage?.completion_tokens ?? data.usage?.output_tokens ?? data.usageMetadata?.candidatesTokenCount,
            thinking:data.usage?.completion_tokens_details?.reasoning_tokens ?? data.usage?.output_tokens_details?.reasoning_tokens ?? data.usageMetadata?.thoughtsTokenCount,
            total:data.usage?.total_tokens ?? data.usageMetadata?.totalTokenCount,
        }))if(typeof value==='number' && Number.isFinite(value) && value>=0)result[key]=value;
    };
    visit(full?.archive_lore_streaming?.last_event);
    visit(full?.archive_lore_streaming?.last_chunk);
    visit(full);
    return result;
}

// Separate bounded ring: later search stages cannot evict the collection failure.
// Session-only, enabled by the existing debug switch. No timers or API requests.
export function createCollectionDiagnostics({enabled=()=>false,secrets=()=>[],now=()=>Date.now()}={}) {
    const records=[],failures=[];
    const clean=(value,extra=[])=>String(redact(String(value ?? ''),[...secrets(),...extra]));
    return {
        failure(meta={},error) {
            try {
                if(!enabled() || error?.name==='AbortError')return;
                failures.push({at:now(),phase:clean(meta.phase),book:clean(meta.book),range:clean(meta.range),
                    message:clean(error?.message || error).slice(0,1200),name:clean(error?.name),code:clean(error?.code),
                    stack:clean(error?.stack).slice(0,6000)});
                if(failures.length>3)failures.shift();
            }catch{/* An error reporter must not replace the original error. */}
        },
        begin(meta={},extraSecrets=[]) {
            if(!enabled())return null;
            const record={at:now(),status:'수집 응답 대기',range:clean(meta.range),profile:clean(meta.profile),attempts:[]};
            records.push(record);if(records.length>3)records.shift();
            let attempt=null;
            return {
                event(stage,data={}) {
                    try {
                        if(!enabled())return;
                        if(stage==='request'){
                            attempt={transport:clean(data.transport),model:clean(data.body?.model),limits:{},metadata:{},at:now(),preset:!!data.preset};
                            for(const key of ['max_tokens','max_completion_tokens','max_output_tokens','max_new_tokens']){
                                const value=data.body?.[key];if(typeof value==='number' && Number.isFinite(value))attempt.limits[key]=value;
                            }
                            record.attempts.push(attempt);if(record.attempts.length>4)record.attempts.shift();
                        } else if(stage==='response' || stage==='response-metadata'){
                            if(!attempt){attempt={limits:{},metadata:{},at:record.at};record.attempts.push(attempt);}
                            Object.assign(attempt.metadata,collectionResponseMetadata(data.full ?? data));
                            if(stage==='response'){
                                attempt.elapsed=now()-attempt.at;record.status='응답 형식 확인 중';
                                // Retained only until validation, then discarded on success.
                                record.response=clean(data.text,extraSecrets).slice(0,8000);
                                record.responseChars=String(data.text ?? '').length;
                            }
                        }
                    }catch{/* Diagnostics never affect collection. */}
                },
                finish(error) {
                    try {
                        if(!enabled()){const index=records.indexOf(record);if(index>=0)records.splice(index,1);return;}
                        record.elapsed=now()-record.at;
                        for(const a of record.attempts)if(a.elapsed===undefined){a.elapsed=now()-a.at;a.incomplete=true;}
                        record.status=error ? (error.name==='AbortError'?'중단':'실패') : '응답 검증 완료';
                        if(error){record.error=clean(error.message,extraSecrets).slice(0,1200);record.code=clean(error.code).slice(0,100);record.httpStatus=Number(error.status)||null;
                            if(!record.response)record.response=clean(error.rawResponse || error.providerBody || '',extraSecrets).slice(0,8000);
                        }else delete record.response;
                    }catch{/* Diagnostics never affect collection. */}
                },
            };
        },
        preview() {
            if(!records.length && !failures.length)return '';
            let text='\n\n[기억 수집 진단 · 최근 3건 · 새로고침 시 초기화]\n출력 한도는 확장이 전송한 값입니다. ST 프리셋·서버·공급자에서 이후 변경한 값은 확인할 수 없습니다.\n사용량은 공급자가 반환한 수치이며, 출력과 생각 토큰의 포함 관계는 공급자마다 다릅니다. 미제공은 0이 아닙니다.\n';
            for(const r of records){
                text+=`\n${new Date(r.at).toISOString()} · ${r.status} · ${r.elapsed ?? now()-r.at}ms\n구간: ${r.range || '미제공'} · 프로필: ${r.profile || '미제공'}\n`;
                for(const [i,a] of r.attempts.entries()){
                    const m=a.metadata;
                    text+=`요청 ${i+1}: ${a.transport || '미제공'} · 모델 ${a.model || '미제공'}${a.preset?' · ST 프리셋 적용 경로':''}\n전송 출력 한도: ${Object.keys(a.limits).length?JSON.stringify(a.limits):'미제공'}\n종료 사유: ${m.finishReason ?? '미제공'}\n토큰 사용량: 입력 ${m.input ?? '미제공'} / 출력 ${m.output ?? '미제공'} / 생각 ${m.thinking ?? '미제공'} / 전체 ${m.total ?? '미제공'}\n응답 수신 시간: ${a.elapsed ?? now()-a.at}ms${a.elapsed===undefined||a.incomplete?' (응답 완료 미확인)':''}\n`;
                }
                if(r.error)text+=`오류: ${r.code || ''} ${r.error}${r.httpStatus?' · HTTP '+r.httpStatus:''}\n`;
                if(r.response)text+=`실패 응답 발췌 (최대 8,000자${r.responseChars!==undefined?', 원문 '+r.responseChars+'자':''}):\n${r.response}\n`;
            }
            if(failures.length){
                text+='\n[수집·저장·후속 처리 오류 · 최근 3건]\n';
                for(const f of failures)text+=`${new Date(f.at).toISOString()} · ${f.phase}\n로어북: ${f.book || '미제공'} · 구간: ${f.range || '미제공'}\n${f.name} ${f.code}: ${f.message}\n${f.stack}\n`;
            }
            return text;
        },
        clear(){records.length=0;failures.length=0;},
    };
}
