import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import Handlebars from 'handlebars';
import { sideWriteModeControl } from './lore-side-write-mode.js';
const source=fs.readFileSync(new URL('./sidePromptsPopup.js',import.meta.url),'utf8');
function extract(name,async=false) {
 const start=source.indexOf(`${async?'async ':''}function ${name}(`);
 assert(start>=0,name);return source.slice(start,source.indexOf('\n}\n',start)+2);
}
function harness(enabled) {
 const tpl={key:'first',name:'Relationship',enabled,prompt:'Keep relationships',responseFormat:'Text',
  triggers:{onAfterMemory:{enabled:true},onInterval:{visibleMessages:5}},settings:{saveAllVersions:true,previousMemoriesCount:7,additionalContext:{enabled:true},overrideProfileEnabled:true,overrideProfileIndex:1,
   lorebook:{entryTitleOverride:'Legacy title',targetLorebookName:'Book'}}};
 const saved=[],errors=[],html=[];
 const scope={
  getTemplate:async()=>tpl,translate:s=>s,tr:(_k,s)=>s,escapeHtml:s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;'),
  DOMPurify:{sanitize:s=>s},POPUP_TYPE:{TEXT:1},POPUP_RESULT:{AFFIRMATIVE:1},withGoBackButton:s=>s,
  sideSearchControl:()=>'',sideWriteModeControl,
  getLorebookTargetSelectValue:()=> '__memory__',getMemoryLorebookName:()=> 'Book',world_names:['Book'],
  validateKeywordsMacroConfig:()=>({ok:true}),validateRuntimeMacroTriggerConfig:()=>({runtimeMacros:[]}),
  upsertTemplate:async data=>{saved.push(data);return 'created'},refreshList:async()=>{},
  archiveLoreFork:true,window:{dispatchEvent(){}},CustomEvent:class{},
  toastr:{error:msg=>errors.push(msg),info(){},success(){}},console,
  Popup:class{
   constructor(content){html.push(content);this.dlg={querySelector:selector=>{
    const id=selector.slice(1), prefix=id.startsWith('archive-lore-sp-edit')?'archive-lore-sp-edit':'archive-lore-sp-new';
    if(!content.includes(`id="${id}"`))return null;
    const suffix=id.slice(prefix.length),values={'-name':'Edited name','-prompt':'Updated instructions','-response-format':'Plain text',
     '-lb-target-select':'__memory__','-write-mode':'refresh','-lb-mode':'blue','-lb-position':'0','-lb-order-value':'100','-lb-entry-keywords':'relationship'};
    return {value:values[suffix]??'',checked:['-trg-aftermem','-lb-prevent','-archive-search'].includes(suffix),dataset:{originalValue:'__memory__'},style:{},addEventListener(){},focus(){}};
   }};}
   async show(){return 1;}
  },
 };
 vm.createContext(scope);vm.runInContext(extract('buildLorebookTargetBlock')+'\n'+extract('openEditTemplate',true)+'\n'+extract('openNewTemplate',true),scope);
 return {scope,saved,errors,html};
}
for(const enabled of [true,false])test(`saving simplified editor preserves outside power state (${enabled}) and storage identity`,async()=>{
 const h=harness(enabled);await h.scope.openEditTemplate({},'first');
 assert.deepEqual(h.errors,[]);assert.equal(h.saved.length,1);
 const result=h.saved[0];assert.equal(result.enabled,enabled);assert.equal(result.name,'Edited name');
 assert.equal(result.prompt,'Updated instructions');assert.equal(result.settings.lorebook.entryTitleOverride,'Legacy title');
 assert.equal(result.settings.lorebook.targetLorebookName,'Book');assert.equal(result.settings.sideWriteMode,'refresh');
 for(const key of ['saveAllVersions','previousMemoriesCount','additionalContext','overrideProfileEnabled','overrideProfileIndex'])assert.equal(result.settings[key],undefined,key);
 assert.equal(result.triggers.onAfterMemory.enabled,true);
 assert.equal(result.triggers.onInterval,undefined);
 assert(!h.html[0].includes('trg-interval'));assert(!h.html[0].includes('interval-container'));
 assert(!/id="archive-lore-sp-edit-(enabled|save-all-versions|trg-manual|prev-mem-count|ac-enabled|override-enabled|lb-entry-title-override)"/.test(h.html[0]));
 assert.equal((h.html[0].match(/class="al-side-heading"/g)||[]).length,2);
 assert(h.html[0].includes('id="archive-lore-sp-edit-lb-target-select"'));
});
test('new editor works without removed controls and leaves activation to the outer power button',async()=>{
 const h=harness();await h.scope.openNewTemplate({});
 assert.deepEqual(h.errors,[]);assert.equal(h.saved.length,1);assert.equal(h.saved[0].enabled,false);
 assert.equal(h.saved[0].settings.lorebook.entryTitleOverride,undefined);
 assert.equal(h.saved[0].settings.sideWriteMode,'refresh');
 assert(!h.html[0].includes('trg-interval'));assert(!h.html[0].includes('interval-container'));
});
test('Run now is accessible and disabled with power off',()=>{
 const templateSource=fs.readFileSync(new URL('./templatesSidePrompts.js',import.meta.url),'utf8');
 const scope={Handlebars};vm.createContext(scope);
 vm.runInContext(templateSource.replace(/import .*?;\n/,'').replace('export const sidePromptsTableTemplate =','globalThis.render ='),scope);
 const render=enabled=>scope.render({items:[{key:'a',name:'A',enabled}]});
 assert.match(render(true),/archive-lore-sp-action-run[^>]*aria-label="지금 실행"\s*>/);
 assert.match(render(false),/archive-lore-sp-action-run[^>]*disabled/);
 assert(!render(true).includes('archive-lore-sp-special-mode'));
});
