import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {convertLegacyData,convertLegacyMacros,namespaceSettings,namespaceChat,namespaceLocale,archiveBook,migrateNamespaceFiles} from './lore-namespace.js';

test('old Archive settings are copied without touching Memory Books or replacing new settings',()=>{
    const root={STMemoryBooks:{profiles:[{name:'Custom',prompt:'Keep me {{memtier1}}'}],moduleSettings:{archiveLoreSimple:{enabled:true}}}};
    const old=structuredClone(root.STMemoryBooks);
    assert.equal(namespaceSettings(root),true);
    assert.deepEqual(root.STMemoryBooks,old);
    assert.equal(root.ArchiveLore.profiles[0].prompt,'Keep me {{archive_lore_memtier1}}');
    root.ArchiveLore.profiles[0].name='Archive only';
    assert.deepEqual(root.STMemoryBooks,old);
    assert.equal(namespaceSettings(root),false);
    const originalOnly={STMemoryBooks:{profiles:[{name:'Memory Books'}]}};
    assert.equal(namespaceSettings(originalOnly),false);
    assert.equal(originalOnly.ArchiveLore,undefined);
});
test('legacy entry metadata migrates without altering content, identity, injection, or conflicts',()=>{
    const old={entries:{7:{uid:7,content:'STMB_start is literal story text.',comment:'Custom title',key:['test'],position:4,depth:2,
        stmemorybooks:true,STMB_start:5,STMB_end:8,stmbSourceEntryUids:[1],STMB_sidePromptHistory:{entries:[{stmbSummary:true}]}}}};
    const before=structuredClone(old),next=convertLegacyData(old),entry=next.entries[7];
    assert.deepEqual(old,before);assert.equal(entry.archiveLoreMemory,true);assert.equal(entry.ARCHIVE_LORE_start,5);
    assert.equal(entry.ARCHIVE_LORE_sidePromptHistory.entries[0].archiveLoreSummary,true);
    assert.equal(entry.STMB_start,undefined);assert.deepEqual(entry.archiveLoreSourceEntryUids,[1]);
    for(const key of ['uid','content','comment','key','position','depth'])assert.deepEqual(entry[key],old.entries[7][key]);
    assert.deepEqual(convertLegacyData(next),next);
    assert.deepEqual(convertLegacyData({STMB_start:1,ARCHIVE_LORE_start:2}),{STMB_start:1,ARCHIVE_LORE_start:2});
});
test('a legacy chat is adopted only with Archive evidence or an explicit Archive action',()=>{
    const metadata={STMemoryBooks:{highestMemoryProcessed:40},integrity:'keep'};
    assert.equal(namespaceChat(metadata),false);
    assert.equal(namespaceChat(metadata,{claimed:true}),true);
    metadata.ArchiveLore.highestMemoryProcessed=50;
    assert.equal(metadata.STMemoryBooks.highestMemoryProcessed,40);
    assert.equal(namespaceChat(metadata,{claimed:true}),false);
    const saved=convertLegacyData({chat_metadata:{STMemoryBooks:{highestMemoryProcessed:40}}});
    assert.equal(saved.chat_metadata.STMemoryBooks.highestMemoryProcessed,40);
    assert.equal(saved.chat_metadata.ArchiveLore.highestMemoryProcessed,40);
});
test('only Archive-owned lorebooks qualify for automatic on-disk migration',()=>{
    assert.equal(archiveBook({entries:{1:{stmemorybooks:true}}},'Memory Books'),false);
    assert.equal(archiveBook({entries:{1:{archiveLoreRecentEvents:{}}}},'Custom renamed book'),true);
    assert.equal(archiveBook({entries:{}},'Archive Lore - Character'),true);
});
test('prompt migration copies and verifies all legacy files but never overwrites destination or source',async()=>{
    const files=new Map([['stmb-summary-prompts.json',{prompts:{custom:{prompt:'Keep {{memside}}'}}}],
        ['stmb-side-prompts.json',{prompts:{old:{name:'Old'}}}],['archive-lore-side-prompts.json',{prompts:{new:{name:'New'}}}]]);
    const before=structuredClone(files),writes=[];
    const adapter={legacy:true,read:async name=>structuredClone(files.get(name)??null),write:async(name,data)=>{writes.push(name);files.set(name,structuredClone(data));}};
    await migrateNamespaceFiles(adapter);
    assert.deepEqual(writes,['archive-lore-summary-prompts.json']);
    for(const [key,value] of before)assert.deepEqual(files.get(key),value);
    assert.equal(files.get(writes[0]).prompts.custom.prompt,'Keep {{archive_lore_memside}}');
    await migrateNamespaceFiles(adapter);assert.equal(writes.length,1);
});
test('prompt read/save failures abort migration without default overwrites or removal',async()=>{
    const old={prompts:{custom:{prompt:'Retain'}}};
    await assert.rejects(migrateNamespaceFiles({legacy:true,read:async name=>name.startsWith('stmb-')?old:null,
        write:async()=>{throw Error('Disk full');}}),/Disk full/);
    await assert.rejects(migrateNamespaceFiles({legacy:true,read:async name=>name.startsWith('stmb-')?old:null,
        write:async()=>{}}),/확인하지/);
    let writes=0;
    await assert.rejects(migrateNamespaceFiles({legacy:true,read:async()=>{throw Error('Invalid JSON');},write:async()=>writes++}),/Invalid JSON/);
    assert.equal(writes,0);
    await migrateNamespaceFiles({legacy:false,read:async()=>assert.fail('Must not copy original-only prompts'),write:async()=>writes++});
});
test('old locale and macro input resolves only to independent Archive names',()=>{
    assert.deepEqual(namespaceLocale({'STMemoryBooks_Title':'제목','index.toast.title':'안내','ArchiveLore_Custom':'유지'}),
        {ArchiveLore_Title:'제목','archiveLoreUI.index.toast.title':'안내',ArchiveLore_Custom:'유지'});
    assert.equal(convertLegacyMacros('{{memtier2}} {{memside}} {{user}} literal memside'),
        '{{archive_lore_memtier2}} {{archive_lore_memside}} {{user}} literal memside');
});
test('collection command and macro registrations no longer claim original Memory Books names',()=>{
    const source=readFileSync(new URL('./index.js',import.meta.url),'utf8');
    const section=source.slice(source.indexOf('function registerSlashCommands()'),source.indexOf('\nasync function',source.indexOf('function registerSlashCommands()')));
    const names=[...section.matchAll(/name: "([^"]+)"/g)].map(m=>m[1]).filter(name=>!['interval','start','end'].includes(name));
    assert.ok(names.length>=10);assert.ok(names.every(name=>name.startsWith('archive-lore-')));
    const macros=readFileSync(new URL('./memoryTierMacros.js',import.meta.url),'utf8');
    assert.doesNotMatch(macros,/registerMacro\(['"`]mem/);
});
import vm from 'node:vm';

test('registering Archive commands preserves installed Memory Books handlers',()=>{
    const source=readFileSync(new URL('./index.js',import.meta.url),'utf8');
    const start=source.indexOf('function registerSlashCommands()');
    const end=source.indexOf('\n/**',start);
    const body=source.slice(start,end), original=()=> 'original';
    const names=['creatememory','scenememory','nextmemory','stmb-catchup','sideprompt','sideprompt-set','sideprompt-macroset','sideprompt-on','sideprompt-off','stmb-highest','stmb-set-highest','stmb-stop'];
    const registry=new Map(names.map(name=>[name,{callback:original}]));
    const scope={translate:text=>text,ARGUMENT_TYPE:{STRING:'string',NUMBER:'number'},
        SlashCommand:{fromProps:p=>p},SlashCommandArgument:{fromProps:p=>p},SlashCommandNamedArgument:{fromProps:p=>p},
        SlashCommandParser:{addCommandObject:cmd=>{assert.equal(registry.has(cmd.name),false,cmd.name+' must not replace an installed handler');registry.set(cmd.name,cmd);}},
        manualSidePromptTemplateEnumProvider:()=>[],sidePromptSetEnumProvider:()=>[]};
    for(const [,name] of body.matchAll(/callback: (\w+)/g))scope[name]=()=>name;
    vm.createContext(scope);vm.runInContext(body+';registerSlashCommands();',scope);
    for(const name of names)assert.equal(registry.get(name).callback(), 'original');
    assert.equal(registry.get('archive-lore-creatememory').callback(),'handleCreateMemoryCommand');
    assert.equal(registry.size,24);
});

test('custom property names are data, not inherited namespace mappings',()=>{
    const source=JSON.parse('{"constructor":"custom","toString":"label","__proto__":{"title":"keep"},"STMB_start":4}');
    const converted=convertLegacyData(source);
    assert.equal(converted.constructor,'custom');
    assert.equal(converted.toString,'label');
    assert.deepEqual(converted.__proto__,{title:'keep'});
    assert.equal(Object.getPrototypeOf(converted),Object.prototype);
    assert.equal(converted.ARCHIVE_LORE_start,4);
});
