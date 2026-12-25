// Archive Lore — AGPL-3.0-only.
// A narrow guard for task receipts returned instead of narrative memories.
// This is not a factuality check: never reject a title or strip sentences from
// a mixed response. Preserve actual story text even when it mentions JSON/tasks.
export function assertMemoryNarrative(content) {
    if (typeof content !== 'string') return;
    const text=content.trim();
    if (!/\b(?:memory archivist|memory (?:writing|summari[sz]ation)|summari[sz]ation|requested summary|task\.json)\b/i.test(text)) return;
    const sentences=text.split(/(?<=[.!?])\s+|\n+/u).map(s=>s.trim()).filter(Boolean);
    const actor="(?:(?:I|we)(?: have|'ve)?\\s+)?(?:successfully\\s+)?";
    const completed=new RegExp('^'+actor+'(?:completed|finished|fulfilled)\\b.{0,500}\\b(?:task|request|summary|summarization|summarisation)\\b','i');
    const formatted=new RegExp('^'+actor+'(?:formatted|generated|produced|returned)\\b.{0,500}\\b(?:JSON|output|response)\\b','i');
    const output=/^(?:the |a )?(?:requested |structured )?(?:JSON (?:object|output|response)|output|response)\b.{0,100}\b(?:formatted|generated|produced|returned|ready)\b/i;
    if (sentences.length && sentences.some(s=>completed.test(s))
        && sentences.every(s=>completed.test(s)||formatted.test(s)||output.test(s))) {
        throw Object.assign(new Error('AI가 기억 요약 대신 작업 완료 안내문을 반환해 저장하지 않았어요. 수집 모델과 프롬프트를 확인한 뒤 다시 시도해 주세요.'),{code:'TASK_ACKNOWLEDGEMENT'});
    }
}
