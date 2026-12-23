import { ARCHIVE_COLLECTION_PRESET_KEY, ARCHIVE_COLLECTION_PROMPT, resolveCollectionPresetKey } from './lore-collection-preset.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {isRetiredStockPrompt,retireStockPromptOverrides,retireStockProfilePrompts} from './lore-retired-prompts.js';
const read=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8');
test('stock fingerprint migration removes unchanged localized text, retaining edits and record data',async()=>{
 const locale=JSON.parse(read('./locales/ko-kr.json'));
 const stock=[];
 for(const value of Object.values(locale))if(typeof value==='string'&&await isRetiredStockPrompt(value))stock.push(value);
 assert(stock.length>3,'localized shipped prompts must be recognized');
 const original={version:1,defaultPresetKey:'stock',overrides:{stock:{prompt:stock[0]},edited:{prompt:stock[0]+'\nMy extra rule'},custom:{prompt:'My custom prompt'}},records:[{content:'do not change'}]};
 const before=structuredClone(original),next=await retireStockPromptOverrides(original);
 assert.deepEqual(original,before);assert.equal(next.defaultPresetKey,'');assert.equal(next.overrides.stock,undefined);
 assert.deepEqual(next.overrides.edited,original.overrides.edited);assert.deepEqual(next.overrides.custom,original.overrides.custom);assert.deepEqual(next.records,original.records);
 assert.equal(await retireStockPromptOverrides(next),null);
 const settings={profiles:[{name:'Renamed',prompt:stock[0],preset:'summary'},{name:'Custom',prompt:'Keep me'}]};
 assert.equal(await retireStockProfilePrompts(settings),true);assert.equal(settings.profiles[0].prompt,undefined);assert.equal(settings.profiles[0].name,'Renamed');assert.equal(settings.profiles[1].prompt,'Keep me');assert.equal(await retireStockProfilePrompts(settings),false);
});
for(const file of ['summaryPromptManager.js','arcAnalysisPromptManager.js'])test(file+': failed/malformed reads cannot overwrite existing files; only 404 creates an empty catalog',async()=>{
 let response,writes=0;
 const scope={resolveCollectionPresetKey,retireStockPromptOverrides,structuredClone,console,Date,btoa,unescape,encodeURIComponent,getRequestHeaders:()=>({}),getBuiltInPresetPrompts:()=>({}),getBuiltInArcPrompts:()=>({}),getDefaultPrompt:()=>'',getDefaultArcPrompt:()=>'',FILE_NAMES:{PROMPTS_FILE:'summary',ARC_PROMPTS_FILE:'arc'},SCHEMA:{CURRENT_VERSION:1},DISPLAY_NAME_DEFAULTS:{},DISPLAY_NAME_I18N_KEYS:{},translate:x=>x,CONSOLIDATION_REGENERATION_PRESET_KEY:'regen',GROUP_CHAT_CONSOLIDATION_PRESET_KEY:'group',selectConsolidationDefaultPresetKey:()=>'',isGroupChatOnlyPreset:()=>false,isRegenerationOnlyPreset:()=>false,isOrdinaryConsolidationPreset:()=>true,fetch:async(_url,options)=>{if(options.method==='POST'){writes++;return {ok:true};}return response;}};
 const code=read('./'+file).replace(/^import[\s\S]*?from ['"][^'"]+['"];\s*/gm,'').replace(/^export\s*\{[\s\S]*?\};/gm,'').replace(/^export /gm,'');vm.runInNewContext(code,scope);
 for(const invalid of [{ok:false,status:500},{ok:true,text:async()=>'{broken'},{ok:true,text:async()=>'{}'}]){response=invalid;await assert.rejects(scope.listPresets());assert.equal(writes,0);}
 response={ok:false,status:404};assert.equal((await scope.listPresets()).length,0);assert.equal(writes,1);
});
test('retired controls and transfer APIs are absent; manager creation and transfer actions remain accessible icons',()=>{
 const index=read('./index.js'),profile=read('./profileManager.js'),templates=read('./templates.js'),native=read('./lore-native-preferences.js');
 assert.doesNotMatch(index,/archive-lore-export-profiles|archive-lore-import-profiles|archive-lore-automatic-memories-settings|ArchiveLore_PromptManager_Hint|archive-lore-(?:pm|apm)-recreate-builtins/);
 assert.doesNotMatch(profile,/function (?:exportProfiles|importProfiles)|isNameLocked|archive-lore-profile-additional/);
 assert.doesNotMatch(templates,/archive-lore-always-use-default|data-memory-reminder|archive-lore-auto-summary/);
 assert.doesNotMatch(native,/al-preferences-apply/);
 for(const family of ['pm','apm'])for(const action of ['new','export','import'])assert.match(index,new RegExp('id="archive-lore-'+family+'-'+action+'"[^>]*aria-label="[^"\\n]+"[^>]*><i [^>]+></i></button>'));
});
test('initialization keeps pending-save recovery hooks after removing automatic collection',()=>{
 const source=read('./index.js'),start=source.indexOf('  initializePendingProgress({'),end=source.indexOf('\n  });',start)+6;
 assert(start>0);let hooks,boundaries=0,refreshes=0,current='origin';
 const scope={initializePendingProgress:value=>hooks=value,getCurrentStmbChatRef:()=>({chatId:current}),getStmbChatKey:()=>current,refreshMemoryBoundaryUi:()=>boundaries++,refreshCollectionStatus:()=>refreshes++};
 vm.runInNewContext(source.slice(start,end),scope);
 assert.equal(hooks.getChatKey(),'origin');hooks.resolved('origin');assert.equal(boundaries,0);assert.equal(refreshes,1);
 current='other';hooks.resolved('origin');assert.equal(boundaries,0);assert.equal(refreshes,1);
});
