// Archive Lore — AGPL-3.0-only. Additional search books never become write targets.
export function normalizeBookNames(value) {
    return [...new Set((Array.isArray(value) ? value : []).filter(name => typeof name === 'string' && name.trim()))];
}

export function resolveSearchBooks(base, additional, available) {
    const known = new Set(available);
    return normalizeBookNames([...normalizeBookNames(base), ...normalizeBookNames(additional)]).filter(name => known.has(name));
}

export function createBookSourcePicker({books, selected = [], onChange = () => {}, translate = text => text, document: doc = globalThis.document}) {
    const chosen = new Set(normalizeBookNames(selected));
    const node = doc.createElement('section');node.className = 'al-search-book-picker';
    const heading = doc.createElement('h4');heading.textContent = translate('검색할 로어북', 'ArchiveLore_SearchBooks');
    const help = doc.createElement('small');
    help.textContent = translate('저장할 책과 기존 연결 책은 기본 포함됩니다. 추가로 체크한 책은 현재 채팅에서 함께 임베딩·검색하며, 수집 결과를 저장하지 않습니다.', 'ArchiveLore_SearchBooksHelp');
    const list = doc.createElement('div');list.className = 'al-search-book-list';
    node.append(heading, help, list);
    return {
        node,
        value: () => [...chosen],
        setValue(names) { chosen.clear();for(const name of normalizeBookNames(names))chosen.add(name); },
        updateBase(base) {
            const included = new Set(normalizeBookNames(base));list.replaceChildren();
            for (const name of normalizeBookNames([...included, ...books, ...chosen])) {
                const row = doc.createElement('label'), input = doc.createElement('input'), text = doc.createElement('span');
                row.className = 'checkbox_label';input.type = 'checkbox';input.dataset.searchBook = name;
                input.checked = included.has(name) || chosen.has(name);input.disabled = included.has(name);
                text.textContent = name;
                if (included.has(name)) text.textContent += ' · ' + translate('기본 포함', 'ArchiveLore_SearchBookDefault');
                if (!books.includes(name)) text.textContent += ' · ' + translate('찾을 수 없음', 'ArchiveLore_SearchBookMissing');
                input.onchange = () => { if(input.checked)chosen.add(name);else chosen.delete(name);onChange(); };
                row.append(input, text);list.append(row);
            }
        },
    };
}
