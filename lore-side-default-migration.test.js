import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { migrateSideDefaults } from './lore-side-default-migration.js';
import { archiveSideTemplates, ARCHIVE_SIDE_PRESETS, sideRecordChatTarget, isArchiveSideRecordFormat } from './lore-side-presets.js';
import { validatePlainSideRecord } from './lore-native-side.js';

const fixtures=JSON.parse(fs.readFileSync(new URL('./tests/fixtures/archive-side-legacy.json',import.meta.url),'utf8'));
const document=(templates=[])=>({version:2,prompts:Object.fromEntries(templates.map(t=>[t.key,structuredClone(t)])),sets:{}});
const legacy=fixtures.filter(t=>t.key.startsWith('archive-lore-imported-') && t.settings.archiveLorePlainRecord);
const makeSet=(key,templates)=>({key,name:key,items:templates.map((t,i)=>({id:String(i),promptKey:t.key,label:'',runtimeMacros:{}})),createdAt:'before',updatedAt:'before'});
const hash=s=>createHash('sha256').update(s).digest('hex');

test('fresh/empty install supplies precisely three editable defaults and one set, without activating individual automatic runs',async()=>{
 const out=await migrateSideDefaults(document());
 assert.equal(Object.keys(out.prompts).length,3);assert.equal(Object.keys(out.sets).length,1);
 for(const t of Object.values(out.prompts)){
  assert.equal(t.enabled,true);assert.equal(t.settings.archiveLoreSetOnly,true);
  assert.equal(t.settings.sideWriteMode,'continue');assert(isArchiveSideRecordFormat(t));
  assert(!t.prompt.includes('{{'));assert(!t.responseFormat.includes('{{'));
 }
 assert.equal(out.sets[out.archiveLoreDefaults.setKey].items.length,3);
 assert.equal(await migrateSideDefaults(out),null);
 delete out.prompts[out.archiveLoreDefaults.keys.feelings];delete out.sets[out.archiveLoreDefaults.setKey];
 assert.equal(await migrateSideDefaults(out),null,'intentional deletions stay deleted');
});

test('every checked-in known default snapshot is retired, including old six raw and adapted versions',async()=>{
 assert.equal(legacy.length,6);
 for(const fixture of fixtures){
  const input=document([fixture]);const snapshot=structuredClone(input);
  const out=await migrateSideDefaults(input);
  assert(!out.prompts[fixture.key],fixture.key);assert.deepEqual(input,snapshot);
 }
});

test('localized shipped defaults and their English-output variants remain recognizable',async()=>{
 const {englishPrompt}=await import('./lore-native-defaults.js');
 for(const file of fs.readdirSync(new URL('./resources/prompts/',import.meta.url)).filter(f=>/^side-prompts-(?!en).*\.json$/.test(f))){
  const templates=JSON.parse(fs.readFileSync(new URL('./resources/prompts/'+file,import.meta.url),'utf8')).prompts;
  for(const t of Object.values(templates).filter(t=>['plotpoints','status','cast','assess'].includes(t.key))) {
   for(const prompt of [t.prompt,englishPrompt(t.prompt)]){
    const out=await migrateSideDefaults(document([{...t,prompt}]));assert(!out.prompts[t.key],file+':'+t.key);
   }
  }
 }
});

test('old six map to three, equivalent runs deduplicate, and selected set identity/records remain intact',async()=>{
 const input=document(legacy);input.sets.selected=makeSet('selected',legacy);
 input.selectedSet='selected';input.lorebook={entries:{1:{content:'Preserve existing records',templateKey:legacy[0].key}}};
 const out=await migrateSideDefaults(input,{now:'after'});
 assert.equal(out.sets.selected.items.length,3);assert.equal(out.selectedSet,'selected');
 assert.deepEqual(out.lorebook,input.lorebook);assert.equal(out.sets.selected.createdAt,'before');
 for(const item of out.sets.selected.items)assert(out.prompts[item.promptKey]);
 assert.equal(out.prompts[out.archiveLoreDefaults.keys.feelings].archiveLoreReplaces.length,3);
});

test('different row labels/macros are retained while equivalent defaults are collapsed',async()=>{
 const input=document(legacy);input.sets.custom=makeSet('custom',legacy);
 for(const item of input.sets.custom.items){item.label='custom '+item.id;item.runtimeMacros={'{{focus}}':'person '+item.id};}
 const out=await migrateSideDefaults(input);
 assert.equal(out.sets.custom.items.length,6);
 out.sets.custom.items.forEach((item,i)=>{assert.equal(item.id,String(i));assert.equal(item.label,'custom '+i);assert.deepEqual(item.runtimeMacros,{'{{focus}}':'person '+i});});
});

