import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as migration from './lore-namespace.js';
import {fingerprintRollbackEntry} from './memoryRollback.js';
import {fingerprintRegenerationEntry} from './memoryRegeneration.js';
import {consolidationSourceHash} from './consolidationReceiptPolicy.js';
const source=readFileSync(new URL('./lore-namespace-host.js',import.meta.url),'utf8').replace(/^import .*;\r?$/gm,'').replace(/^export /gm,'');
const clone=value=>structuredClone(value);
function fixture({fresh=false,failSettings=false,failBook=false,settingsReady=true}={}){
    const settings=fresh?{STMemoryBooks:{profiles:[{name:'Original only'}]}}:
        {archiveLore:{enabled:true},STMemoryBooks:{profiles:[{name:'Custom'}],moduleSettings:{archiveLoreSimple:{enabled:true}}}};
    const memory={uid:0,comment:'Keep title',content:'Keep content',stmemorybooks:true,STMB_start:2,STMB_end:5};
    const books=new Map([['Archive Lore - A',{entries:{0:{...memory,archiveLoreRecentEvents:{key:'a'}}}}],['Original B',{entries:{0:{...memory}}}]]);
    const initial=clone({settings,books}),files=new Map(),cache=new Map(),writes=[],errors=[];
    const metadata={archiveLore:{target:'Archive Lore - A'},STMemoryBooks:{highestMemoryProcessed:5},world_info:'Archive Lore - A'};
    const events=new Map();let diskSettings=null;
    const eventSource={on:(key,fn)=>{const list=events.get(key)||[];list.push(fn);events.set(key,list);},
        makeFirst:(key,fn)=>{const list=events.get(key)||[];list.unshift(fn);events.set(key,list);},
        removeListener:(key,fn)=>events.set(key,(events.get(key)||[]).filter(f=>f!==fn)),
        emit:async(key,...args)=>{for(const fn of events.get(key)||[])await fn(...args);}};
    const reply=(status,data)=>({status,ok:status===200,json:async()=>clone(data)});
    const scope={...migration,Map,Set,Object,JSON,String,Promise,Error,TextEncoder,AbortSignal,structuredClone,
        btoa:s=>Buffer.from(s,'binary').toString('base64'),encodeURIComponent,
        sha256:s=>createHash('sha256').update(s).digest('hex'),extension_settings:settings,getContext:()=>({chatMetadata:metadata}),saveMetadataDebounced:()=>{},
        getRequestHeaders:()=>({}),settingsReady,eventSource,event_types:{SETTINGS_LOADED:'loaded',SETTINGS_UPDATED:'settings',CHAT_CHANGED:'chat',APP_READY:'ready',WORLDINFO_UPDATED:'world'},
        world_names:[...books.keys()],worldInfoCache:cache,loadWorldInfo:async name=>clone(books.get(name)),
        archiveToast:{error:message=>errors.push(message)},saveSettings:async()=>{if(failSettings)throw Error('Settings failed');diskSettings=clone(settings);await eventSource.emit('settings');},
        fetch:async(url,options={})=>{
            if(url.startsWith('/user/files/')){const name=decodeURIComponent(url.slice('/user/files/'.length));return files.has(name)?reply(200,files.get(name)):reply(404,null);}
            const body=JSON.parse(options.body || '{}');
            if(url==='/api/settings/get')return reply(200,{settings:JSON.stringify({extension_settings:diskSettings})});
            if(url==='/api/files/upload'){writes.push(body.name);files.set(body.name,JSON.parse(Buffer.from(body.data,'base64').toString('utf8')));return reply(200,{});}
            if(url==='/api/worldinfo/get')return reply(200,books.get(body.name));
            if(url==='/api/worldinfo/edit'){if(failBook)return reply(500,{});writes.push(body.name);books.set(body.name,clone(body.data));return reply(200,{});}
            throw Error('Unexpected request '+url);
        }};
    vm.createContext(scope);vm.runInContext(source,scope);
    return {scope,settings,metadata,initial,files,books,cache,writes,errors};
}
test('host upgrade keeps original settings/book/chat intact and verifies independent copies',async()=>{
    const f=fixture();f.files.set('stmb-summary-prompts.json',{version:1,overrides:{custom:{prompt:'Keep prompt'}}});
    await f.scope.initializeArchiveNamespace();
    assert.deepEqual(f.settings.STMemoryBooks,f.initial.settings.STMemoryBooks);
    assert.deepEqual(f.books.get('Original B'),f.initial.books.get('Original B'));
    assert.equal(f.metadata.STMemoryBooks.highestMemoryProcessed,5);
    assert.equal(f.metadata.ArchiveLore.highestMemoryProcessed,5);
    assert.equal(f.settings.ArchiveLore.namespaceVersion,1);
    assert.equal(f.books.get('Archive Lore - A').entries[0].ARCHIVE_LORE_start,2);
    assert.deepEqual(f.files.get('archive-lore-summary-prompts.json'),f.files.get('stmb-summary-prompts.json'));
    assert.equal(f.writes.filter(n=>n.startsWith('archive-lore-namespace-backup-')).length,1);
    const writes=f.writes.length;await f.scope.initializeArchiveNamespace();assert.equal(f.writes.length,writes);
});
test('fresh coexistence does not steal Memory Books profiles or its prompt files',async()=>{
    const f=fixture({fresh:true});f.files.set('stmb-summary-prompts.json',{version:1,overrides:{original:{prompt:'Original'}}});
    await f.scope.initializeArchiveNamespace();
    assert.equal(f.settings.ArchiveLore,undefined);
    assert.equal(f.files.has('archive-lore-summary-prompts.json'),false);
    assert.deepEqual(f.settings,f.initial.settings);
    // Normal initialization creates Archive defaults and retrieval settings.
    // A second launch must still not treat Memory Books as a legacy fork.
    f.settings.ArchiveLore={profiles:[{name:'Archive custom'}]};
    f.settings.archiveLore={enabled:true};
    await f.scope.initializeArchiveNamespace();
    assert.equal(f.settings.ArchiveLore.namespaceVersion,1);
    assert.equal(f.files.has('archive-lore-summary-prompts.json'),false);
    assert.equal(f.settings.ArchiveLore.profiles[0].name,'Archive custom');
    delete f.metadata.archiveLore;delete f.metadata.ArchiveLore;
    f.metadata.world_info='Original B';
    f.scope.adoptArchiveChat({claimed:true});
    assert.equal(f.metadata.ArchiveLore,undefined,'opening Archive on an original-only chat must not import its cursor');
});

