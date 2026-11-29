// Archive Lore — AGPL-3.0-only
// Alternate search spellings, not entity resolution. Only punctuation-equivalent
// forms actually present in indexed sources are eligible; no guessed nicknames.
const wordPattern = /[\p{L}]+(?:[-‐‑][\p{L}]+)*/gu;
const folded = text => text.normalize('NFKC').replace(/[-‐‑]/gu,'').toLowerCase();

export function questionSpellings(questions,chunks) {
    const inventory=new Map();
    for(const chunk of chunks){
        for(const match of String(chunk.text||'').matchAll(wordPattern)){
            const word=match[0];
            if(!/^\p{Lu}/u.test(word)||folded(word).length<4)continue;
            const key=folded(word);
            if(!inventory.has(key))inventory.set(key,new Map());
            const forms=inventory.get(key),shape=word.normalize('NFKC').toLowerCase();
            if(!forms.has(shape))forms.set(shape,{word,entries:new Set()});
            forms.get(shape).entries.add(chunk.id);
        }
    }
    return questions.map(question=>{
        const alternate=question.replace(wordPattern,word=>{
            const forms=inventory.get(folded(word)),shape=word.normalize('NFKC').toLowerCase();
            // Both the requested and alternative forms must be attested. Case
            // differences alone do not trigger another embedding request.
            if(!forms?.has(shape)||forms.size<2)return word;
            const choices=[...forms].filter(([key])=>key!==shape)
                .sort((a,b)=>b[1].entries.size-a[1].entries.size||a[0].localeCompare(b[0]));
            return choices[0]?.[1].word||word;
        });
        // One original + at most one alternate per original question, even when
        // several names vary. Never form a Cartesian product of spellings.
        return alternate===question?[question]:[question,alternate];
    });
}
