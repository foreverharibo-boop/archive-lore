// Real UI modules; host services and paid model calls are replaced with fixtures.
import http from 'node:http';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fixture=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/lore-fork.css">
<style>*{box-sizing:border-box}body{margin:12px;font:16px Arial;color:#393844;background:#f9f7f0}main{max-width:700px;margin:auto}.text_pole{width:100%;min-width:0;font:inherit}.menu_button{font:inherit;padding:10px;border:1px solid #cac5dd;border-radius:8px;background:#eeebf0}.checkbox_label{display:flex;align-items:center;gap:10px;font-size:var(--mainFontSize,16px)!important}.checkbox_label>span{font-size:var(--mainFontSize,16px)}input[type=checkbox]{width:18px;height:18px}fieldset{border:1px solid #cac5dd;border-radius:8px}</style>
<aside id="stmb-fixture"><button id="stmb-menu-item">Memory Books</button><select id="stmb-profile-select"><option value="original">Original profile</option></select></aside><main class="al-fork-surface"><h2>Archive Lore</h2><div id="sources"><select id="archive-lore-profile-select"><option>Personal profile</option></select><button id="archive-lore-prompt-manager">Prompts</button><button id="archive-lore-consolidation-recovery" hidden>Recovery</button></div></main><div id="search"></div>
<script type="module">
import {organizeMemoryBooks,restoreFeatureButtons} from '/lore-fork-layout.js';
import {createSimpleHome,createSimpleToggle} from '/lore-simple-ui.js';
import {simpleMode,simpleSettings,simpleSearchSettings} from '/lore-simple-mode.js';
import {createConnectionPicker} from '/lore-native-connection.js';
import {createLoreUI} from '/lore-ui.js';
import {installSettingsHelp} from '/lore-help.js';
window.mountHelp=()=>installSettingsHelp({read:()=>false,write:value=>window.savedHelp=value});
import {normalizeSettings} from '/lore-core.js';
const labels=await (await fetch('/locales/ko-kr.json')).json();const translate=(text,key)=>labels[key] || text;
window.settings={defaultProfile:0,profiles:[{name:'Personal profile',prompt:'User edit',archiveLoreConnectionProfileId:'personal'}],moduleSettings:{maxTokens:1234,archiveLoreSimple:{enabled:false}}};
window.calls=[];window.busy=false;window.errors=[];
window.archiveLoreMemoryBooks={settings:()=>settings};
window.searchSettings=normalizeSettings({enabled:false,recentCount:8,embeddingProvider:'gemini'});
const api={retrievalOnly:true,settings:()=>simpleSearchSettings(searchSettings,settings),saveSettings:patch=>{window.searchSettings=normalizeSettings({...searchSettings,...patch});},profiles:()=>[{id:'collector',name:'Saved AI'}],context:()=>({key:'test'}),error:error=>errors.push(error.message)};
const root=document.querySelector('main');
document.querySelector('#archive-lore-prompt-manager').onclick=()=>calls.push('original-prompt-handler');
function save(patch){if(busy)throw Error('작업이 끝난 뒤 변경해 주세요.');settings.moduleSettings.archiveLoreSimple={...simpleMode(settings),...patch};localStorage.setItem('simple',JSON.stringify(settings));}
window.paint=()=>{
 restoreFeatureButtons(root);
 const actions=Object.fromEntries(['al-native-collect','al-native-consolidate','al-native-undo','al-native-recover','al-search-settings'].map(id=>[id,()=>calls.push(id)]));
 actions['al-state-index']=async()=>{
  const {createStatePanel}=await import('/lore-state-ui.js');
  const states=Array.from({length:18},(_,i)=>({id:String(i),type:i<12?'person':'event',subject:'Person '+i,facet:'Job',status:'Left',description:'Moved away',
    aliases:[],evidence:{source:{end:i}},history:[]}));
  const manager={enabled:()=>false,busy:()=>!!window.fixtureStateProgress,document:()=>window.fixtureStateDoc || {},
    resolve:async()=>({doc:window.fixtureStateDoc || {},states}),applyDraft:async(_task,ids)=>{window.fixtureSelected=ids;window.fixtureStateDoc={};return ids.length;},
    editKorean:async(id,values)=>{
      if(!window.fixtureEditMode)throw Error('영어 번역에 한글이 남아 있어요.');
      states.find(state=>state.id===id).ko={...values};
      return {compressed:window.fixtureEditMode==='compact'};
    },
    subscribeProgress:listener=>{listener(window.fixtureStateProgress || null);return ()=>{};}};
  const review=async content=>{
     content.id='fixture-draft';
     root.append(content);
     return new Promise(resolve=>{
        const apply=document.createElement('button');apply.textContent='선택한 항목 적용';content.append(apply);
        apply.onclick=()=>{content.remove();resolve(true);};
     });
  };
  const panel=createStatePanel(manager,{types:{person:'인물'},confirm:async()=>false,review});
  panel.id='fixture-state';root.append(panel);
 };
 actions['al-mode-toggle']=()=>createSimpleToggle({settings,change:enabled=>{save({enabled});paint();}});
 if(simpleMode(settings).enabled){
  const effective=simpleSettings(settings);effective.profiles[0].archiveLoreConnectionProfileId=simpleMode(settings).connectionId;
  const connection=createConnectionPicker({settings:effective,profiles:[{id:'collector',name:'Saved AI'}],service:{getProfile:()=>({model:'test'}),validateProfile:()=>({selected:'openai',source:'openai'}),sendRequest(){}},compact:true,save:()=>save({connectionId:effective.profiles[0].archiveLoreConnectionProfileId})});
  actions['al-simple-panel']=()=>createSimpleHome({settings,markers:{highestMemoryProcessed:12},length:20,book:'Chat lorebook',connection,actions,translate,changeSides:(id,value)=>save({sides:{...simpleMode(settings).sides,[id]:value}})});
 }
 organizeMemoryBooks(root,actions,root);
};
window.mountSearch=()=>{const old=document.querySelector('#search'),next=document.createElement('div');next.id='search';old.replaceWith(next);createLoreUI(api).mountSettings(next);};
window.originalClicks=0;document.querySelector('#stmb-menu-item').onclick=()=>originalClicks++;paint();window.ready=true;
</script>`;
const server=http.createServer(async(req,res)=>{try{const path=new URL(req.url,'http://local').pathname;if(path==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(fixture);return;}if(path.includes('..'))throw Error('path');res.setHeader('Content-Type',path.endsWith('.css')?'text/css':'text/javascript');res.end(await fs.readFile(root+path.slice(1)));}catch(e){res.statusCode=404;res.end(String(e));}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined});
try{
 const page=await browser.newPage(), errors=[];page.on('pageerror',e=>errors.push(e.message));
 for(const width of [320,390,1000]){
  await page.setViewportSize({width,height:900});await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready);
  await page.locator('#stmb-menu-item').click();
  assert.equal(await page.evaluate(()=>originalClicks),1);
  assert.deepEqual(await page.evaluate(()=>calls),[]);
  assert.equal(await page.locator('#stmb-profile-select').inputValue(),'original');
  await page.locator('.al-simple-toggle input').check();
  await page.locator('#al-state-index').click();
  await page.locator('#fixture-state summary').first().click();
  await page.locator('#fixture-state').getByText('기존 로어북으로 상태 인덱스 생성').waitFor();
  const stateList=page.locator('#fixture-state');
  assert.equal(await stateList.getByText(/^Person \d+ · Left$/).count(),18);
  assert.equal(await stateList.getByRole('heading',{name:'인물',exact:true}).count(),0);
  assert.equal(await stateList.getByRole('heading',{name:'주요 사건',exact:true}).count(),0);
  assert.equal(await stateList.getByRole('textbox',{name:'영어 제목'}).count(),0);
  await stateList.getByRole('button',{name:'수정',exact:true}).first().click();
  assert.equal(await stateList.getByRole('textbox',{name:'한국어 제목'}).inputValue(),'Person 0');
  await stateList.getByRole('button',{name:'영어 원문 수정',exact:true}).click();
  assert.equal(await stateList.getByRole('textbox',{name:'영어 제목'}).inputValue(),'Person 0');
  assert.equal(await stateList.getByRole('textbox',{name:'영어 내용'}).inputValue(),'Moved away');
  const expanded='A complete translated sentence. '.repeat(15);
  await stateList.getByRole('textbox',{name:'영어 내용'}).fill(expanded);
  assert.equal(await stateList.getByRole('textbox',{name:'영어 내용'}).inputValue(),expanded);
  assert.equal(await stateList.getByRole('textbox',{name:'영어 내용'}).getAttribute('maxlength'),null);
  await stateList.getByRole('button',{name:'한국어로 수정',exact:true}).click();
  const correction='마렌은 궁전을 떠난 은퇴한 요리사다.';
  await stateList.getByRole('textbox',{name:'한국어 내용'}).fill(correction);
  await stateList.getByRole('button',{name:'수정 저장',exact:true}).click();
  await stateList.locator('[role=status]').filter({hasText:'영어 번역에 한글이 남아 있어요.'}).waitFor();
  assert.equal(await stateList.getByRole('textbox',{name:'한국어 내용'}).inputValue(),correction);
  await page.evaluate(()=>window.fixtureEditMode='compact');
  await stateList.getByRole('button',{name:'수정 저장',exact:true}).click();
  await stateList.locator('[role=status]').filter({hasText:'원문과 주입용 요약을 저장했어요.'}).waitFor();
  assert.equal(await stateList.getByText(correction,{exact:true}).count(),1);
  await stateList.getByRole('button',{name:'수정',exact:true}).first().click();
  assert.equal(await stateList.getByRole('textbox',{name:'한국어 내용'}).inputValue(),correction);
  await page.evaluate(()=>window.fixtureEditMode='fallback');
  await stateList.getByRole('button',{name:'수정 저장',exact:true}).click();
  await stateList.locator('[role=status]').filter({hasText:'최신 원문을 사용해요.'}).waitFor();
  await page.locator('#fixture-state').evaluate(node=>{node.dispose?.();node.remove();});
  await page.evaluate(()=>{window.fixtureStateProgress={done:39,total:160};});
  await page.locator('#al-state-index').click();
  await page.locator('#fixture-state').getByText('상태 분석 39 / 160').waitFor();
  await page.locator('#fixture-state').evaluate(node=>{node.dispose?.();node.remove();});
  await page.evaluate(()=>{window.fixtureStateProgress=null;window.fixtureStateDoc={task:{ready:true}};});
  await page.locator('#al-state-index').click();
  const draft=page.locator('#fixture-draft');
  await draft.getByRole('heading',{name:'상태 갱신 초안'}).waitFor();
  assert.equal(await draft.locator('input:checked').count(),18);
  await draft.getByRole('button',{name:'전체 해제'}).click();
  assert.equal(await draft.locator('input:checked').count(),0);
  await draft.getByRole('button',{name:'전체 선택'}).click();
  assert.equal(await draft.locator('input:checked').count(),18);
  await draft.getByRole('button',{name:'전체 해제'}).click();
  await draft.locator('input').last().check();
  await draft.getByRole('button',{name:'선택한 항목 적용'}).click();
  await page.waitForFunction(()=>window.fixtureSelected?.[0]==='17');
  await page.locator('#fixture-state').evaluate(node=>{node.dispose?.();node.remove();});
  // A stored, fully hidden selection can trigger a toast as soon as it is compiled.
  // Render the real layout with that old scene and let both deferred frames run.
  const previews=await page.evaluate(async()=>{
   const {mountLazyDetails}=await import('/lore-native-lazy.js');
   const {organizeMemoryBooks}=await import('/lore-fork-layout.js');
   const calls=[];
   for(const mode of ['simple','advanced']){
    const panel=document.createElement('div');
    panel.innerHTML='<select id="archive-lore-profile-select"></select><div id="archive-lore-scene"><span data-al-scene-tokens></span></div>';
    document.body.append(panel);
    organizeMemoryBooks(panel,mode==='simple'?{'al-simple-panel':()=>document.createElement('section')}:{},panel);
    mountLazyDetails(panel,{isCurrent:()=>true,loadScene:()=>{calls.push(mode);return null;}});
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if(mode==='advanced'){
     const details=panel.querySelector('.al-selected-scene');
     await new Promise(resolve=>{details.addEventListener('toggle',resolve,{once:true});details.open=true;});
    }
    panel.remove();
   }
   return calls;
  });
  assert.deepEqual(previews,['advanced'],'only expanding the visible selection should load the previous range');
  assert.equal(await page.locator('.al-home-tabs').count(),0);assert.equal(await page.locator('[data-simple-side]:checked').count(),3);
  assert.equal(await page.locator('#archive-lore-profile-select').isVisible(),false);
  assert.equal(await page.locator('#al-native-books').count(),0);
  if(process.env.SIMPLE_MODE_SCREENSHOT && width===320)await page.screenshot({path:process.env.SIMPLE_MODE_SCREENSHOT,fullPage:true});
  assert((await page.locator('.al-simple-sides').boundingBox()).height<=110,'side choices stay compact on mobile');
  const sideStyle=await page.locator('[data-simple-side]').first().evaluate(input=>{
   const style=getComputedStyle(input),reference=getComputedStyle(document.querySelector('.al-simple-toggle input'));
   return {width:style.width,height:style.height,padding:style.padding,borderRadius:style.borderRadius,referenceRadius:reference.borderRadius,fontSize:parseFloat(getComputedStyle(input.nextElementSibling).fontSize)};
  });
  assert.equal(sideStyle.width,'18px');assert.equal(sideStyle.height,'18px');assert.equal(sideStyle.padding,'0px');
  assert.equal(sideStyle.borderRadius,sideStyle.referenceRadius,'side checkboxes keep the same host appearance as the mode checkbox');
  assert(sideStyle.fontSize<=14,'side labels stay compact despite host checkbox label font rules');
  assert.equal(await page.locator('#archive-lore-consolidation-recovery').isVisible(),false);
  await page.locator('[data-simple-side="feelings"]').uncheck();await page.locator('#al-home-connection').selectOption('collector');
  await page.evaluate(()=>paint());assert.equal(await page.locator('[data-simple-side="feelings"]').isChecked(),false);assert.equal(await page.locator('#al-home-connection').inputValue(),'collector');
  assert.deepEqual(await page.evaluate(()=>calls),[],'toggling and setup never collect');
  await page.locator('#al-native-collect').click();assert.deepEqual(await page.evaluate(()=>calls),['al-native-collect']);
  assert.equal(await page.evaluate(()=>originalClicks),1);
  assert.equal(await page.locator('#stmb-profile-select').inputValue(),'original');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no mobile overflow');
  await page.evaluate(()=>window.busy=true);await page.locator('.al-simple-toggle input').click();assert.equal(await page.locator('.al-simple-toggle input').isChecked(),true);
  await page.evaluate(()=>window.busy=false);
  await page.evaluate(()=>mountSearch());assert.equal(await page.locator('#search [name="recentCount"]').count(),0);assert.equal(await page.locator('#search [name="enabled"]').count(),0);
  await page.locator('#search [name="embeddingProvider"]').selectOption('nanogpt');await page.locator('#search [name="embeddingKey"]').fill('fixture-key');await page.locator('#search [name="embeddingKey"]').dispatchEvent('change');
  assert.equal(await page.evaluate(()=>searchSettings.embeddingKeys.nanogpt),'fixture-key');assert.equal(await page.evaluate(()=>searchSettings.recentCount),8);
  await page.locator('.al-simple-toggle input').uncheck();assert.equal(await page.locator('.al-home-tabs button').count(),3);
  await page.locator('[data-home-tab="settings"]').click();await page.locator('#archive-lore-prompt-manager').click();assert.deepEqual(await page.evaluate(()=>calls),['al-native-collect','original-prompt-handler']);
  assert.equal(await page.evaluate(()=>settings.profiles[0].prompt),'User edit');assert.equal(await page.evaluate(()=>settings.moduleSettings.maxTokens),1234);
  await page.evaluate(()=>mountSearch());assert.equal(await page.locator('#search [name="recentCount"]').count(),1);
  // The real detailed-help switch also controls static recent-event explanations.
  await page.evaluate(()=>{window.help=mountHelp();});
  const helpToggle=page.locator('[data-al-help-toggle]');
  await page.locator('#search [data-settings-tab="collection"]').click();
  await page.locator('#search [name="recentEventsEnabled"]').check();
  const recentNotes=page.locator('#search [data-recent-events-settings] > small, #search [data-recent-events-settings] > p');
  assert.equal(await recentNotes.count(),2);
  for(const note of await recentNotes.all())assert.equal(await note.isVisible(),false);
  await helpToggle.check();
  for(const note of await recentNotes.all())assert.equal(await note.isVisible(),true);
  await helpToggle.uncheck();
  for(const note of await recentNotes.all())assert.equal(await note.isVisible(),false);
  assert.equal(await page.locator('#search [name="recentEventsPercent"]').isVisible(),true);
  await page.evaluate(()=>{help.dispose();document.documentElement.classList.remove('al-detailed-help-off');});
  assert.deepEqual(await page.evaluate(()=>errors),[]);
 }
 assert.deepEqual(errors,[]);console.log('PASS: simple/advanced switching, mobile layout, side choices, connection persistence, busy rollback, compact connection settings and original handlers.');
}finally{await browser.close();server.close();}
