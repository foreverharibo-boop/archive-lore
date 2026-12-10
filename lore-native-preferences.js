import { refreshArchiveToastTheme } from './lore-scoped-toast.js';
// Archive Lore — AGPL-3.0-only. Legacy binding changes use the native lorebook picker.
import { createBookSourcePicker } from './lore-book-sources.js';
export const BOOK_MODES = [
    ['legacy','저장된 로어북 연결 사용'], ['chat','채팅 로어북 따라가기'],
    ['character','캐릭터의 월드 로어북 따라가기'], ['fixed','지정한 월드 로어북 계속 사용'],
];
export const PALETTES = [['default','실리태번 기본'],['rose','로즈'],['lavender','라벤더'],['sage','세이지'],['midnight','미드나잇']];
export function nativePreferences(settings = {}) {
    const m=settings.moduleSettings || {};
    return {
        palette:PALETTES.some(([id])=>id===m.archiveLorePalette)?m.archiveLorePalette:'default',
        mode:BOOK_MODES.some(([id])=>id===m.archiveLoreBookMode)?m.archiveLoreBookMode:'legacy',
        book:typeof m.archiveLoreBook==='string'?m.archiveLoreBook:'',
    };
}
export function resolveBookPreference(settings, {chatBook='',characterBook='',isGroup=false} = {}) {
    const {mode,book}=nativePreferences(settings);
    if(mode==='legacy')return null;
    return {mode, name:mode==='fixed'?book:mode==='chat'?chatBook:!isGroup?characterBook:''};
}
export function applyNativeTheme(root, settings) {
    if(!root)return;
    const {palette}=nativePreferences(settings);
    root.classList.add('al-fork-surface');
    root.classList.remove('al-original-memorybooks');
    root.dataset.alPalette=palette;
    if(globalThis.archiveLoreFork)refreshArchiveToastTheme();
}
export function applySceneButtonVisibility(settings, root=globalThis.document?.documentElement) {
    if(!root)return;
    const hidden=settings?.moduleSettings?.archiveLoreShowSceneButtons===false;
    // A theme can override stylesheet-only hiding when extra message actions open.
    // Keep the prior inline display on the element: bundled and unbundled callers
    // share the same DOM and must restore exactly the same original value.
    if(root===root.ownerDocument?.documentElement)root.classList.toggle('al-hide-scene-buttons',hidden);
    for(const button of root.querySelectorAll('.mes_stmb_start,.mes_stmb_end')){
        if(hidden){
            if(!button.hasAttribute('data-al-scene-display'))button.setAttribute('data-al-scene-display',JSON.stringify([button.style.getPropertyValue('display'),button.style.getPropertyPriority('display')]));
            button.style.setProperty('display','none','important');
        }else if(button.hasAttribute('data-al-scene-display')){
            const [value,priority]=JSON.parse(button.getAttribute('data-al-scene-display'));
            if(value)button.style.setProperty('display',value,priority);else button.style.removeProperty('display');
            button.removeAttribute('data-al-scene-display');
        }
    }
}
export function mountSceneButtonPreference(root, {settings,save}) {
    const boundary=root?.querySelector('#stmb-memory-boundary-mode')?.closest('label');
    if(!boundary || root.querySelector('#al-show-scene-buttons'))return;
    const doc=root.ownerDocument,row=doc.createElement('label'),input=doc.createElement('input'),text=doc.createElement('span');
    row.className='checkbox_label';input.type='checkbox';input.id='al-show-scene-buttons';
    input.checked=settings.moduleSettings?.archiveLoreShowSceneButtons!==false;
    text.textContent='메시지에 수집 구간 버튼 (▶ ◀) 표시';row.append(input,text);boundary.after(row);
    input.onchange=()=>{
        settings.moduleSettings ||= {};
        settings.moduleSettings.archiveLoreShowSceneButtons=input.checked;
        applySceneButtonVisibility(settings,doc.documentElement);save();
    };
}
export function createNativePreferences({settings,books=[],activeBook='',save,changeLegacyBook,searchSources,translate=text=>text}) {
    const p=nativePreferences(settings), box=document.createElement('section');box.className='al-native-preferences';
    const heading=document.createElement('h4');heading.textContent='로어북 연결·테마';box.append(heading);
    const field=(label,id,items,value)=>{
        const row=document.createElement('label'),text=document.createElement('span'),select=document.createElement('select');
        text.textContent=label;select.id=id;select.className='text_pole';
        for(const [key,name] of items)select.append(new Option(name,key));select.value=value;row.append(text,select);box.append(row);return select;
    };
    const mode=field(translate('기억을 저장할 로어북 연결','ArchiveLore_StorageBookConnection'),'al-book-mode',BOOK_MODES,p.mode);
    const choices=[['','로어북 선택'],...books.map(name=>[name,name])];
    if(p.book && !books.includes(p.book))choices.push([p.book,p.book+' · 찾을 수 없음']);
    const book=field(translate('기억을 저장할 책','ArchiveLore_StorageBook'),'al-fixed-book',choices,p.book);
    const status=document.createElement('small');status.textContent='현재 대상 · '+(activeBook || '연결된 로어북 없음');box.append(status);
    const legacyButton=document.createElement('button');legacyButton.type='button';legacyButton.className='menu_button';legacyButton.id='al-legacy-book';
    legacyButton.textContent=translate('Select Lorebook','STMemoryBooks_Button_SelectLorebook');box.append(legacyButton);
    const help=document.createElement('small');help.textContent='변경한 설정은 바로 저장·적용됩니다. 지정한 책은 새 채팅에서도 유지되며, 수집 위치는 채팅별로 따로 저장됩니다.';box.append(help);
    const sources=searchSources?createBookSourcePicker({books,selected:searchSources.selected,translate,onChange:()=>persist()}):null;
    if(sources)box.append(sources.node);
    const palette=field('아카이브 로어 색상','al-palette',PALETTES,p.palette);
    const message=document.createElement('p');message.setAttribute('role','status');box.append(message);
    const sync=()=>{
        book.parentElement.hidden=mode.value!=='fixed';
        legacyButton.hidden=!changeLegacyBook || mode.value!=='legacy';
        sources?.updateBase(searchSources.baseBooks({archiveLoreBookMode:mode.value,archiveLoreBook:book.value}));
    };sync();
    let saved={mode:p.mode,book:p.book,palette:p.palette,sources:sources?.value()},serial=Promise.resolve(),revision=0;
    function persist() {
        const id=++revision,next={mode:mode.value,book:book.value,palette:palette.value,sources:sources?.value()};
        sync();message.textContent='저장 중…';
        serial=serial.then(async()=>{
            const incomplete=next.mode==='fixed' && !books.includes(next.book);
            // An incomplete destination never replaces a working route. Color
            // and search-source edits can still be saved while selecting a book.
            const route=incomplete?saved:next;
            try {
                const name=await save({archiveLoreBookMode:route.mode,archiveLoreBook:route.book,archiveLorePalette:next.palette},next.sources);
                saved={mode:route.mode,book:route.book,palette:next.palette,sources:next.sources};
                if(id===revision){message.textContent=incomplete?'사용할 로어북을 선택해 주세요.':'저장했습니다.';if(typeof name==='string')status.textContent='현재 대상 · '+(name || '연결된 로어북 없음');}
            }catch(error){
                if(id===revision){mode.value=saved.mode;book.value=saved.book;palette.value=saved.palette;sources?.setValue(saved.sources);sync();message.textContent=error.message;}
            }
        });
        return serial;
    }
    mode.onchange=persist;
    book.onchange=persist;
    palette.onchange=persist;
    legacyButton.onclick=async()=>{
        legacyButton.disabled=true;mode.disabled=true;
        try{await serial;const name=await changeLegacyBook();status.textContent='현재 대상 · '+(name || '연결된 로어북 없음');sync();}
        catch(e){message.textContent=e.message;}
        finally{legacyButton.disabled=false;mode.disabled=false;}
    };
    return box;
}
