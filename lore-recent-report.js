// SPDX-License-Identifier: AGPL-3.0-only
const reasons={legacy:'사건 출처 없는 기존 항목', 'invalid-bookmarks':'출처 표시 확인 필요',
    'partial-bookmarks':'출처가 확인된 일부 사건만 사용',
    'branch-cutoff':'분기 지점 이후이거나 분기 원문과 불일치',
    'other-chat':'다른 채팅의 기억','edited-memory':'저장 후 본문 변경',
    'changed-source':'출처 변경·삭제 또는 위치 확인 불가',visible:'숨겨지지 않은 사건',
    budget:'최근 사건 한도 초과',duplicate:'중복 사건'};
export function recentEventReport(recall,{includeBudgetExcluded=true}={}) {
    const units=(recall.units||[]).filter(u=>u.lane==='recent');
    const skipped=(recall.recentSkipped||[]).filter(row=>includeBudgetExcluded||row.reason!=='budget'),counts=new Map();
    for(const row of skipped)counts.set(row.reason,(counts.get(row.reason)||0)+1);
    const lines=[`최근 사건 ${units.length}개 · ${recall.recentTokens||0} / ${recall.recentLimit||0}토큰`];
    for(const unit of units)lines.push(`주입: ${unit.title} · ${unit.inherited?'이전 방 원본 ':''}#${unit.source.start}–${unit.source.end}`);
    for(const [reason,count] of counts)lines.push(`${reasons[reason]||reason}: ${count}개`);
    for(const row of skipped.filter(r=>r.reason==='budget'))lines.push(`제외: ${row.title} · #${row.source?.start}–${row.source?.end} · 단독 주입 ${row.requiredTokens}토큰`);
    return lines.join('\n');
}
