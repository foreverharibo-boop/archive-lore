import { ARCHIVE_COLLECTION_PRESET_KEY, ARCHIVE_COLLECTION_PROMPT, resolveCollectionPresetKey } from './lore-collection-preset.js';
import {isRetiredStockPrompt,retireStockPromptOverrides} from './lore-retired-prompts.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {bindSavedConnection} from './lore-native-connection.js';

function manager(file, initial, runtime = {}) {
    let saved=structuredClone(initial),fail=false;
    const scope={convertLegacyData,convertLegacyMacros,resolveCollectionPresetKey,retireStockPromptOverrides,console,Date,structuredClone,btoa,unescape,encodeURIComponent,
        getRequestHeaders:()=>({}),getBuiltInPresetPrompts:()=>({}),getDefaultPrompt:()=> '',
        getBuiltInArcPrompts:()=>({}),getDefaultArcPrompt:()=> '',
        FILE_NAMES:{PROMPTS_FILE:'prompts.json',ARC_PROMPTS_FILE:'arc.json'},SCHEMA:{CURRENT_VERSION:1},DISPLAY_NAME_DEFAULTS:{summary:'Summary'},DISPLAY_NAME_I18N_KEYS:{},
        translate:s=>s,CONSOLIDATION_REGENERATION_PRESET_KEY:'regen',GROUP_CHAT_CONSOLIDATION_PRESET_KEY:'group',
        isOrdinaryConsolidationPreset:()=>true,isRegenerationOnlyPreset:()=>false,isGroupChatOnlyPreset:()=>false,
        selectConsolidationDefaultPresetKey:()=> 'arc_default',
        fetch:async(_url,options)=>{
            if(options.method==='POST'){
                if(fail)return {ok:false,statusText:'offline'};
                saved=JSON.parse(Buffer.from(JSON.parse(options.body).data,'base64').toString());return {ok:true};
            }
            if (saved === null) return {ok:false,status:404};
            return {ok:true,text:async()=>JSON.stringify(saved),json:async()=>structuredClone(saved)};
        }};
    Object.assign(scope, runtime);
    let code=fs.readFileSync(new URL(file,import.meta.url),'utf8').replace(/^import[\s\S]*?from ['"][^'"]+['"];\s*/gm,'').replace(/^export\s*\{[\s\S]*?\};/gm,'').replace(/^export /gm,'');
    vm.runInNewContext(code,scope);
    return {scope,saved:()=>saved,fail:()=>{fail=true;}};
}
for(const file of ['./summaryPromptManager.js','./arcAnalysisPromptManager.js']){
    test(`${file}: Korean/emoji names get nonempty distinct IDs; old empty ID editable and deletable`,async()=>{
        const {scope:m,saved}=manager(file,{version:1,overrides:{'':{displayName:'분요약',prompt:'keep'}}});
        await m.upsertPreset('','edited','분요약');assert.equal(saved().overrides[''].prompt,'edited');
        const first=await m.upsertPreset(null,'one','요약');const second=await m.upsertPreset(null,'two','요약');const emoji=await m.upsertPreset(null,'three','💗');
        assert(first);assert(second);assert(emoji);assert.notEqual(first,second);
        await m.removePreset('');assert.equal(Object.hasOwn(saved().overrides,''),false);
        m.clearCache();assert.equal((await m.listPresets()).some(p=>p.key===''),false);
        assert.equal(saved().overrides[first].prompt,'one');
    });
}
for(const file of ['./summaryPromptManager.js','./arcAnalysisPromptManager.js']) {
 test(file+': removed restoration cannot return stock prompts; edited prompts survive reload',async()=>{
  const {scope:m}=manager(file,{version:1,overrides:{arc_tiny:{prompt:'my tiny'},custom:{prompt:'my custom'}}});
  assert.equal(m.restoreDefaultPreset,undefined);assert.equal(m.rebuildFromBuiltIns,undefined);assert.equal(m.recreateBuiltInPrompts,undefined);
  assert.equal(await m.getPrompt('missing'),'');assert.equal(await m.getPrompt('arc_tiny'),'my tiny');m.clearCache();assert.equal(await m.getPrompt('custom'),'my custom');
 });
 test(file+': failed edit leaves cached and saved prompt unchanged',async()=>{
  const fixture=manager(file,{version:1,overrides:{custom:{prompt:'original'}}});
  await fixture.scope.getPrompt('custom');fixture.fail();await assert.rejects(fixture.scope.upsertPreset('custom','new','Renamed'));
  assert.equal(await fixture.scope.getPrompt('custom'),'original');assert.equal(fixture.saved().overrides.custom.prompt,'original');
 });
}
test('saved connection binding preserves prompts and manual configuration; rejects missing/text profiles',()=>{
    const profile={preset:'my-prompt',connection:{api:'custom',model:'old-model',endpoint:'keep'}};
    const before=structuredClone(profile);const service={getProfile:id=>({id,model:'saved-model'}),validateProfile:()=>({selected:'openai',source:'makersuite'}),sendRequest:()=>{}};
    bindSavedConnection(profile,'saved',[{id:'saved'}],service);
    assert.deepEqual(profile,{...before,archiveLoreConnectionProfileId:'saved'});
    assert.throws(()=>bindSavedConnection(profile,'gone',[],service));assert.equal(profile.archiveLoreConnectionProfileId,'saved');
    service.validateProfile=()=>({selected:'textgenerationwebui'});
    assert.throws(()=>bindSavedConnection(profile,'saved',[{id:'saved'}],service));
    bindSavedConnection(profile,'',[],null);assert.deepEqual(profile.connection,before.connection);
});
// Exercise the actual click delegation with a legacy empty-key Korean preset.
for(const name of ['setupPromptManagerEventHandlers','setupArcPromptManagerEventHandlers'])test(`${name}: delete click reaches legacy empty-key preset`,async()=>{
    const source=fs.readFileSync(new URL('./index.js',import.meta.url),'utf8');const start=source.indexOf(`function ${name}(`);const end=source.indexOf('\n/**',start);
    const listeners={};const deleted=[];const row={dataset:{presetKey:''},style:{},classList:{remove(){}}};
    const dlg={addEventListener:(event,fn)=>{listeners[event]=fn;},querySelector:()=>null,querySelectorAll:()=>[row]};
    const scope={deletePreset:async(_popup,key)=>deleted.push(key),deleteArcPreset:async(_popup,key)=>deleted.push(key)};
    vm.runInNewContext(source.slice(start,end),scope);scope[name]({dlg});
    const action={closest:()=>row,classList:{contains:cls=>cls==='archive-lore-action-delete'}};
    await listeners.click({target:{closest:()=>action},preventDefault(){},stopPropagation(){}});
    assert.deepEqual(deleted,['']);
});
test('consolidation resolves saved profile binding and passes it through keyword requests',async()=>{
    const source=fs.readFileSync(new URL('./arcanalysis.js',import.meta.url),'utf8');
    const start=source.indexOf('function resolveConnection(');const end=source.indexOf('\nfunction ',start+10);
    const scope={normalizeCompletionSource:s=>s,getCurrentApiInfo:()=>({completionSource:'openai'}),getUIModelSettings:()=>({model:'rp-model',temperature:1})};
    vm.runInNewContext(source.slice(start,end),scope);
    const conn=scope.resolveConnection({connection:{api:'current_st'},archiveLoreConnectionProfileId:'collection'});
    assert.equal(conn.archiveLoreConnectionProfileId,'collection');
    const calls=[];Object.assign(scope,{sendRawCompletionRequest:async body=>{calls.push(body);return{text:'["keyword"]'};},DEFAULT_CONSOLIDATION_KEYWORD_PROMPT:'keywords',translate:s=>s,resolveSummaryPromptPlaceholders:s=>s,getSummaryTierLabel:()=> 'arc',tr:(_key,s)=>s,parseKeywordsResponse:JSON.parse,console});
    const genStart=source.indexOf('export async function generateKeywordsForSummary(');const genEnd=source.indexOf('\n}',genStart)+2;
    vm.runInNewContext(source.slice(genStart,genEnd).replace('export ',''),scope);
    await scope.generateKeywordsForSummary('summary',conn);
    assert.equal(calls[0].archiveLoreConnectionProfileId,'collection');
});

