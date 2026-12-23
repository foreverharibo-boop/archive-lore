// SPDX-License-Identifier: AGPL-3.0-only
// Production drawer rendering under high-specificity, narrow-button theme rules.
import fs from 'node:fs/promises';
import http from 'node:http';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import os from 'node:os';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const args=process.env.CHROMIUM_ARGS_MODULE?(await import(process.env.CHROMIUM_ARGS_MODULE)).default.args:[];
const root=fileURLToPath(new URL('../',import.meta.url));
const source=await fs.readFile(root+'stmbJobs.js','utf8'),locale=JSON.parse(await fs.readFile(root+'locales/ko-kr.json','utf8'));
const take=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const harness=`
import {createViewSort} from '/viewSortPolicy.js';
const labels=${JSON.stringify(locale)};const tr=(key,fallback)=>labels[key]||fallback;
const escapeHtml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const TOP_INFO_BAR_ID='extensionTopBar',TOP_INFO_BAR_CHAT_NAME_ID='extensionTopBarChatName',JOB_BUTTON_ROOT_ID='archive-lore-jobs-topbar',JOB_DRAWER_ID='top_chat_archive_lore_jobs';
let topBarButton,topBarBadge,jobsPanel,jobsSummary,jobsRows,jobsActions;const jobsUiInitialized=true;
const jobsViewSort=createViewSort(),ACTIVE_STATES=new Set(['running']),TERMINAL_STATES=new Set(['failed','completed']),jobStores=new Map(),pendingApprovals=new Map();
const getStmbChatKey=()=>'',getRunningJobs=()=>[];
const getJobLabel=job=>job.type==='memory'?'메모리':'사이드 작업',getJobStateLabel=job=>job.state==='running'?'진행 중':'실패함',getStateToneClass=job=>job.state==='running'?'archive-lore-jobs-tone-running':'archive-lore-jobs-tone-failed';
const formatMessageRange=()=> '메시지 — 시작: 0 · 끝: 80',formatElapsed=()=> '0s';
const getCurrentStoreRows=()=>window.empty?[]:[{id:'one',type:'memory',state:'failed',detail:'New Profile (1)',lorebookName:'LTM - Keane, Cody, Heather - Keane, Cody, Heather - 2026-12-03',error:{message:'Token warning threshold exceeded.'}},{id:'two',type:'sidePrompt',state:'running',detail:'사이드 작업 진행',lorebookName:'LongUnbrokenBookName'.repeat(12)}];
${take('function updateJobsSortButtons()', 'const CONCURRENT_JOB_TYPES')}
${take('function placeJobsTopBarButton(', 'function tr(')}
${take('function renderStmbJobsUi()', 'function handleTopBarButtonKeydown(')}
${take('function protectJobsButtonLayout(', 'export function initStmbJobsIfTopInfoBarEnabled(')}
ensureJobsUiElements();topBarButton.addEventListener('click',toggleJobsPanel);toggleJobsPanel();window.refreshJobs=renderStmbJobsUi;window.ready=true;
`;
const fixture=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/lore-fork.css"><style>:root{--SmartThemeBlurTintColor:#faf7fa;--SmartThemeBodyColor:#403a40;--SmartThemeBorderColor:#b9aab8;--mainFontSize:16px}body{margin:8px;font:16px Arial;color:var(--SmartThemeBodyColor)}#host{max-width:760px;margin:auto}.menu_button{font:inherit;width:min-content;white-space:normal;overflow-wrap:anywhere;background:#ece6ed;border:0;border-radius:6px;padding:8px;color:inherit;cursor:pointer}#extensionTopBar{padding:10px;border:1px solid #b9aab8}#archive-lore-jobs-topbar{padding:8px}#archive-lore-jobs-topbar:before{content:'▣'}#host #top_chat_archive_lore_jobs .menu_button{width:22px!important;min-width:0!important;max-width:22px!important;flex:0 1 22px!important;white-space:normal!important;word-break:break-all!important;overflow-wrap:anywhere!important}</style><main id="host"><div id="extensionTopBar"><span id="extensionTopBarChatName">채팅</span></div></main><script type="module" src="/harness.js"></script>`;
const server=http.createServer(async(req,res)=>{try{const file=new URL(req.url,'http://local').pathname.slice(1);res.setHeader('Content-Type',file.endsWith('.css')?'text/css':file===''?'text/html':'text/javascript');res.end(file===''?fixture:file==='harness.js'?harness:await fs.readFile(root+file));}catch(e){res.statusCode=404;res.end(String(e));}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,headless:true,args});
try{const page=await browser.newPage();page.on('pageerror',e=>console.error(e));
for(const width of [320,390,768,1000])for(const font of [16,22]){
 await page.setViewportSize({width,height:850});await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready);await page.evaluate(font=>{document.body.style.fontSize=font+'px';document.documentElement.style.setProperty('--mainFontSize',font+'px')},font);
 const measurements=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,buttons:[...document.querySelectorAll('#top_chat_archive_lore_jobs .menu_button')].map(el=>{const r=el.getBoundingClientRect();return {text:el.textContent,width:r.width,height:r.height,scroll:el.scrollWidth,client:el.clientWidth}}),rows:[...document.querySelectorAll('.archive-lore-jobs-row')].map(el=>({scroll:el.scrollWidth,client:el.clientWidth})),below:(()=>{const main=document.querySelector('.archive-lore-jobs-row-main').getBoundingClientRect(),action=document.querySelector('.archive-lore-jobs-row-actions').getBoundingClientRect();return action.top>=main.bottom})()}));
 assert(!measurements.overflow,JSON.stringify({width,font,measurements}));assert(measurements.buttons.every(b=>b.height<80&&b.scroll<=b.client+1),JSON.stringify(measurements));assert(measurements.rows.every(r=>r.scroll<=r.client+1));if(width<=390)assert(measurements.below);
 await page.locator('[data-sort-field="title"]').click();assert((await page.locator('[data-sort-field="title"]').textContent()).includes('↑'));
 await page.locator('#archive-lore-jobs-topbar').click();assert.equal(await page.locator('#top_chat_archive_lore_jobs').isVisible(),false);await page.locator('#archive-lore-jobs-topbar').click();
 if(width===390&&font===16)await page.screenshot({path:path.join(os.tmpdir(),'al-jobs-fixed.png'),fullPage:true});
 await page.evaluate(()=>{window.empty=true;refreshJobs();});
 assert.equal(await page.locator('.archive-lore-jobs-empty').count(),1);
 const emptyButtons=await page.locator('.archive-lore-sort-bar .menu_button').evaluateAll(items=>items.map(b=>b.getBoundingClientRect().height));assert(emptyButtons.every(h=>h<80));
 await page.evaluate(()=>{window.empty=false;refreshJobs();});
 assert.equal(await page.locator('[data-action=retry-all]').evaluate(b=>b.style.getPropertyPriority('width')),'important');
 console.log('PASS',width,font,measurements.buttons.map(b=>b.text+':'+Math.round(b.width)+'x'+Math.round(b.height)).join(' | '));
}
}finally{await browser.close();await new Promise(r=>server.close(r));}
