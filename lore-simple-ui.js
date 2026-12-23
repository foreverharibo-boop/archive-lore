import { archiveToast as toastr } from './lore-scoped-toast.js';
// Archive Lore — AGPL-3.0-only.
import { simpleMode } from './lore-simple-mode.js';
import { ARCHIVE_SIDE_PRESETS } from './lore-side-presets.js';
import { nextCollectionRange } from './lore-native-progress.js';

export function createSimpleToggle({settings, change, translate = text => text}) {
    const row = document.createElement('label'); row.className = 'checkbox_label al-simple-toggle';
    const input = document.createElement('input'); input.type = 'checkbox'; input.checked = simpleMode(settings).enabled;
    const text = document.createElement('span'); text.textContent = translate('간편모드', 'ArchiveLore_SimpleMode');
    const status = document.createElement('small'); status.setAttribute('role', 'status');
    input.onchange = async () => {
        const next = input.checked; input.disabled = true;
        try { await change(next); } catch (error) { input.checked = !next; status.textContent = error.message; }
        finally { input.disabled = false; }
    };
    row.append(input, text, status); return row;
}

export async function runSimpleHomeAction({id, action, button, status, toast = toastr}) {
    if (button.disabled) return;
    button.disabled = true; status.textContent = '';
    const checking = id === 'al-native-undo' || id === 'al-native-recover';
    let notice;
    try {
        if (checking) notice = toast.info('저장된 수집 기록 확인 중…', 'Archive Lore', {timeOut:0});
        if (typeof action !== 'function') throw Error('기능이 준비되지 않았습니다. 새로고침해 주세요.');
        await action();
    } catch (error) {
        const message = error?.message || String(error);
        status.textContent = message;
        // The action can rebuild the home before rejecting, detaching this status element.
        toast.error(message, 'Archive Lore', {timeOut:10000});
    } finally {
        if (notice) toast.clear(notice);
        button.disabled = false;
    }
}

export function createSimpleHome({settings, markers, length, book, connection, collectionStatus, actions, changeSides, translate = text => text}) {
    const box = document.createElement('section'); box.className = 'al-home-context al-simple-home';
    const mode = simpleMode(settings), range = nextCollectionRange(markers, length);
    const help = document.createElement('p'); help.className = 'al-home-intro';
    help.textContent = translate('지금 수집을 누르면 새 대화를 날짜별로 저장하고 선택한 사이드를 처리합니다. 수집 후 최근 메시지 5개를 남깁니다.', 'ArchiveLore_SimpleHelp');
    const target = document.createElement('strong'); target.textContent = book || translate('채팅 로어북이 없으면 자동 생성·연결합니다.', 'ArchiveLore_SimpleBook');
    box.append(help, target); if (connection) box.append(connection);
    const progress = document.createElement('strong'); progress.textContent = range.count ? `다음 수집 #${range.start}–#${range.end} · ${range.count}개` : '새로 수집할 메시지가 없습니다'; box.append(progress);
    if (collectionStatus) box.append(collectionStatus);
    const sides = document.createElement('fieldset'); sides.className = 'al-simple-sides';
    const legend = document.createElement('legend'); legend.textContent = translate('수집 후 함께 기록할 사이드', 'ArchiveLore_SimpleSides'); sides.append(legend);
    const status = document.createElement('p'); status.setAttribute('role', 'status');
    for (const preset of ARCHIVE_SIDE_PRESETS) {
        const row = document.createElement('label'); row.className = 'checkbox_label';
        const input = document.createElement('input'); input.type = 'checkbox'; input.checked = mode.sides[preset.id];
        input.dataset.simpleSide = preset.id;
        const label = document.createElement('span'); label.textContent = translate(preset.name, preset.labelKey);
        input.onchange = async () => {
            const next = input.checked; input.disabled = true;
            try { await changeSides(preset.id, next); } catch (error) { input.checked = !next; status.textContent = error.message; }
            finally { input.disabled = false; }
        };
        row.append(input, label); sides.append(row);
    }
    box.append(sides);
    const buttons = document.createElement('div'); buttons.className = 'al-simple-actions';
    for (const [id, label] of [['al-native-collect','지금 수집'],['al-native-consolidate','여러 기억 압축'],['al-native-undo','직전 수집 되돌리기'],['al-native-recover','수집 복구·초기화'],['al-search-settings','검색·임베딩 연결']]) {
        const button = document.createElement('button'); button.type = 'button'; button.className = 'menu_button'; button.id = id; button.textContent = label;
        button.onclick = () => runSimpleHomeAction({id, action:actions[id], button, status});
        buttons.append(button);
    }
    for(const [id,label] of [['al-state-index','상태 인덱스'],['al-overall-core','전체 코어']]){
        if(!actions[id])continue;
        const button = document.createElement('button');
        button.type='button';button.className='menu_button';button.id=id;button.textContent=label;
        button.onclick=()=>runSimpleHomeAction({id:button.id,action:actions[button.id],button,status});
        buttons.append(button);
    }
    box.append(buttons, status); return box;
}
