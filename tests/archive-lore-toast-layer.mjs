// SPDX-License-Identifier: AGPL-3.0-only
// Real browser hit-testing: z-index alone cannot beat a modal or escape clipping.
import http from 'node:http';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const extra = process.env.CHROMIUM_ARGS_MODULE ? (await import(process.env.CHROMIUM_ARGS_MODULE)).default.args : [];
const root = fileURLToPath(new URL('../', import.meta.url));
const fixture = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/lore-fork.css">
<style>
:root {--SmartThemeBodyColor:#eee;--SmartThemeBlurTintColor:#24272d;--SmartThemeBorderColor:#666}
body {background:#ddd;color:#222;font:16px sans-serif}
dialog {box-sizing:border-box;width:min(560px,90vw);height:80vh;background:var(--SmartThemeBlurTintColor);color:var(--SmartThemeBodyColor);border:1px solid #888;overflow:hidden;transform:translateZ(0);backdrop-filter:blur(8px)}
dialog::backdrop {background:#0008}
dialog input {display:block;margin:100px 0 20px;width:80%}
#toast-container {position:fixed;z-index:999999;pointer-events:none}
#toast-container > .toast {pointer-events:auto;width:280px;box-sizing:border-box;padding:18px;background:teal;color:white}
.toast-top-right {top:12px;right:12px}
.toast-bottom-left {bottom:12px;left:12px}
.toast-top-center {top:0;left:0;width:100%}
.toast-top-center > .toast {margin:auto}
.toast button {float:right}
</style><button id="body-action">Main screen</button>
<script type="module">
import { installToastLayer } from '/lore-toast-layer.js';
window.install = () => window.dispose = installToastLayer();
window.makeDialog = id => {
 const dialog=document.createElement('dialog');dialog.id=id;
 dialog.innerHTML='<h2>Date collection</h2><input aria-label="Range"><button class="action">Collect</button>';
 dialog.querySelector('.action').onclick=()=>window.actionClicks=(window.actionClicks||0)+1;
 document.body.append(dialog);dialog.showModal();return dialog;
};
window.makeToast = text => {
 let container=document.getElementById('toast-container');
 if(!container){container=document.createElement('div');container.id='toast-container';container.className='toast-top-right';document.body.append(container);}
 const toast=document.createElement('div');toast.className='toast';toast.setAttribute('role','status');
 toast.textContent=text;const close=document.createElement('button');close.textContent='×';close.setAttribute('aria-label','Dismiss');
 close.onclick=()=>{window.dismissals=(window.dismissals||0)+1;toast.remove();if(!container.children.length)container.remove();};
 toast.append(close);container.append(toast);return toast;
};
window.ready=true;
</script>`;
const server = http.createServer(async (req, res) => {
    try {
        const path = new URL(req.url, 'http://local').pathname;
        if (path === '/') { res.setHeader('Content-Type', 'text/html'); res.end(fixture); return; }
        if (!/^\/[a-zA-Z0-9.-]+\.(js|css)$/.test(path)) { res.writeHead(404); res.end(); return; }
        res.setHeader('Content-Type', path.endsWith('.js') ? 'text/javascript' : 'text/css');
        res.end(await fs.readFile(root + path.slice(1)));
    } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox', ...extra] });
try {
    for (const viewport of [{ width:390, height:844 }, { width:1280, height:900 }]) {
        const page = await browser.newPage({ viewport });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        await page.waitForFunction(() => window.ready);
        const hitToast = () => page.evaluate(() => {
            const button=document.querySelector('.toast button'),rect=button.getBoundingClientRect();
            return document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)===button;
        });
        const onTop = async parent => {
            await page.waitForFunction(id => document.getElementById('toast-container')?.parentElement?.id === id, parent);
            assert.equal(await hitToast(), true, `Toast must be visible and clickable above ${parent || 'body'}`);
            assert.equal(await page.locator('#toast-container').count(), 1);
        };
        // Reproduce a body-level recreated toast hidden by an open modal.
        await page.evaluate(() => { makeDialog('range'); makeToast('Saving dates…'); });
        assert.equal(await hitToast(), false, 'Baseline must reproduce the occluded toast');
        await page.locator('#range input').focus();
        await page.evaluate(() => install());
        await onTop('range');
        assert.equal(await page.evaluate(() => document.activeElement === document.querySelector('#range input')), true);
        // Toast controls remain interactive without blocking the collection UI.
        await page.locator('#range .action').click();
        assert.equal(await page.evaluate(() => window.actionClicks), 1);
        await page.locator('.toast button').click();
        assert.equal(await page.evaluate(() => window.dismissals), 1);
        assert.equal(await page.locator('#toast-container').count(), 0);
        await page.evaluate(() => makeToast('New progress after the previous toast expired'));
        await onTop('range');
        // Nested modal, then close; the SAME toast and handler survive both moves.
        await page.evaluate(() => makeDialog('review'));
        await onTop('review');
        await page.evaluate(() => document.getElementById('review').close());
        await onTop('range');
        // Reuse dialogs in the opposite order from their position in the DOM.
        await page.evaluate(() => {
            document.getElementById('range').close();
            document.getElementById('review').showModal();
            document.getElementById('range').showModal();
        });
        await onTop('range');
        // Host popup code may move the container by DOM order: repair that too.
        await page.evaluate(() => document.getElementById('review').append(document.getElementById('toast-container')));
        await onTop('range');
        // Unrelated chat rendering must not change toast ownership or ordering.
        await page.evaluate(() => {
            for(let i=0;i<100;i++){const p=document.createElement('p');p.textContent='streaming';document.body.append(p);}
            const d=document.createElement('details');document.getElementById('review').append(d);d.open=true;
        });
        await onTop('range');
        // Destroy a modal without close(); keep its active notification alive.
        await page.evaluate(() => document.getElementById('range').remove());
        await onTop('review');
        // A non-modal dialog must not make the notification inert behind the modal.
        await page.evaluate(() => {const d=document.createElement('dialog');d.id='nonmodal';document.body.append(d);d.show();});
        await onTop('review');
        // Preserve user position classes and viewport anchoring despite transforms.
        for (const position of ['toast-top-right','toast-bottom-left','toast-top-center']) {
            await page.evaluate(position => document.getElementById('toast-container').className=position, position);
            assert.equal(await hitToast(), true);
            const rect=await page.locator('.toast').boundingBox();
            assert.ok(rect.x>=0 && rect.y>=0 && rect.x+rect.width<=viewport.width && rect.y+rect.height<=viewport.height);
            if(position==='toast-top-right')assert.ok(Math.abs(rect.x+rect.width-(viewport.width-12))<1);
            if(position==='toast-bottom-left')assert.ok(Math.abs(rect.y+rect.height-(viewport.height-12))<1);
        }
        await page.evaluate(() => document.getElementById('review').close());
        await onTop('');
        await page.locator('.toast button').click();
        assert.equal(await page.evaluate(() => window.dismissals), 2);
        await page.locator('#body-action').click();
        // Also repair an already-existing empty container when its first toast arrives.
        await page.evaluate(() => {
            document.getElementById('review').showModal();
            const c=document.createElement('div');c.id='toast-container';c.className='toast-top-right';document.body.append(c);
        });
        await page.waitForFunction(() => document.getElementById('toast-container').parentElement.id==='review');
        await page.evaluate(() => makeToast('Completed'));
        await onTop('review');
        assert.deepEqual(errors, []);
        await page.close();
        console.log(`Toast layer: baseline reproduced; recreation, nested/reopened/removed dialogs, hit-testing and positions passed (${viewport.width}×${viewport.height})`);
    }
} finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
