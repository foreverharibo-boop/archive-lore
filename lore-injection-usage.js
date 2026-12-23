// Archive Lore — AGPL-3.0-only.
// Count the managed constant entries separately from the recall budget.
export async function countCoreTokens(texts,count){
    const values=texts.filter(Boolean);
    if(!values.length)return 0;
    const sizes=await Promise.all(values.map(text=>count(text)));
    const combined=await count(values.join('\n\n'));
    if([...sizes,combined].some(value=>!Number.isFinite(value)||value<0))throw Error('상시 항목 토큰 수를 확인할 수 없어요.');
    return Math.max(combined,sizes.reduce((sum,value)=>sum+value,0));
}

export function formatInjectionUsage({tokens,coreTokens}={}){
    if(!Number.isFinite(tokens))return '기억 주입 사용량 미집계';
    const archive=`아카이브 ${tokens.toLocaleString()}토큰`;
    if(!Number.isFinite(coreTokens))return archive+' · 상시 항목 미집계';
    return `${archive} · 상시 항목 ${coreTokens.toLocaleString()}토큰 · 합계 ${(tokens+coreTokens).toLocaleString()}토큰 (기억 주입분)`;
}
