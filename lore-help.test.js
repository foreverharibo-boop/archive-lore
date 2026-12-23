// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {HELP,helpFor} from './lore-help-catalog.js';
const control=(id='',name='',dataset={},classes=[])=>({id,name,dataset,classList:{contains:k=>classes.includes(k)}});
test('every static native setting control has guidance, including reminder data keys',()=>{
 const files=['templates.js','profileManager.js','sidePromptsPopup.js','clipManager.js','index.js','utils.js','stmbJobs.js','confirmationPopup.js'];
 const missing=[];let count=0;
 for(const file of files){for(const [tag]of fs.readFileSync(new URL(file,import.meta.url),'utf8').matchAll(/<(?:input|select|textarea)\b[^>]*>/g)){
  if(/\stype="(?:file|hidden)"/.test(tag))continue;
  const id=tag.match(/\sid="([^"]*)"/)?.[1]||'',name=tag.match(/\sname="([^"]*)"/)?.[1]||'',memoryReminder=tag.match(/data-memory-reminder="([^"]*)"/)?.[1];
  if(!(id||name||memoryReminder) || /\$\{/.test(id||name))continue;
  count++;if(!helpFor(control(id,name,{memoryReminder})))missing.push(file+': '+(id||name||memoryReminder));
 }}
 assert(count>0,'setting controls must be discovered');assert.deepEqual(missing,[]);
});
test('dynamic side editors and library operation settings resolve to the correct guidance',()=>{
 for(const id of ['archive-lore-sp-edit-prompt','archive-lore-sp-new-response-format','archive-lore-pm-edit-prompt','archive-lore-apm-new-prompt','archive-lore-compaction-request-profile-select','archive-lore-clip-entry-position','archive-lore-clip-entry-order-mode','archive-lore-consolidation-preview-content-5'])assert(helpFor(control(id)),id);
 for(const key of ['archive-lore-sp-set-item-prompt','archive-lore-sp-set-item-label','archive-lore-sp-set-item-macro'])assert(helpFor(control('','',{},[key])),key);
 assert.match(helpFor(control('','',{alHelpKey:'range-end'})),/끝 번호도 포함/);
 assert.equal(helpFor(control('','',{memoryReminder:'automaticMemoryReminderInterval'})),'');
 assert.equal(helpFor(control('unknown-host-setting')),'');
});
test('guidance distinguishes hidden-message inclusion, budgets, profile roles and optional server scope',()=>{
 assert.equal(HELP['archive-lore-unhide-before-memory'],undefined);
 assert.equal(HELP['archive-lore-topical-clip-include-hidden-messages'],undefined);
 assert.match(HELP['archive-lore-max-tokens'],/출력 토큰/);
 assert.match(HELP.injectionTokens,/최종 토큰 예산/);
 assert.match(HELP.autoEmbed,/API 비용/);
 assert.match(HELP.profile,/기본 검색 AI/);
 assert.match(HELP.serverEnabled,/선택 기능/);
});
