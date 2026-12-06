// SPDX-License-Identifier: AGPL-3.0-only
import { Popup as HostPopup } from '../../../popup.js';
import { registerArchiveToastDialog } from './lore-scoped-toast.js';
export { POPUP_TYPE, POPUP_RESULT } from '../../../popup.js';

// Only imports inside Archive Lore use this subclass. HostPopup stays untouched.
export class Popup extends HostPopup {
    show() {
        const result = super.show();
        const release = registerArchiveToastDialog(this.dlg);
        return result.finally(release);
    }
}
