// SPDX-License-Identifier: AGPL-3.0-only
// Private to Archive Lore. Importing this module does not touch the DOM or toastr.
const dialogs = [];
const notices = new Map();
let region;
let readTheme = () => ({ palette: 'default' });
let readNotifications = () => true;

export function configureArchiveToastNotifications(reader) {
    readNotifications = reader;
}

// The entry point supplies a cheap settings reader. No host imports, DOM access,
// global style changes, observers or polling are needed during module loading.
export function configureArchiveToastTheme(reader) {
    readTheme = reader;
    refreshArchiveToastTheme();
}

export function refreshArchiveToastTheme() {
    if (!region) return;
    const { palette } = readTheme();
    region.dataset.alToastTheme = 'archive';
    region.dataset.alPalette = palette;
}

function placeRegion() {
    if (!region) return;
    const owner = dialogs.findLast(({dialog}) => dialog.isConnected && dialog.open)?.dialog;
    const target = owner || document.body;
    region.classList.toggle('al-toast-page', !owner);
    if (region.parentElement !== target) {
        if (typeof region.hidePopover === 'function' && region.matches(':popover-open')) region.hidePopover();
        target.prepend(region);
    }
    refreshArchiveToastTheme();
    // Keep modal ownership (so buttons are not inert), but render in the top
    // layer at viewport coordinates, outside transformed/clipped dialog boxes.
    if (typeof region.showPopover === 'function' && !region.matches(':popover-open')) region.showPopover();
}

// Called only by dialogs constructed by this extension, never by a global watcher.
export function registerArchiveToastDialog(dialog) {
    if (!globalThis.archiveLoreFork) return () => {};
    const entry = { dialog };
    let released = false;
    const release = () => {
        if (released) return;
        released = true;
        const index = dialogs.indexOf(entry);
        if (index >= 0) dialogs.splice(index, 1);
        dialog.removeEventListener('close', onClose);
        placeRegion();
    };
    // Host Popup can prevent closing and reopen during its own close listener.
    const onClose = () => { if (!dialog.open) release(); else placeRegion(); };
    dialogs.push(entry);
    placeRegion();
    dialog.addEventListener('close', onClose);
    return release;
}

export function showArchiveDialog(dialog) {
    dialog.showModal();
    registerArchiveToastDialog(dialog);
}

function notify(level, message, title, override = {}) {
    if (!globalThis.archiveLoreFork) return globalThis.toastr[level](message, title, override);
    // Routine progress/success messages share one live preference. Warnings and
    // errors always remain visible; previews and collection receipts are dialogs.
    if ((level === 'info' || level === 'success') && readNotifications() === false) {
        // A truthy, empty handle keeps .find/.stop/clear(handle) harmless. Returning
        // undefined would turn a later clear(handle) into "clear every notice".
        const handle = globalThis.jQuery();
        queueMicrotask(() => override.onHidden?.());
        return handle;
    }
    title = '아카이브 로어';
    const defaults = globalThis.toastr?.options || {};
    // Read display preferences only. Host lifecycle callbacks may manipulate the
    // shared container, so never copy them into an Archive notification.
    const options = { timeOut: defaults.timeOut ?? 5000,
        extendedTimeOut: defaults.extendedTimeOut ?? 1000,
        tapToDismiss: defaults.tapToDismiss ?? true,
        newestOnTop: defaults.newestOnTop ?? true,
        preventDuplicates: defaults.preventDuplicates ?? false, ...override };
    // Only explicitly supplied, already escaped markup (e.g. the AI-response link)
    // is interpreted as HTML. Model/server text remains text.
    const html = override.escapeHtml === false;
    if (options.preventDuplicates && [...notices.values()].some(n => n.message === message && n.title === title && n.level === level)) return;
    if (!region) {
        region = document.createElement('section');
        region.className = 'al-toast-region';
        if (typeof region.showPopover === 'function') region.setAttribute('popover', 'manual');
    }
    placeRegion();
    const element = document.createElement('div');
    element.className = `al-toast al-toast-${level}`;
    element.setAttribute('role', level === 'error' || level === 'warning' ? 'alert' : 'status');
    element.setAttribute('aria-atomic', 'true');
    const body = document.createElement('div');
    body.className = 'al-toast-body';
    if (title) {
        const heading = document.createElement('strong');
        heading.textContent = title;
        body.append(heading);
    }
    const text = document.createElement('div');
    if (html) text.innerHTML = String(message ?? '');
    else text.textContent = String(message ?? '');
    body.append(text);
    element.append(body);
    // Preserve the jQuery handle used for raw-response links and reminder .stop().
    const handle = globalThis.jQuery(element);
    let timer;
    let dismissed = false;
    const dismiss = () => {
        if (dismissed) return;
        dismissed = true;
        clearTimeout(timer);
        notices.delete(element);
        element.remove();
        if (!notices.size) { region?.remove(); region = undefined; }
        options.onHidden?.call(element);
    };
    const schedule = delay => {
        clearTimeout(timer);
        if (Number(delay) > 0) timer = setTimeout(dismiss, Number(delay));
    };
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'al-toast-close';
    close.textContent = '×';
    close.setAttribute('aria-label', '닫기');
    close.onclick = event => { event.stopPropagation(); options.onCloseClick?.call(close, event); dismiss(); };
    element.append(close);
    element.addEventListener('click', event => {
        if (event.target.closest('a,button,input')) return;
        if (options.onclick) options.onclick.call(element, event);
        else if (options.tapToDismiss) dismiss();
    });
    element.addEventListener('mouseenter', () => clearTimeout(timer));
    element.addEventListener('mouseleave', () => {
        if (Number(options.timeOut) > 0 && !element.contains(document.activeElement)) schedule(options.extendedTimeOut);
    });
    element.addEventListener('focusin', () => clearTimeout(timer));
    element.addEventListener('focusout', event => {
        if (Number(options.timeOut) > 0 && !element.contains(event.relatedTarget)) schedule(options.extendedTimeOut);
    });
    notices.set(element, { message, title, level, dismiss });
    if (options.newestOnTop === false) region.append(element);
    else { region.prepend(element); region.scrollTop = 0; }
    schedule(options.timeOut);
    options.onShown?.call(element);
    return handle;
}

// Imported as a local binding. Never assign to window.toastr or its methods/options.
export const archiveToast = {
    info: (message, title, options) => notify('info', message, title, options),
    success: (message, title, options) => notify('success', message, title, options),
    warning: (message, title, options) => notify('warning', message, title, options),
    error: (message, title, options) => notify('error', message, title, options),
    clear(handle, options) {
        if (!globalThis.archiveLoreFork) return globalThis.toastr.clear(handle, options);
        if (handle) notices.get(handle[0])?.dismiss();
        else for (const notice of [...notices.values()]) notice.dismiss();
    },
};
