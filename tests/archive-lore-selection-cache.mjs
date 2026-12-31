// SPDX-License-Identifier: AGPL-3.0-only
// Real browser HTTP-cache reproduction. Tiny bootstrap facades follow import
// specifiers read from production; the new selector and diagnostics are real.
import http from 'node:http';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=new URL('../',import.meta.url),base='/scripts/extensions/third-party/archive-lore/';
const read=name=>fs.readFile(new URL(name,root),'utf8');
const sources=Object.fromEntries(await Promise.all(['archive-lore-fork.js','archive-lore.js','lore-book-state.js','lore-controller.js','lore-api.js','lore-diagnostics.js','lore-generous-recall.js'].map(async name=>[name,await read(name)])));
const spec=(file,target)=>{
    const value=sources[file].match(new RegExp(`['"](\\./${target.replaceAll('.','\\.')}[^'"]*)['"]`))?.[1];
    assert(value,`${file} must import ${target}`);return value;
};
const manifest=JSON.parse(await read('manifest.json'));
const edges={main:spec('archive-lore-fork.js','archive-lore.js'),controller:spec('archive-lore.js','lore-controller.js'),
    selector:spec('lore-controller.js','lore-generous-recall.js'),diagnostics:spec('archive-lore.js','lore-diagnostics.js'),
    audit:spec('lore-diagnostics.js','lore-recall-diagnostics.js'),api:spec('archive-lore.js','lore-api.js'),
    schema:spec('lore-api.js','lore-selection-output.js'),repair:spec('lore-generous-recall.js','lore-selection-repair.js')};
const {main,...selectorEdges}=edges;
for(const value of [manifest.js,main,spec('archive-lore-fork.js','index.build.js'),spec('archive-lore.js','lore-book-state.js'),spec('archive-lore.js','lore-overall-core.js'),spec('lore-book-state.js','lore-state-manager.js')])assert.match(value,/\?v=collection-recovery-0554$/);
for(const value of Object.values(selectorEdges))assert.match(value,/\?v=selection-protocol-v2$/);
let phase='old';const requests=[];
const server=http.createServer(async(req,res)=>{try{
    const url=new URL(req.url,'http://local'),file=url.pathname.slice(base.length);
    if(url.pathname==='/'){res.setHeader('Content-Type','text/html');res.setHeader('Cache-Control','no-store');res.end('<!doctype html><title>cache fixture</title>');return;}
    assert(url.pathname.startsWith(base));assert(!file.includes('/'));requests.push({phase,url:req.url});
    res.setHeader('Content-Type','text/javascript');res.setHeader('Cache-Control','public, max-age=3600');
    const updated=phase==='new';
    if(file==='archive-lore-fork.js'){res.end(`export * from '${updated?edges.main:'./archive-lore.js?v=old'}';`);return;}
    if(file==='archive-lore.js'){
        // The previous fix only versioned this parent, leaving child URLs stable.
        const fixed=req.url===base+edges.main.slice(2);
        res.end(`export * from '${fixed?edges.controller:'./lore-controller.js'}';export {createDiagnostics} from '${fixed?edges.diagnostics:'./lore-diagnostics.js'}';`);return;
    }
    if(file==='lore-controller.js'){res.end(`export {parseGenerousSelections} from '${updated?edges.selector:'./lore-generous-recall.js'}';`);return;}
    if(phase==='old'&&file==='lore-generous-recall.js'){res.end(`export function parseGenerousSelections(){throw Error('넉넉한 주입 선별 형식이 올바르지 않아.');}`);return;}
    if(phase==='old'&&file==='lore-diagnostics.js'){res.end('export function createDiagnostics(){return null;}');return;}
    res.end(await read(file));
}catch(error){res.statusCode=404;res.end(String(error));}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
    const page=await browser.newPage(),origin=`http://127.0.0.1:${server.address().port}`;
    await page.goto(origin);
    const run=async path=>page.evaluate(async url=>{
        const m=await import(url);let failure;
        try{m.parseGenerousSelections('{"selections":[{"id":"u99","priority":2}]}',[{id:'u158',entryId:'day',text:'A fact.'}]);}
        catch(e){failure={message:e.message,code:e.code,details:e.details};}
        const d=m.createDiagnostics();let debug='';
        if(d){const trace=d.begin();await trace.event('selection.plan',{selectorRevision:'selection-protocol-v2'});
            await trace.event('selection.invalid',{...failure,batch:1,attempt:1,response:'{"bad":"first"}'});
            await trace.event('selection.invalid',{...failure,batch:1,attempt:2,response:'{"bad":"second"}'});
            await trace.finish('error');debug=await d.export();}
        return {failure,debug};
    },base+path);
    assert.match((await run('archive-lore-fork.js')).failure.message,/형식이 올바르지 않아/);
    phase='new';
    // Fresh document, same browser cache. A new parent URL alone is insufficient.
    await page.goto(origin+'/?reload=1');
    assert.match((await run('archive-lore.js?v=parent-only-new')).failure.message,/형식이 올바르지 않아/);
    assert(!requests.some(r=>r.phase==='new'&&r.url===base+'lore-generous-recall.js'));
    await page.goto(origin+'/?reload=2');
    const result=await run(manifest.js);
    assert.equal(result.failure.code,'SELECTION_FORMAT');assert.match(result.failure.message,/제공하지 않은 기억 번호/);
    for(const text of ['first','second','id-not-in-batch','selection-protocol-v2'])assert(result.debug.includes(text));
    assert(requests.some(r=>r.phase==='new'&&r.url===base+edges.selector.slice(2)));
    assert(requests.some(r=>r.phase==='new'&&r.url===base+edges.audit.slice(2)));
    console.log(JSON.stringify({passed:true,parentOnlyCacheBugReproduced:true,versionedSelectorLoaded:true,bothFailuresInCopiedDebug:true}));
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
