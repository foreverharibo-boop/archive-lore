// Archive Lore — AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSearchPolicy, normalizeMentionNames, blockedMemoryWords, availableNarrativeNotes, resolveSearchPolicy, filterMemoryText, hasExcludedWord, filterRecallChunks, attachNarrativeNotes } from './lore-search-policy.js';
import { createSearchPolicyStore } from './lore-search-policy-store.js';
import { embeddingChunks, textUnits, formatInjection, fitInjection, parseJson, applyNativePolicy, entryId } from './lore-core.js';
import { prepareNativeInjection, installNativeInjection, activateNativeInjection } from './lore-native-injection.js';
import { selectionOutputSchema } from './lore-selection-output.js';
import { recallMentionMessages } from './lore-mention-context.js';

test('old exclusions migrate to optional direct mentions; explicit empty settings stay empty',()=>{
    const migrated=normalizeSearchPolicy({excludedWords:['민수','MIN-SU','min su']});
    assert.deepEqual(migrated.subjects.map(row=>row.aliases),[['민수'],['MIN-SU']]);assert(migrated.subjects.every(row=>row.mentionOnly));
    assert.deepEqual(normalizeSearchPolicy(migrated),migrated);
    assert.deepEqual(normalizeSearchPolicy({excludedWords:['민수'],mentionOnlyNames:[]}).subjects,[]);
    assert.deepEqual(normalizeMentionNames(['민수, Minsu','Lee, 이연','Min-su, 김민수']),['Lee, 이연','민수, Minsu, 김민수']);
});
test('one direct alias opens the entire group in both scopes, while other names remain blocked',()=>{
    const config=resolveSearchPolicy({mentionOnlyNames:['민수, Minsu']},{mentionOnlyNames:['Min-su, 김민수','Lee']});
    const message=mes=>[{mes,is_user:true}];
    assert.deepEqual(blockedMemoryWords(config,message('MIN–SU씨는 어떻게 됐지?')),['Lee']);
    assert.deepEqual(blockedMemoryWords(config,message('김민수를 만나자.')),['Lee']);
    assert(blockedMemoryWords(config,message('Minsoo를 만나자.')).includes('민수'));
    const lists={entries:[{world:'Book',uid:0,content:'Minsu left. Lee stayed.',key:['Minsu']}]};
    applyNativePolicy(lists,{enabled:true,keywordActivation:true,books:['Book'],messages:message('민수는?'),...config});
    assert.equal(lists.entries[0].content,'Minsu left.');assert(!lists.entries[0].disable);
});
test('only the current user input opens names; assistant replies, old input and empty continuations do not',()=>{
    const config={mentionOnlyMemoryNames:['민수, Minsu']};
    const history=[{mes:'민수와 만났어.',is_user:true},{mes:'좋았어.'},{mes:'병원으로 가자.',is_user:true}];
    assert(blockedMemoryWords(config,history).length);
    history[1].mes='민수는 지금 없어.';assert(blockedMemoryWords(config,history).length);
    history.at(-1).mes='민수 얘기를 해 줘.';assert.deepEqual(blockedMemoryWords(config,history),[]);
    history.at(-1).mes='병원으로 가자.';
    history[1].is_system=true;history.at(-1).name='Minsu';assert(blockedMemoryWords(config,history).length);
    const regeneration=[{mes:'병원은?',is_user:true},{mes:'Minsu가 있어.'}];
    assert(blockedMemoryWords(config,recallMentionMessages(regeneration,{generationType:'regenerate'})).length);
    assert(blockedMemoryWords(config,recallMentionMessages(regeneration,{generationType:'continue'})).length);
    regeneration[0].mes='민수는?';
    for(const generationType of ['regenerate','swipe'])assert.deepEqual(blockedMemoryWords(config,recallMentionMessages(regeneration,{generationType})),[]);
    assert(blockedMemoryWords(config,regeneration).length);
    assert(blockedMemoryWords(config,recallMentionMessages(regeneration.slice(0,1),{generationType:'continue'})).length);
    assert(blockedMemoryWords(config,[regeneration[0],{mes:'',is_user:true}]).length);
    assert.deepEqual(blockedMemoryWords(config,[regeneration[0],{mes:'',is_user:false}]),[]);
    const simulationContext={version:1,kind:'initial',messages:[{mes:'병원에 가자.',is_user:true}]};
    assert(blockedMemoryWords(config,recallMentionMessages(regeneration,{simulationContext})).length);
    simulationContext.messages[0].mes='민수의 인터뷰';assert.deepEqual(blockedMemoryWords(config,recallMentionMessages([],{simulationContext})),[]);
    for(const kind of ['rp','ooc']){
        const simulationContext={version:1,kind,messages:[{mes:'Minsu가 떠났다.',is_user:false},{mes:'다음 날로 넘어가 줘.',is_user:true}]};
        assert(blockedMemoryWords(config,recallMentionMessages(regeneration,{simulationContext})).length);
        simulationContext.messages[1].mes='민수의 반응은?';assert.deepEqual(blockedMemoryWords(config,recallMentionMessages([],{simulationContext})),[]);
    }
    assert(blockedMemoryWords(config,recallMentionMessages(regeneration,{simulationContext:{version:1,kind:'continue',messages:[{mes:'Minsu가 떠났다.',is_user:false}]}})).length);
    const lists={entries:[{world:'Book',uid:0,content:'Minsu left.',key:['Minsu']}]};
    applyNativePolicy(lists,{enabled:true,keywordActivation:true,books:['Book'],messages:history,...config});
    assert(lists.entries[0].disable);assert.equal(lists.entries[0].content,'');
});

