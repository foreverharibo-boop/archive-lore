// Archive Lore — AGPL-3.0-only.
// Keep old records readable, but never start or resume work for a group chat.
export function isGroupChatContext(context) {
    return !!(context?.isGroupChat || context?.groupId || context?.type === 'group' || context?.chatMode === 'group');
}

export function isGroupChatJob(job) {
    return isGroupChatContext(job?.chatRef)
        || String(job?.chatKey || '').startsWith('group:')
        || isGroupChatContext(job?.payload?.memoryBooksContext)
        || isGroupChatContext(job?.payload?.sceneContext)
        || isGroupChatContext(job?.payload?.compiledScene?.metadata);
}

export function assertSoloChat(context) {
    if (isGroupChatContext(context)) throw new Error('아카이브 로어는 개인 채팅에서 사용해 주세요.');
}
