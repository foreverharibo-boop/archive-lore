// SPDX-License-Identifier: AGPL-3.0-only
// Actual Archive Lore interceptor and UI with a mocked SillyTavern host/API.
import http from 'node:http';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium:pw}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const extra=process.env.CHROMIUM_ARGS_MODULE?(await import(process.env.CHROMIUM_ARGS_MODULE)).default.args:[];
const root=new URL('../',import.meta.url);
const fixture=`<!doctype html><meta charset="utf-8"><div id="extensionsMenu"></div><div id="extensions_settings2"></div><script>
window.errors=[];window.toastr={warning:e=>errors.push(String(e)),error:e=>errors.push(String(e)),success(){},info(){}};
window.commands={};window.prompts={};window.events={};window.asks=[];
window.settings={archiveLore:{enabled:true,simulationEnabled:true,embeddingKey:'fixture',profile:'p',cacheNamespace:'sim',recentCount:37}};
window.ctx={extensionSettings:settings,extensionPrompts:{},chatMetadata:{},characters:[{avatar:'test.png',data:{extensions:{world:'Example'}}}],characterId:0,name1:'User',name2:'Character',chat:[{name:'User',mes:'MAIN CHAT SECRET',is_user:true},{name:'Character',mes:'MAIN CHAT ANSWER'}],getCurrentChatId:()=> 'test-chat',saveMetadata:async()=>{},saveChat:async()=>{},getTokenCountAsync:async t=>Math.ceil(t.length/3),setExtensionPrompt:(k,v)=>prompts[k]=v};
settings.connectionManager={selectedProfile:'p',profiles:[{id:'p',name:'Test',model:'fixture'}]};
ctx.ConnectionManagerRequestService={getProfile:()=>({model:'fixture'}),validateProfile:()=>({selected:'openai',source:'openai'}),sendRequest:async(_id,messages)=>{asks.push(messages);if(window.blockModel)await new Promise(r=>window.releaseModel=r);const data=JSON.parse(messages[1].content);return {choices:[{message:{content:JSON.stringify(data.memories?{selections:[{id:data.memories[0].units[0][0],priority:3,reason:'Established promise'}]}:{questions:['simulation promise']})}}]};}};
window.sim={id:'s',currentIndex:0,responses:['OLD ANSWER'],continuations:{0:['OLDER REPLY','LAST REPLY\\n\\nLast full paragraph.']}};
window.simState={simGenerating:true,currentSimId:'s'};
</script><script type="module" src="/scripts/extensions/third-party/SillyTavern-SimulationManager-Haribo/index.js"></script><script type="module" src="/scripts/extensions/third-party/archive-lore/archive-lore.js"></script>`;
const modules={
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
modules['/lib.js']='export const sha256=async text=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,"0")).join("");';
for(const name of ['SillyTavern-SimulationManager','SillyTavern-SimulationManager-Haribo']){
 const base='/scripts/extensions/third-party/'+name+'/';modules[base+'index.js']='';modules[base+'state.js']='export const S=window.simState;';modules[base+'store.js']='export const getSimulations=()=>[window.sim];';
}
const book={entries:{0:{uid:0,comment:'Core',content:'ESTABLISHED CORE',constant:true,position:0},1:{uid:1,comment:'Promise',content:'ESTABLISHED PROMISE',constant:false,position:4,depth:3,role:0}}};
let submittedJobs=0,bookWrites=0;
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://local').pathname;
 if(url==='/'){res.setHeader('Content-Type','text/html');return res.end(fixture);}
 if(modules[url]!==undefined){res.setHeader('Content-Type','text/javascript');return res.end(modules[url]);}
 if(url.startsWith('/api/')){
  let raw='';for await(const c of req)raw+=c;const body=JSON.parse(raw||'{}');let data={};
  if(url.endsWith('/status'))data={version:'0.3.24',capabilities:['sharedEmbeddings']};
  else if(url.endsWith('/vectors/get-many'))data={vectors:body.keys.map(()=>[1,0])};
  else if(url.endsWith('/vectors/has'))data={present:body.keys.map(()=>true)};
  else if(url.endsWith('/jobs/list'))data=[];
  else if(url.endsWith('/jobs'))submittedJobs++;
  else if(url.endsWith('/get'))data=book;
  else if(url.endsWith('/edit'))bookWrites++;
  res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(data));
 }
 const file=url.split('/').pop();if(!/^[\w.-]+$/.test(file))throw Error('bad path');
 res.setHeader('Content-Type',file.endsWith('.css')?'text/css':'text/javascript');res.end(await fs.readFile(new URL(file,root)));
}catch(e){res.statusCode=404;res.end(String(e));}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await pw.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:extra,headless:true});
 const page=await browser.newPage();const pageErrors=[];page.on('pageerror',e=>{pageErrors.push(e.message);console.error(e.message)});
 await page.route('https://generativelanguage.googleapis.com/**',r=>r.fulfill({json:{embedding:{values:[1,0]}}}));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.waitForFunction(()=>window.archiveLoreInterceptor);
 await page.evaluate(()=>{
  window.emit=async(n,...a)=>{for(const cb of events[n]||[])await cb(...a)};
  window.scan=async()=>{const lists={characterLore:[{world:'Example',uid:0},{world:'Example',uid:1}]};await emit('entries',lists);return lists.characterLore.filter(e=>e._archiveLoreNative)};
  window.setup=async(kind,position)=>{
   ctx.extensionPrompts={};ctx.chat=ctx.chat.filter(m=>!m.extra?.sim_manager_ghost);asks.length=0;
   const directive=kind==='initial'?'<simulation_directive priority="critical">\n<rule>This is a STANDALONE SIMULATION requested by the user.</rule>\n</simulation_directive>':kind==='rp'?'<simulation_talk_directive priority="critical">\n<rule>The user is now playing inside this simulation, turn by turn.</rule>\n</simulation_talk_directive>':'<simulation_continue_directive priority="critical">\n<rule>This is a CONTINUATION of a previous simulation response — NOT a regular roleplay turn.</rule>\n</simulation_continue_directive>';
   const scene=sim.responses[0]+'\n\n'+sim.continuations[0].join('\n\n');const tag=kind==='rp'?'scene_so_far':'response_so_far';
   const body=kind==='initial'?'SIM REQUEST':`<original_request>\nOLD REQUEST\n</original_request>\n\n<${tag}>\n${scene}\n</${tag}>`+(kind==='ooc'?'\n\n<continuation_direction>\nNEW DIRECTION\n</continuation_direction>':kind==='rp'?'\n\n<user_turn>\nNEW RP TURN\n</user_turn>':'');
   const options={quietToLoud:true,quiet_prompt:''};
   if(position==='bottom')options.quiet_prompt=directive+'\n\n'+body;
   else {ctx.extensionPrompts.sim_manager_directive={value:directive};if(position==='temporary')ctx.chat.push({mes:body,is_user:true,extra:{sim_manager_ghost:true}});else ctx.extensionPrompts.sim_manager_ooc={value:body,depth:position==='depth1'?1:0};}
   await emit('started','quiet',options,false);
  };
 });
 for(const kind of ['initial','continue','ooc','rp'])for(const position of ['bottom','temporary','depth0','depth1']){
  const result=await page.evaluate(async({kind,position})=>{
   await setup(kind,position);const before=JSON.stringify(ctx.chat);let aborted=false;
   await archiveLoreInterceptor(ctx.chat,30000,()=>aborted=true,'quiet');
   const selected=await scan(),query=JSON.stringify(asks);await emit('ended');
   return {aborted,selected,query,same:JSON.stringify(ctx.chat)===before,after:await scan(),count:settings.archiveLore.recentCount,errors:errors.splice(0)};
  },{kind,position});
  assert.equal(result.aborted,false,JSON.stringify(result.errors));assert.deepEqual(result.errors,[]);
  assert(result.selected.some(e=>e.content.includes('ESTABLISHED PROMISE')),JSON.stringify(result));
  assert(result.selected.some(e=>e.uid===1&&e.position===4&&e.depth===3&&e.role===0));
  assert.equal(result.same,true);assert.equal(result.count,37);assert.equal(result.after.length,0);
  assert(!result.query.includes('MAIN CHAT'));assert(!result.query.includes('OLD ANSWER'));assert(!result.query.includes('OLDER REPLY'));
  assert(result.query.includes(kind==='initial'?'SIM REQUEST':'Last full paragraph.'));
  if(kind==='ooc'||kind==='rp')assert(result.query.includes(kind==='ooc'?'NEW DIRECTION':'NEW RP TURN'));
 }
 // Awaited recall: final request cannot proceed while memory selection is pending.
 await page.evaluate(async()=>{await setup('initial','bottom');window.blockModel=true;window.finished=false;window.pending=archiveLoreInterceptor(ctx.chat,30000,()=>{},'quiet').then(()=>finished=true);});
 await page.waitForFunction(()=>!!window.releaseModel);assert.equal(await page.evaluate(()=>finished),false);
 await page.evaluate(async()=>{blockModel=false;releaseModel();await pending;await emit('ended');});
 // Cancellation prevents a late response installing stale memories.
 await page.evaluate(async()=>{await setup('initial','bottom');window.releaseModel=null;window.blockModel=true;window.pending=archiveLoreInterceptor(ctx.chat,30000,()=>{},'quiet');});
 await page.waitForFunction(()=>!!window.releaseModel);
 assert.equal(await page.evaluate(async()=>{await emit('stopped');blockModel=false;releaseModel();await pending;return (await scan()).length;}),0);
 await page.evaluate(()=>errors.splice(0));
 for(const mode of ['off','unrelated','dry','chat-change']){
  const result=await page.evaluate(async mode=>{
   await setup('initial','bottom');if(mode==='off')settings.archiveLore.simulationEnabled=false;
   if(mode==='unrelated')await emit('started','quiet',{quietToLoud:true,quiet_prompt:'Summarize'},false);
   if(mode==='dry')await emit('started','quiet',{},true);
   if(mode==='chat-change')await emit('chat');
   await archiveLoreInterceptor(ctx.chat,30000,()=>{},'quiet');const result={asks:asks.length,entries:(await scan()).length};settings.archiveLore.simulationEnabled=true;await emit('ended');return result;
  },mode);assert.deepEqual(result,{asks:0,entries:0});
 }
 const outdated=await page.evaluate(async()=>{settings.archiveLore.serverEnabled=true;await setup('initial','bottom');let aborted=false;await archiveLoreInterceptor(ctx.chat,30000,()=>aborted=true,'quiet');return {aborted,errors:errors.splice(0)};});
 assert.equal(outdated.aborted,true);assert(outdated.errors.some(e=>e.includes('서버 플러그인도 업데이트')));assert.equal(submittedJobs,0);assert.equal(bookWrites,0);assert.deepEqual(pageErrors,[]);
 console.log('PASS browser: 16 simulation flows, native WI positions, awaited selection, cancellation, opt-out, unrelated quiet, dry run, chat change, old-server rejection');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
