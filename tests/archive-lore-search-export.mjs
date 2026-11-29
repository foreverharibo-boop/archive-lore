// Archive Lore — AGPL-3.0-only
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const html=`<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/lore-style.css"><div id="settings"></div><script type="module">
import {createLoreUI} from '/lore-ui.js';import {createDiagnostics} from '/lore-diagnostics.js';
window.errors=[];window.key='chat';window.diagnostics=createDiagnostics();
createLoreUI({settings:()=>({}),profiles:()=>[],context:()=>({key}),diagnostics,error:e=>errors.push(e.message)}).mountSettings(document.querySelector('#settings'));
</script>`;
const server=http.createServer(async(req,res)=>{
    try{if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}
        const file=path.join(root,req.url);res.setHeader('Content-Type',file.endsWith('.css')?'text/css':'text/javascript');res.end(await fs.readFile(file));
    }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,headless:true,args:['--no-sandbox']});
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const faults=[];page.on('pageerror',e=>faults.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.locator('[data-action="search-debug-arm"]').click();
    assert.match(await page.locator('[data-debug-status]').textContent(),/준비됐어/);
    await page.evaluate(()=>diagnostics.begin({chatKey:key}).captureSearch(()=>({chunks:[{text:'May fight',vector:[1,0]}]})));
    const downloaded=page.waitForEvent('download');await page.locator('[data-action="search-debug-download"]').click();
    const file=await downloaded;const report=JSON.parse(await fs.readFile(await file.path(),'utf8'));
    assert.equal(report.chunks[0].text,'May fight');assert.match(file.suggestedFilename(),/^archive-lore-search-.*\.json$/);
    assert.deepEqual(await page.evaluate(()=>errors),[]);assert.deepEqual(faults,[]);
    console.log('Search capture arm/download buttons passed at 390px; downloaded JSON verified.');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
