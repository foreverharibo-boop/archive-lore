// Archive Lore — AGPL-3.0-only
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {openSearchPolicyEditor} from '../lore-search-policy-ui.js';
import {createSearchPolicyStore} from '../lore-search-policy-store.js';
const dom=new JSDOM('<main></main>');globalThis.document=dom.window.document;
dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
dom.window.HTMLDialogElement.prototype.close=function(){this.dispatchEvent(new dom.window.Event('close'));};
let context={key:'A/one',avatar:'A.png',characterName:'A',chatName:'one'},settings={},metadata={},errors=[];
const store=createSearchPolicyStore({context:()=>context,settings:()=>settings,metadata:()=>metadata,busy:()=>false,
 saveCharacter:async(key,policy)=>settings.characterSearchPolicies={...settings.characterSearchPolicies,[key]:policy},
 saveMetadata:async policy=>metadata.searchPolicy=policy,invalidate(){}});
const api={searchPolicy:{...store,preview:async()=>[{label:'Book 1',content:'MIN-SU left. Lee stayed.'}]},error:e=>errors.push(e)};
const tick=()=>new Promise(r=>setImmediate(r));
let dialog=openSearchPolicyEditor(api);
const click=async label=>{[...dialog.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||b.textContent)===label).click();await tick();};
assert.equal(dialog.querySelector('[data-policy-scope]').value,'chat');
await click('메모 추가');let note=dialog.querySelector('[aria-label="서사 메모"]');note.value='<img src=x onerror=alert(1)> 민수와 절교했다.';note.dispatchEvent(new dom.window.Event('input'));
let words=dialog.querySelector('[data-policy-words]');words.value='minsu';words.dispatchEvent(new dom.window.Event('input'));
await click('걸러질 문장 미리보기');assert.match(dialog.querySelector('pre').textContent,/MIN-SU left/);assert(!dialog.querySelector('pre').textContent.includes('Lee stayed'));
await click('현재 범위 저장');assert.equal(metadata.searchPolicy.notes.length,1);assert.deepEqual(metadata.searchPolicy.mentionOnlyNames,['minsu']);assert(!dialog.querySelector('img'));
let scope=dialog.querySelector('[data-policy-scope]');scope.value='character';scope.dispatchEvent(new dom.window.Event('change'));
await click('메모 추가');note=dialog.querySelector('[aria-label="서사 메모"]');note.value='Common note.';note.dispatchEvent(new dom.window.Event('input'));await click('현재 범위 저장');
assert.equal(store.effective().narrativeNotes.length,2);
await click('닫기');assert(!dialog.isConnected);
context={...context,key:'A/two',chatName:'two'};metadata={};dialog=openSearchPolicyEditor(api);assert.equal(dialog.querySelectorAll('[aria-label="서사 메모"]').length,0);
scope=dialog.querySelector('[data-policy-scope]');scope.value='character';scope.dispatchEvent(new dom.window.Event('change'));assert.equal(dialog.querySelector('[aria-label="서사 메모"]').value,'Common note.');
context={key:'B/one',avatar:'B.png'};await click('현재 범위 저장');assert.equal(errors.length,1);assert.match(errors[0].message,/채팅방/);assert.equal(store.effective().narrativeNotes.length,0);
await click('닫기');dom.window.close();console.log('PASS editor persistence, scope isolation, exclusion preview, literal text, stale-chat save rejection');
