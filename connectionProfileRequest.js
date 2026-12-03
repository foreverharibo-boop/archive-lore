// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only
import { normalizeCompletionRequest } from './completionCompatibility.js';

/** Resolve the active ST connection before shaping provider-specific fields. */
export function getSelectedConnectionProfile(context, translate = (_key, fallback) => fallback) {
    const profileId = context?.extensionSettings?.connectionManager?.selectedProfile;
    const service = context?.ConnectionManagerRequestService;
    if (!profileId) return null;
    if (typeof service?.sendRequest !== 'function') {
        throw new Error(translate('STMemoryBooks_ConnectionManagerUnavailable', 'SillyTavern connection profile requests are unavailable. Update SillyTavern or deselect the connection profile.'));
    }

    const profile = service.getProfile(profileId);
    const mapping = service.validateProfile(profile);
    if (mapping.selected !== 'openai' || !mapping.source) {
        throw new Error(translate('STMemoryBooks_ConnectionProfileRequiresChatCompletion', 'The selected SillyTavern connection profile must use Chat Completion.'));
    }
    return { service, profileId, profile, source: mapping.source };
}

/** Preserve connection routing and preset while overriding STMB generation fields. */
export function prepareConnectionProfileRequest(connection, body, signal, onPrepared) {
    if (!connection) return null;
    const { service, profileId } = connection;
    const overrides = {
        model: body.model,
        temperature: body.temperature,
    };
    // Archive's structured tasks explicitly opt out of RP stop strings. Keep
    // other Memory Books callers' existing preset behavior unchanged.
    if (Object.hasOwn(body, 'stop')) overrides.stop = body.stop;
    // Keep STMB's token limit and structured-output choice authoritative over
    // the connection preset, including the absence of a JSON schema.
    for (const field of ['max_tokens', 'max_completion_tokens', 'max_output_tokens', 'max_new_tokens', 'json_schema']) {
        overrides[field] = body[field];
    }
    if (Object.hasOwn(body, 'json_schema')) {
        // ST removes undefined before applying the preset. Null survives that
        // merge and prevents a preset schema from returning on plain-text retry.
        overrides.json_schema = body.json_schema ?? null;
        if (['vertexai', 'makersuite'].includes(connection.source)) {
            // ST prefers these native Google aliases over json_schema. Null
            // lets its backend use (and flatten) our current schema instead.
            overrides.responseSchema = null;
            overrides.responseMimeType = null;
        }
    }
    const compatible = normalizeCompletionRequest({ ...overrides, model: body.model || connection.profile.model }, connection.source);
    return async () => {
        if(onPrepared) { try { await onPrepared({profileId,source:connection.source,includePreset:true,extractData:false,stream:body.stream,overrides:compatible}); } catch {} }
        return service.sendRequest(
        profileId,
        body.messages,
        compatible.max_completion_tokens ?? compatible.max_tokens,
        { stream: body.stream, signal, extractData: false, includePreset: true },
        compatible,
        );
    };
}
