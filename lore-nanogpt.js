// SPDX-License-Identifier: AGPL-3.0-only
// NanoGPT's official embeddings endpoint and text retrieval input types.
// https://docs.nano-gpt.com/api-reference/embeddings
// Model capabilities checked against /api/v1/embedding-models on 2026-12-02.
export const NANOGPT_BASE = 'https://api.nano-gpt.com/api/v1';
export const NANOGPT_DEFAULT_MODEL = 'text-embedding-3-small';
export const NANOGPT_MODEL_SUGGESTIONS = Object.freeze([
    NANOGPT_DEFAULT_MODEL, 'text-embedding-3-large', 'BAAI/bge-m3',
    'Qwen/Qwen3-Embedding-0.6B', 'Qwen/Qwen3-Embedding-4B', 'qwen/qwen3-embedding-8b',
    'google/embeddinggemma-2', 'gemini-embedding-001',
]);

export function nanoInputType(model,query) {
    const id=model.toLowerCase();
    if(['cohere/embed-5-fast','cohere/embed-5-pro'].includes(id))return query?'search_query':'search_document';
    if(['nvidia/nemotron-3.5-embed-1b-bf16','nvidia/nemotron-3.5-embed-8b-bf16',
        'perplexity/pplx-embed-v2-context-0.6b','perplexity/pplx-embed-v2-context-9b'].includes(id))return query?'query':'document';
    return undefined;
}
