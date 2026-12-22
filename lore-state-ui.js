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
    const tools=add(root,'div');tools.style.cssText='display:flex;flex-wrap:wrap;gap:.5em;margin:1em 0';
    const status=add(root,'p');status.setAttribute('role','status');
    const filter=add(root,'select');filter.setAttribute('aria-label','상태 유형');filter.className='text_pole';
    for(const [value,label] of Object.entries({'':'전체',...types})){const option=add(filter,'option',label);option.value=value;}
    const search=add(root,'input');search.type='search';search.placeholder='이름·상태 검색';search.className='text_pole';
    const results=add(root,'div');
    const cancel=add(tools,'button','분석 중단');cancel.className='menu_button';cancel.onclick=()=>manager.cancel();
    let busy=false, paintEpoch=0;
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
            (!needle||[state.subject,state.facet,state.description,state.status,...state.aliases].join(' ').toLowerCase().includes(needle)));
        if(!rows.length)add(results,'p','표시할 상태가 없어요.');
        for(const state of rows){
            const card=add(results,'details');
            add(card,'summary',state.subject+' · '+state.status);
            add(card,'p',state.facet+' · '+(state.date||'메시지 #'+state.evidence.source.end));
            add(card,'p',state.description);
            add(card,'small',state.manual?'수동 수정 · 원본 연결 확인됨':'원본 연결 확인됨');
            const history=add(card,'ul');
            for(const change of state.history){
                const [book,uid]=JSON.parse(change.evidence.anchors[0].id);
                add(history,'li',(change.date||'#'+change.evidence.source.end)+' · '+change.status+' · '+book+' #'+uid+' · '+change.quote);
            }
            const label=add(card,'label','현재 상태');
            const input=add(label,'input');input.className='text_pole';input.value=state.status;input.maxLength=140;
            const description=add(card,'textarea');description.className='text_pole';description.value=state.description;description.maxLength=340;description.setAttribute('aria-label','상태 설명');
            button(card,'수정 저장',()=>manager.edit(state.id,{status:input.value.trim().replace(/[<>\r\n]/g,' ')||state.status,
                description:description.value.trim().replace(/[<>]/g,' '),manual:true}));
            button(card,'상태 삭제',async()=>{if(await confirm('이 상태를 삭제할까요?')){assertCurrent();await manager.edit(state.id,{deleted:true});}});
        }
        sync();
    }
    filter.onchange=search.oninput=()=>void paint().catch(error=>{status.textContent=error.message;});
    sync();void paint().catch(error=>{status.textContent=error.message;});
    return root;
}
