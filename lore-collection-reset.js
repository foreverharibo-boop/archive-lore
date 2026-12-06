// Archive Lore — AGPL-3.0-only. Explicit selection; never delete a book or chat text.
import { isRollbackBaseMemory, getRollbackEntryRange, fingerprintRollbackEntry } from './memoryRollback.js';

const itemId=(book,key)=>JSON.stringify([book,String(key)]);
const summary=entry=>entry?.stmbSummary===true || entry?.stmbArc===true;
const sources=entry=>Array.isArray(entry?.stmbSourceEntryUids)?entry.stmbSourceEntryUids.map(String):[];

function matchesSideHistoryChatKey(stored,{chatId,chatKey}) {
    if(!stored || stored===chatKey)return true;
    // Side history stores a JSON tuple; the job/progress key uses colons.
    // Parse the tuple rather than splitting names, which may contain colons.
    try {
        const ref=JSON.parse(stored);
        return Array.isArray(ref) && ref.length===3 && ['character','group'].includes(ref[0])
            && ref.every(value=>typeof value==='string' && value.trim())
            && ref[2]===chatId && `${ref[0]}:${ref[1]}:${ref[2]}`===chatKey;
    } catch { return false; }
}

export function collectionResetInventory(books,{chatId,chatKey}) {
    if(!chatId || !chatKey)throw Error('초기화할 채팅을 확인할 수 없어.');
    const items=[],excluded=[];
    for(const {name,data} of books) {
        if(name.startsWith('weave-kit/'))continue;
        const entries=Object.entries(data.entries || {});
        const owned=new Set();
        const byUid=new Map(entries.map(([key,e])=>[String(e.uid??key),[key,e]])),backlinks=new Map();
        for(const [key,e] of entries) {
            const parent=String(e.disabledBySummaryId??e.disabledByArcId??'');if(!parent)continue;
            if(!backlinks.has(parent))backlinks.set(parent,[]);backlinks.get(parent).push(String(e.uid??key));
        }
        const add=(key,entry,kind)=>{
            const uid=String(entry.uid??key);owned.add(uid);
            items.push({id:itemId(name,key),book:name,key,uid,kind,title:String(entry.comment || '제목 없음'),
                range:getRollbackEntryRange(entry),summary:summary(entry)});
        };
        for(const [key,entry] of entries) {
            const h=entry.STMB_sidePromptHistory,s=entry.STMB_sidePromptRegeneration;
            if(entry.STMB_chatKey && entry.STMB_chatKey!==chatKey)continue;
            if(isRollbackBaseMemory(entry) && entry.STMB_chatId===chatId && !h?.templateKey && !s?.templateKey){add(key,entry,'memory');continue;}
            if(!h?.templateKey && !s?.templateKey)continue;
            const identities=[entry.STMB_chatId,h?.chatId,s?.chatId].filter(Boolean);
            if(identities.length && identities.every(id=>id===chatId) && matchesSideHistoryChatKey(h?.chatKey,{chatId,chatKey}))add(key,entry,'side');
        }
        // Older summaries lack chat identity. Accept only a complete source chain
        // entirely owned by this chat; mixed/unknown summaries stay protected.
        let changed=true;
        while(changed) {
            changed=false;
            for(const [key,entry] of entries) {
                const uid=String(entry.uid??key);
                if(!summary(entry) || owned.has(uid) || (entry.STMB_chatId && entry.STMB_chatId!==chatId))continue;
                const refs=new Set([...sources(entry),...(backlinks.get(uid) || [])]);
                if(refs.size && [...refs].every(ref=>owned.has(ref) && byUid.has(ref))) {add(key,entry,'memory');changed=true;}
            }
        }
        for(const [key,entry] of entries) {
            if(owned.has(String(entry.uid??key)))continue;
            const h=entry.STMB_sidePromptHistory,s=entry.STMB_sidePromptRegeneration;
            if(entry.STMB_chatId===chatId || (!entry.STMB_chatId && (entry.stmemorybooks || summary(entry) || entry.archiveLore?.source || h?.templateKey || s?.templateKey))) {
                const conflict=[entry.STMB_chatId,h?.chatId,s?.chatId].filter(Boolean).some(id=>id!==chatId)
                    || (entry.STMB_chatKey && entry.STMB_chatKey!==chatKey)
                    || !matchesSideHistoryChatKey(h?.chatKey,{chatId,chatKey});
                excluded.push({id:itemId(name,key),book:name,key,uid:String(entry.uid??key),title:String(entry.comment || key),
                    kind:h?.templateKey || s?.templateKey || entry.archiveLore?.sideCategory?'side':'memory',
                    range:getRollbackEntryRange(entry),summary:summary(entry),unverified:true,selectable:!conflict,
                    preview:String(entry.content || '').slice(0,500)});
            }
        }
    }
    return {items,excluded};
}

