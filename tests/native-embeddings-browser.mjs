// Archive Lore — AGPL-3.0-only. Real IndexedDB and the upstream ST file router.
// Requires SILLYTAVERN_ROOT, TEST_NODE_MODULES (express, sanitize-filename,
// write-file-atomic), SHA256_BROWSER_MODULE, and optionally PLAYWRIGHT_MODULE.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {createJobService} from '../server/jobs.js';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const require=createRequire(path.join(process.env.TEST_NODE_MODULES,'../package.json'));
const express=require('express'),st=process.env.SILLYTAVERN_ROOT;
const source=fileURLToPath(new URL('../',import.meta.url)),root=fs.mkdtempSync(path.join(os.tmpdir(),'al-native-browser-'));
const users=new Map();
function user(handle){
    if(!users.has(handle)){
        const owner=path.join(root,handle),files=path.join(owner,'user','files');fs.mkdirSync(files,{recursive:true});
        users.set(handle,{profile:{handle},directories:{root:owner,files}});
    }
    return users.get(handle);
}
const extract=(file,name)=>{
    const text=fs.readFileSync(file,'utf8'),start=text.indexOf('export function '+name+'(');
    assert(start>=0);return text.slice(start,text.indexOf('\n}',start)+2);
};
// Bundle the actual upstream files.js router. Its two small helper exports are
// extracted verbatim to avoid booting unrelated ST services in the harness.
await build({entryPoints:[path.join(st,'src/endpoints/files.js')],outfile:path.join(root,'router.mjs'),bundle:true,format:'esm',platform:'node',plugins:[{
    name:'upstream-file-router-helpers',setup(b){
        b.onResolve({filter:/^\.\/assets\.js$/},()=>({path:'asset-validation',namespace:'helpers'}));
        b.onResolve({filter:/^\.\.\/util\.js$/},()=>({path:'client-path',namespace:'helpers'}));
        b.onLoad({filter:/.*/,namespace:'helpers'},args=>({resolveDir:st,contents:args.path==='asset-validation'
            ? `import path from 'node:path';import sanitize from 'sanitize-filename';import {UNSAFE_EXTENSIONS} from ${JSON.stringify(path.join(st,'src/constants.js'))};\n`+extract(path.join(st,'src/endpoints/assets.js'),'validateAssetFileName')
            : `import path from 'node:path';\n`+extract(path.join(st,'src/util.js'),'clientRelativePath')}));
        b.onResolve({filter:/^[a-z][a-z-]+$/},args=>({path:require.resolve(args.path),external:true}));
    },
}]});
const {router}=await import(pathToFileURL(path.join(root,'router.mjs')).href);
const app=express();app.use(express.json({limit:'5mb'}));let uploads=0;
app.use((req,res,next)=>{
    const handle=req.headers.cookie==='account=second'?'second':'first';req.user=user(handle);
    if(req.method==='POST'&&req.headers['x-csrf-token']!=='test'){res.sendStatus(403);return;}
    if(req.path==='/api/files/upload')uploads++;
    next();
});
app.use('/api/files',router);
app.use('/user/files',(req,res,next)=>express.static(req.user.directories.files)(req,res,next));
app.get('/',(_req,res)=>res.type('html').send('<!doctype html><title>Native embedding migration</title>'));
app.get('/sha256.js',(_req,res)=>res.type('js').send(fs.readFileSync(process.env.SHA256_BROWSER_MODULE)));
app.get('/:module', (req,res)=>{
    if(!/^[a-zA-Z0-9-]+\.js$/.test(req.params.module)){res.sendStatus(404);return;}
    res.type('js').send(fs.readFileSync(path.join(source,req.params.module)));
});
const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.on('listening',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
async function open(context){
    const page=await context.newPage();await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.evaluate(async()=>{
        const {sha256}=await import('/sha256.js');
        // Host sha256 also works on ordinary LAN HTTP where subtle is absent.
        Object.defineProperty(crypto,'subtle',{value:undefined});
        const {createVectorStore,embeddingKey}=await import('/lore-api.js');
        const {fileVectorStore}=await import('/lore-file-vectors.js');
        const {sharedVectorStore}=await import('/lore-shared-embeddings.js');
        const headers=()=>({'Content-Type':'application/json','X-CSRF-Token':'test'});
        const call=async route=>{const response=await fetch('/api/plugins/archive-lore-server'+route,{method:'POST',headers:headers(),body:'{}'});if(!response.ok)throw Object.assign(Error('No plugin'),{status:response.status});return response.json();};
        const local=createVectorStore();
        window.testStore={local,embeddingKey,sha256,create:()=>sharedVectorStore({local,call,files:fileVectorStore({headers,hash:sha256})})};
    });return page;
}
try{
    const first=await browser.newContext(),page=await open(first);
    const result=await page.evaluate(async()=>{
        const {local,embeddingKey,sha256,create}=testStore,keys=[];
        for(let i=0;i<130;i++){
            const key=await embeddingKey({cacheNamespace:'n',embeddingProvider:'gemini',embeddingModel:'m'},'book',`한글 원문 🐹 ${i}`);keys.push(key);
            await local.put(i===0?sha256(key.slice(13)):i===1?'exact-v1:'+key.slice(13):key,[i+1,1]);
        }
        const store=create();await Promise.all([store.ready(),store.ready()]);
        let after,count=0;do{const page=await local.keys(after);count+=page.keys.length;after=page.after;}while(after!==undefined);
        return {keys,count,values:await store.getMany([keys[0],keys[1],keys[129]])};
    });
    assert.equal(result.count,130);assert.deepEqual(result.values,[[1,1],[2,1],[130,1]]);assert.equal(uploads,130);
    const another=await browser.newContext(),appPage=await open(another);
    const shared=await appPage.evaluate(async keys=>{
        const local=await testStore.local.keys(),store=testStore.create();await store.ready();
        const vectors=await store.getMany([keys[0],keys[129],'missing']);await store.put(keys[129],[999,1]);
        return {local:local.keys.length,vectors};
    },result.keys);
    assert.equal(shared.local,0);assert.deepEqual(shared.vectors,[[1,1],[130,1],null]);
    const plugin=createJobService({sanitize:s=>s}).vectors(user('first'));
    assert.deepEqual(await plugin.get(result.keys[129]),[999,1]);
    await plugin.put(result.keys[1],[777,1]);
    assert.deepEqual(await appPage.evaluate(async k=>testStore.create().get(k),result.keys[1]),[777,1]);
    const before=uploads;await page.reload();
    const reloaded=await open(first);await reloaded.evaluate(()=>testStore.create().ready());assert.equal(uploads,before);
    const otherUser=await browser.newContext();await otherUser.addCookies([{name:'account',value:'second',url:page.url()}]);
    const otherPage=await open(otherUser);assert.equal(await otherPage.evaluate(k=>testStore.create().get(k),result.keys[0]),null);
    assert(fs.readdirSync(user('first').directories.files).every(name=>name.startsWith('Archive-Lore-Embeddings-')));
    console.log('PASS: upstream ST file router + real IndexedDB: 130 migrated records, LAN HTTP hashing, empty app sharing, reload idempotence, account isolation, plugin/native interoperability.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.rmSync(root,{recursive:true,force:true});}
