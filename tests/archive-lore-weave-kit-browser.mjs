// Archive Lore modifications Copyright (C) 2026 foreverharibo-boop
// SPDX-License-Identifier: AGPL-3.0-only
import http from 'node:http';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const { chromium: pw } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const extra = process.env.CHROMIUM_ARGS_MODULE ? (await import(process.env.CHROMIUM_ARGS_MODULE)).default.args : [];
const root=fileURLToPath(new URL('../',import.meta.url));
const fixture=`<!doctype html><meta charset="utf-8"><div id="extensionsMenu"></div><div id="extensions_settings2"></div><script>
window.errors=[];window.toastr={warning:e=>errors.push(e),error:e=>errors.push(e),success:()=>{},info:()=>{}};
window.commands={};window.prompts={};window.events={};window.settings={archiveLore:{embeddingKey:'fixture-only',cacheNamespace:'fixture'}};
window.ctx={extensionSettings:settings,chatMetadata:{},characters:[{avatar:'test.png',data:{extensions:{world:'Example'}}}],characterId:0,name1:'User',name2:'Character',chat:[{name:'User',mes:'Who works at the hospital?',is_user:true},{name:'Character',mes:'We visited the hospital.'}],getCurrentChatId:()=> 'test-chat',saveMetadata:async()=>{},getTokenCountAsync:async t=>Math.ceil(t.length/3),setExtensionPrompt:(k,v)=>prompts[k]=v};
ctx.extensionSettings.connectionManager={profiles:[]};ctx.ConnectionManagerRequestService={sendRequest:()=>{throw Error('Unexpected completion request');}};
</script><script type="module" src="/scripts/extensions/third-party/archive-lore/archive-lore.js"></script>`;
const modules={
'/lib.js':`export const sha256=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');`,
'/scripts/openai.js':`export const proxies=[];export const oai_settings={openai_max_tokens:4000};`,
'/scripts/slash-commands.js':`export async function executeSlashCommands(command){const parts=command.match(new RegExp('^/hide ([0-9]+)-([0-9]+)$'));if(!parts)throw Error('unexpected command');for(let i=+parts[1];i<=+parts[2];i++)ctx.chat[i].is_system=true;}`,
'/script.js':`export const eventSource={on:(n,cb)=>(window.events[n]||=[]).push(cb),emit:async(n,...a)=>{for(const cb of window.events[n]||[])await cb(...a)}};export const event_types={WORLDINFO_UPDATED:'world',WORLDINFO_ENTRIES_LOADED:'entries',CHAT_CHANGED:'chat',MESSAGE_EDITED:'edit',MESSAGE_DELETED:'delete',MESSAGE_SWIPED:'swipe',MESSAGE_RECEIVED:'received',GENERATION_STARTED:'started',GENERATION_ENDED:'ended',GENERATION_STOPPED:'stopped'};export const extension_prompt_types={IN_CHAT:1};export const getRequestHeaders=()=>({'Content-Type':'application/json'});export const saveSettingsDebounced=()=>{};export const getCurrentChatId=()=>ctx.getCurrentChatId();export const name1='User',name2='Character',chat_metadata=ctx.chatMetadata,saveMetadata=()=>ctx.saveMetadata();`,
'/scripts/extensions.js':`export const getContext=()=>window.ctx;export const extension_settings=window.settings;`,
'/scripts/world-info.js':`export const world_names=['Example'];export const worldInfoCache=new Map();export const METADATA_KEY='world_info';export const updateWorldInfoList=async()=>{};export const createNewWorldInfo=async()=>true;export function createWorldInfoEntry(_,d){const uid=Math.max(-1,...Object.keys(d.entries).map(Number))+1;return d.entries[uid]={uid,constant:false,disable:false,key:[],vectorized:false};}`,
'/scripts/i18n.js':`export const translate=t=>t;`,
'/scripts/slash-commands/SlashCommand.js':`export const SlashCommand={fromProps:x=>x};`,
'/scripts/slash-commands/SlashCommandParser.js':`export const SlashCommandParser={addCommandObject:x=>window.commands[x.name]=x};`,
'/scripts/slash-commands/SlashCommandArgument.js':`export const ARGUMENT_TYPE={STRING:'string'};export const SlashCommandArgument={fromProps:x=>x};`,
};
let book={entries:{0:{uid:0,comment:'코어 설정',content:'두 사람은 오래된 친구다.',constant:true},1:{uid:1,comment:'첫 여행',content:'봄에 함께 바닷가를 방문했다.',constant:false}}};
const storedFiles=new Map();
const server=http.createServer(async(req,res)=>{try{
const url=new URL(req.url,'http://local').pathname;
if(url==='/'){res.setHeader('Content-Type','text/html');res.end(fixture);return;}
if(modules[url]){res.setHeader('Content-Type','text/javascript');res.end(modules[url]);return;}
// This fixture has no server plugin. Unknown plugin routes must be 404, not a
// successful empty /status response that resembles an outdated installation.
if(url.startsWith('/api/plugins/archive-lore-server/')){res.statusCode=404;res.end();return;}
if(url.startsWith('/user/files/')){const data=storedFiles.get(url);res.setHeader('Content-Type','application/json');if(data===undefined){res.statusCode=404;res.end();}else res.end(data);return;}
if(url.startsWith('/api/files/')){let raw='';for await(const chunk of req)raw+=chunk;const payload=JSON.parse(raw);res.setHeader('Content-Type','application/json');
 if(url.endsWith('/verify'))res.end(JSON.stringify(Object.fromEntries(payload.urls.map(u=>[u,storedFiles.has('/'+u)]))));
 else if(url.endsWith('/upload')){const file='/user/files/'+payload.name;storedFiles.set(file,Buffer.from(payload.data,'base64').toString('utf8'));res.end(JSON.stringify({path:file}));}
 else throw Error('Unexpected file route');return;
}
if(url.startsWith('/api/')){let raw='';for await(const chunk of req)raw+=chunk;const payload=JSON.parse(raw);if(url.endsWith('/edit'))book=payload.data;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(url.endsWith('/get')?book:{}));return;}
const file=url.split('/').pop();if(!/^[\w.-]+$/.test(file))throw Error('bad path');res.setHeader('Content-Type',file.endsWith('.css')?'text/css':'text/javascript');res.end(await fs.readFile(root+'/'+file));
}catch(e){res.statusCode=404;res.end(String(e));}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await pw.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined,args:extra,headless:true});
const page=await browser.newPage({viewport:{width:390,height:844}});const runtimeErrors=[];page.on('pageerror',e=>{runtimeErrors.push(e.message);console.error('PAGE ERROR',e.message);});page.on('console',m=>{if(m.type()==='error')console.error('CONSOLE',m.text());});page.on('response',r=>{if(r.status()>=400)console.error('HTTP',r.status(),r.url());});
await page.route('https://generativelanguage.googleapis.com/**',r=>r.fulfill({json:{embedding:{values:[1,0]}}}));
await page.goto('http://127.0.0.1:'+server.address().port);
await page.waitForFunction(()=>typeof archiveLoreInterceptor==='function' && commands['al-embed']);
assert.equal(await page.locator('#archive-lore-settings').count(),1);
assert.equal(await page.locator('[data-action="search-policy"]').count(),0);
await page.evaluate(()=>{
    ctx.chatMetadata.archiveLore={};
    Object.assign(settings.archiveLore,{enabled:true,mode:'embedding',embeddingProvider:'gemini',embeddingKey:'fixture-only',profile:'',searchProfile:'',keywordActivation:false});
    window.modelReply=()=>{throw Error('embedding recall called a completion model');};
});
// Use the real interceptor and WI hook with the existing Weave Kit v2 contract.
const weaveCheck=await page.evaluate(async()=>{
    const name='weave-kit/browser-slot/archive',kit={name,data:{entries:{
        0:{world:name,uid:0,position:7,outletName:'per',constant:true,disable:false,key:[],content:'SLOT_PERSONALITY'},
        2:{world:name,uid:2,position:7,outletName:'NPC',constant:false,disable:false,key:[],content:'Minsu left. SLOT_DOCTOR works at the hospital.'},
    }}};
    const original=JSON.stringify(kit),prior={...settings.archiveLore},priorPolicy=ctx.chatMetadata.archiveLore.searchPolicy;
    window.weaveKitArchiveSource=version=>{if(version!==2)throw Error('wrong slot protocol');return kit;};
    settings.archiveLore.injectionTokens=6000;ctx.chatMetadata.archiveLore.searchPolicy={excludedWords:['Minsu']};
    await commands['al-embed'].callback({},'');
    await archiveLoreInterceptor([],30000,()=>{throw Error('slot recall aborted');},'swipe');
    const lists={characterLore:Object.values(kit.data.entries).map(e=>structuredClone(e))};
    for(const cb of events.entries)await cb(lists);
    const entries=Object.values(lists).flat().filter(e=>e.world===name&&!e.disable);
    delete window.weaveKitArchiveSource;Object.assign(settings.archiveLore,prior);ctx.chatMetadata.archiveLore.searchPolicy=priorPolicy;
    await archiveLoreInterceptor([],30000,()=>{throw Error('ordinary recall aborted');},'swipe');
    const ordinary={chatLore:[]};for(const cb of events.entries)await cb(ordinary);
    return {entries,unchanged:original===JSON.stringify(kit),leaked:Object.values(ordinary).flat().some(e=>e.world===name)};
});
assert(weaveCheck.unchanged);assert(!weaveCheck.leaked);
assert.equal(weaveCheck.entries.length,2);
assert(weaveCheck.entries.some(e=>e.outletName==='per'&&e.content==='SLOT_PERSONALITY'));
assert(weaveCheck.entries.some(e=>e.outletName==='NPC'&&e.content.includes('SLOT_DOCTOR')&&e.content.includes('Minsu')));
assert.deepEqual(runtimeErrors,[]);assert.deepEqual(await page.evaluate(()=>window.errors),[]);
console.log(JSON.stringify({passed:true,slotEntries:weaveCheck.entries.length,sourceUnchanged:weaveCheck.unchanged,staleSlotRemoved:!weaveCheck.leaked}));
await browser.close();server.close();