export function planCollectionReset(books,identity,selectedIds,{allowUnverified=false}={}) {
    const inventory=collectionResetInventory(books,identity);
    const items=[...inventory.items,...(allowUnverified?inventory.excluded.filter(item=>item.selectable):[])];
    const wanted=new Set(selectedIds),known=new Set(items.map(i=>i.id));
    if([...wanted].some(id=>!known.has(id)))throw Error('선택한 항목의 소속이나 내용이 변경됐어. 목록을 다시 열어 줘.');
    const selected=items.filter(item=>wanted.has(item.id));
    const records=books.flatMap(({name,data})=>Object.entries(data.entries || {}).map(([key,entry])=>({book:name,key,entry,uid:String(entry.uid??key),id:itemId(name,key)})));
    const required=new Set(),byUid=new Map(),canonicalGroups=new Map(),inclusionGroups=new Map();
    const addGroup=(map,key,record)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(record);};
    const need=record=>{if(record && !wanted.has(record.id))required.add(`${record.entry.comment || record.uid} (${record.book})`);};
    for(const record of records) {
        const e=record.entry;byUid.set(itemId(record.book,record.uid),record);
        const canonical=e.STMB_canonicalLorebook && e.STMB_canonicalEntryUid!=null
            ? itemId(e.STMB_canonicalLorebook,e.STMB_canonicalEntryUid) : itemId(record.book,record.uid);
        addGroup(canonicalGroups,canonical,record);
        if(e.STMB_inclusionGroup)addGroup(inclusionGroups,e.STMB_inclusionGroup,record);
    }
    for(const map of [canonicalGroups,inclusionGroups])for(const group of map.values()) {
        if(group.some(record=>wanted.has(record.id)))for(const record of group)need(record);
    }
    for(const record of records) {
        for(const uid of sources(record.entry)) {
            const source=byUid.get(itemId(record.book,uid));
            if(source && wanted.has(source.id))need(record);
        }
        const parent=byUid.get(itemId(record.book,record.entry.disabledBySummaryId??record.entry.disabledByArcId??''));
        if(parent) {
            if(wanted.has(record.id))need(parent);
            if(wanted.has(parent.id))need(record);
        }
    }
    if(required.size)throw Error('연결된 사본·통합 기록도 함께 선택해 줘. 다른 채팅 소속이거나 소속을 확인할 수 없는 항목은 자동 삭제하지 않아: '+[...required].join(', '));
    const states=[];
    for(const {name,data:originalData} of books) {
        const deleting=selected.filter(item=>item.book===name);if(!deleting.length)continue;
        const data=structuredClone(originalData);
        for(const item of deleting)delete data.entries[item.key];
        if(fingerprintRollbackEntry(data)!==fingerprintRollbackEntry(originalData))states.push({name,originalData,data});
    }
    return {states,rows:selected};
}

