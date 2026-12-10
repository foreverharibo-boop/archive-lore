import { isGroupChatContext } from './lore-solo-chat.js';
import { archiveToast as toastr } from './lore-scoped-toast.js';
// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

import { chat } from '../../../../script.js';
import { saveMetadataDebounced, getContext } from '../../../extensions.js';
import { createSceneRequest, estimateTokenCount, compileScene } from './chatcompile.js';
import { translate } from '../../../i18n.js';

// Cache for current scene state
let currentSceneState = {
    start: null,
    end: null
};

/**
 * GROUP CHAT SUPPORT: Get current scene markers from appropriate metadata location
 * Handles both group chats and single character chats through SillyTavern's active chat metadata.
 */
export function getSceneMarkers() {
    // Use SillyTavern's proper context API for both group chats and single chats
    const context = getContext();
    if (globalThis.archiveLoreFork && isGroupChatContext(context)) return { sceneStart: null, sceneEnd: null };
    const chatMetadata = context.chatMetadata;

    if (!chatMetadata) {
        return { sceneStart: null, sceneEnd: null };
    }
    if (!chatMetadata.STMemoryBooks) {
        chatMetadata.STMemoryBooks = {};
    }

    // Always sync from currentSceneState to ensure immediate consistency
    // This handles the case where metadata hasn't been persisted yet due to debouncing
    chatMetadata.STMemoryBooks.sceneStart = currentSceneState.start ?? chatMetadata.STMemoryBooks.sceneStart ?? null;
    chatMetadata.STMemoryBooks.sceneEnd = currentSceneState.end ?? chatMetadata.STMemoryBooks.sceneEnd ?? null;

    return chatMetadata.STMemoryBooks;
}

/**
 * GROUP CHAT SUPPORT: Save metadata for current context (group or single character)
 * Handles both group chat and single character chat metadata saving.
 */
export function saveMetadataForCurrentContext() {
    // Both group chats and single chats use chat_metadata as the authoritative source
    // SillyTavern persists it to the current chat file's metadata header.
    saveMetadataDebounced();
}

// Helper to get highest memory processed
export function getHighestMemoryProcessed() {
  const markers = getSceneMarkers();
  const v = markers?.highestMemoryProcessed;
  return Number.isFinite(v) ? v : null;
}

/**
 * Atomically set both scene markers (start and end) and keep cache consistent.
 * This avoids stale currentSceneState overwriting freshly-set metadata.
 */
export function setSceneRange(startId, endId) {
    const markers = getSceneMarkers();

    // Normalize to numbers
    const s = Number(startId);
    const e = Number(endId);

    // Update both metadata and cache simultaneously
    markers.sceneStart = s;
    markers.sceneEnd = e;
    currentSceneState.start = s;
    currentSceneState.end = e;

    // Persist the range used by explicit collection.
    saveMetadataForCurrentContext();
}

/**
 * Clear scene markers
 */
export function clearScene() {

    const markers = getSceneMarkers();

    // Clear both metadata and cache simultaneously
    markers.sceneStart = null;
    markers.sceneEnd = null;
    currentSceneState.start = null;
    currentSceneState.end = null;
    
    // Persist cleared selection.
    saveMetadataForCurrentContext();
}

/**
 * Validate scene markers after message changes
 */
export function validateSceneMarkers() {
    const markers = getSceneMarkers();

    let hasChanges = false;
    
    // Check if markers are within chat bounds
    const chatLength = chat.length;

    // If no messages exist, clear markers and exit
    if (chatLength === 0) {
        if (markers.sceneStart !== null || markers.sceneEnd !== null) {
            markers.sceneStart = null;
            markers.sceneEnd = null;
            hasChanges = true;
        }
    } else {
        // Lower bound clamps
        if (markers.sceneStart !== null && markers.sceneStart < 0) {
            markers.sceneStart = null;
            hasChanges = true;
        }
        
        if (markers.sceneEnd !== null && markers.sceneEnd < 0) {
            markers.sceneEnd = null;
            hasChanges = true;
        }

        // Upper bounds
        if (markers.sceneStart !== null && markers.sceneStart >= chatLength) {
            markers.sceneStart = null;
            hasChanges = true;
        }
        
        if (markers.sceneEnd !== null && markers.sceneEnd >= chatLength) {
            // For end marker, try to fall back to last message
            markers.sceneEnd = chatLength - 1;
            hasChanges = true;
        }
        
        // Ensure start <= end (start = end is valid for single message)
        if (markers.sceneStart !== null && markers.sceneEnd !== null && markers.sceneStart > markers.sceneEnd) {
            markers.sceneStart = null;
            markers.sceneEnd = null;
            hasChanges = true;
        }
    }
    
    if (hasChanges) {
        currentSceneState.start = markers.sceneStart;
        currentSceneState.end = markers.sceneEnd;
        saveMetadataForCurrentContext();
        
    }
}