// Use the shipped default providers, rather than an empty mock catalog, for update regressions.
function collectionRuntime() {
    const source = fs.readFileSync(new URL('./utils.js', import.meta.url), 'utf8');
    const scope = { ARCHIVE_COLLECTION_PRESET_KEY, ARCHIVE_COLLECTION_PROMPT };
    for (const name of ['getBuiltInPresetPrompts', 'getDefaultPrompt']) {
        const code = source.slice(source.indexOf('export function ' + name + '('));
        vm.runInNewContext(code.slice(0, code.indexOf('\n}') + 2).replace('export ', ''), scope);
    }
    return { ...scope, DISPLAY_NAME_DEFAULTS: { [ARCHIVE_COLLECTION_PRESET_KEY]: 'Archive Lore · Memory Collection' } };
}
async function stockPrompt() {
    const locale = JSON.parse(fs.readFileSync(new URL('./locales/ko-kr.json', import.meta.url), 'utf8'));
    for (const value of Object.values(locale)) if (typeof value === 'string' && await isRetiredStockPrompt(value)) return value;
    throw Error('Expected a known shipped stock prompt fixture');
}
for (const state of ['fresh install', 'already empty', 'stock only']) test('collection defaults recover ' + state, async () => {
    const stock = await stockPrompt();
    const initial = state === 'fresh install' ? null : {version: 1, overrides: state === 'stock only' ? {summary: {prompt: stock}} : {}};
    const fixture = manager('./summaryPromptManager.js', initial, collectionRuntime()), m = fixture.scope;
    await m.firstRunInitIfMissing({profiles: []});
    assert.deepEqual(Array.from(await m.listPresets(), p => p.key), [ARCHIVE_COLLECTION_PRESET_KEY]);
    assert.equal(await m.getPrompt('summary'), ARCHIVE_COLLECTION_PROMPT);
    assert.equal(await m.getPrompt(''), ARCHIVE_COLLECTION_PROMPT);
    assert.equal(await m.isValid(ARCHIVE_COLLECTION_PRESET_KEY), true);
    m.clearCache();
    assert.equal(await m.getPrompt(ARCHIVE_COLLECTION_PRESET_KEY), ARCHIVE_COLLECTION_PROMPT);
    assert.equal(fixture.saved().overrides.summary, undefined);
});
test('collection update preserves edited stock, renamed custom, imported and Archive overrides across reload', async () => {
    const stock = await stockPrompt();
    const overrides = {
        summary: {prompt: stock + '\nMy specific rule', displayName: 'My edited stock'},
        renamed: {prompt: 'My imported prompt', displayName: 'My custom name'},
        [ARCHIVE_COLLECTION_PRESET_KEY]: {prompt: 'My edited Archive prompt', displayName: 'My Archive'},
        stock: {prompt: stock},
    };
    const before = structuredClone(overrides);
    const fixture = manager('./summaryPromptManager.js', {version: 1, overrides}, collectionRuntime()), m = fixture.scope;
    await m.firstRunInitIfMissing({profiles: []});
    assert.equal((await m.listPresets()).length, 3);
    for (const key of ['summary', 'renamed', ARCHIVE_COLLECTION_PRESET_KEY]) {
        assert.equal(await m.getPrompt(key), before[key].prompt);
        assert.deepEqual(fixture.saved().overrides[key], before[key]);
    }
    m.clearCache();
    assert.equal(await m.getPrompt('summary'), before.summary.prompt);
    assert.equal(await m.getPrompt('missing-custom'), '', 'Do not silently replace a missing custom prompt');
});
test('default collection can be edited, copied and exported without losing the built-in after reload', async () => {
    const fixture = manager('./summaryPromptManager.js', {version: 1, overrides: {}}, collectionRuntime()), m = fixture.scope;
    const copy = await m.duplicatePreset(ARCHIVE_COLLECTION_PRESET_KEY);
    assert.equal(await m.getPrompt(copy), ARCHIVE_COLLECTION_PROMPT);
    const exported = JSON.parse(await m.exportToJSON());
    assert.equal(exported.overrides[ARCHIVE_COLLECTION_PRESET_KEY].prompt, ARCHIVE_COLLECTION_PROMPT);
    await m.upsertPreset(ARCHIVE_COLLECTION_PRESET_KEY, 'Edited default', 'My default');
    m.clearCache();
    assert.equal(await m.getPrompt(ARCHIVE_COLLECTION_PRESET_KEY), 'Edited default');
    await m.importFromJSON(JSON.stringify(exported));
    m.clearCache();
    assert.equal(await m.getPrompt(ARCHIVE_COLLECTION_PRESET_KEY), ARCHIVE_COLLECTION_PROMPT);
    assert.equal(await m.getPrompt(copy), ARCHIVE_COLLECTION_PROMPT);
});
test('both real collection resolvers recover blank and retired selections and preserve inline custom prompts', async () => {
    const fixture = manager('./summaryPromptManager.js', {version: 1, overrides: {custom: {prompt: 'Keep custom'}}}, collectionRuntime());
    const scope = { SummaryPromptManager: fixture.scope, getCustomPresetPrompt: fixture.scope.getPrompt, isRetiredStockPrompt };
    for (const [file, name] of [['utils.js', 'getEffectivePrompt'], ['index.js', 'getEffectivePromptAsync']]) {
        const source = fs.readFileSync(new URL('./' + file, import.meta.url), 'utf8');
        const start = source.indexOf('async function ' + name + '('), end = source.indexOf('\n}', start) + 2;
        vm.runInNewContext(source.slice(start, end), scope);
        for (const preset of ['', 'summary', 'minimal']) assert.equal(await scope[name]({preset}), ARCHIVE_COLLECTION_PROMPT);
        assert.equal(await scope[name]({preset: 'custom'}), 'Keep custom');
        assert.equal(await scope[name]({preset: 'summary', prompt: 'My inline edit'}), 'My inline edit');
    }
    await assert.rejects(scope.getEffectivePrompt({preset: 'missing-custom'}), /프롬프트가 없습니다/);
});
import {convertLegacyData,convertLegacyMacros} from './lore-namespace.js';
