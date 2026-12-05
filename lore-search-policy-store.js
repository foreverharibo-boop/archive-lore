// Archive Lore — AGPL-3.0-only
import { normalizeSearchPolicy, resolveSearchPolicy } from './lore-search-policy.js';

export function createSearchPolicyStore(host) {
    function read() {
        const context=host.context();
        const characterKey=!context.groupId && context.avatar ? `character:${context.avatar}` : '';
        const policies=host.settings().characterSearchPolicies || {};
        return {key:context.key,characterKey,characterName:context.characterName || '',chatName:context.chatName || '',
            character:normalizeSearchPolicy(characterKey && Object.hasOwn(policies,characterKey) ? policies[characterKey] : undefined),
            chat:normalizeSearchPolicy(host.metadata().searchPolicy)};
    }
    function effective() { const snapshot=read(); return resolveSearchPolicy(snapshot.character,snapshot.chat); }
    async function save(snapshot,scope,value) {
        const current=read();
        if (!snapshot.key || current.key!==snapshot.key || current.characterKey!==snapshot.characterKey)
            throw Error('채팅방이 바뀌었어. 설정창을 닫고 현재 채팅에서 다시 열어 줘.');
        if (!['character','chat'].includes(scope) || (scope==='character' && !current.characterKey))
            throw Error('캐릭터 공통 메모는 1:1 캐릭터 채팅에서 설정해 줘. 그룹에서는 채팅별 설정을 사용할 수 있어.');
        if (JSON.stringify(current[scope])!==JSON.stringify(snapshot[scope]))
            throw Error('다른 창에서 이 설정이 바뀌었어. 창을 다시 열어 최신 내용을 확인해 줘.');
        if (host.busy()) throw Error('검색이나 답변 생성이 끝난 뒤 저장해 줘.');
        const policy=normalizeSearchPolicy(value);
        if(policy.subjects.some(row=>row.enabled && !row.legacy && !row.aliases.length && (row.note.trim() || row.mentionOnly)))
            throw Error('메모를 연결할 이름·별칭을 입력해 줘.');
        if (scope==='chat') await host.saveMetadata(policy);
        else await host.saveCharacter(current.characterKey,policy);
        host.invalidate();
        return {...snapshot,[scope]:policy};
    }
    return {read,effective,save};
}
