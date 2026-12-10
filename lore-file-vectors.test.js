// Archive Lore — AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileVectorStore} from './lore-file-vectors.js';
import {fileVectorAddresses,FILE_VECTOR_PREFIX} from './lore-file-vector-format.js';
import {sharedVectorStore} from './lore-shared-embeddings.js';
import {embeddingKey} from './lore-api.js';
import {sharedEmbeddings} from './server/shared-embeddings.js';
import {privateStore} from './server/storage.js';

const hash=value=>createHash('sha256').update(value).digest('hex');
const key=(text='한글 원문 🐹',book='Book',model='model')=>embeddingKey({cacheNamespace:'ns',embeddingProvider:'gemini',embeddingModel:model},JSON.stringify([book,'1']),text);
const missing=async()=>{throw Object.assign(Error('No plugin'),{status:404});};
function localStore(entries=[]){
    const data=new Map(entries);
    return {data,get:async key=>data.get(key),keys:async after=>{const keys=[...data.keys()].sort().filter(k=>after===undefined||k>after).slice(0,64);return {keys,after:keys.length===64?keys.at(-1):undefined};}};
}
function fixture(t){
    const root=fs.mkdtempSync(path.join(os.tmpdir(),'al-native-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
    const files=path.join(root,'user','files');fs.mkdirSync(files,{recursive:true});
    const calls=[];let failure;
    const request=async(url,options)=>{
        calls.push({url,...options});assert.equal(options.headers['X-CSRF-Token'],'csrf');assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');
        if(failure){const result=failure(url,options);if(result)return result;}
        const response=(status,value)=>({ok:status===200,status,json:async()=>value});
        if(url==='/api/files/verify'){
            const {urls}=JSON.parse(options.body);assert(urls.length<=64);
            return response(200,Object.fromEntries(urls.map(url=>[url,fs.existsSync(path.join(root,url))])));
        }
        if(url==='/api/files/upload'){
            const {name,data}=JSON.parse(options.body);assert.match(name,/^[A-Za-z0-9_.-]+$/);assert(name.startsWith(FILE_VECTOR_PREFIX));
            fs.writeFileSync(path.join(files,name),Buffer.from(data,'base64'));return response(200,{path:'/user/files/'+name});
        }
        assert.match(url,/^\/user\/files\/Archive-Lore-Embeddings-(input|key)-[a-f0-9]{64}\.json$/);
        const target=path.join(root,url.slice(1));if(!fs.existsSync(target))return response(404,null);
        return response(200,JSON.parse(fs.readFileSync(target,'utf8')));
    };
    const native=()=>fileVectorStore({headers:()=>({'Content-Type':'application/json','X-CSRF-Token':'csrf'}),hash,request});
    return {root,files,calls,native,fail:fn=>{failure=fn;}};
}
test('plugin-free startup migrates every browser page, preserves originals and works in an empty second browser',async t=>{
    const f=fixture(t),entries=await Promise.all(Array.from({length:130},async(_,i)=>[await key('원문 '+i),[i+1,1]])),local=localStore(entries);
    let shared=0;const first=sharedVectorStore({local,call:missing,files:f.native(),required:()=>true,onShared:()=>{shared++;}});
    await Promise.all([first.ready(),first.ready()]);assert.equal(shared,1);assert.equal(local.data.size,130);
    assert.equal(fs.readdirSync(f.files).length,130);
    const second=sharedVectorStore({local:localStore(),call:missing,files:f.native()});
    assert.deepEqual(await second.getMany([entries[129][0],'absent',entries[0][0],entries[129][0]]),[[130,1],null,[1,1],[130,1]]);
    const uploads=f.calls.filter(c=>c.url==='/api/files/upload').length;
    await sharedVectorStore({local,call:missing,files:f.native()}).ready();
    assert.equal(f.calls.filter(c=>c.url==='/api/files/upload').length,uploads);
    assert(f.calls.every(c=>c.url.startsWith('/api/files/')||c.url.startsWith('/user/files/')));
});
test('legacy hash and exact keys, renamed books and provider/input isolation survive browser migration',async t=>{
    const f=fixture(t),a=await key('A'),b=await key('B'),c=await key('C');
    const local=localStore([[hash(a.slice(13)),[1,2]],['exact-v1:'+b.slice(13),[3,4]],[c,[5,6]]]);
    const store=sharedVectorStore({local,call:missing,files:f.native()});await store.ready();
    assert.deepEqual(await store.getMany([a,await key('B','Renamed'),await key('C','Renamed')]),[[1,2],[3,4],[5,6]]);
    assert.deepEqual(await store.hasMany([await key('B','Book','other'),await key('changed')]),[false,false]);
    assert.deepEqual(await store.peekMany([a,b,c]),[true,true,true]);
});
test('failed upload/readback retains local originals and retries only remaining records',async t=>{
    const f=fixture(t),a=await key('A'),b=await key('B'),local=localStore([[a,[1,2]],[b,[3,4]]]);
    f.fail(url=>url==='/api/files/upload'?{ok:false,status:500}:null);
    const store=sharedVectorStore({local,call:missing,files:f.native()});await assert.rejects(store.ready(),/500/);assert.equal(local.data.size,2);
    f.fail(null);await store.ready();assert.deepEqual(await store.get(a),[1,2]);
    const c=await key('C');f.fail(url=>url.startsWith('/user/files/')?{ok:false,status:503}:null);
    await assert.rejects(store.put(c,[4,5]),/503/);f.fail(null);assert.deepEqual(await store.get(c),[4,5]);
});
test('existing files win during migration; explicit writes refresh across live clients and preserve other inputs',async t=>{
    const f=fixture(t),a=await key('A'),b=await key('B'),first=f.native(),second=f.native();
    await first.put(a,[9,9]);await first.migrate(localStore([[a,[1,2]]]));assert.deepEqual(await second.get(a),[9,9]);
    await Promise.all([first.put(a,[3,4]),second.put(b,[5,6])]);
    assert.deepEqual(await first.getMany([a,b]),[[3,4],[5,6]]);assert.deepEqual(await second.get(a),[3,4]);
    const reads=f.calls.filter(c=>c.url.startsWith('/user/files/')).length;
    await first.peekMany([a,b]);assert.equal(f.calls.filter(c=>c.url.startsWith('/user/files/')).length,reads);
});
test('native storage failures never silently switch to local cache; invalid records and cancellation are visible',async t=>{
    const f=fixture(t),a=await key(),local=localStore([[a,[1,2]]]);
    f.fail(()=>({ok:false,status:403}));
    const store=sharedVectorStore({local,call:missing,files:f.native()});await assert.rejects(store.ready(),/403/);assert.equal(local.data.size,1);
    f.fail(null);await store.ready();
    const address=(await fileVectorAddresses(a,hash))[0];fs.writeFileSync(path.join(f.files,address.name),JSON.stringify({version:1,identity:'wrong',vector:[1,2]}));
    await assert.rejects(store.get(a),/확인/);
    const controller=new AbortController();controller.abort();const before=f.calls.length;
    await assert.rejects(store.getMany([a],{signal:controller.signal}),{name:'AbortError'});assert.equal(f.calls.length,before);
    await assert.rejects(store.put(a,[0,0]),/형식/);
});
test('native uploads and plugin jobs share one store, including existing server-only and renamed vectors',async t=>{
    const f=fixture(t),legacyRoot=path.join(f.root,'archive-lore-server');fs.mkdirSync(legacyRoot);
    const old=await key('Old source'),k=await key('Browser source');
    await privateStore(legacyRoot,'vectors').put(old,[1,2]);
    const plugin=sharedEmbeddings(f.root,legacyRoot),browser=f.native();
    assert.deepEqual(await browser.get(old),[1,2]);await plugin.get(old); // Retain historical lazy alias recovery.
    await browser.put(k,[3,4]);assert.deepEqual(await plugin.get(k),[3,4]);
    await plugin.put(old,[5,6]);assert.deepEqual(await browser.get(await key('Old source','Renamed')),[5,6]);
    const restarted=sharedEmbeddings(f.root,legacyRoot);assert.deepEqual(await restarted.get(k),[3,4]);
    assert(fs.existsSync(path.join(legacyRoot,'vectors',hash(old)+'.json')));
    const other=fixture(t);assert.equal(await other.native().get(k),null);
});
test('server file migration is restartable and rejects files outside the authenticated root',async t=>{
    const f=fixture(t),legacyRoot=path.join(f.root,'archive-lore-server');fs.mkdirSync(legacyRoot);
    const k=await key();await privateStore(legacyRoot,'vectors').put(k,[1,2]);
    const other=fixture(t);fs.rmSync(f.files,{recursive:true});fs.symlinkSync(other.files,f.files,process.platform==='win32'?'junction':'dir');
    assert.throws(()=>sharedEmbeddings(f.root,legacyRoot),/외부/);
    fs.unlinkSync(f.files);fs.mkdirSync(f.files);const plugin=sharedEmbeddings(f.root,legacyRoot);
    assert.deepEqual(await plugin.get(k),[1,2]);
    assert(fs.existsSync(path.join(f.root,'archive-lore-embeddings','migration-user-files-v1.json')));
});
