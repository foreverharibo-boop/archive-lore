// Archive Lore © 2026 foreverharibo-boop — AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {detectSimulationRequest,simulationSearchContext,createSimulationCapture,readActiveSimulation,validateSimulationContext} from './lore-simulation.js';
import {normalizeSettings} from './lore-core.js';
const directives={
 initial:'<simulation_directive priority="critical">\n<rule>This is a STANDALONE SIMULATION requested by the user.</rule>\n</simulation_directive>',
 continue:'<simulation_continue_directive priority="critical">\n<rule>This is a CONTINUATION of a previous simulation response — NOT a regular roleplay turn.</rule>\n</simulation_continue_directive>',
 rp:'<simulation_talk_directive priority="critical">\n<rule>The user is now playing inside this simulation, turn by turn. This is still the standalone simulation, NOT the main roleplay.</rule>\n</simulation_talk_directive>',
 haribo:'Continue this independent roleplay scene as Alex and the supporting cast.\nThe simulation scene and its conversation below are the active timeline. The main chat is background only; do not resume its current scene.\nWrite only the next character response in the established narrative style and language. No OOC commentary, recap, headings or user-turn repetition.',
};
const old='OLD SIMULATION ANSWER';
const last='The most recent reply.\n\nIt has several paragraphs.\n\nAnd an ending.';
const sim={id:'s',currentIndex:0,responses:[old],continuations:{0:['EARLIER REPLY',last]}};
const main=[{is_user:true,mes:'MAIN CHAT MUST NEVER BECOME THE QUERY'}];
const user='What was that promise?';
function body(kind,scene=old+'\n\nOLDER USER TURN\n\nEARLIER REPLY\n\n'+last){
 if(kind==='initial')return 'OOC: Write a diary about our first meeting.';
 const sceneTag=kind==='rp'?'scene_so_far':'response_so_far';
 return `<original_request>\nOLD REQUEST\n</original_request>\n\n<${sceneTag}>\n${scene}\n</${sceneTag}>`+
 (kind==='rp'?`\n\n<user_turn>\n${user}\n</user_turn>`:kind==='haribo'?`\n\n<latest_user_turn name="Dana">\n${user}\n</latest_user_turn>`:kind==='ooc'?`\n\n<continuation_direction>\n${user}\n</continuation_direction>`:'');
}
function signal(kind,position,source=body(kind)){
 const directive=directives[kind==='ooc'?'continue':kind];
 const prompts={},chat=structuredClone(main),options={quietToLoud:true,quiet_prompt:''};
 if(position==='bottom'){options.quiet_prompt=directive+'\n\n'+source+'\n\nLANGUAGE RULE';prompts.sim_manager_output_language={value:'LANGUAGE RULE'};}
 else {prompts.sim_manager_directive={value:directive};if(position==='temporary')chat.push({is_user:true,mes:source,extra:{sim_manager_ghost:true}});else prompts.sim_manager_ooc={value:source,depth:position==='depth1'?1:0};}
 return {type:'quiet',options,prompts,chat};
}
for(const kind of ['initial','continue','ooc','rp','haribo'])for(const position of ['depth0','depth1','temporary','bottom'])
test(`${kind} at ${position} uses exactly the requested one/two messages`,()=>{
 const input=signal(kind,position),before=structuredClone(input),request=detectSimulationRequest(input);
 assert(request);const context=simulationSearchContext(request,sim);
 assert.deepEqual(context.messages.map(m=>m.mes),kind==='initial'?[body(kind)]:kind==='continue'?[last]:[last,user]);
 assert.deepEqual(validateSimulationContext(context),context.messages);
 assert.deepEqual(input,before);assert(!JSON.stringify(context).includes('OLD'));assert(!JSON.stringify(context).includes('MAIN CHAT'));
});
test('regenerated continuation takes the preceding reply, including its multiple paragraphs',()=>{
 const request=detectSimulationRequest(signal('continue','bottom',body('continue',old+'\n\nEARLIER REPLY')));
 assert.equal(simulationSearchContext(request,sim).messages[0].mes,'EARLIER REPLY');
});
test('initial regeneration uses its original request, never its prior answer',()=>{
 assert.deepEqual(simulationSearchContext(detectSimulationRequest(signal('initial','bottom')),sim).messages.map(m=>m.mes),[body('initial')]);
});
test('unrelated quiet, quoted old markers, edits, normal and impersonate are excluded',()=>{
 for(const text of ['Summarize this chat','<revision_task priority="critical">Rewrite</revision_task>','Old message: '+directives.initial,'<simulation_directive priority="critical">Something else</simulation_directive>'])
  assert.equal(detectSimulationRequest({type:'quiet',options:{quietToLoud:true,quiet_prompt:text},chat:main}),null);
 for(const type of ['normal','regenerate','impersonate'])assert.equal(detectSimulationRequest({...signal('initial','depth0'),type}),null);
 assert.equal(detectSimulationRequest({type:'quiet',prompts:{sim_manager_directive:{value:directives.initial}},chat:main}),null);
});
test('generation capture is single-use and clears on normal, dry-run, stop/chat-change',()=>{
 const capture=createSimulationCapture();capture.capture(signal('initial','bottom'));assert(capture.take('quiet'));assert.equal(capture.take('quiet'),null);
 for(const next of [{...signal('initial','bottom'),dryRun:true},{type:'normal'}]){capture.capture(signal('initial','bottom'));capture.capture(next);assert.equal(capture.take('quiet'),null);}
 capture.capture(signal('initial','bottom'));capture.clear();assert.equal(capture.take('quiet'),null);
});
test('malformed follow-up never falls back to full scene or main chat',()=>{
 assert.throws(()=>simulationSearchContext(detectSimulationRequest(signal('continue','bottom')),null),/직전 답변/);
 assert.throws(()=>simulationSearchContext(detectSimulationRequest(signal('continue','bottom')), {...sim,continuations:{0:['WRONG']}}),/일치하지/);
 assert.throws(()=>validateSimulationContext({version:1,kind:'rp',messages:main}),/시뮬 검색/);
 assert.equal(normalizeSettings().simulationEnabled,false);assert.equal(normalizeSettings({simulationEnabled:true}).simulationEnabled,true);
});
for(const name of ['SillyTavern-SimulationManager','SillyTavern-SimulationManager-Haribo'])test(`read active ${name} modules without changing stored data`,async()=>{
 const state={simGenerating:true,currentSimId:'s'},calls=[];const before=structuredClone(sim);
 const root=`https://st.test/scripts/extensions/third-party/${name}/`;
 const result=await readActiveSimulation({document:{querySelectorAll:()=>[{src:root+'index.js'}]},location:new URL('https://st.test/'),load:async url=>{
  calls.push(url);return url.endsWith('state.js')?{S:state}:{getSimulations:()=>[sim]};
 }});
 assert.equal(result,sim);assert.deepEqual(sim,before);assert.deepEqual(calls,[root+'state.js',root+'store.js']);
});