test('any authored change or unknown provenance is preserved; operational enabled state transfers',async()=>{
 const edits=[t=>t.name+=' custom',t=>t.prompt+=' ',t=>t.responseFormat+=' edited',t=>t.settings.extra=true,
  t=>t.settings.lorebook.targetLorebookName='My book',t=>t.triggers.commands.push('custom'),t=>t.extra='user metadata',
  t=>t.archiveLoreUserOwned=true,t=>t.key='user-copy'];
 for(const edit of edits){const t=structuredClone(legacy[0]);edit(t);const out=await migrateSideDefaults(document([t]));assert.deepEqual(out.prompts[t.key],t);}
 const disabled=structuredClone(legacy);disabled.forEach(t=>{t.enabled=false;t.updatedAt='new';});
 const out=await migrateSideDefaults(document(disabled));assert(Object.values(out.prompts).every(t=>!t.enabled));
});

test('new key/set collisions never overwrite user content and migrations do not mutate later edits',async()=>{
 const custom={...archiveSideTemplates()['archive-lore-preferences'],prompt:'My own prompt'};
 const input=document([custom]);input.sets['archive-lore-default-sides']=makeSet('archive-lore-default-sides',[custom]);
 const out=await migrateSideDefaults(input);
 assert.deepEqual(out.prompts[custom.key],custom);assert.equal(out.archiveLoreDefaults.keys.preferences,'archive-lore-preferences-2');
 assert.equal(out.archiveLoreDefaults.setKey,'archive-lore-default-sides-2');
 out.prompts[out.archiveLoreDefaults.keys.feelings].prompt='edited later';
 assert.equal(await migrateSideDefaults(out),null);
});

test('new plain-text response formats pass validation and cannot switch output into JSON',()=>{
 for(const text of ['## Alex\n- Preference: Likes tea.','- [Ongoing] Weekly visit — Alex agreed to visit Sam weekly.',
  '## Feelings and reasons\n- Alex → Sam: Trust after the rescue.\n## Relationship changes\n- Alex and Sam: Rescue → cooperation.', 'Not established.'])assert.equal(validatePlainSideRecord(text),text);
 for(const p of ARCHIVE_SIDE_PRESETS)assert.match(p.prompt,/Not established\./);
 assert.throws(()=>validatePlainSideRecord('{"entries":[]}'));
});

test('chat destination aliases preserve routing, detect conflicts, and respect explicit replacement choices without edits',()=>{
 const tpl={key:'new',archiveLoreReplaces:['old-a','old-b']};const overrides={'old-a':'A','old-b':'B'};const before=structuredClone(overrides);
 assert.deepEqual(sideRecordChatTarget(tpl,overrides),{hasOverride:false,name:'',conflict:true});
 assert.deepEqual(sideRecordChatTarget(tpl,{'old-a':'A','old-b':'A'}),{hasOverride:true,name:'A',conflict:false});
 assert.deepEqual(sideRecordChatTarget(tpl,{...overrides,new:'__memory__'}),{hasOverride:true,name:'__memory__',conflict:false});
 assert.deepEqual(overrides,before);
});

