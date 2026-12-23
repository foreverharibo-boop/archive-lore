// SPDX-License-Identifier: AGPL-3.0-only
export function createStatePanel(manager,{confirm,review,types,assertCurrent=()=>{}}) {
    const openedBook=manager.book?.(),checkChat=assertCurrent;
    assertCurrent=()=>{checkChat();if(manager.bookScoped && manager.book()!==openedBook)throw Error('연결 로어북이 바뀌었어요. 상태 인덱스를 다시 열어 주세요.');};
    const root=document.createElement('section');
    root.style.cssText='text-align:left;overflow-wrap:anywhere;min-width:0';
    const add=(parent,tag,text='')=>{const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;};
    add(root,'h3','상태 인덱스');
    const enable=add(root,'label');enable.className='checkbox_label';
    enable.style.cssText='display:flex;align-items:center;gap:.5em';
    const toggle=add(enable,'input');toggle.type='checkbox';toggle.checked=manager.enabled();
    add(enable,'span',manager.bookScoped?'이 로어북에서 사용':'이 채팅에서 사용');
    if(manager.bookScoped)add(root,'small',manager.book());
    const management=add(root,'details');
    management.style.margin='.75em 0';
    add(management,'summary','분석·백업 관리');
    const tools=add(management,'div');tools.style.cssText='display:flex;flex-wrap:wrap;gap:.5em;margin:.75em 0';
    const status=add(root,'p');status.setAttribute('role','status');
    const draftActions=add(root,'div');
    const search=add(root,'input');search.type='search';search.placeholder='이름·상태 검색';search.className='text_pole';
    const results=add(root,'div');
    const cancel=add(tools,'button','분석 중단');cancel.className='menu_button';cancel.onclick=()=>manager.cancel();
    let busy=false, disposed=false, paintEpoch=0, editing=null, offered=null;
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
        if (!await confirm(options.resume?
            '중단된 작업에서 아직 확인하지 못한 원문 구간을 다시 분석할까요?':options.personOnly?
            '인물 상태를 다시 분석할까요? 초안을 적용하면 기존 인물 목록이 선택한 항목으로 교체돼요.':options.rebuild?
            '현재 상태 인덱스를 다시 분석해 바꿀까요? AI 호출 비용이 발생할 수 있어요.':options.findMissing?
            '이미 분석한 원문도 다시 읽고 빠진 인물 상태를 추가할까요? AI 호출 비용이 발생할 수 있어요.':
            '연결된 로어북을 상태 분석할까요? AI 호출 비용이 발생할 수 있어요.')) return;
        assertCurrent();
        const result=await manager.run({...options,stage:true,progress:(done,total)=>{status.textContent='상태 분석 '+done+' / '+total;sync();}});
        status.textContent=manager.document().error || '상태 분석 완료 · '+result+'개 원문 구간';
    }
    button(tools,'기존 로어북으로 상태 인덱스 생성',()=>build({}));
    button(tools,'누락된 상태 갱신',()=>build({findMissing:true}));
    const resume=button(tools,'중단된 작업 이어하기',()=>build({resume:true}));
    button(tools,'인물 상태 다시 분석',()=>build({rebuild:true,personOnly:true}));
    button(tools,'초기화',async()=>{if(await confirm(manager.bookScoped?'이 로어북의 상태 인덱스를 초기화할까요? 같은 로어북을 쓰는 모든 채팅에 적용돼요.':'이 채팅의 상태 인덱스를 초기화할까요?')){assertCurrent();await manager.reset();}});
    button(tools,'백업 내보내기',()=>{
        const url=URL.createObjectURL(new Blob([manager.backup()],{type:'application/json'}));
        const link=document.createElement('a');link.href=url;link.download='archive-lore-state-index.json';link.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
    const upload=add(root,'input');upload.type='file';upload.accept='.json,application/json';upload.hidden=true;
    button(tools,'백업 복원',()=>upload.click());
    upload.onchange=()=>void perform(async()=>{
        const file=upload.files[0];upload.value='';
        if (file&&await confirm(manager.bookScoped?'이 로어북의 상태 인덱스를 백업으로 복원할까요? 같은 로어북을 쓰는 모든 채팅에 적용돼요.':'이 채팅의 상태 인덱스를 백업으로 복원할까요?')) {
            const raw=await file.text();
            assertCurrent();
            await manager.restore(raw);
        }
    });
    toggle.onchange=()=>void perform(()=>manager.toggle(toggle.checked));
    function sync(){
        cancel.style.display=manager.busy()?'':'none';
        const task=manager.document().task;
        resume.style.display=task&&!task.ready?'':'none';
    }
    async function offerDraft(task) {
        if(disposed || !review || !task?.ready || offered===task || manager.busy()) return false;
        offered=task;
        if(manager.wasOffered?.(task))return false;
        const draft=await manager.resolve({includeDisabled:true,previewRebuild:true});
        if(disposed || draft.doc.task!==task || !draft.states.length)return false;
        assertCurrent();
        const {content,checked}=createStateDraftSelection(draft.states,'',task.personOnly);
        if(!await review(content) || disposed)return false;
        assertCurrent();
        const ids=checked();
        if(!ids.length)return false;
        const count=await manager.applyDraft(task,ids);
        status.textContent=`선택한 상태 ${count}개를 적용했어요.`;
        return true;
    }
    async function paint(){
        if(disposed)return;
        assertCurrent();
        const epoch=++paintEpoch;
        const view=await manager.resolve({includeDisabled:true});
        if(epoch!==paintEpoch)return;
        if(await offerDraft(view.doc.task))return paint();
        if(disposed || epoch!==paintEpoch)return;
        results.replaceChildren();
        draftActions.replaceChildren();
        if(view.doc.error&&!status.textContent)status.textContent=view.doc.error;
        if(view.doc.task?.rebuild && !view.doc.task.ready){
            add(draftActions,'p','아래는 현재 저장된 상태예요. 분석이 끝나면 적용할 항목을 선택할 수 있어요.');
            if(!manager.busy())button(draftActions,'남은 구간 이어하기',()=>build({resume:true}));
        }
        if(view.reviewCount) {
            add(results,'p',`지속 여부를 다시 확인할 이전 기록 ${view.reviewCount}개가 있어요. 현재 상태에서 보류 중이에요.`);
            button(results,'인물 상태 다시 분석',()=>build({rebuild:true,personOnly:true}));
        }
        const needle=search.value.trim().toLowerCase();
        const rows=view.states.filter(state=>!needle||[state.subject,state.facet,state.description,state.status,...state.aliases,...Object.values(state.ko || {})].join(' ').toLowerCase().includes(needle));
        if(!rows.length)add(results,'p','표시할 상태가 없어요.');
        if(rows.length){
            const group=add(results,'section');
            for(const state of rows){
                const card=add(group,'article');
                card.style.cssText='padding:.7em .25em;border-bottom:1px solid var(--SmartThemeBorderColor)';
                const display={...state,...Object.fromEntries(Object.entries(state.ko || {}).filter(([,text])=>text))};
                add(card,'strong',display.subject+' · '+display.status);
                add(card,'p',display.description).style.whiteSpace='pre-wrap';
                if(editing!==state.id){
                    button(card,'수정',()=>{editing=state.id;});
                    continue;
                }
                const editor=add(card,'section');
                const switchLanguage=add(editor,'button','영어 원문 수정');
                switchLanguage.type='button';switchLanguage.className='menu_button';
                const labels={subject:'제목',status:'상태',description:'내용'};
                const fields=Object.fromEntries(Object.entries({subject:120,status:140,description:340}).map(([key,max])=>{
                    const label=add(editor,'label');
                    const caption=add(label,'span');
                    const field=add(label,key==='description'?'textarea':'input');
                    field.className='text_pole';field.maxLength=max;
                    return [key,{caption,field}];
                }));
                const hint=add(editor,'small');
                hint.style.display='block';
                let language='ko';
                const drafts={ko:{...display},en:{...state}};
                const readFields=()=>Object.fromEntries(Object.entries(fields).map(([key,{field}])=>[key,field.value]));
                const showFields=()=>{
                    const isKorean=language==='ko';
                    for(const [key,{caption,field}] of Object.entries(fields)){
                        caption.textContent=(isKorean?'한국어 ':'영어 ')+labels[key];
                        if(isKorean)field.maxLength={subject:120,status:140,description:340}[key];
                        else field.removeAttribute('maxlength');
                        field.value=drafts[language][key];
                    }
                    switchLanguage.textContent=isKorean?'영어 원문 수정':'한국어로 수정';
                    hint.textContent=isKorean?'입력한 한국어는 그대로 표시하고, 영어 원문과 짧은 주입용 요약을 함께 갱신해요.':
                        '영어 원문을 보존하고 한국어 표시와 짧은 주입용 요약을 함께 갱신해요.';
                };
                switchLanguage.onclick=()=>{
                    if(busy)return;
                    drafts[language]=readFields();
                    language=language==='ko'?'en':'ko';
                    showFields();
                };
                showFields();
                button(editor,'수정 저장',async()=>{
                    const values=readFields();
                    hint.textContent='번역·주입용 요약을 만드는 중…';
                    try{
                        let saved;
                        if(language==='ko')saved=await manager.editKorean(state.id,values);
                        else saved=await manager.editEnglish(state.id,Object.fromEntries(Object.entries(values)
                            .map(([key,text])=>[key,text.trim().replace(/[<>]/g,' ')])));
                        status.textContent=saved?.compressed===false?'수정 내용을 저장했어요. 짧은 주입용 요약이 없어 최신 원문을 사용해요.':'원문과 주입용 요약을 저장했어요.';
                    }catch(error){
                        hint.textContent=error.message;
                        throw error;
                    }
                    editing=null;
                });
                button(editor,'취소',()=>{editing=null;});
                button(editor,'상태 삭제',async()=>{
                    if(await confirm('이 상태를 삭제할까요?')){assertCurrent();await manager.edit(state.id,{deleted:true});editing=null;}
                });
            }
        }
        sync();
    }
    search.oninput=()=>{editing=null;void paint().catch(error=>{status.textContent=error.message;});};
    let tracking=false;
    const unsubscribe=manager.subscribeProgress?.(progress=>{
        if(progress && manager.isCurrentProgress?.(progress)!==false){
            tracking=true;
            status.textContent=progress.total?`상태 분석 ${progress.done} / ${progress.total}`:'분석할 로어북 읽는 중…';
        }else if(tracking){
            tracking=false;
            status.textContent='';
            if(!busy)void paint().catch(error=>{status.textContent=error.message;});
        }
        sync();
    });
    root.dispose=()=>{disposed=true;unsubscribe?.();};
    sync();void paint().catch(error=>{status.textContent=error.message;});
    return root;
}

export function createStateDraftSelection(states,name='',personOnly=false) {
    const add=(parent,tag,text='')=>{const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;};
    const content=add(document.createDocumentFragment(),'section');
    content.style.cssText='text-align:left;overflow-wrap:anywhere';
    add(content,'h3','상태 갱신 초안');
    if(name)add(content,'p',name);
    if(personOnly)add(content,'p','기존 인물 목록을 선택한 항목으로 교체해요.');
    const selectors=[];
    const controls=add(content,'div');controls.style.cssText='display:flex;flex-wrap:wrap;gap:.5em';
    for(const [label,checked] of [['전체 선택',true],['전체 해제',false]]){
        const control=add(controls,'button',label);control.type='button';control.className='menu_button';
        control.onclick=()=>{for(const {checkbox} of selectors)checkbox.checked=checked;};
    }
    for(const state of states){
            const row=add(content,'label');row.className='checkbox_label';row.style.cssText='display:flex;align-items:flex-start;gap:.5em;margin:.5em 0';
            const checkbox=add(row,'input');checkbox.type='checkbox';checkbox.checked=true;
            const copy=add(row,'span');
            copy.style.setProperty('color','var(--SmartThemeBodyColor, inherit)','important');
            copy.style.setProperty('-webkit-text-fill-color','currentColor','important');
            add(copy,'strong',(state.ko?.subject||state.subject)+' · '+(state.ko?.status||state.status));
            add(copy,'div',state.ko?.description||state.description);
            selectors.push({id:state.id,checkbox});
    }
    return {content,checked:()=>selectors.filter(({checkbox})=>checkbox.checked).map(({id})=>id)};
}
