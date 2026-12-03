// Archive Lore — AGPL-3.0-only
// Record only transport metadata. Never infer a provider finish reason from text.
export function completionMetadata(result) {
    const finish = result?.choices?.[0]?.finish_reason ?? result?.candidates?.[0]?.finishReason
        ?? result?.finish_reason ?? result?.finishReason;
    const metadata = { finishReasonAvailable: typeof finish === 'string' && !!finish };
    if (metadata.finishReasonAvailable) metadata.finishReason = finish;
    for (const key of ['promptTokenCount', 'candidatesTokenCount', 'thoughtsTokenCount', 'totalTokenCount']) {
        const value = result?.usageMetadata?.[key];
        if (Number.isFinite(value)) metadata[key] = value;
    }
    return metadata;
}

// A failed parse with an open string/container is incomplete, but its cause
// might be generation, transport, or malformed model output — not proven length.
function hasOpenJson(text) {
    if (!/^[\[{]/.test(text)) return false;
    const stack = [];
    let quoted = false, escaped = false;
    for (const char of text) {
        if (quoted) {
            if (escaped) escaped = false;
            else if (char === '\\') escaped = true;
            else if (char === '"') quoted = false;
        } else if (char === '"') quoted = true;
        else if (char === '{' || char === '[') stack.push(char);
        else if (char === '}' || char === ']') {
            if (stack.pop() !== (char === '}' ? '{' : '[')) return false;
            // Trailing explanations or a second object are format errors.
            if (!stack.length) return false;
        }
    }
    return quoted || stack.length > 0;
}

// Extract one whole container only. Never start again at a nested object or
// choose between multiple answers. Quoted strings inside JSON may contain
// braces, escaped quotes and backslashes without ending the container.
function surroundedJson(text) {
    const start = text.search(/[{}\[\]]/);
    if (start < 0 || !/^[\[{]/.test(text.slice(start))) return {};
    const wrapper = value => {
        const prose = value.replace(/```(?:json)?/gi, '').trim();
        // Reject JSON fragments outside the container, including quoted keys.
        return !prose || (!/[{}\[\]"]/.test(prose) && /\p{L}/u.test(prose));
    };
    if (!wrapper(text.slice(0,start))) return {};
    const stack = [];
    let quoted = false, escaped = false;
    for (let i=start;i<text.length;i++) {
        const char=text[i];
        if (quoted) {
            if (escaped) escaped=false;
            else if (char==='\\') escaped=true;
            else if (char==='"') quoted=false;
        } else if (char==='"') quoted=true;
        else if (char==='{' || char==='[') stack.push(char);
        else if (char==='}' || char===']') {
            if (stack.pop()!==(char==='}'?'{':'[')) return {};
            if (!stack.length) return wrapper(text.slice(i+1)) ? {json:text.slice(start,i+1)} : {};
        }
    }
    return {incomplete:true};
}

export function parseResponseJson(text, {allowSurroundingText=false} = {}) {
    if (typeof text !== 'string') throw new Error('AI 응답이 비어 있어.');
    const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    try { return JSON.parse(cleaned); }
    catch {
        const surrounded = allowSurroundingText ? surroundedJson(cleaned) : {};
        if (surrounded.json) {
            try { return JSON.parse(surrounded.json); } catch {}
        }
        const incomplete = hasOpenJson(cleaned) || surrounded.incomplete === true;
        throw Object.assign(new Error(incomplete
            ? 'AI 응답의 JSON이 끝까지 완성되지 않았어. 출력 한도 때문인지는 확인되지 않았어. 다시 시도한 뒤 계속 실패하면 디버그 기록을 확인해 줘.'
            : 'AI 응답을 JSON 형식으로 읽지 못했어. 다시 시도해 줘.'), {
            code: incomplete ? 'INCOMPLETE_JSON' : 'INVALID_JSON', category: 'response-format',
            details: { responseChars: text.length, incompleteJson: incomplete },
        });
    }
}
