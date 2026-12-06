import { showArchiveDialog } from './lore-scoped-toast.js';
// Archive Lore — AGPL-3.0-only
import { normalizeSearchPolicy, normalizeAliases, resolveSearchPolicy, sentenceParts, hasExcludedWord, blockedMemoryWords } from './lore-search-policy.js';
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
    const title=t('Title','이름·서사 메모');dialog.setAttribute('aria-label',title);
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
    const help=make('p',t('Help','이름·별칭과 현재 상태를 한 묶음으로 관리합니다. 선택된 기억에 등록한 이름이 있으면 메모를 함께 전달합니다. 질문·대화·임베딩 검색 모두 적용되며, 같은 별칭이 있는 채팅 설정이 캐릭터 공통 설정보다 우선합니다.'),'al-muted');
    const noteList=make('div'),add=button(t('Add','대상 추가'),()=>{drafts[scope].subjects.push({id:makeId(),aliases:[],note:'',mentionOnly:false,enabled:true});render();[...noteList.querySelectorAll('[data-policy-aliases]')].at(-1)?.focus();});
    add.insertAdjacentHTML('afterbegin',loreIcon('plus'));
    const scopeSection=make('section',null,'al-card al-policy-section'),noteSection=make('section',null,'al-policy-section');
    const noteHeading=make('div',null,'al-section-heading');noteHeading.append(make('span',title),add);
    const wordHelp=make('p',t('WordHelp','이름·별칭은 쉼표로 구분합니다: 블레이즈, Blaise. 대소문자·공백·하이픈은 구분하지 않습니다. 직접 언급 검색을 체크하면 이번 사용자 입력에 이름이 있을 때만 검색합니다. AI 답변이나 새 입력 없는 이어쓰기로는 허용되지 않습니다. 체크를 끄면 평소처럼 검색하고 메모만 연결합니다.'),'al-muted');
    scopeSection.append(scopeLabel,target);noteSection.append(noteHeading,help,wordHelp,noteList);
    const preview=make('pre',null,'al-policy-preview');preview.hidden=true;
    const status=make('p',null,'al-muted');status.setAttribute('role','status');
    function render(){
        noteList.replaceChildren();preview.hidden=true;
        if(!drafts[scope].subjects.length)noteList.append(make('p',t('Empty','대상을 추가해 이름과 메모를 함께 등록하세요.'),'al-muted'));
        for(const subject of drafts[scope].subjects){
            const row=make('div',null,'al-card al-policy-note'),controls=make('div',null,'al-actions al-between');row.dataset.policySubject='';
            const label=make('label',null,'al-check'),enabled=make('input');enabled.type='checkbox';enabled.checked=subject.enabled;enabled.onchange=()=>subject.enabled=enabled.checked;
            label.append(enabled,make('span',t('Enabled','사용')));
            controls.append(label);
            const actions=make('div',null,'al-actions al-policy-note-actions');
            actions.append(button(t('Delete','삭제'),()=>{drafts[scope].subjects=drafts[scope].subjects.filter(item=>item!==subject);render();}));
            const fields=make('div',null,'al-fields');
            const aliases=make('input',null,'text_pole');aliases.type='text';aliases.dataset.policyAliases='';aliases.value=Array.isArray(subject.aliases)?subject.aliases.join(', '):subject.aliases;aliases.spellcheck=false;
            const names=make('label',t('Names','이름·별칭'),'al-field');names.append(aliases);
            const text=make('textarea',null,'text_pole');text.rows=3;text.value=subject.note;text.setAttribute('aria-label',t('Note','서사 메모'));text.oninput=()=>subject.note=text.value;
            const noteLabel=make('label',t('Note','서사 메모'),'al-field');noteLabel.append(text);
            const mentionLabel=make('label',null,'al-check al-policy-mention'),mention=make('input');mention.type='checkbox';mention.dataset.policyMention='';mention.checked=subject.mentionOnly;mention.onchange=()=>subject.mentionOnly=mention.checked;
            mentionLabel.append(mention,make('span',t('MentionOnly','내 입력에 직접 언급할 때만 검색')));
            const legacy=make('p',t('Legacy','이름 없는 기존 메모는 질문·대화 검색에서 기존 방식으로 참고합니다. 이름을 입력하면 선택된 기억에 자동 연결됩니다.'),'al-muted');legacy.hidden=!subject.legacy || !!normalizeAliases(subject.aliases).length;
            aliases.oninput=()=>{subject.aliases=aliases.value;legacy.hidden=!subject.legacy || !!normalizeAliases(subject.aliases).length;};
            fields.append(names,noteLabel,mentionLabel);row.append(controls,fields,legacy,actions);noteList.append(row);
        }
    }
    select.onchange=()=>{scope=select.value;status.textContent='';render();};
    const previewButton=button(t('Preview','걸러질 문장 미리보기'),async()=>{
        previewButton.disabled=true;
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
        save.disabled=true;select.disabled=true;
        try{
            const policy=normalizeSearchPolicy(drafts[scope]);
            if(policy.subjects.some(row=>row.enabled && !row.legacy && !row.aliases.length && (row.note.trim() || row.mentionOnly)))throw Error(t('NameRequired','메모를 연결할 이름·별칭을 입력해 줘.'));
            snapshot=await api.searchPolicy.save(snapshot,scope,policy);drafts[scope]=structuredClone(snapshot[scope]);status.textContent=t('Saved','저장했습니다. 다음 검색부터 적용됩니다.');render();
        }catch(error){api.error(error);}finally{save.disabled=false;select.disabled=false;}
    });
    const actions=make('div',null,'al-actions al-between');actions.append(previewButton,save);footer.append(actions,status);
    noteSection.append(preview);body.append(scopeSection,noteSection);
    dialog.append(header,body,footer);document.body.append(dialog);
    if(globalThis.archiveLoreFork)applyNativeTheme(dialog,globalThis.archiveLoreMemoryBooks?.settings());
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});render();showArchiveDialog(dialog);return dialog;
}