test('substring matching ignores case, spaces and Unicode hyphens without guessing spellings',()=>{
    for(const name of ['MIN-SU','Min su','Min‑Su','Min–Su','Min−Su','Minsu씨','김민수'])
        assert(hasExcludedWord(name,[name.includes('민수')?'민수':'minsu']));
    assert(!hasExcludedWord('민수',['민수씨']));assert(!hasExcludedWord('Minsoo',['Minsu']));
    assert(!hasExcludedWord('anything',[' -  ']));
    assert.equal(filterMemoryText('Dr. Min-su arrived. Lee kept the key.',['minsu']),' Lee kept the key.');
    assert.equal(filterMemoryText('민수는 떠났다. 지연은 남았다.',['민수']),' 지연은 남았다.');
});
test('scopes combine exclusions, preserve disabled notes, and only expose active filtered notes',()=>{
    const result=resolveSearchPolicy({notes:[{id:'1',text:'Shared note.'},{id:'2',text:'Disabled.',enabled:false}],excludedWords:['MIN-SU']},
        {notes:[{id:'1',text:'Local note.'},{id:'3',text:'Minsu is absent. Lee stayed.'}],excludedWords:['min su','Lee']});
    assert.deepEqual(result.mentionOnlyMemoryNames,['min su','Lee']);
    assert.deepEqual(result.narrativeNotes.map(note=>[note.id,note.scope,note.text]),[['character:legacy-note:1','character','Shared note.'],['chat:legacy-note:1','chat','Local note.'],['chat:legacy-note:3','chat','Minsu is absent. Lee stayed.']]);
    assert.deepEqual(availableNarrativeNotes(result,blockedMemoryWords(result)).map(n=>n.text),['Shared note.','Local note.']);
});
test('entire banned long sentence is excluded across frozen embedding chunks, keys and indices remain stable',()=>{
    const content='Minsu '+ 'had waited patiently '.repeat(300)+'. Lee kept the key.';
    const chunks=embeddingChunks({content,comment:'Minsu and Lee'});
    const before=structuredClone(chunks);
    const clean=filterRecallChunks(chunks.map((chunk,i)=>({...chunk,cacheKey:`original-${i}`,title:'Minsu and Lee'})),{content,comment:'Minsu and Lee'},['minsu'],textUnits);
    assert(clean.length);assert(clean.every(chunk=>chunk.cacheKey.startsWith('original-')));
    assert(clean.flatMap(chunk=>chunk.reviewUnits).every(unit=>unit.text==='Lee kept the key.'));
    assert.deepEqual(chunks,before);
});
test('notes use known original text, schema exposes note IDs, and malformed links are rejected',()=>{
    const notes=[{id:'chat:a',text:'They no longer meet.'}],units=[{id:'u0',entryId:'a',index:0,text:'They met.',requiredContext:[]}];
    const good=attachNarrativeNotes(units,'{"selections":[{"id":"u0","noteIds":["chat:a"]}]}',notes,parseJson);
    assert.equal(good[0].narrativeNotes[0].text,notes[0].text);
    for(const noteIds of [undefined,['invented'],'chat:a'])assert.throws(()=>attachNarrativeNotes(units,JSON.stringify({selections:[{id:'u0',noteIds}]}),notes,parseJson));
    const schema=selectionOutputSchema({selectionFormat:'ranked',memories:units,narrativeNotes:notes});
    assert.deepEqual(schema.value.properties.selections.items.properties.noteIds.items.enum,['chat:a']);
});
test('notes and memory fit atomically; shared notes render once and survive native placement/rebudgeting',async()=>{
    const note={id:'chat:a',text:'They no longer meet.'},units=[0,1].map(i=>({id:`u${i}`,entryId:entryId('Book',i),index:0,title:`Past ${i}`,text:'They met at a cafe.',narrativeNotes:[note],requiredContext:[]}));
    assert.equal(formatInjection(units).split(note.text).length-1,1);
    const limit=formatInjection([{...units[0],narrativeNotes:[]}]).length;
    assert.equal((await fitInjection(units,limit,text=>text.length)).units.length,0);
    const fitted=await fitInjection(units,2000,text=>text.length);
    const records=units.map((u,i)=>({id:u.entryId,book:'Book',entry:{uid:i,content:u.text,comment:u.title,position:i?4:1,depth:2}}));
    const result={...fitted,core:'',guidance:'',selected:new Set(units.map(u=>u.entryId))};
    for(const injectionTokens of [2000,limit,200]){
        const native=await prepareNativeInjection(result,{records},{injectionTokens,mode:'embedding'},text=>text.length);
        assert(native.result.tokens<=injectionTokens);
        if(native.result.units.length)assert(native.entries.some(entry=>entry.content.includes(note.text)));
        assert.equal(native.entries.map(e=>e.content).join('').split(note.text).length-1,native.result.units.length?1:0);
        const lists={chatLore:[]};installNativeInjection(lists,native.entries,{books:['Book'],defer:true,generation:1});
        const scan={sortedEntries:lists.chatLore,activated:{entries:new Map()}};activateNativeInjection(scan,native.entries,1);
        if(native.result.units.length)assert([...scan.activated.entries.values()].some(e=>e.content.includes(note.text)));
    }
});
test('keyword activation retains safe sentences and keys; all-blocked entries are disabled',()=>{
    const source=[{world:'Book',uid:0,key:['Minsu'],content:'Minsu left. Lee stayed.'},{world:'Book',uid:1,key:['Minsu'],content:'Minsu left.'},{world:'Other',uid:2,content:'Minsu stayed.'}];
    const lists={entries:structuredClone(source)};
    applyNativePolicy(lists,{enabled:true,books:['Book'],messages:[],keywordActivation:true,excludedMemoryWords:['minsu']});
    assert.equal(lists.entries[0].content,' Lee stayed.');assert.deepEqual(lists.entries[0].key,['Minsu']);
    assert(lists.entries[1].disable);assert.equal(lists.entries[2].content,source[2].content);
    assert.equal(source[0].content,'Minsu left. Lee stayed.');
});
test('scope persistence follows stable character identity, never writes through a stale chat or editor',async()=>{
    let context={key:'A/1',avatar:'A.png'},settings={},metadata={},busy=false,writes=0;
    const store=createSearchPolicyStore({context:()=>context,settings:()=>settings,metadata:()=>metadata,busy:()=>busy,
        saveCharacter:async(key,value)=>{settings.characterSearchPolicies={...settings.characterSearchPolicies,[key]:value};writes++;},
        saveMetadata:async value=>{metadata.searchPolicy=value;writes++;},invalidate(){}});
    let snapshot=store.read();snapshot=await store.save(snapshot,'character',{notes:[{id:'n',text:'Shared.'}]});
    context={key:'A/2',avatar:'A.png'};metadata={};assert.equal(store.effective().narrativeNotes[0].text,'Shared.');
    await assert.rejects(store.save(snapshot,'chat',{excludedWords:['bad']}),/채팅방/);
    const stale=store.read();await store.save(stale,'chat',{excludedWords:['new']});
    await assert.rejects(store.save(stale,'chat',{excludedWords:['old']}),/다른 창/);
    busy=true;await assert.rejects(store.save(store.read(),'chat',{}),/끝난 뒤/);busy=false;
    context={key:'B/1',avatar:'B.png'};metadata={};assert.deepEqual(store.effective().narrativeNotes,[]);
    context={key:'G/1',groupId:'group',avatar:'A.png'};assert.equal(store.read().characterKey,'');
    await assert.rejects(store.save(store.read(),'character',{}),/1:1/);assert.equal(writes,2);
});

