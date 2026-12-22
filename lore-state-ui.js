// SPDX-License-Identifier: AGPL-3.0-only
export function createStatePanel(manager,{confirm,types,assertCurrent=()=>{}}) {
    const root=document.createElement('section');
    root.style.cssText='text-align:left;overflow-wrap:anywhere;min-width:0';
    const add=(parent,tag,text='')=>{const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;};
    add(root,'h3','상태 인덱스');
    const enable=add(root,'label');enable.className='checkbox_label';
    enable.style.cssText='display:flex;align-items:center;gap:.5em';
    const toggle=add(enable,'input');toggle.type='checkbox';toggle.checked=manager.enabled();
    add(enable,'span','이 채팅에서 사용');
    const management=add(root,'details');
    management.style.margin='.75em 0';
    add(management,'summary','분석·백업 관리');
    const tools=add(management,'div');tools.style.cssText='display:flex;flex-wrap:wrap;gap:.5em;margin:.75em 0';
    const status=add(root,'p');status.setAttribute('role','status');
    const filter=add(root,'select');filter.setAttribute('aria-label','상태 유형');filter.className='text_pole';
    for(const [value,label] of Object.entries({'':'전체',...types})){const option=add(filter,'option',label);option.value=value;}
    const search=add(root,'input');search.type='search';search.placeholder='이름·상태 검색';search.className='text_pole';
    const results=add(root,'div');
    const cancel=add(tools,'button','분석 중단');cancel.className='menu_button';cancel.onclick=()=>manager.cancel();
    let busy=false, paintEpoch=0, page=0, opened=null;
    const pageSize=12;
    function button(parent,label,action) {
        const node=add(parent,'button',label);node.className='menu_button';node.type='button';
        node.onclick=()=>void perform(action);return node;
    }
    async function perform(action) {
        if (busy) return;
        busy=true;status.textContent='';
        try {assertCurrent();await action();await paint();}
        catch(error){status.textContent=error.name==='AbortError'?'분석을 중단했어요. 저장된 지점부터 이어갈 수 있어요.':error.message;}
        finally{busy=false;toggle.checked=manager.enabled();sync();}
    }
    async function build(options) {
        if (!await confirm(options.rebuild?
            '현재 상태 인덱스를 다시 분석해 바꿀까요? AI 호출 비용이 발생할 수 있어요.':
            '연결된 로어북을 상태 분석할까요? AI 호출 비용이 발생할 수 있어요.')) return;
        assertCurrent();
        const result=await manager.run({...options,progress:(done,total)=>{status.textContent='상태 분석 '+done+' / '+total;sync();}});
        status.textContent=manager.document().error || '상태 분석 완료 · '+result+'개 원문 구간';
    }
    button(tools,'기존 로어북으로 상태 인덱스 생성',()=>build({}));
    button(tools,'누락된 상태 갱신',()=>build({}));
    const resume=button(tools,'중단된 작업 이어하기',()=>build({resume:true}));
    button(tools,'전체 재구축',()=>build({rebuild:true}));
    button(tools,'초기화',async()=>{if(await confirm('이 채팅의 상태 인덱스를 초기화할까요?')){assertCurrent();await manager.reset();}});
    button(tools,'백업 내보내기',()=>{
        const url=URL.createObjectURL(new Blob([manager.backup()],{type:'application/json'}));
        const link=document.createElement('a');link.href=url;link.download='archive-lore-state-index.json';link.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
    const upload=add(root,'input');upload.type='file';upload.accept='.json,application/json';upload.hidden=true;
    button(tools,'백업 복원',()=>upload.click());
    upload.onchange=()=>void perform(async()=>{
        const file=upload.files[0];upload.value='';
        if (file&&await confirm('이 채팅의 상태 인덱스를 백업으로 복원할까요?')) {
            const raw=await file.text();
            assertCurrent();
            await manager.restore(raw);
        }
    });
    toggle.onchange=()=>void perform(()=>manager.toggle(toggle.checked));
    function sync(){
        cancel.style.display=manager.busy()?'':'none';
        resume.style.display=manager.document().task?'':'none';
    }
    async function paint(){
        assertCurrent();
        const epoch=++paintEpoch;
        const view=await manager.resolve({includeDisabled:true});
        if(epoch!==paintEpoch)return;
        results.replaceChildren();
        if(view.doc.error&&!status.textContent)status.textContent=view.doc.error;
        const needle=search.value.trim().toLowerCase();
        const rows=view.states.filter(state=>(!filter.value||state.type===filter.value) &&
            (!needle||[state.subject,state.facet,state.description,state.status,...state.aliases,...Object.values(state.ko || {})].join(' ').toLowerCase().includes(needle)));
        if(!rows.length)add(results,'p','표시할 상태가 없어요.');
        page=Math.min(page,Math.max(0,Math.ceil(rows.length/pageSize)-1));
        add(results,'small',rows.length+'개 상태');
        for(const state of rows.slice(page*pageSize,(page+1)*pageSize)){
            const card=add(results,'details');
            card.name='archive-lore-state-record';
            card.style.cssText='padding:.6em .25em;border-bottom:1px solid var(--SmartThemeBorderColor)';
            const view={...state,...Object.fromEntries(Object.entries(state.ko || {}).filter(([,text])=>text))};
            const headline=add(card,'summary',view.subject+' · '+view.status);
            headline.style.cursor='pointer';
            card.open=opened===state.id;
            card.addEventListener('toggle',()=>{
                if(card.open){
                    opened=state.id;
                    for(const other of results.children)if(other!==card && other.tagName==='DETAILS')other.open=false;
                }else if(opened===state.id)opened=null;
            });
            add(card,'small',types[state.type]+' · '+view.facet+' · '+(state.date||'메시지 #'+state.evidence.source.end));
            add(card,'p',view.description);
            const evidence=add(card,'details');
            add(evidence,'summary','변경 이력 ('+state.history.length+')');
            const history=add(evidence,'ul');
            const items=[...state.history].reverse();
            function appendEvidence(start){
              for(const change of items.slice(start,start+8)){
                add(history,'li',(change.date||'메시지 #'+change.evidence.source.end)+' · '+(change.ko?.status||change.status));
              }
            }
            appendEvidence(0);
            if(items.length>8){
                let next=8;
                const more=add(evidence,'button','이력 더 보기');more.className='menu_button';more.type='button';
                more.onclick=()=>{appendEvidence(next);next+=8;if(next>=items.length)more.remove();};
            }
            const editor=add(card,'details');
            add(editor,'summary','한국어 표시 편집');
            const label=add(editor,'label','화면에 표시할 상태');
            const input=add(label,'input');input.className='text_pole';input.value=view.status;input.maxLength=140;
            const description=add(editor,'textarea');description.className='text_pole';description.value=view.description;description.maxLength=340;description.setAttribute('aria-label','상태 설명');
            button(editor,'수정 저장',()=>manager.edit(state.id,{ko:{status:input.value.trim().replace(/[<>\r\n]/g,' ')||view.status,
                description:description.value.trim().replace(/[<>]/g,' ')},manual:true}));
            button(editor,'상태 삭제',async()=>{if(await confirm('이 상태를 삭제할까요?')){assertCurrent();await manager.edit(state.id,{deleted:true});}});
        }
        if(rows.length>pageSize){
            const navigation=add(results,'div');
            navigation.style.cssText='display:flex;gap:.5em;align-items:center;margin-top:.75em';
            button(navigation,'이전',()=>{page--;opened=null;}).disabled=page===0;
            add(navigation,'small',(page+1)+' / '+Math.ceil(rows.length/pageSize));
            button(navigation,'다음',()=>{page++;opened=null;}).disabled=(page+1)*pageSize>=rows.length;
        }
        sync();
    }
    filter.onchange=search.oninput=()=>{page=0;opened=null;void paint().catch(error=>{status.textContent=error.message;});};
    sync();void paint().catch(error=>{status.textContent=error.message;});
    return root;
}
