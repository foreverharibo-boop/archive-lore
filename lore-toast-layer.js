// SPDX-License-Identifier: AGPL-3.0-only
// A modal dialog's top layer outranks every body-level z-index. Keep the host's
// existing toast container inside the most recently opened modal, including
// containers recreated by toastr after its last notification disappears.
export function installToastLayer(doc = globalThis.document) {
    const dialogs = new Set();
    const selector = 'dialog, #toast-container';
    let lastContainer = null;
    const isModal = dialog => dialog.isConnected && dialog.matches('dialog:modal');
    const remember = dialog => {
        if (isModal(dialog)) dialogs.add(dialog);
    };
    doc.querySelectorAll('dialog[open]').forEach(remember);

    function sync(promote = false) {
        for (const dialog of dialogs) if (!isModal(dialog)) dialogs.delete(dialog);
        let container = doc.getElementById('toast-container');
        // A removed dialog may still own a live toast. Rescue it, but never
        // resurrect a container explicitly removed/emptied by toastr itself.
        if (!container && lastContainer?.parentElement && !lastContainer.isConnected && lastContainer.childElementCount) {
            container = lastContainer;
        }
        if (!container) { lastContainer = null; return; }
        lastContainer = container;
        const parent = [...dialogs].at(-1) || doc.body;
        if (container.parentElement !== parent) { parent.append(container); promote = true; }
        // A manual popover escapes dialog clipping/transforms as well as z-index.
        // It stays inside the active modal in the DOM so its buttons are not inert.
        // Older browsers retain the host-compatible dialog/z-index fallback.
        if (typeof container.showPopover === 'function' && container.childElementCount) {
            container.setAttribute('popover', 'manual');
            if (promote && container.matches(':popover-open')) container.hidePopover();
            if (!container.matches(':popover-open')) container.showPopover();
        }
    }

    const observer = new doc.defaultView.MutationObserver(records => {
        let changed = false, promote = false;
        for (const record of records) {
            if (record.type === 'attributes') {
                if (record.target.tagName !== 'DIALOG') continue;
                // Attribute records preserve reopening order even when existing
                // dialogs are reused in a different order from their DOM order.
                dialogs.delete(record.target);
                remember(record.target);
                changed = true; promote = true;
                continue;
            }
            if (record.target === lastContainer) changed = true;
            for (const node of [...record.addedNodes, ...record.removedNodes]) {
                if (node.nodeType !== 1) continue;
                const relevant = node.matches(selector) ? [node] : [];
                relevant.push(...node.querySelectorAll(selector));
                for (const item of relevant) {
                    if (item.tagName === 'DIALOG') { remember(item); promote = true; }
                    changed = true;
                }
            }
        }
        // Ignore ordinary chat, progress text and toast-content mutations.
        if (changed) sync(promote);
    });
    observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
    sync();
    return () => observer.disconnect();
}