test('recent-event deduplication cannot displace a selected note-bearing memory',async()=>{
    const {fitRecentInjection}=await import('./lore-recent-injection.js');
    const note={id:'chat:status',text:'They no longer meet.'};
    const anchor={id:'u0',entryId:'a',index:0,title:'Past meeting',text:'They met at a cafe.',narrativeNotes:[note],requiredContext:[]};
    const recent={...anchor,id:'recent:a:0',lane:'recent',source:{start:0,end:1},narrativeNotes:undefined};
    const fitted=await fitRecentInjection([anchor],[recent],{recentEventsEnabled:true,recentEventsPercent:50,injectionTokens:1000,mode:'embedding'},text=>text.length);
    assert.match(fitted.text,/They no longer meet/);assert(!fitted.units.some(unit=>unit.lane==='recent'));assert(fitted.tokens<=1000);
});

test('identical safe text in a different sentence is not removed with a blocked source span',()=>{
    const entry={comment:'Header',content:'[Header]\n\nMinsu said Lee stayed. Lee stayed.'};
    const clean=filterRecallChunks(embeddingChunks(entry),entry,['minsu'],textUnits);
    assert.deepEqual(clean.flatMap(chunk=>chunk.reviewUnits).map(unit=>unit.text),['Lee stayed.']);
});