/**
 * Handle message deletion events
 */
export function handleMessageDeletion(deletion, settings) {
    const start = Number(typeof deletion === 'object' ? deletion?.start : deletion);
    const count = Number(typeof deletion === 'object' ? deletion?.count : 1);
    if (!Number.isInteger(start) || start < 0 || !Number.isInteger(count) || count < 1) return;
    const end = start + count - 1;
    const markers = getSceneMarkers();
    const oldStart = markers.sceneStart ?? null;
    const oldEnd = markers.sceneEnd ?? null;
    const adjust = value => {
        if (value == null) return null;
        if (value < start) return value;
        if (value > end) return value - count;
        return null;
    };
    let newStart = adjust(oldStart);
    let newEnd = adjust(oldEnd);
    const chatLength = chat.length;
    if (chatLength === 0 || (newStart != null && newEnd != null && newStart > newEnd)) {
        newStart = null;
        newEnd = null;
    } else {
        if (newStart != null && newStart >= chatLength) newStart = null;
        if (newEnd != null && newEnd >= chatLength) newEnd = chatLength - 1;
    }

    // Persist and update if changed
    const hasChanges = (newStart !== markers.sceneStart) || (newEnd !== markers.sceneEnd);
    if (hasChanges) {
        markers.sceneStart = newStart;
        markers.sceneEnd = newEnd;
        currentSceneState.start = newStart;
        currentSceneState.end = newEnd;
        saveMetadataForCurrentContext();

        {
            const cleared = (oldStart != null && newStart == null) || (oldEnd != null && newEnd == null);
            toastr.warning(
                cleared
                    ? translate('Scene marker cleared due to message deletion.', 'STMemoryBooks_Toast_SceneMarkerCleared')
                    : translate('Scene markers adjusted due to message deletion.', 'STMemoryBooks_Toast_SceneMarkersAdjusted'),
                'STMemoryBooks',
            );
        }
    }

    // Always validate the markers after any deletion
    validateSceneMarkers();
}

/**
 * Get scene data with message excerpts
 * @param {Object} [options] - Scene preview options
 * @param {boolean} [options.includeHiddenMessages=false] - Include hidden messages when estimating the post-unhide scene
 */
export async function getSceneData({ includeHiddenMessages = false } = {}) {
    const markers = getSceneMarkers();
    
    if (markers.sceneStart === null || markers.sceneEnd === null) {
        return null;
    }
    
    const startMessage = chat[markers.sceneStart];
    const endMessage = chat[markers.sceneEnd];
    
    if (!startMessage || !endMessage) {
        return null;
    }
    
    const getExcerpt = (message) => {
        const content = message.mes || '';
        return content.length > 100 ? content.substring(0, 100) + '...' : content;
    };

    // Build a temporary compiled scene for consistent token estimation
    try {
        const tempRequest = createSceneRequest(markers.sceneStart, markers.sceneEnd);
        const tempCompiled = compileScene(tempRequest, { includeHiddenMessages });
        const estimatedTokens = await estimateTokenCount(tempCompiled);
        const hiddenMessageCount = tempCompiled.metadata.hiddenMessagesSkipped;
        const totalMessageCount = tempCompiled.metadata.totalRequestedRange;
        
        return {
            sceneStart: markers.sceneStart,
            sceneEnd: markers.sceneEnd,
            startExcerpt: getExcerpt(startMessage),
            endExcerpt: getExcerpt(endMessage),
            startSpeaker: startMessage.name || 'Unknown',
            endSpeaker: endMessage.name || 'Unknown',
            messageCount: totalMessageCount,
            hasMostlyHiddenMessages: hiddenMessageCount > totalMessageCount / 2,
            estimatedTokens
        };
    } catch (e) {
        console.warn('STMemoryBooks-SceneManager: getSceneData failed:', e);
        try {
            const msg = e?.message || '';
            if (msg.includes('No visible messages')) {
                toastr?.error?.(
                    translate(
                        'The selected range contains only hidden messages. Run /unhide X-Y for that range in chat, then collect again.',
                        'STMemoryBooks_NoVisibleMessages'
                    ),
                    'STMemoryBooks',
                    {
                        timeOut: 0,
                        extendedTimeOut: 0,
                        tapToDismiss: true,
                        closeButton: true,
                    }
                );
            }
        } catch {}
        return null;
    }
}

/**
 * Update scene state cache
 */
export function updateSceneStateCache() {
    const markers = getSceneMarkers();
    currentSceneState.start = markers.sceneStart;
    currentSceneState.end = markers.sceneEnd;
}