export function createCollectionResetForm({inventory,previous,suggestedStart=0,length,reason='',missing=[],document:doc=globalThis.document}) {
    const node=doc.createElement('div');node.className='al-collection-reset';
    const title=doc.createElement('h3');title.textContent='수집 복구·초기화';
    const element=(tag,className,text)=>{const el=doc.createElement(tag);el.className=className;if(text!==undefined)el.textContent=text;return el;};
    const note=doc.createElement('p');note.textContent=[reason,
        '이 채팅에서 초기화할 항목을 선택하세요. 모든 항목을 삭제해도 로어북 파일과 연결은 유지됩니다. 사이드 프롬프트 설정·대화 원문은 삭제하지 않습니다.',
        '남겨 둔 기억과 같은 범위를 다시 수집하면 중복될 수 있습니다.',
        missing.length?`없는 로어북: ${missing.join(', ')}. 수집 전에 저장할 로어북을 다시 선택해 주세요.`:''].filter(Boolean).join(' ');
    node.append(title,note);
    note.className='al-reset-note';
    const check=(parent,text,checked,id)=>{
        const label=doc.createElement('label'),input=doc.createElement('input');label.className='checkbox_label';
        input.type='checkbox';input.checked=checked;input.dataset.resetOption=id;label.append(input,doc.createTextNode(text));parent.append(label);return input;
    };
    const presets=doc.createElement('div');presets.className='al-range-actions al-reset-presets';node.append(presets);
    const recovery=element('section','al-reset-section');recovery.append(element('h4','','다시 수집할 위치'));node.append(recovery);
    const progress=check(recovery,'수집 완료 위치 복구',true,'progress');
    const pending=check(recovery,'이 채팅의 수집 위치 반영 대기 기록 정리',true,'pending');
    const unhide=check(recovery,'다시 수집할 범위의 메시지 숨김 해제',true,'unhide');
    const label=doc.createElement('label'),start=doc.createElement('input');
    label.textContent=`다시 수집할 첫 메시지 번호 (현재 완료: ${Number.isInteger(previous)?'#'+previous:'없음'}) `;
    start.type='number';start.min='0';start.max=String(length-1);start.step='1';start.value=String(Math.max(0,Math.min(suggestedStart,length-1)));start.className='text_pole';label.className='al-reset-start';label.append(start);recovery.append(label);
    const hint=doc.createElement('p');hint.className='al-reset-note';hint.textContent='0은 처음부터입니다. 이 번호는 수집 위치·숨김 범위에만 적용됩니다. 기억 삭제는 아래에서 별도로 선택하세요.';recovery.append(hint);
    const bookGroups=(parent,entries,render)=>{
        const books=new Map();for(const item of entries){if(!books.has(item.book))books.set(item.book,[]);books.get(item.book).push(item);}
        for(const [book,items] of books){
            const group=element('div','al-reset-book');group.append(element('div','al-reset-book-name',`로어북 · ${book}`));
            for(const item of items)render(group,item);parent.append(group);
        }
    };
    const recordRow=(parent,item,{legacy=false}={})=>{
        const row=element('div','al-reset-record'),label=element('label','checkbox_label al-reset-record-label');
        const input=doc.createElement('input');input.type='checkbox';input.checked=false;input.dataset.resetOption=item.id;
        // Keep the full stored title/book in the accessible name; simplify only the visible label.
        input.ariaLabel=legacy?`${item.title} · ${item.book}`:`${item.summary?'[통합] ':''}${item.title} · ${item.book}${item.range?` · #${item.range.start}–#${item.range.end}`:''}`;
        const body=element('span','al-reset-record-body');
        const displayTitle=item.kind==='side'?item.title.replace(/ \(STMB (?:SidePrompt|Plotpoints|Scoreboard|Tracker)\)$/u,''):item.title;
        body.append(element('span','al-reset-record-title',`${item.summary?'[통합] ':''}${displayTitle}`));
        if(item.range)body.append(element('span','al-reset-record-meta',item.range.start===item.range.end?`대화 #${item.range.start}`:`대화 #${item.range.start}–#${item.range.end}`));
        label.append(input,body);row.append(label);parent.append(row);return {input,row};
    };
    const controls=[],groups=[];
    for(const [kind,text] of [['memory','수집한 기억·통합 기억 삭제'],['side','수집한 사이드 기록 삭제']]) {
        const section=doc.createElement('section');section.className='al-reset-section';node.append(section);
        const entries=inventory.items.filter(item=>item.kind===kind),group=check(section,`${text} (${entries.length}개)`,false,kind);group.disabled=!entries.length;
        const details=doc.createElement('details'),summary=doc.createElement('summary');details.append(summary);section.append(details);
        const members=[];
        const sync=()=>{const count=members.filter(c=>c.checked).length;group.checked=members.length>0&&count===members.length;group.indeterminate=count>0&&!group.checked;summary.textContent=`항목별 선택 · ${count} / ${entries.length}개 선택`;};
        bookGroups(details,entries,(parent,item)=>{
            const {input}=recordRow(parent,item);
            members.push(input);controls.push({item,input});
            input.addEventListener('change',sync);
        });
        group.addEventListener('change',()=>{for(const input of members)input.checked=group.checked;sync();});groups.push({group,members,sync});sync();
    }
    const legacyControls=[];
    const legacy=inventory.excluded.filter(item=>item.selectable);
    let allowUnverified;
    if(legacy.length) {
        const section=element('section','al-reset-section');node.append(section);
        allowUnverified=check(section,`소속 미확인 옛 기록 직접 선택 (${legacy.length}개)`,false,'allowUnverified');
        const details=doc.createElement('details'),summary=doc.createElement('summary');summary.textContent='옛 기록 확인·선택';details.append(summary);section.append(details);
        const warning=doc.createElement('p');warning.textContent='이 채팅에서 수집한 기록인지 확인되지 않은 항목입니다. 다른 채팅과 공유하는 기록일 수 있으니 로어북 이름과 내용을 확인하고 직접 선택하세요. 위의 전체 초기화 버튼으로는 선택되지 않습니다.';details.append(warning);
        bookGroups(details,legacy,(parent,item)=>{
            const {input,row}=recordRow(parent,item,{legacy:true});input.disabled=true;legacyControls.push({item,input});
            const preview=doc.createElement('details'),label=doc.createElement('summary'),content=doc.createElement('p');
            preview.className='al-reset-preview';label.textContent='내용 미리보기 (최대 500자)';content.textContent=item.preview || '(빈 항목)';preview.append(label,content);row.append(preview);
        });
        allowUnverified.addEventListener('change',()=>{details.open=allowUnverified.checked;for(const {input} of legacyControls){input.disabled=!allowUnverified.checked;if(input.disabled)input.checked=false;}});
    }
    const protectedItems=inventory.excluded.filter(item=>!item.selectable);
    if(protectedItems.length) {
        const details=doc.createElement('details'),summary=doc.createElement('summary');summary.textContent=`소속 정보가 충돌해 제외한 항목 ${protectedItems.length}개`;details.append(summary);
        for(const item of protectedItems){const p=doc.createElement('p');p.textContent=`${item.title} · ${item.book}`;details.append(p);}node.append(details);
    }
    for(const [text,all] of [['위치·숨김만 복구',false],['이 채팅 수집 데이터 전체 초기화',true]]) {
        const button=doc.createElement('button');button.type='button';button.className='menu_button';button.textContent=text;
        button.addEventListener('click',()=>{progress.checked=pending.checked=unhide.checked=true;if(all)start.value='0';
            if(allowUnverified)allowUnverified.checked=false;for(const {input} of legacyControls){input.checked=false;input.disabled=true;}
            for(const {members,sync} of groups){for(const input of members)input.checked=all;sync();}});presets.append(button);
    }
    return {node,read:()=>({start:start.value.trim(),resetProgress:progress.checked,clearPending:pending.checked,unhide:unhide.checked,
        allowUnverified:allowUnverified?.checked===true,
        selectedIds:[...controls,...(allowUnverified?.checked?legacyControls:[])].filter(c=>c.input.checked).map(c=>c.item.id)})};
}