test('grouped cards migrate old notes losslessly and chat cards override shared aliases and toggles',()=>{
    const previous={notes:[{id:'n',text:'A literal <tag> note.',enabled:false}],mentionOnlyNames:['민수, Minsu']};
    const migrated=normalizeSearchPolicy(previous);
    assert.equal(migrated.subjects.length,2);assert.equal(migrated.subjects[1].note,previous.notes[0].text);assert.equal(migrated.subjects[1].enabled,false);assert(migrated.subjects[1].legacy);
    assert.deepEqual(normalizeSearchPolicy({subjects:[],...previous}).subjects,[]);
    const common={subjects:[{id:'c',aliases:['블레이즈','Blaise'],note:'They are estranged.',mentionOnly:true}]};
    const local={subjects:[{id:'l',aliases:['BLAISE'],note:'They reconciled.',mentionOnly:false}]};
    const config=resolveSearchPolicy(common,local);
    assert.equal(config.storySubjects.length,1);assert.equal(config.storySubjects[0].note,'They reconciled.');
    assert.deepEqual(config.storySubjects[0].aliases,['BLAISE','블레이즈']);assert.deepEqual(blockedMemoryWords(config,[]),[]);
    local.subjects[0].enabled=false;assert.deepEqual(resolveSearchPolicy(common,local).storySubjects,[]);
});
test('named states attach by selected text without AI note IDs, including linked evidence and hard budgets',async()=>{
    const {availableStorySubjects,attachStorySubjects}=await import('./lore-search-policy.js');
    const config=resolveSearchPolicy({}, {subjects:[{id:'b',aliases:['블레이즈','Blaise'],note:'블레이즈와는 화해했다.',mentionOnly:false}]});
    const subjects=availableStorySubjects({...config,mode:'embedding'});
    const original=[{id:'a',entryId:'book:0',index:0,title:'Blaise and Lee',text:'Lee kept the key.',requiredContext:[]}];
    assert.deepEqual(attachStorySubjects(original,subjects),original); // A title alone is not selected evidence.
    original[0].requiredContext=[{id:'b',entryId:'book:0',index:1,title:'Blaise and Lee',text:'BLAISE returned.'}];
    const units=attachStorySubjects(original,subjects);
    assert.equal(units[0].narrativeNotes[0].text,'블레이즈와는 화해했다.');assert(!original[0].narrativeNotes);
    const tooSmall=await fitInjection(units,formatInjection([original[0],...original[0].requiredContext]).length,t=>t.length);
    assert.equal(tooSmall.units.length,0);
    const fitted=await fitInjection(units,3000,t=>t.length);assert.equal(fitted.text.split('블레이즈와는 화해했다.').length-1,1);
    const row={id:'book:0',book:'Book',entry:{uid:0,content:'Lee kept the key. BLAISE returned.',position:1}};
    const native=await prepareNativeInjection({...fitted,core:''},{records:[row]},{injectionTokens:3000,mode:'embedding'},t=>t.length);
    assert.equal(native.entries.map(e=>e.content).join('').split('블레이즈와는 화해했다.').length-1,1);
});
test('recent and searched memories share one named state within the existing budget',async()=>{
    const {availableStorySubjects,attachStorySubjects}=await import('./lore-search-policy.js');
    const {fitRecentInjection}=await import('./lore-recent-injection.js');
    const config={...resolveSearchPolicy({}, {subjects:[{id:'b',aliases:['Blaise'],note:'Blaise is now a friend.'}]}),mode:'embedding',recentEventsEnabled:true,recentEventsPercent:50,injectionTokens:3000};
    const subjects=availableStorySubjects(config);
    const search=attachStorySubjects([{id:'a',entryId:'a',index:0,title:'Past',text:'Blaise left.'}],subjects);
    const recent=attachStorySubjects([{id:'b',entryId:'b',index:0,title:'Now',text:'Blaise returned.',lane:'recent',source:{start:0,end:0}}],subjects);
    const fitted=await fitRecentInjection(search,recent,config,t=>t.length);
    assert.equal(fitted.text.split('Blaise is now a friend.').length-1,1);assert(fitted.tokens<=config.injectionTokens);
    const records=[{id:'a',book:'Book',entry:{uid:0,content:'Blaise left.',position:1}},{id:'b',book:'Book',entry:{uid:1,content:'Blaise returned.',position:4,depth:2}}];
    const native=await prepareNativeInjection({...fitted,core:''},{records},config,t=>t.length);
    assert.equal(native.entries.map(e=>e.content).join('').split('Blaise is now a friend.').length-1,1);
    assert.equal(native.result.text.split('Blaise is now a friend.').length-1,1);
});
