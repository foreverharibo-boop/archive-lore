import { archiveToast as toastr } from './lore-scoped-toast.js';
// Archive Lore — AGPL-3.0-only. Presentation only: original actions retain their listeners.
export const FEATURE_GROUPS = [
    ['수집·자동화', '대화를 로어북 기억으로 저장합니다. 범위를 선택한 뒤 기억 수집을 눌러 주세요.', [
        ['al-native-collect','지금 수집','마지막 저장 위치 다음부터 현재 마지막 메시지까지 수집합니다.'],
        ['al-native-range','범위 지정·지난 대화 수집','시작·끝 번호를 지정하거나 긴 대화를 나누어 수집합니다.'],
        ['al-native-undo','직전 수집 되돌리기','추가된 기억·사이드를 로어북에서 삭제하고, 갱신된 사이드는 이전 내용으로 복원합니다.'],
        ['al-native-recover','수집 복구·초기화','수집 위치·대기 기록·숨김을 복구하거나, 이 채팅에서 수집한 기억·사이드를 선택해 초기화합니다.'],
        ['stmb-automatic-memories-settings','자동 수집·지난 대화 수집','메시지·토큰 기준으로 자동 수집하거나 지난 대화를 나누어 수집합니다.'],
    ]],
    ['기억 관리', '여러 기억을 통합하거나 개별 기억을 압축할 수 있습니다.', [
        ['al-native-consolidate','여러 기억 압축','선택한 로어북 항목들을 프롬프트에 따라 묶어 압축합니다.'],
        ['stmb-compact-review','개별 기억 압축','개별 기억을 간결하게 다듬고 결과를 검토합니다.'],
        ['stmb-consolidation-recovery','중단된 압축 복구','중단된 기억 압축 작업의 저장 상태를 확인합니다.'],
    ]],
    ['클립·사이드 기록', '장면 요약과 별도로 문구·주제·변화하는 상태를 관리합니다.', [
        ['stmb-side-prompts','사이드 프롬프트','관계·약속 등 기록의 프롬프트와 실행 조건을 설정합니다.'],
    ]],
    ['검색·주입', '저장된 기억을 찾아 다음 답변에 전달합니다. 수집과 별도로 설정할 수 있습니다.', [
        ['al-search-settings','검색·임베딩 설정','임베딩 키, 검색 방식, 참고 대화 수와 주입 상한을 설정합니다.'],
        ['al-search-tools','임베딩·주입 확인','남은 임베딩, 검색 미리보기, 최근 주입과 턴별 TXT 기록을 확인합니다.'],
    ]],
    ['화면·연결', '', [['al-preferences','로어북 연결·테마','기억을 저장할 로어북과 아카이브 로어 색상을 선택합니다.']]],
    ['프롬프트·고급 설정', '기억 수집에 사용할 프롬프트와 동작을 설정합니다.', [
        ['stmb-prompt-manager','기억 수집 프롬프트','새 기억을 요약할 형식과 기준을 편집합니다.'],
        ['stmb-arc-prompt-manager','통합 프롬프트','여러 기억을 아크 등으로 묶는 기준을 편집합니다.'],
        ['stmb-context-settings','AI에게 보여줄 자료','수집할 때 참고할 로어북·캐릭터 정보 등을 설정합니다.'],
        ['stmb-general-settings','일반·고급 설정','미리보기·분기·되돌리기 등 메모리북 기능을 설정합니다.'],
        ['stmb-delete-profile','선택한 수집 프로필 삭제','현재 선택한 수집 프로필을 삭제합니다.'],
        ['stmb-export-profiles','수집 프로필 내보내기','수집 프로필을 파일로 백업합니다.'],
        ['stmb-import-profiles','수집 프로필 가져오기','파일에서 수집 프로필을 가져옵니다.'],
        ['stmb-pending-progress','대기 중인 저장 확인','아직 완료되지 않은 기억 저장 기록을 확인합니다.'],
    ]],
];

const PANES = [
    ['collect','수집','새 대화는 지금 수집, 특정 대화는 범위 지정으로 저장합니다.',['al-native-collect','al-native-range','al-native-undo','al-native-recover']],
    ['records','저장된 기억','기억과 사이드 기록을 확인하고 정리합니다.',['stmb-side-prompts','al-search-tools','al-native-consolidate','stmb-compact-review','stmb-consolidation-recovery','stmb-pending-progress']],
    ['settings','설정','연결, 자동 수집과 프롬프트를 설정합니다.',['al-preferences','al-search-settings','stmb-automatic-memories-settings','stmb-prompt-manager','stmb-arc-prompt-manager','stmb-context-settings','stmb-general-settings','stmb-export-profiles','stmb-import-profiles','stmb-delete-profile']],
];

export function restoreFeatureButtons(root) {
    const home=root?.querySelector('.al-feature-home');if(!home)return;
    root.dataset.alHomeTab=home.dataset.tab || 'collect';
    for(const control of home.querySelectorAll('[data-al-original-container]'))root.querySelector('#'+control.dataset.alOriginalContainer)?.append(control);
    const store=root.querySelector('.al-control-store');
    if(store){
        for(const node of home.querySelectorAll('[data-al-source-node]')){node.removeAttribute('data-al-source-node');store.append(node);}
        for(const child of [...store.children])home.before(child);
        store.remove();
    }
    for(const id of ['stmb-scene','stmb-memory-status']){const el=home.querySelector('#'+id);if(el)home.before(el);}
    home.remove();
}

