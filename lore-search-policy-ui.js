// Archive Lore — AGPL-3.0-only
import { normalizeSearchPolicy, resolveSearchPolicy, sentenceParts, hasExcludedWord, blockedMemoryWords } from './lore-search-policy.js';
import { makeId } from './lore-api.js';
import { applyNativeTheme } from './lore-native-preferences.js';
import { loreIcon } from './lore-icons.js';

export function openSearchPolicyEditor(api) {
    const t=(key,text)=>(api.translate || (value=>value))(text,`ArchiveLore_Policy_${key}`);
    let snapshot=api.searchPolicy.read(),scope='chat';
    const drafts={character:structuredClone(snapshot.character),chat:structuredClone(snapshot.chat)};
    const dialog=document.createElement('dialog');dialog.className='al-root al-dialog al-settings-dialog al-policy-dialog';
    const make=(tag,text,className)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(className)node.className=className;return node;};
    const button=(text,click)=>{const node=make('button',text,'al-button');node.type='button';node.onclick=click;return node;};
    const title=t('Title','서사 메모 · 직접 언급 검색');dialog.setAttribute('aria-label',title);
    const header=make('header'),body=make('div',null,'al-scroll'),footer=make('footer',null,'al-collection');
    const brand=make('span',null,'al-brand');brand.innerHTML=loreIcon('book');brand.append(make('span',title));
    const close=button('',()=>dialog.close());close.innerHTML=loreIcon('close');close.dataset.iconButton='';close.setAttribute('aria-label',t('Close','닫기'));close.title=t('Close','닫기');
    header.append(brand,close);
    const select=make('select',null,'text_pole');select.dataset.policyScope='';
    for(const [value,label] of [['chat',t('Chat','이 채팅에서만')],['character',t('Character','이 캐릭터의 모든 채팅')]]){
        const option=make('option',label);option.value=value;option.disabled=value==='character'&&!snapshot.characterKey;select.append(option);
    }
    const scopeLabel=make('label',t('Scope','적용 범위'),'al-field');scopeLabel.append(select);
    const target=make('p',snapshot.characterName+' · '+snapshot.chatName,'al-muted');
    const help=make('p',t('Help','서사 메모는 질문·대화 검색의 AI가 참고합니다. 충돌하면 채팅 메모가 우선하며, 선택한 기억에 필요한 메모만 함께 주입합니다. 일반 임베딩에는 메모를 적용하지 않습니다.'),'al-muted');
    const noteList=make('div'),add=button(t('Add','메모 추가'),()=>{drafts[scope].notes.push({id:makeId(),text:'',enabled:true});render();[...noteList.querySelectorAll('textarea')].at(-1)?.focus();});
    add.insertAdjacentHTML('afterbegin',loreIcon('plus'));
    const scopeSection=make('section',null,'al-card al-policy-section'),noteSection=make('section',null,'al-card al-policy-section'),wordSection=make('section',null,'al-policy-section');
    const noteHeading=make('div',null,'al-section-heading');noteHeading.append(make('span',t('Note','서사 메모')),add);
    scopeSection.append(scopeLabel,target);noteSection.append(noteHeading,help,noteList);
    const words=make('textarea',null,'text_pole');words.rows=4;words.dataset.policyWords='';words.spellcheck=false;
    const wordLabel=make('label',t('Words','직접 언급할 때만 검색 · 한 줄에 한 대상'),'al-field');wordLabel.append(words);
    const wordHelp=make('p',t('WordHelp','이번 사용자 입력에 이름이 나올 때만 관련 문장의 검색을 허용합니다. AI 답변은 확인하지 않으며, 새 입력 없는 이어쓰기는 허용하지 않습니다. 재생성은 원래 입력, 시뮬은 해당 요청·사용자 입력만 기준으로 합니다. 같은 대상의 별칭은 쉼표로 묶어 주세요: 민수, Min-su, Minsu. 대소문자·공백·하이픈을 무시한 부분 일치이며, 공통·채팅 설정을 합쳐 모든 검색 방식과 대상 책의 키워드 주입에 적용합니다. 원문·임베딩은 보존합니다.'),'al-muted');
    const preview=make('pre',null,'al-policy-preview');preview.hidden=true;
    const status=make('p',null,'al-muted');status.setAttribute('role','status');
    const sync=()=>{drafts[scope].mentionOnlyNames=words.value.split(/\r?\n/);};
    function render(){
        noteList.replaceChildren();words.value=drafts[scope].mentionOnlyNames.join('\n');preview.hidden=true;
        for(const note of drafts[scope].notes){
            const row=make('div',null,'al-policy-note'),controls=make('div',null,'al-actions al-between'),label=make('label',null,'al-check');
            const enabled=make('input');enabled.type='checkbox';enabled.checked=note.enabled;enabled.onchange=()=>note.enabled=enabled.checked;
            label.append(enabled,make('span',t('Enabled','사용')));
            const text=make('textarea',null,'text_pole');text.rows=3;text.value=note.text;text.setAttribute('aria-label',t('Note','서사 메모'));text.oninput=()=>note.text=text.value;
            controls.append(label,button(t('Delete','삭제'),()=>{sync();drafts[scope].notes=drafts[scope].notes.filter(item=>item!==note);render();}));row.append(controls,text);noteList.append(row);
        }
    }
    select.onchange=()=>{sync();scope=select.value;status.textContent='';render();};
    words.oninput=sync;
    const previewButton=button(t('Preview','걸러질 문장 미리보기'),async()=>{
        sync();previewButton.disabled=true;
        try{
            const current=api.searchPolicy.read();if(current.key!==snapshot.key)throw Error('채팅방이 바뀌었어. 설정창을 다시 열어 줘.');
            const policy=resolveSearchPolicy(drafts.character,drafts.chat);
            const blockedWords=blockedMemoryWords(policy,api.context?.().messages || []);
            const entries=await api.searchPolicy.preview(snapshot);
            const removed=entries.flatMap(entry=>sentenceParts(entry.content).filter(part=>hasExcludedWord(part,blockedWords)).map(text=>`${entry.label}\n${text.trim()}`));
            preview.textContent=removed.length?removed.slice(0,100).join('\n\n'):t('NoMatches','현재 대상 책에 제외될 문장이 없습니다.');
            if(removed.length>100)preview.textContent+='\n'+t('PreviewLimit','앞의 100개 문장만 표시합니다.');
            preview.hidden=false;
        }catch(error){api.error(error);}finally{previewButton.disabled=false;}
    });
    const save=button(t('Save','현재 범위 저장'),async()=>{
        sync();save.disabled=true;select.disabled=true;
        try{snapshot=await api.searchPolicy.save(snapshot,scope,normalizeSearchPolicy(drafts[scope]));drafts[scope]=structuredClone(snapshot[scope]);status.textContent=t('Saved','저장했습니다. 다음 검색부터 적용됩니다.');render();}
        catch(error){api.error(error);}finally{save.disabled=false;select.disabled=false;}
    });
    const actions=make('div',null,'al-actions al-between');actions.append(previewButton,save);footer.append(actions,status);
    wordSection.append(wordLabel,wordHelp,preview);body.append(scopeSection,noteSection,wordSection);
    dialog.append(header,body,footer);document.body.append(dialog);
    if(globalThis.archiveLoreFork)applyNativeTheme(dialog,globalThis.archiveLoreMemoryBooks?.settings());
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});render();dialog.showModal();return dialog;
}