test('startup migration does not block host activation before settings become writable',async()=>{
    const f=fixture({settingsReady:false});
    await f.scope.initializeArchiveNamespace();
    assert.equal(f.settings.ArchiveLore.namespaceVersion,undefined);
    f.scope.settingsReady=true;
    await f.scope.eventSource.emit('loaded');
    assert.equal(f.settings.ArchiveLore.namespaceVersion,1);
    assert.deepEqual(f.settings.STMemoryBooks,f.initial.settings.STMemoryBooks);
});
test('failed settings save cannot mark migration complete or delete the legacy source',async()=>{
    const f=fixture({failSettings:true});
    await assert.rejects(f.scope.initializeArchiveNamespace(),/Settings failed/);
    assert.equal(f.settings.ArchiveLore.namespaceVersion,undefined);
    assert.deepEqual(f.settings.STMemoryBooks,f.initial.settings.STMemoryBooks);
    assert.deepEqual(f.books,f.initial.books);
});
test('failed book save retains old disk/cache and an immutable backup, with visible failure',async()=>{
    const f=fixture({failBook:true});await f.scope.initializeArchiveNamespace();
    assert.deepEqual(f.books,f.initial.books);
    assert.equal(f.cache.size,0);
    assert.equal(f.errors.length,1);assert.match(f.errors[0],/실패/);
    assert.equal([...f.files.keys()].filter(n=>n.startsWith('archive-lore-namespace-backup-')).length,1);
});
test('renaming metadata keeps recovery receipts valid but never hides real changes',()=>{
    const before={uid:7,content:'Memory',stmemorybooks:true,STMB_start:1,STMB_end:3,stmbSourceEntryUids:[2],
        STMB_sidePromptRegeneration:{priorEntryState:{STMB_start:0,content:'Before'}}};
    const after=migration.convertLegacyData(before);
    for(const fingerprint of [fingerprintRollbackEntry,fingerprintRegenerationEntry,consolidationSourceHash]){
        assert.equal(fingerprint(after),fingerprint(before));
        assert.notEqual(fingerprint({...after,content:'Changed'}),fingerprint(before));
        assert.notEqual(fingerprint({...after,ARCHIVE_LORE_end:4}),fingerprint(before));
    }
});

test('passive world-info reads never convert the original extensions book or shared cache',async()=>{
    const original={entries:{0:{uid:0,content:'Original',stmemorybooks:true,STMB_start:0}}};
    const code=readFileSync(new URL('./lore-world-info.js',import.meta.url),'utf8').replace(/^import .*;\r?$/gm,'').replace(/^export /gm,'');
    const scope={...migration,structuredClone,hostLoad:async()=>original,hostSave:async()=>{}};
    vm.createContext(scope);vm.runInContext(code,scope);
    const own=await scope.loadWorldInfo('Archive Lore - A'),other=await scope.loadWorldInfo('Original');
    assert.equal(own.entries[0].archiveLoreMemory,true);assert.equal(other.entries[0].stmemorybooks,true);
    assert.equal(other.entries[0].archiveLoreMemory,undefined);
    other.entries[0].content='Read clone';assert.equal(original.entries[0].content,'Original');
});