const bundled=await build({entryPoints:[fileURLToPath(new URL('./sidePromptsManager.js',import.meta.url))],bundle:true,write:false,format:'cjs',platform:'node',plugins:[{name:'host',setup(b){
 b.onResolve({filter:/^\.\.\//},a=>({path:a.path,namespace:'host'}));
 b.onLoad({filter:/.*/,namespace:'host'},()=>({contents:'export const getRequestHeaders=()=>({}),translate=s=>s,t=(s,...v)=>s.reduce((a,p,i)=>a+p+(v[i]??""),""),substituteParamsExtended=s=>s,sha256=s=>globalThis.hostHash(s);'}));
}}]});
function harness(initial=null){
 const state={disk:initial===null?null:JSON.stringify(initial),posts:0,gets:0,error:null,failPost:false};
 const scope={module:{exports:{}},exports:{},console:{log(){},warn(){}},structuredClone,btoa,unescape,encodeURIComponent,hostHash:hash,
  fetch:async(_url,o)=>{
   if(o.method==='GET'){
    state.gets++;if(state.error instanceof Error)throw state.error;
    if(state.error)return {ok:false,status:state.error};
    return {ok:state.disk!==null,status:state.disk===null?404:200,text:async()=>state.disk};
   }
   state.posts++;if(state.failPost)return {ok:false,status:500,statusText:'Failed'};
   state.disk=Buffer.from(JSON.parse(o.body).data,'base64').toString('utf8');return {ok:true};
  }};
 vm.runInNewContext(bundled.outputFiles[0].text,scope);
 return {m:scope.module.exports,state};
}

test('manager initializes once across concurrent calls, and reload keeps manual deletions',async()=>{
 const {m,state}=harness();await Promise.all([m.loadSidePrompts(),m.listTemplates(),m.listSets()]);
 assert.equal(state.posts,1);assert.equal(state.gets,1);
 const doc=JSON.parse(state.disk);await m.removeTemplate(doc.archiveLoreDefaults.keys.feelings);
 const saved=state.disk; m.clearCache();await m.loadSidePrompts();assert.equal(state.disk,saved);
});

test('HTTP/network/parse/schema failures never overwrite saved documents',async()=>{
 for(const error of [401,500,new Error('offline')]){const {m,state}=harness(document(legacy));state.error=error;await assert.rejects(m.loadSidePrompts());assert.equal(state.posts,0);}
 for(const disk of ['broken JSON',JSON.stringify({version:2,prompts:[]}),JSON.stringify({version:2,prompts:{bad:{type:'plotpoints'}}}),JSON.stringify({version:2,prompts:{x:{...legacy[0],key:'x',settings:[]}}})]){
  const {m,state}=harness();state.disk=disk;await assert.rejects(m.loadSidePrompts());assert.equal(state.posts,0);assert.equal(state.disk,disk);
 }
});

test('failed migration writes leave original file/cache intact and retry safely',async()=>{
 const {m,state}=harness(document(legacy));const old=state.disk;state.failPost=true;
 await assert.rejects(m.loadSidePrompts());assert.equal(state.disk,old);state.failPost=false;
 const out=await m.loadSidePrompts();assert.equal(Object.keys(out.prompts).length,3);assert.equal(state.gets,2);
});

test('customization, duplicate and import keep ownership/version markers through reloads',async()=>{
 const {m,state}=harness();const d=await m.loadSidePrompts();const key=d.archiveLoreDefaults.keys.preferences;
 await m.upsertTemplate({key,prompt:'My custom prompt'});const copy=await m.duplicateTemplate(key);
 await m.importFromJSON(JSON.stringify(document([fixtures[0]])));
 const stored=JSON.parse(state.disk);assert.equal(stored.archiveLoreDefaults.version,1);
 assert.equal(stored.prompts[key].archiveLoreUserOwned,true);assert.equal(stored.prompts[copy].archiveLoreUserOwned,true);
 assert.equal(stored.prompts[fixtures[0].key].archiveLoreUserOwned,true);
 m.clearCache();const loaded=await m.loadSidePrompts();assert.equal(loaded.prompts[key].prompt,'My custom prompt');assert(loaded.prompts[fixtures[0].key]);
 await assert.rejects(m.recreateBuiltInSidePrompt('plotpoints'));
});

test('loading, toggling, editing and importing remove interval configuration without changing authored content or after-memory selection',async()=>{
 const old={...archiveSideTemplates()['archive-lore-preferences'],key:'custom',name:'Custom',prompt:'My custom rules',responseFormat:'My format',
  settings:{target:'keep',intervalVisibleMessages:7},triggers:{commands:['sideprompt'],onInterval:{visibleMessages:7},onAfterMemory:{enabled:true}}};
 const expected={...old,settings:{target:'keep'},triggers:{commands:['sideprompt'],onAfterMemory:{enabled:true}}};
 const input=document([old]);input.sets.mine=makeSet('mine',[old]);
 const {m,state}=harness(input);const loaded=await m.loadSidePrompts();
 assert.deepEqual(JSON.parse(JSON.stringify(loaded.prompts.custom)),expected);assert.equal(loaded.sets.mine.items[0].promptKey,'custom');
 assert.equal((await m.listByTrigger('onInterval')).length,0);assert.equal((await m.listEnabledByType('tracker')).length,0);
 assert.equal((await m.listByTrigger('onAfterMemory')).length,1);
 await m.upsertTemplate({key:'custom',enabled:false});await m.upsertTemplate({key:'custom',enabled:true,triggers:old.triggers});
 await m.importFromJSON(JSON.stringify(document([old])));m.clearCache();await m.loadSidePrompts();
 for(const t of Object.values(JSON.parse(state.disk).prompts).filter(t=>t.name==='Custom')){
  assert.equal(t.prompt,old.prompt);assert.equal(t.responseFormat,old.responseFormat);assert.equal(t.triggers.onInterval,undefined);
  assert.equal(t.settings.intervalVisibleMessages,undefined);assert.equal(t.triggers.onAfterMemory.enabled,true);
 }
});

test('a legacy default customized with an interval is preserved before that setting is removed',async()=>{
 const old=structuredClone(fixtures[0]);old.triggers.onInterval={visibleMessages:5};
 const {m}=harness(document([old]));const loaded=await m.loadSidePrompts();
 assert.equal(loaded.prompts[old.key].prompt,old.prompt);assert.equal(loaded.prompts[old.key].triggers.onInterval,undefined);
 m.clearCache();assert.equal((await m.loadSidePrompts()).prompts[old.key].prompt,old.prompt);
});
