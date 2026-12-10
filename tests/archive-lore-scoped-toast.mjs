// SPDX-License-Identifier: AGPL-3.0-only
// Browser integration with real SillyTavern Popup code/template/CSS and real toastr.
// Set SILLYTAVERN_PUBLIC_DIR to a checkout's public directory, JQUERY_PATH and
// TOASTR_PATH to browser distributions, plus the usual PLAYWRIGHT_MODULE/CHROMIUM_PATH.
// Animation, translation and unrelated host utility imports are stubbed below;
// this is not a full SillyTavern server or an Android-device test.
import http from 'node:http';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const hostRoot = process.env.SILLYTAVERN_PUBLIC_DIR;
assert(hostRoot, 'Set SILLYTAVERN_PUBLIC_DIR to test against actual host Popup sources');
const hostSource = await fs.readFile(hostRoot + '/scripts/popup.js', 'utf8');
const hostIndex = await fs.readFile(hostRoot + '/index.html', 'utf8');
const template = hostIndex.match(/<template id="popup_template"[\s\S]*?<\/template>/)?.[0];
assert(template, 'Host popup template is required');
const prefix = '/scripts/extensions/third-party/archive-lore/';
const hostPrelude = `
const dialogPolyfill={registerDialog(){throw Error('Native dialog expected')}};
const shouldSendOnEnter=()=>false;
const t=(parts,...values)=>parts.reduce((s,p,i)=>s+p+(values[i]??''),'');
const power_user={},toastPositionClasses=['toast-top-right','toast-top-center'];
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const removeFromArray=(a,v)=>{const i=a.indexOf(v);if(i>=0)a.splice(i,1);};
const runAfterAnimation=(el,fn)=>queueMicrotask(fn),uuidv4=()=>crypto.randomUUID();
`;
const fixture = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/host-popup.css"><link rel="stylesheet" href="${prefix}lore-fork.css">
<style>:root{--SmartThemeBlurTintColor:#f7f6f2;--SmartThemeBodyColor:#302e32;--SmartThemeBorderColor:#999;--animation-duration:0ms;--animation-duration-slow:0ms;--mainFontSize:16px}
body{font:16px Arial;background:#ddd}.displayNone{display:none!important}.menu_button{padding:8px;cursor:pointer}input{max-width:100%;box-sizing:border-box}
#toast-container{position:fixed;top:12px;right:12px;z-index:9999}.toast{padding:10px;background:teal;color:white}
.popup.test-clipping{overflow:hidden;transform:translateZ(0);backdrop-filter:blur(8px)}
</style>${template}<div id="chat"></div><button id="main">Main</button>
<script src="/jquery.js"></script><script src="/toastr.js"></script>
<script type="module">
import {Popup as HostPopup,POPUP_TYPE} from '/scripts/popup.js';
window.archiveLoreFork=true;
window.hostToastr=window.toastr;
window.hostCallbacks=0;
toastr.options={timeOut:0,extendedTimeOut:0,showDuration:0,hideDuration:0,onHidden:()=>hostCallbacks++};
window.hostMethods={...toastr};
window.unrelated=toastr.info('Other extension');
window.hostContainer=document.getElementById('toast-container');
window.hostSnapshot=hostContainer.outerHTML;
const nativeObserver=window.MutationObserver;
window.observerStacks=[];
window.MutationObserver=class extends nativeObserver {constructor(...args){super(...args);observerStacks.push(new Error().stack);}};
window.ownObservers=()=>observerStacks.filter(stack=>/lore-(scoped-toast|popup)\.js/.test(stack)).length;
const before=document.body.innerHTML;
const module=await import('${prefix}lore-scoped-toast.js');
const popupModule=await import('${prefix}lore-popup.js');
window.importUnchanged=before===document.body.innerHTML;
window.toast=module.archiveToast;window.openRaw=module.showArchiveDialog;
const {nativePreferences,applyNativeTheme}=await import('${prefix}lore-native-preferences.js');
const initialTheme=new URL(location.href).searchParams.get('theme') || 'default';
window.testSettings={moduleSettings:{archiveLorePalette:initialTheme}};
module.configureArchiveToastTheme(()=>nativePreferences(testSettings));
module.configureArchiveToastNotifications(()=>testSettings.moduleSettings.showNotifications !== false);
window.setTheme=theme=>{
 Object.assign(testSettings.moduleSettings,{archiveLorePalette:theme});
 applyNativeTheme(window.range?.dlg || document.createElement('div'),testSettings);
};
window.makePopup=(id,foreign=false)=>{
 const node=document.createElement('div');node.innerHTML='<h3>'+id+'</h3><input aria-label="Range"><button class="collect">Collect</button><div style="height:1500px">Long content</div>';
 const popup=new (foreign?HostPopup:popupModule.Popup)(node,POPUP_TYPE.TEXT,'',{wide:true,large:true,allowVerticalScrolling:true,cancelButton:'Close'});
 popup.dlg.id=id;popup.dlg.classList.add('test-clipping');
 if(!foreign)applyNativeTheme(popup.dlg,testSettings);
 node.querySelector('.collect').onclick=()=>window.clicks=(window.clicks||0)+1;
 popup.closed=popup.show();return popup;
};
window.assertHost=()=>window.toastr===hostToastr && Object.keys(hostMethods).every(k=>toastr[k]===hostMethods[k]);
window.ready=true;
</script>`;
const server = http.createServer(async(req,res)=>{
    try {
        const path=new URL(req.url,'http://local').pathname;
        if(path==='/'){res.setHeader('Content-Type','text/html');res.end(fixture);return;}
        if(path==='/scripts/popup.js'){
            res.setHeader('Content-Type','text/javascript');
            res.end(hostPrelude+hostSource.replace(/^import .*;\r?\n/gm,''));return;
        }
        let file;
        if(path==='/host-popup.css')file=hostRoot+'/css/popup.css';
        else if(path==='/jquery.js')file=process.env.JQUERY_PATH;
        else if(path==='/toastr.js')file=process.env.TOASTR_PATH;
        else if(path.startsWith(prefix))file=root+path.slice(prefix.length);
        if(!file || path.includes('..')){res.writeHead(404);res.end();return;}
        res.setHeader('Content-Type',path.endsWith('.css')?'text/css':'text/javascript');
        res.end(await fs.readFile(file));
    } catch(error){res.writeHead(500);res.end(String(error));}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const extra=process.env.CHROMIUM_ARGS_MODULE?(await import(process.env.CHROMIUM_ARGS_MODULE)).default.args:[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,args:['--no-sandbox',...extra]});
try {
    for(const viewport of [{width:390,height:844},{width:1280,height:900}]){
      for(const theme of ['default','rose','lavender','sage','midnight']) {
        const page=await browser.newPage({viewport});const errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        await page.goto('http://127.0.0.1:'+server.address().port+'/?theme='+theme);
        await page.waitForFunction(()=>window.ready);
        assert.deepEqual(await page.evaluate(()=>({dom:importUnchanged,observers:ownObservers(),api:assertHost()})),{dom:true,observers:0,api:true},'Import must not change DOM, host API or create observers');
        // Preference changes take effect without reopening the view or reloading.
        await page.evaluate(async()=>{
            testSettings.moduleSettings.showNotifications=false;
            window.suppressedHidden=0;
            const progress=toast.info('Working','',{onHidden:()=>suppressedHidden++});
            const success=toast.success('Saved');
            progress.stop(true,true);success.find('a').on('click',()=>{});
            window.recovery=toast.warning('Pending save: click to review','',{onclick:()=>window.reviewed=true});
            toast.error('Provider failed');
            toast.clear(progress);toast.clear(success);
            await Promise.resolve();
        });
        assert.equal(await page.locator('.al-toast-info,.al-toast-success').count(),0);
        assert.equal(await page.locator('.al-toast-warning,.al-toast-error').count(),2,'Suppressed progress cleanup must not dismiss errors or recovery');
        assert.equal(await page.evaluate(()=>suppressedHidden),1);
        await page.locator('.al-toast-warning .al-toast-body').click();
        assert.equal(await page.evaluate(()=>reviewed),true);
        await page.evaluate(()=>{testSettings.moduleSettings.showNotifications=true;toast.info('Working');toast.success('Saved');});
        assert.equal(await page.locator('.al-toast').count(),4);
        await page.evaluate(()=>toast.clear());
        await page.evaluate(()=>{window.before=toast.error('<img src=x onerror=alert(1)>','Settings error',{timeOut:0});});
        assert.equal(await page.locator('.al-toast img').count(),0,'Server/model text is literal');
        assert.equal(await page.evaluate(()=>hostContainer.outerHTML===hostSnapshot && hostContainer.parentElement===document.body),true,'Archive notifications leave the shared container alone');
        const hit=()=>page.locator('.al-toast-close').first().evaluate(el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el;});
        assert(await hit(),'Page notification is clickable');
        const box = () => page.locator('.al-toast-region').evaluate(el => {
            const {x,y,width}=el.getBoundingClientRect(); return {x,y,width};
        });
        const appearance = () => page.locator('.al-toast').first().evaluate(el=>{
            const c=getComputedStyle(el);return {bg:c.backgroundColor,fg:c.color,border:c.borderTopColor,radius:c.borderRadius,icon:c.backgroundImage};
        });
        const paletteColors={default:['rgb(247, 246, 242)','rgb(48, 46, 50)','rgb(153, 153, 153)'],rose:['rgb(255, 245, 248)','rgb(75, 51, 64)','rgb(227, 193, 206)'],lavender:['rgb(247, 244, 255)','rgb(62, 52, 82)','rgb(214, 202, 237)'],sage:['rgb(244, 249, 240)','rgb(51, 70, 51)','rgb(203, 220, 193)'],midnight:['rgb(32, 38, 56)','rgb(230, 233, 244)','rgb(78, 89, 117)']};
        const checkTheme = async selected => {
            const c=await appearance();
                assert.deepEqual([c.bg,c.fg,c.border],paletteColors[selected],selected+' colors');assert.equal(c.radius,'8px');assert.equal(c.icon,'none');
        };
        await checkTheme(theme);
        const fixedBox = await box();
        const stable = async label => assert.deepEqual(await box(),fixedBox,label);
        assert.equal(fixedBox.y,28,'Viewport top inset');
        assert.equal(fixedBox.x+fixedBox.width/2,viewport.width/2,'Viewport top center');
        assert.equal(await page.locator('.al-toast-body > strong').first().textContent(),'아카이브 로어');
        await page.evaluate(()=>{window.range=makePopup('range');});
        assert.equal(await page.locator('#range > .al-toast-region').count(),1,'Existing Archive notification follows its own popup');
        assert(await hit(),'Notification escapes clipping through its own in-dialog region');
        await stable('Opening a dialog must not move or resize the notification');
        await page.evaluate(()=>{range.dlg.style.height='65vh';range.dlg.style.width='70vw';range.dlg.style.transform='translate(17px,23px) scale(.9)';});
        await stable('Dialog size and transforms must not affect notification coordinates');
        assert(await hit(),'Notification remains clickable outside transformed dialog bounds');
        await page.locator('#range input').focus();
        await page.evaluate(()=>{
            window.hostBeforeNotify=hostContainer.outerHTML;window.hostParent=hostContainer.parentElement;
            toast.clear();for(const level of ['info','success','warning','error'])toast[level](level,'STMemoryBooks',{timeOut:0});
        });
        assert.equal(await page.locator('.al-toast').count(),4);
        assert.deepEqual(await page.locator('.al-toast-body > strong').allTextContents(),Array(4).fill('아카이브 로어'));
        await stable('All notification levels use the same viewport anchor');
        assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector('#range input')),true,'Notifications do not steal focus');
        assert.equal(await page.evaluate(()=>hostContainer.outerHTML===hostBeforeNotify && hostContainer.parentElement===hostParent && assertHost()),true);
        // As with ordinary toasts, dismiss notices covering the top controls first.
        for(let i=0;i<4;i++)await page.locator('.al-toast-close').first().click();
        await page.locator('#range .collect').click();
        assert.equal(await page.evaluate(()=>clicks),1,'Collection controls remain usable');
        await page.evaluate(()=>{range.content.scrollTop=range.content.scrollHeight;toast.clear();toast.error('Connection failed','Archive Lore',{timeOut:0});});
        assert(await hit(),'Scrolled collection/settings content cannot hide the error');
        await stable('Scrolling content must not move the notification');
        await page.evaluate(()=>{window.review=makePopup('review');});
        assert.equal(await page.locator('#review > .al-toast-region').count(),1);assert(await hit());
        await stable('Nested dialog must not move the notification');
        await page.evaluate(async()=>{await review.complete(0);await review.closed;});
        assert.equal(await page.locator('#range > .al-toast-region').count(),1);assert(await hit());
        await stable('Closing/reopening nested dialogs must not move the notification');
        // A validation veto must keep the popup and its notifications registered.
        await page.evaluate(async()=>{range.onClosing=()=>false;await range.complete(1);toast.error('저장하지 못했습니다. 연결 설정을 확인해 주세요.','Archive Lore');});
        assert.equal(await page.locator('#range > .al-toast-region').count(),1);assert(await hit());
        await stable('Closing/reopening nested dialogs must not move the notification');
        if(process.env.TOAST_SCREENSHOT_DIR)await page.screenshot({path:`${process.env.TOAST_SCREENSHOT_DIR}/archive-scoped-toast-${theme}-${viewport.width}.png`});
        await page.evaluate(()=>{range.onClosing=null;});
        // Actual AI-response link binding and reminder jQuery API remain supported.
        await page.evaluate(()=>{
            toast.clear();window.hidden=0;window.linkClicks=0;
            window.linkToast=toast.error('Failure<br><a href="#" class="stmb-raw-response-link">Raw response</a>','Archive Lore',{timeOut:0,extendedTimeOut:0,tapToDismiss:false,escapeHtml:false,onHidden:()=>hidden++});
            linkToast.find('a').on('click',e=>{e.preventDefault();e.stopPropagation();linkClicks++;});linkToast.stop(true,true);
        });
        await page.locator('.stmb-raw-response-link').click();
        assert.equal(await page.evaluate(()=>linkClicks),1);
        await page.evaluate(()=>{toast.clear(linkToast,{force:true});toast.clear(linkToast);});
        assert.equal(await page.evaluate(()=>hidden),1);
        assert.equal(await page.locator('.al-toast-region').count(),0,'Empty private region is removed');
        // Another extension's modal is never adopted or modified by our notifier.
        await page.evaluate(async()=>{window.foreign=makePopup('foreign',true);await Promise.resolve();window.foreignBefore=foreign.dlg.outerHTML;toast.warning('Archive background error');});
        assert.equal(await page.evaluate(()=>foreign.dlg.outerHTML===foreignBefore),true);
        assert.equal(await page.locator('#foreign .al-toast-region').count(),0);
        await page.evaluate(async()=>{await foreign.complete(0);await foreign.closed;});assert(await hit());
        await page.evaluate(async()=>{await range.complete(0);await range.closed;});
        assert.equal(await page.locator('body > .al-toast-page').count(),1);assert(await hit());
        await stable('Returning to chat must not move the notification');
        // A page notification must retain the selected palette after all dialogs close.
        await page.evaluate(()=>{toast.clear();toast.error('Theme persists after closing');});
        await checkTheme(theme);
        if(theme==='default') {
            const otherStyle=await page.locator('#toast-container .toast').evaluate(el=>getComputedStyle(el).cssText+'|'+getComputedStyle(el).backgroundColor+'|'+getComputedStyle(el).color);
            for(const selected of ['rose','lavender','sage','midnight','default']) {
                await page.evaluate(selected=>setTheme(selected),selected);
                await checkTheme(selected);await stable('Live theme switches preserve position');
                assert.equal(await page.locator('#toast-container .toast').evaluate(el=>getComputedStyle(el).cssText+'|'+getComputedStyle(el).backgroundColor+'|'+getComputedStyle(el).color),otherStyle,'Theme selection must not restyle other notifications');
            }
            await page.evaluate(()=>document.documentElement.style.setProperty('--SmartThemeBlurTintColor','#112233'));
            assert.equal((await appearance()).bg,'rgb(17, 34, 51)','Default follows live SillyTavern colors');
            await page.evaluate(()=>document.documentElement.style.removeProperty('--SmartThemeBlurTintColor'));
            await checkTheme('default');
        }
        // Direct native dialogs (search, embedding settings, narrative notes).
        await page.evaluate(()=>{window.raw=document.createElement('dialog');raw.className='al-dialog al-root';raw.innerHTML='<header>Search settings</header><div class="al-scroll"><input><p style="height:1200px">Settings</p></div>';document.body.append(raw);openRaw(raw);toast.error('Invalid embedding settings');});
        assert.equal(await page.locator('dialog.al-dialog > .al-toast-region').count(),1);assert(await hit());
        await stable('Native dialogs use the same viewport anchor');
        await page.setViewportSize({width:viewport.height,height:viewport.width});
        const rotated = await box();
        assert.equal(rotated.y,28);
        assert.equal(rotated.x+rotated.width/2,viewport.height/2,'Rotation stays centered');
        await page.setViewportSize(viewport);
        await stable('Restoring viewport restores the same coordinates');
        await page.evaluate(()=>raw.close());
        await page.waitForFunction(()=>document.querySelector('body > .al-toast-region'));
        // The preceding link click leaves the pointer at the fixed toast anchor.
        // Test timeout without hovering, which intentionally pauses dismissal.
        await page.mouse.move(0,viewport.height-1);
        await page.evaluate(()=>{raw.remove();toast.clear();toast.info('Expires','',{timeOut:40,extendedTimeOut:40});});
        await page.waitForFunction(()=>!document.querySelector('.al-toast'));
        // Reused native dialogs follow open order, even when DOM order differs.
        await page.evaluate(()=>{
            window.a=document.createElement('dialog');window.b=document.createElement('dialog');
            for(const d of [a,b]){d.className='al-dialog';d.innerHTML='<button>Dialog</button>';document.body.append(d);}
            openRaw(b);openRaw(a);toast.error('Reopened settings');
        });
        assert.equal(await page.evaluate(()=>a.contains(document.querySelector('.al-toast-region'))),true);assert(await hit());
        await page.evaluate(()=>a.close());
        await page.waitForFunction(()=>b.contains(document.querySelector('.al-toast-region')));
        await page.evaluate(()=>b.close());
        await page.waitForFunction(()=>document.querySelector('body > .al-toast-region'));
        await page.evaluate(()=>{a.remove();b.remove();toast.clear();});
        // Repeated open/close, recreated progress toasts, unrelated chat mutations.
        await page.evaluate(async()=>{
            for(let i=0;i<25;i++){
                const p=makePopup('cycle');toast.info('Progress','',{timeOut:0});toast.clear();toast.success('Saved');
                await p.complete(0);await p.closed;toast.clear();
                const text=document.createElement('p');text.textContent='stream '+i;document.querySelector('#chat').append(text);
            }
        });
        assert.equal(await page.evaluate(()=>ownObservers()),0);
        assert.equal(await page.locator('.al-toast-region').count(),0);
        assert.equal(await page.evaluate(()=>assertHost()),true);
        assert.equal(await page.evaluate(()=>hostCallbacks),0,'Private notifications must not invoke host callbacks');
        assert(await page.locator('.toast').filter({hasText:'Other extension'}).count(),'Archive clear never clears other extensions');
        assert.deepEqual(errors,[]);
        console.log(`PASS ${viewport.width}px ${theme}: centered viewport coordinates; theme colors/icons; Archive branding; no startup effects; all levels; modal nesting; clipping/scroll; raw dialog; links; timeout; 25 lifecycle cycles; foreign isolation`);
        await page.close();
      }
    }
} finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