export function organizeMemoryBooks(root, actions = {}, explicitContent = null) {
    if (!root || root.querySelector('.al-feature-home')) return;
    const anchor=root.querySelector('#stmb-profile-select');if(!anchor)return;
    // The host popup's content node is authoritative; do not assume its CSS class.
    const content=explicitContent || anchor.closest('.popup-content') || root;
    const home=document.createElement('div');home.className='al-feature-home';
    const heading=content.querySelector('h2');if(heading){heading.removeAttribute('data-i18n');heading.textContent='Archive Lore';heading.classList.add('al-home-title');}
    const book=root.querySelector('#stmb-active-lorebook')?.textContent.trim();
    const progress=root.querySelector('#stmb-memory-status')?.textContent.match(/#(\d+)/)?.[1];
    // Shared handlers still read these source controls; they are never an alternate UI.
    const store=document.createElement('div');store.className='al-control-store';store.hidden=true;
    for(const child of [...content.children])if(child!==heading)store.append(child);
    content.append(home);
    if(actions['al-context-panel'])home.append(actions['al-context-panel']());
    const nav=document.createElement('nav');nav.className='al-home-tabs';nav.setAttribute('aria-label','아카이브 로어 메뉴');home.append(nav);
    const features=new Map(FEATURE_GROUPS.flatMap(g=>g[2]).map(f=>[f[0],f]));
    const panes=new Map();
    for(const [key,title,description,ids] of PANES){
        const tab=document.createElement('button');tab.type='button';tab.textContent=title;tab.dataset.homeTab=key;nav.append(tab);
        const pane=document.createElement('section');pane.className='al-home-pane';pane.dataset.homePane=key;
        const intro=document.createElement('p');intro.className='al-home-intro';intro.textContent=description;pane.append(intro);
        if(key==='settings' && actions['al-connection-panel']) pane.append(actions['al-connection-panel']());
        if(key==='collect' && !actions['al-context-panel']){
            const stats=document.createElement('div');stats.className='al-home-status';
            const status=document.createElement('strong');status.textContent=progress?'#'+progress+'까지 수집했습니다':'아직 수집한 대화가 없습니다';
            const target=document.createElement('small');target.textContent=book?'저장할 책 · '+book:'저장할 책은 수집할 때 선택할 수 있습니다';stats.append(status,target);pane.append(stats);
        }
        for(const id of ids){
            const [,label,help]=features.get(id);
            // Reuse the existing button and its handler instead of duplicating behavior.
            let control=store.querySelector('#'+id);
            if(!control && actions[id]){control=document.createElement('button');control.type='button';control.id=id;control.addEventListener('click',()=>Promise.resolve().then(actions[id]).catch(e=>toastr?.error(e.message,'Archive Lore')));}
            if(!control)continue;
            if(control.parentElement?.id)control.dataset.alOriginalContainer=control.parentElement.id;
            control.removeAttribute('data-i18n');control.className='menu_button interactable al-feature-button';control.textContent=label;
            if(control.tagName!=='BUTTON'){control.setAttribute('role','button');control.tabIndex=0;control.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();control.click();}});}
            const card=document.createElement('div');card.className='al-feature-card';const desc=document.createElement('small');desc.textContent=help;card.append(control,desc);pane.append(card);
        }
        panes.set(key,pane);home.append(pane);
    }
    const scene=store.querySelector('#stmb-scene');
    if(scene){const details=document.createElement('details');details.className='al-selected-scene';const label=document.createElement('summary');label.textContent='선택한 대화 범위 확인';details.append(label,scene);
        if(actions['al-native-clear']){const b=document.createElement('button');b.type='button';b.className='menu_button';b.textContent='선택 범위 지우기';b.onclick=actions['al-native-clear'];details.append(b);}panes.get('collect').append(details);}
    const storage=document.createElement('section');storage.className='al-home-settings-group';
    const storageTitle=document.createElement('h4');storageTitle.textContent='로어북 생성·인물 설정';storage.append(storageTitle);
    for(const id of ['stmb-manual-mode-enabled','stmb-manual-controls','stmb-narrator-mode-enabled','stmb-auto-create-lorebook','stmb-lorebook-name-template']){
        const control=store.querySelector('#'+id);if(!control)continue;
        const row=id==='stmb-manual-controls'?control:control.closest('.world_entry_form_control');
        if(row){row.dataset.alSourceNode='';storage.append(row);}
    }
    if(storage.children.length>1)panes.get('settings').append(storage);
    home.append(store);
    function select(key){
        if(!panes.has(key))key='collect';home.dataset.tab=key;root.dataset.alHomeTab=key;
        for(const [name,pane] of panes)pane.hidden=name!==key;
        for(const tab of nav.children)tab.setAttribute('aria-pressed',String(tab.dataset.homeTab===key));
    }
    for(const tab of nav.children)tab.onclick=()=>select(tab.dataset.homeTab);
    select(root.dataset.alHomeTab || 'collect');
}
