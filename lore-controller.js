import { blockedMemoryWords, availableNarrativeNotes, availableStorySubjects, storyContext, STORY_SUBJECT_RULES, attachStorySubjects, NARRATIVE_RULES, attachNarrativeNotes, filteredRecord, filterRecallChunks, filterMemoryText, hasExcludedWord, searchPolicySignature } from './lore-search-policy.js';
import { recallMentionMessages } from './lore-mention-context.js';
import { recentEventCandidates, EVENT_FIELD, EVENT_BOOKMARK_PROMPT, captureEventSources, bookmarkEvents, contentFingerprint } from './lore-recent-events.js';
import { fitRecentInjection } from './lore-recent-injection.js';
import { linkStates, formatStates } from './lore-state-index.js';
import { fitWithStates } from './lore-state-recall.js';
import { countCoreTokens } from './lore-injection-usage.js';
import { materializeOverallCore } from './lore-overall-core.js';
// Archive Lore modifications Copyright (C) 2026 foreverharibo-boop
// SPDX-License-Identifier: AGPL-3.0-only
import { validateSimulationContext, SIMULATION_SEARCH_RULE } from './lore-simulation.js';
import { NS, normalizeSettings, sourceRange, matchesRange, validReceipts, nextStart,
    entryAvailable, isCore, entryId, embeddingChunks, textUnits, estimateTokens, boundedText, recentDialogue, parseJson, rankChunks,
    parseCollection, reviewUnits, selectedUnits, materializeEntry,
    sideRecords, parseSideChanges, applySideChanges, sideSnapshot, parseStoryDate, currentStoryDate } from './lore-core.js';
import { entrySearchAllowed } from './lore-side-search.js';
import { enabledSides, sideInstructions } from './lore-side-config.js';
import { collectedHideRanges } from "./lore-automation.js";
import { consolidationView, maintenanceRequest, maintenanceResult } from './lore-maintenance.js';
import { digest, embeddingKey, makeId } from './lore-api.js';
import { prepareReview } from './lore-review-budget.js';
import { retrievalFocus, rankFocusedChunks, chooseCandidates, recallMessages, selectorMemories } from './lore-retrieval.js';
import { focusQuestionPrompt, focusSearchQuery, orderFocusedUnits, MAX_EVENT_SELECTIONS } from './lore-selection-focus.js';
import { withAbort } from './lore-cancellation.js';
import { mapOrdered } from './lore-parallel.js';
import { searchReport } from './lore-search-capture.js';
import { questionSpellings } from './lore-query-spellings.js';
import { queryVectors } from './lore-query-vectors.js';
import { generousRecall } from './lore-generous-recall.js';
import { errorInfo, observer } from './lore-telemetry.js';
import { OUTCOME_QUESTION_PROMPT } from './lore-outcome-context.js';
import { SELECTION_REFERENCE_LIMITS, selectionRepairFeedback, validateSelectionAttempt } from './lore-selection-repair.js';
import { selectionTask, selectionRequestPrompt } from './lore-selection-request.js';
import { recallOutput } from './lore-recall-output.js';

const QUESTION_SCHEMA = '\nQuestions are the selector’s only task context: preserve explicit exclusions, dates, order qualifiers and the people and circumstances needed to resolve references. Return ONLY JSON: {"questions":["question"]}. Require one to six nonblank strings, at most 2000 characters each; no empty or missing questions array.';

const COLLECTION_SCHEMA = `Return ONLY JSON:
{"entries":[{"title":"short English title","date":"story date/range or empty","time":"story time or empty","location":"place or empty","content":"English narrative paragraphs only, no title/metadata headings","keywords":["English keyword"],"supersedes":null}],
"sideChanges":[{"op":"add or update","category":"one enabled side category ID","id":"existing fact ID for update","text":"English fact (relationship: short label only)","evidence":{"message":0,"quote":"exact original substring"},"relationship":{"kind":"start|breakup|reunion|other","since":"YYYY-MM-DD or null"},"dateEvidence":{"message":0,"quote":"exact dating/event evidence"}}],
"storyDate":{"date":"YYYY-MM-DD","evidence":{"message":0,"quote":"exact current-story-date evidence"}}}
Omit relationship and dateEvidence on non-relationship facts. Use actual JSON null for unknown dates. storyDate is null unless new dialogue establishes the current fictional date. For nothing new use empty arrays. Use only supplied message numbers and exact original-language quotes for evidence. User-visible saved text must be English; never translate evidence quotes.`;

export function createLoreController(host) {
    let draft = null;
    let countCache=null,countRead=null,countRevision=0;
    const invalidateEmbeddingCounts=()=>{countRevision++;countCache=null;};
    const countKey=()=>{
        const c=host.context(),s=settings();
        return JSON.stringify([c.key,c.messages.length,host.books(),s.serverEnabled,s.cacheNamespace,s.embeddingProvider,s.embeddingModel,s.embeddingUrl,s.embeddingVertexProjectId,s.embeddingVertexRegion]);
    };
    let active = null, status = '준비됨', lastRecall = null, trace = null, timings = null;
    const log = (stage, data) => trace?.event(stage, data);
    const askTracked = async (profile, system, data, signal, tokens, phase = 'selectionMs') => {
        const started = Date.now();
        const requestId=makeId(),requestTrace=trace;
        const observe=observer((stage,data)=>requestTrace?.event(stage,{...data,requestId,phase}));
        const batch=Number.isInteger(data?.batch)?{batch:data.batch,batchCount:data.batchCount}:{};
        await observe('ai.request', { profile, system, data, maxOutputTokens:tokens,...batch });
        try { const response = await withAbort(() => host.ask(profile, system, data, signal, tokens,observe), signal);
            await observe('ai.response', { response, elapsedMs:Date.now()-started,...batch });signal.throwIfAborted();return response;
        } catch (error) { await observe('ai.error', { ...errorInfo(error,signal), elapsedMs:Date.now()-started,...batch });throw error; }
        finally { if(timings)timings[phase] += Date.now()-started; }
    };
    const embedTracked = async (config, text, query, signal) => {
        const requestId=makeId(),requestTrace=trace,observe=observer((stage,data)=>requestTrace?.event(stage,{...data,requestId}));
        const started=Date.now();await observe('embedding.request', { provider:config.embeddingProvider, model:config.embeddingModel, query, text });
        try { const vector=await withAbort(() => host.embed(config,text,query,signal,observe), signal);await observe('embedding.response', { query, dimensions:vector.length, elapsedMs:Date.now()-started });signal.throwIfAborted();return vector; }
        catch(error) { await observe('embedding.error',errorInfo(error,signal));throw error; }
        finally { if(timings)timings.embeddingMs += Date.now()-started; }
    };
    const notify = value => { status = value; host.changed?.(); };
    const settings = () => normalizeSettings(host.settings());
    const assertCurrent = (snapshot, signal) => {
        signal?.throwIfAborted();
        if ((host.contextKey?.() ?? host.context().key) !== snapshot.key) throw new Error('채팅방이 바뀌어서 작업을 멈췄어.');
    };
    async function job(label, callback, kind = 'operation', externalTrace = null) {
        if (active) throw new Error('진행 중인 작업을 마치거나 중지해 줘.');
        const abort = new AbortController(); active = abort;
        invalidateEmbeddingCounts();
        const context=host.context(), config=settings();
        trace=externalTrace || host.diagnostics?.begin({kind,chatKey:context.key,chatName:context.name,mode:config.mode,messageCount:context.messages.length});
        notify(label);
        try {
            await log('configuration.snapshot',{settings:config,profiles:host.profileInfo?.()});
            await log('settings', {mode:config.mode,recentCount:config.recentCount,injectionTokens:config.injectionTokens,candidateCount:config.candidateCount,reviewTokens:config.reviewTokens,selectionFocus:config.selectionFocus,profile:config.profile,searchProfile:config.searchProfile,embeddingProvider:config.embeddingProvider,embeddingModel:config.embeddingModel,books:host.books(),profiles:host.profileInfo?.(),keepMessages:config.keepMessages,enabledSides:enabledSides(config).map(s=>s.id)});
            abort.signal.throwIfAborted();
            const result=await callback(abort.signal);abort.signal.throwIfAborted();await trace?.finish('success');abort.signal.throwIfAborted();return result;
        } catch (error) { await trace?.finish(abort.signal.aborted?'canceled':'error',errorInfo(error,abort.signal));notify(abort.signal.aborted ? '작업 중지됨 · 저장한 기억은 유지돼' : error.message); throw error; }
        finally { active = null;trace=null;timings=null;invalidateEmbeddingCounts();host.changed?.(); }
    }
    async function records(snapshot = host.context(), includeInheritedRecent = false) {
        const result = [];
        for (const book of host.books()) {
            const data = await host.loadBook(book), availability=[];
            const entries=Object.values(data.entries || {});
            for (const raw of consolidationView(entries, snapshot.messages)) {
                const scoped=materializeOverallCore(raw,entries,{...snapshot,book});
                if(!scoped)continue;
                const entry = materializeEntry(scoped, snapshot.messages);
                if (trace) availability.push({uid:entry.uid,title:entry.comment,available:entryAvailable(entry,snapshot.messages),core:isCore(entry),disabled:!!entry.disable,source:entry[NS]?.source});
                if (entryAvailable(entry, snapshot.messages)) result.push({ id: entryId(book, entry.uid), book, entry });
                else if(includeInheritedRecent && !entry.disable && !isCore(entry) && entry[EVENT_FIELD]?.key!==snapshot.key
                    && recentEventCandidates([{id:entryId(book,entry.uid),book,entry}],snapshot).units.length)
                    result.push({id:entryId(book,entry.uid),book,entry,recentOnly:true});
            }
            if (trace) await log('record.availability',{book,entries:availability});
        }
        return result;
    }
    async function chunksFor(record, config) {
        const chunks = embeddingChunks(record.entry);
        return Promise.all(chunks.map(async chunk => ({ ...chunk, id: record.id, book: record.book,
            title: [record.entry.comment || 'Memory', ...['date','time','location'].map(key => record.entry[NS]?.[key]).filter(Boolean)].join(' | '), source: record.entry[NS]?.source,
            cacheKey: await embeddingKey(config, record.id, chunk.text) })));
    }
    async function indexRecords(snapshot, signal, config, force = false) {
        const rows = (await records(snapshot)).filter(r => !isCore(r.entry));
        let complete = 0, total = 0;
        const chunks = [];
        for (const row of rows) chunks.push(...await chunksFor(row, config));
        total = chunks.length;
        for (const chunk of chunks) {
            // Cached work can otherwise monopolize the server's microtask queue.
            if(complete%16===0)await host.yieldControl?.();
            assertCurrent(snapshot, signal);
            const cached = !force && await host.store.get(chunk.cacheKey);
            await log('embedding.cache', {entryId:chunk.id,chunk:chunk.index,hit:!!cached,force});
            if (!cached) {
                notify(`임베딩 ${complete + 1}/${total}`);
                const vector = await embedTracked(config, chunk.text, false, signal);
                assertCurrent(snapshot, signal);
                await host.store.put(chunk.cacheKey, vector);
            }
            complete++;
        }
        return { complete, total };
    }
    async function hideCollected(snapshot,signal,config,book) {
        if(!host.hideRange || !host.books().includes(book))return;
        assertCurrent(snapshot,signal);
        const data=await host.loadBook(book),messages=host.context().messages;
        const ranges=collectedHideRanges(validReceipts(data,messages),messages,config.keepMessages);
        for(const range of ranges){assertCurrent(snapshot,signal);await host.hideRange(range,snapshot.key);await log('collection.hidden',range);}
    }

    async function collect(options = {}) {
        return job('수집 준비 중', async signal => {
            const config = settings(), snapshot = structuredClone(host.context());
            if (!snapshot.key || !snapshot.messages.length) throw new Error('대화가 있는 채팅방에서 열어 줘.');
            const book = await host.ensureBook(); assertCurrent(snapshot, signal);
            let data = await host.loadBook(book);
            const receipts = validReceipts(data, snapshot.messages);
            let start = options.start === undefined ? nextStart(receipts, host.initialStart()) : Number(options.start);
            const batchSize=options.batchSize===undefined?config.batchSize:Number(options.batchSize);
            if(!Number.isInteger(batchSize)||batchSize<1||batchSize>100)throw Error('분할 개수는 1~100 사이로 입력해 줘.');
            const categories=Object.fromEntries(enabledSides(config).map(r=>[r.id,r.title]));
            const end = options.end === undefined ? snapshot.messages.length - 1 : Number(options.end);
            if (start > end && start === snapshot.messages.length) {
                await indexRecords(snapshot, signal, config);await hideCollected(snapshot,signal,config,book); notify('새 대화 없음 · 임베딩 확인 완료'); return;
            }
            sourceRange(snapshot.messages, start, end);
            let saved = 0;
            while (start <= end) {
                assertCurrent(snapshot, signal);
                let stop = Math.min(end, start + batchSize - 1);
                while (stop > start && estimateTokens(JSON.stringify(snapshot.messages.slice(start, stop + 1).map(m => m.mes))) > 12000) stop--;
                const source = sourceRange(snapshot.messages, start, stop);
                const receiptId = await digest(JSON.stringify([book, source]));
                data = await host.loadBook(book);
                if ((data[NS]?.receipts || []).some(r => r.id === receiptId || JSON.stringify(r.source)===JSON.stringify(source))) { start = stop + 1; continue; }
                const before = JSON.stringify(data);
                const available = consolidationView(Object.values(data.entries || {}),snapshot.messages).map(e => materializeEntry(e, snapshot.messages)).filter(e => entryAvailable(e, snapshot.messages));
                const facts = sideRecords(available).filter(f=>Object.hasOwn(categories,f.category));
                const existing = available.filter(e => !e[NS]?.sideCategory).slice(-24).map(e => ({ uid: e.uid, title: e.comment, content: e.content }));
                const dialogue = snapshot.messages.slice(start, stop + 1).map((m, i) => ({ message: start + i, name: m.name, text: m.mes, hidden: m.is_system })).filter(m => !m.hidden);
                const knownStoryDate = currentStoryDate(data, snapshot.messages);
                const payload = { dialogue, existing, sideRecords: facts, currentStoryDate: knownStoryDate };
                if (estimateTokens(JSON.stringify(payload)) > 24000) throw new Error('이 수집 범위와 기존 기록이 검토 한도를 넘었어. 범위를 줄이거나 긴 기록을 정리해 줘.');
                notify(`기억 수집 #${start}–#${stop}`);
                const system = config.prompts.collect + '\n\n' + sideInstructions(config) + '\n\n' + COLLECTION_SCHEMA + (config.recentEventsEnabled ? EVENT_BOOKMARK_PROMPT : '');
                const response = dialogue.length ? await askTracked(config.profile, system, payload, signal, 6000)
                    : '{"entries":[],"sideChanges":[]}';
                const memories = parseCollection(response, existing);
                const clock = config.sideEnabled === false ? null : parseStoryDate(response, snapshot.messages, source);
                const changes = config.sideEnabled === false ? [] : parseSideChanges(response, facts, snapshot.messages, source,categories);
                assertCurrent(snapshot, signal);
                if (!matchesRange(source, host.context().messages)) throw new Error('수집 중 대화가 수정됐어. 저장하지 않았어.');
                const fresh = await host.loadBook(book);
                if (JSON.stringify(fresh) !== before) throw new Error('수집 중 로어북이 변경됐어. 다시 수집해 줘.');
                const staged = structuredClone(data);
                const rawEvents=config.recentEventsEnabled ? parseJson(response).entries : [];
                const eventSnapshot=config.recentEventsEnabled ? captureEventSources(snapshot.messages,snapshot.key,dialogue.map(m=>m.message)) : null;
                for (const [memoryIndex,memory] of memories.entries()) {
                    if (Object.values(staged.entries).some(e => e.content === memory.content)) continue;
                    const entry = host.newEntry(staged);
                    Object.assign(entry, { comment: memory.title, content: memory.content, key: memory.keywords, constant: false, vectorized: false });
                    entry[NS] = { source, collectedAt: new Date().toISOString(), supersedes: memory.supersedes, date: memory.date, time: memory.time, location: memory.location };
                    if(config.recentEventsEnabled) {
                        const raw=rawEvents[memoryIndex];
                        const meta=bookmarkEvents(raw.content.trim(),raw.events,eventSnapshot,start,stop);
                        const prefix=entry.content.length-raw.content.trim().length;
                        meta.events=meta.events.map(event=>({...event,from:event.from+prefix,to:event.to+prefix}));
                        meta.contentHash=contentFingerprint(entry.content);
                        entry[EVENT_FIELD]=meta;
                    }
                    saved++;
                }
                // Work on the version visible in this branch, while retaining every former version.
                const sideEntries = available.filter(e => e[NS]?.sideCategory).map(e => {
                    const raw = staged.entries[e.uid];
                    const version = structuredClone(e);
                    if (raw.content !== e.content) version[NS].history = [...(raw[NS].history || []),
                        sideSnapshot(raw)];
                    return version;
                });
                const updatedSides = applySideChanges(sideEntries, changes, source, () => host.newEntry(staged), makeId, config.sideEnabled === false ? undefined : clock?.date || knownStoryDate,categories);
                for (const entry of updatedSides) staged.entries[entry.uid] = entry;
                staged[NS] = { ...staged[NS], storyDates: [...(staged[NS]?.storyDates || []), ...(clock ? [clock] : [])], receipts: [...(staged[NS]?.receipts || []), { id: receiptId, source, created: new Date().toISOString() }] };
                // The receipt and entries are saved together. Failed writes never advance the cursor.
                assertCurrent(snapshot,signal);
                if(!matchesRange(source,host.context().messages))throw Error('저장 직전에 대화가 바뀌었어. 다시 수집해 줘.');
                await host.saveBook(book, staged);
                await log('collection.saved', {book,source,memories,sideChanges:changes,storyDate:clock,updatedSides});
                assertCurrent(snapshot, signal);
                notify(`#${start}–#${stop} 저장 완료`); start = stop + 1;
            }
            notify('기억 저장 완료 · 자동 임베딩 중');
            await indexRecords(snapshot, signal, config);
            await hideCollected(snapshot,signal,config,book);
            notify(`수집 완료 · 새 기억 ${saved}개`);
        }, 'collection');
    }
    async function prepareMaintenance({kind,ids}) {
        draft=null;
        return job('기억 정리 초안 만드는 중',async signal=>{
            const snapshot=structuredClone(host.context()),config=settings();
            if(!snapshot.key)throw Error('채팅방에서 열어 줘.');
            const wanted=[...new Set(ids || [])], rows=(await records(snapshot)).filter(r=>wanted.includes(r.id));
            if(!wanted.length || rows.length!==wanted.length || new Set(rows.map(r=>r.book)).size!==1)throw Error('같은 로어북의 현재 기억을 선택해 줘.');
            const book=rows[0].book,data=await host.loadBook(book),before=JSON.stringify(data);
            assertCurrent(snapshot,signal);
            const visible=new Map(consolidationView(Object.values(data.entries || {}),snapshot.messages).map(e=>[String(e.uid),e]));
            const entries=rows.map(r=>visible.get(String(r.entry.uid)));
            if(entries.some(e=>!e || !entryAvailable(e,snapshot.messages)))throw Error('선택한 원본이 바뀌었어. 다시 선택해 줘.');
            const request=maintenanceRequest(kind,entries,snapshot.messages,config,data);
            const result=maintenanceResult(await askTracked(config.profile,request.system,request.data,signal,6000));
            assertCurrent(snapshot,signal);
            if(JSON.stringify(await host.loadBook(book))!==before || (request.source&&!matchesRange(request.source,host.context().messages)))throw Error('초안을 만드는 동안 원본이 바뀌었어. 다시 만들어 줘.');
            const token=makeId();
            draft={token,kind,book,before,snapshot,entries,request,result};
            await log('maintenance.preview',{kind,ids,result});
            notify('초안 준비됨 · 확인 후 적용해 줘');
            return {token,kind,...result,beforeTokens:estimateTokens(entries.map(e=>e.content).join('\n')),afterTokens:estimateTokens(result.content),originals:entries.map(e=>({title:e.comment,content:e.content}))};
        },'maintenance-preview');
    }
    async function applyMaintenance({token,title,content}) {
        return job('기억 정리 적용 중',async signal=>{
            const pending=draft;if(!pending || pending.token!==token)throw Error('초안이 만료됐어. 다시 만들어 줘.');
            const {snapshot,book,before,entries,request,kind}=pending;
            assertCurrent(snapshot,signal);
            if(!host.books().includes(book))throw Error('검색 대상 로어북이 바뀌었어.');
            const result=maintenanceResult(JSON.stringify({title,content}));
            const data=await host.loadBook(book);
            if(JSON.stringify(data)!==before || (request.source&&!matchesRange(request.source,host.context().messages)))throw Error('초안 이후 원본이 바뀌었어. 다시 만들어 줘.');
            const entry=kind==='merge'?host.newEntry(data):data.entries[entries[0].uid];
            const previous=kind==='merge'?null:{content:entry.content,title:entry.comment,source:entry[NS]?.source};
            entry.comment=result.title;entry.content=result.content;
            entry[NS]={...entry[NS],source:request.source,tier:request.tier,updatedAt:new Date().toISOString(),
                ...(kind==='merge'?{members:entries.map(e=>({uid:String(e.uid),title:e.comment,content:e.content})),collectedAt:new Date().toISOString()}:{}),
                history:[...(entry[NS]?.history || []),...(previous?[previous]:[])]};
            assertCurrent(snapshot,signal);
            await host.saveBook(book,data);draft=null;lastRecall=null;
            await log('maintenance.applied',{kind,book,entry});
            assertCurrent(snapshot,signal);await indexRecords(snapshot,signal,settings());
            notify('기억 정리 적용 완료');
        },'maintenance-apply');
    }
    async function recall(options = {}) {
        return job('필요한 기억 찾는 중', async signal => {
            const askRecall=(profile,system,data,requestSignal,tokens,phase='selectionMs')=>recallOutput(
                limit=>askTracked(profile,system+(options.simulationContext?SIMULATION_SEARCH_RULE:''),data,requestSignal,limit,phase),tokens,requestSignal,log,phase);
            lastRecall=null;
            const started=Date.now();timings={questionMs:0,embeddingMs:0,selectionMs:0,cacheMs:0};
            const snapshot = structuredClone(host.context()), config = settings();
            const simulation = options.simulationContext;
            if (simulation && (!config.enabled || !config.simulationEnabled || options.generationType !== 'quiet')) throw Error('시뮬 기억 검색 옵션이 꺼져 있거나 요청 형식이 달라졌어.');
            const history = recallMessages(snapshot.messages,options.generationType);
            const messages = simulation ? validateSimulationContext(simulation) : history;
            const referenceCount = simulation ? messages.length : config.recentCount;
            const blockedWords=blockedMemoryWords(config,recallMentionMessages(snapshot.messages,options));
            const sourceRows = (await records(snapshot,config.recentEventsEnabled)).filter(r => entrySearchAllowed(r.entry, config.excludedSidePromptKeys));
            const rows = sourceRows.map(row=>isCore(row.entry)?filteredRecord(row,blockedWords):row).filter(row=>row.entry.content.trim());
            const narrativeNotes=availableNarrativeNotes(config,blockedWords);
            const subjects=availableStorySubjects(config,blockedWords);
            const selectionConfig={...config,narrativeNotes,storySubjects:subjects};
            const coreRows = rows.filter(r => isCore(r.entry));
            const coreUnits = coreRows.map(r=>({entryId:r.id,text:r.entry.content,title:r.entry.comment}));
            const view=await host.lookupStates?.();
            if(view) {
                for(const row of sourceRows)view.books.set(row.id,row.entry);
                view.states=view.states.filter(state=>!hasExcludedWord([state.subject,state.facet,state.status,state.description].join(' '),blockedWords));
            }
            const coreFor = fitted => (fitted.activeCores || coreUnits).map(unit=>unit.text).join('\n\n');
            const keptRecords = fitted => rows.filter(r=>isCore(r.entry)
                ? (fitted.activeCores || coreUnits).some(unit=>unit.entryId===r.id)
                : fitted.units.some(unit=>unit.entryId===r.id));
            const recentEvents=config.recentEventsEnabled ? recentEventCandidates(sourceRows,{...snapshot,messages:history}) : {units:[],skipped:[]};
            if(blockedWords.length)recentEvents.units=recentEvents.units.map(unit=>({...unit,text:filterMemoryText(unit.text,blockedWords),title:hasExcludedWord(unit.title,blockedWords)?'Memory':unit.title})).filter(unit=>unit.text.trim());
            const coreTokenCache=new Map();
            const countCore=text=>{
                if(!coreTokenCache.has(text))coreTokenCache.set(text,Promise.resolve((host.countTokens || estimateTokens)(text)));
                return coreTokenCache.get(text);
            };
            const fit=async units=>{
                const search=attachStorySubjects(units,subjects), recent=attachStorySubjects(recentEvents.units,subjects);
                const pack=(selected,limit)=>fitRecentInjection(selected,recent,{...config,injectionTokens:limit},host.countTokens);
                const fitted=await (view?.states.length?fitWithStates({units:search,cores:coreUnits,view,budget:config.injectionTokens,fit:pack,
                    count:host.countTokens || estimateTokens}):pack(search,config.injectionTokens));
                const coreTokens=await countCoreTokens((fitted.activeCores || coreUnits).map(unit=>unit.text),countCore);
                return {...fitted,coreTokens,injectionTotalTokens:fitted.tokens+coreTokens};
            };
            const observedStates=new Map();
            let stateMatches=0;
            const stateHints=batch=>{
                if (!view?.states.length) return {};
                const states=linkStates(view.states,batch,view.books);
                stateMatches+=states.length;
                for (const state of states) observedStates.set(state.id,state);
                const linkedStates=formatStates(states.slice(0,20));
                return linkedStates?{linkedStates}:{};
            };
            const stateDiagnostics=fitted=>view ? {enabled:true,total:view.states.length,lookupMs:view.lookupMs,
                error:view.error,candidates:observedStates.size,linked:[...observedStates.values()].map(({id,subject,status,history})=>({id,subject,status,sources:history.flatMap(c=>c.evidence.anchors.map(a=>a.id))})),
                prepared:fitted.stateText || '',stateTokens:fitted.stateTokens || 0,fitMs:fitted.stateFitMs || 0,duplicateCandidateLinks:stateMatches-observedStates.size,
                budgetDropped:(fitted.stateDropped || []).filter(item=>!fitted.units.some(unit=>unit.entryId===item.entryId && unit.index===item.index) &&
                    !fitted.activeCores?.some(unit=>unit.entryId===item.entryId))} : {enabled:false};
            const recent = recentDialogue(messages, referenceCount);
            const focus = retrievalFocus(messages, referenceCount);
            await log('dialogue.context', {requested:referenceCount,source:simulation?'simulation':'chat',simulationKind:simulation?.kind,generationType:options.generationType,excludedTail:simulation?0:snapshot.messages.length-messages.length, recent, sourceMessages:messages.map((m,index)=>({index,name:m.name,is_user:m.is_user,is_system:m.is_system,text:m.mes})).filter(m=>!m.is_system&&String(m.text||'').trim()).slice(-referenceCount)});
            await log('core.records',{records:coreRows,text:coreUnits.map(unit=>unit.text).join('\n\n')});
            if (!recent.text) {
                const fitted=await fit([]);
                assertCurrent(snapshot,signal);
                if(JSON.stringify(snapshot.messages)!==JSON.stringify(host.context().messages))throw Error('검색 중 대화가 바뀌었어. 다시 시도해 줘.');
                const current=settings();
                if(searchPolicySignature(current)!==searchPolicySignature(config) || current.recentEventsEnabled!==config.recentEventsEnabled || current.recentEventsPercent!==config.recentEventsPercent || current.injectionTokens!==config.injectionTokens)throw Error('검색 중 최근 사건 설정이 바뀌어서 주입하지 않았어.');
                const core=coreFor(fitted);
                lastRecall={...fitted,recentSkipped:[...recentEvents.skipped,...(fitted.recentSkipped||[])],core,questions:[],pending:0,candidateTotal:0,mode:config.mode,records:keptRecords(fitted)};
                await log('retrieval.empty',{reason:'no dialogue',stateIndex:stateDiagnostics(fitted)});return {...fitted,core,selected:new Set(fitted.units.map(u=>u.entryId)),books:host.books()};
            }
            const chunks = [], reviewChunks = [], cacheStatus=[]; let pending = 0;
            const cacheStarted=Date.now();
            for (const row of sourceRows.filter(r => !isCore(r.entry) && !r.recentOnly)) {
                const original=await chunksFor(row,config);
                reviewChunks.push(...filterRecallChunks(original,row.entry,blockedWords,textUnits));
            }
            const keys=reviewChunks.map(chunk=>chunk.cacheKey);
            const cached=host.store.getMany?await host.store.getMany(keys,{signal}):await mapOrdered(keys,1,key=>host.store.get(key),signal);
            if(!Array.isArray(cached)||cached.length!==keys.length)throw Error('임베딩 묶음 조회 결과가 올바르지 않아.');
            for (const [i,chunk] of reviewChunks.entries()) {
                const vector=cached[i];
                cacheStatus.push({entryId:chunk.id,chunk:chunk.index,hit:!!vector,text:chunk.text,dimensions:vector?.length});
                if (vector) chunks.push({ ...chunk, vector }); else pending++;
            }
            timings.cacheMs=Date.now()-cacheStarted;
            await log('retrieval.cache',{chunks:cacheStatus});
            assertCurrent(snapshot, signal);
            if (!chunks.length) await log('retrieval.empty',{reason:pending?'no indexed memories':'no searchable memories',pending});
            let questions = [];
            if (chunks.length && config.mode === 'questions') {
                notify('최근 대화에서 검색 질문 만드는 중');
                const system=config.prompts.questions + focusQuestionPrompt(config.selectionFocus) + OUTCOME_QUESTION_PROMPT + (narrativeNotes.length || subjects.length?QUESTION_SCHEMA.replace('Questions are the selector’s only task context:', 'Questions guide the selector alongside current-story notes:'):QUESTION_SCHEMA) + (narrativeNotes.length?NARRATIVE_RULES:'') + (subjects.length?STORY_SUBJECT_RULES:'');
                const data={latestUser:focus.latestUser,dialogue:recent.text,...(narrativeNotes.length?{narrativeNotes}:{}),...(subjects.length?{storyContext:storyContext(subjects)}:{}),...(config.selectionFocus.length?{selectionFocus:config.selectionFocus}:{})};
                for(let attempt=0;attempt<2;attempt++){
                    assertCurrent(snapshot,signal);
                    // Only retry a received but malformed plan, never transport errors
                    // or cancellations. Keep the retry in this same search job.
                    const response=await askRecall(config.searchProfile || config.profile,
                        system+(attempt?'\nInvalid previous format. Return the required JSON with one to six nonblank, context-grounded questions; do not invent events.':''),
                        data,signal,1200,'questionMs');
                    try{
                        const raw=parseJson(response,{allowSurroundingText:true});
                        if(!Array.isArray(raw?.questions) || raw.questions.length<1 || raw.questions.length>6 || raw.questions.some(q=>typeof q!=='string' || !q.trim() || q.length>2000))
                            throw Error('검색 질문 형식이 올바르지 않아.');
                        questions=[...new Set(raw.questions.map(q=>q.trim()))];break;
                    }catch(error){
                        signal.throwIfAborted();
                        await log('question.invalid',{attempt:attempt+1,...errorInfo(error),response});
                        if(attempt===1 && error.code==='INCOMPLETE_JSON'){error.stage='question.validate';throw error;}
                        if(attempt===1)throw Object.assign(Error('검색 AI가 유효한 질문을 1~6개 반환하지 않았어. 한 번 재시도했지만 실패했어. 검색 연결 프로필이나 질문 프롬프트를 확인해 줘.'),{category:'response-format',stage:'question.validate'});
                        notify('검색 질문 형식 오류 · 한 번 다시 생성하는 중');
                    }
                }
            }
            const emphasisQueries=config.mode==='embedding'||!config.selectionFocus.length ? [] : config.mode==='questions' ?
                (questions.length>1 ? questions.slice(1) : questions.length ? [focusSearchQuery(config.selectionFocus,boundedText(questions[0],600))] : []) :
                [focusSearchQuery(config.selectionFocus,boundedText(focus.latestUser+'\n'+focus.context,600))].filter(Boolean);
            const directQuestions=config.mode==='questions'?[...new Set(questions)]:questions;
            const spellingQueries=config.mode==='questions'?questionSpellings(directQuestions,chunks):[];
            const hasSpellings=spellingQueries.some(list=>list.length>1);
            const retrievalPolicy=config.mode==='questions'?(hasSpellings?'question-spelling-balanced-v2':'question-first-balanced-v1'):emphasisQueries.length?'focus-aspects-v1':config.mode==='embedding'?'cosine-similarity':'latest-user-reserved-v1';
            await log('search.queries',{mode:config.mode,spellingQueries,emphasisQueries,selectionFocus:config.selectionFocus,queries:config.mode==='questions'?questions:config.mode==='embedding'?[recent.text]:[focus.latestUser,focus.context],latestUser:focus.latestUser,context:focus.context,policy:retrievalPolicy});
            let fitted = await fit([]), candidateTotal = 0;
            if (chunks.length && focus.latestUser) {
                const plain=config.mode==='embedding';
                const queryStarted=Date.now();
                const {lanes,groups,dimensions,texts:queryTexts,variantGroups,variantTexts}=await queryVectors(plain?{context:[recent.text]}:
                    {focus:[focus.latestUser],questions:directQuestions,context:[focus.context],emphasis:emphasisQueries},
                    (text,querySignal)=>embedTracked(config,text,true,querySignal),config.selectionConcurrency,signal,{questionVariants:spellingQueries});
                timings.embeddingRequestMs=timings.embeddingMs;
                timings.embeddingMs=Date.now()-queryStarted;
                const ranked=plain ? rankChunks(chunks,lanes.context,chunks.length) : rankFocusedChunks(chunks,lanes,directQuestions.length ? directQuestions : [focus.latestUser],
                    {questionGroups:config.mode==='questions'?groups.questions:[],questionVariants:variantGroups});
                const candidates=plain ? ranked.slice(0,config.candidateCount) : chooseCandidates(ranked,config.candidateCount,config.mode); candidateTotal = candidates.length;
                trace?.captureSearch?.(()=>searchReport({config,policy:retrievalPolicy,questions,queryTexts,lanes,groups,variantGroups,variantTexts,chunks,
                    missing:cacheStatus.filter(c=>!c.hit),ranked,candidates}));
                const candidateKeys=new Set(candidates.map(c=>JSON.stringify([c.id,c.index])));
                await log('search.ranking',{indexedChunks:chunks.length,missingChunks:pending,queryDimensions:dimensions,policy:retrievalPolicy,ranked:ranked.map(({vector,cacheKey,...item},index)=>({...item,rank:index+1,offered:candidateKeys.has(JSON.stringify([item.id,item.index]))})),notRanked:chunks.filter(c=>!ranked.some(r=>r.id===c.id&&r.index===c.index)).map(c=>({entryId:c.id,chunk:c.index,reason:'non-positive similarity or incompatible vector dimensions'}))});
                if (plain) {
                    // Whole original chunks, in similarity order. No planner, selector or lexical fallback.
                    const groups=candidates.map(c=>{
                        const units=reviewUnits([c]);
                        return units.length ? {...units[0],selectionFormat:'embedding',reason:'cosine similarity',score:c.score,requiredContext:units.slice(1)} : null;
                    }).filter(Boolean);
                    fitted=await fit(groups);
                    await log('injection.budget',{policy:'embedding-chunks',limit:config.injectionTokens,tokens:fitted.tokens,kept:fitted.units,dropped:groups.filter(u=>!fitted.units.some(k=>k.entryId===u.entryId&&k.index===u.index))});
                } else if (config.generousRecall) {
                    const selectionStarted=Date.now();
                    const result=await generousRecall({candidates,
                        chunks:reviewChunks,config:selectionConfig,latestUser:focus.latestUser,dialogue:recent.text,questions,
                        ask:(system,data,signal,maxTokens)=>askRecall(config.searchProfile || config.profile,system,data,signal,maxTokens),
                        countTokens:host.countTokens,signal,log,notify,fit,stateHints});
                    fitted=result;candidateTotal=result.candidateTotal;
                    timings.selectionRequestMs=timings.selectionMs;
                    timings.selectionMs=Date.now()-selectionStarted;
                } else {
                    const plan=prepareReview(candidates,reviewChunks,config.reviewTokens,questions.length?questions:[focus.latestUser]);
                    const {offered,batches,...reviewStats}=plan,selected=[];
                    await log('selection.plan',{...reviewStats,policy:'compact-source-units-v1',selectionFocus:config.selectionFocus,units:offered.length,batches:batches.length,concurrency:config.selectionConcurrency,
                        originalTokens:estimateTokens(JSON.stringify(offered)),selectorTokens:estimateTokens(JSON.stringify(selectorMemories(offered)))});
                    const selectionStarted=Date.now();
                    const batchSelections=await mapOrdered(batches,config.selectionConcurrency,async(batch,index,signal)=>{
                        notify('검색된 기억에서 필요한 원문 고르는 중');
                        let response, accepted, repair, acceptedAttempt, contextOverflowRecovered;
                        for (let attempt=0;attempt<2;attempt++) {
                            response = await askRecall(config.searchProfile || config.profile,
                                selectionRequestPrompt(selectionConfig,!!repair),
                                { ...selectionTask(selectionConfig,focus.latestUser,recent.text,questions), selectionFormat:'ranked', selectionLimits:SELECTION_REFERENCE_LIMITS, memories: selectorMemories(batch),
                                    ...stateHints(batch),
                                    batch:index+1,batchCount:batches.length,maxSelections:MAX_EVENT_SELECTIONS,injectionBudgetTokens:config.injectionTokens,
                                    ...(repair?{selectionRepair:repair}:{}),
                                    ...(config.selectionFocus.length?{selectionFocus:config.selectionFocus}:{}) }, signal, 6000);
                            try { ({accepted,contextOverflowRecovered}=validateSelectionAttempt(selectedUnits,response,batch,config.selectionFocus));accepted=attachNarrativeNotes(accepted,response,narrativeNotes,parseJson);acceptedAttempt=attempt+1;break; }
                            catch(error) {
                                signal.throwIfAborted();
                                await log('selection.invalid',{batch:index+1,batchCount:batches.length,attempt:attempt+1,code:error.code,message:error.message,details:error.details,response,offered:batch});
                                if(attempt===1){error.category='response-format';error.stage='selection.validate';throw error;}
                                repair=selectionRepairFeedback(error,response);
                                notify('선별 응답 형식 다시 확인 중');
                            }
                        }
                        await log('selection.validated',{batch:index+1,batchCount:batches.length,attempt:acceptedAttempt,contextOverflowRecovered,maxSelections:MAX_EVENT_SELECTIONS,offered:batch,accepted});
                        return accepted;
                    },signal);
                    // API durations overlap in parallel mode. Report wall time separately.
                    timings.selectionRequestMs=timings.selectionMs;
                    timings.selectionMs=Date.now()-selectionStarted;
                    selected.push(...batchSelections.flat());
                    // Direct facts precede support; checked aspects group matching events within each priority.
                    const beforeBudget=orderFocusedUnits(selected.sort((a,b)=>b.priority-a.priority),config.selectionFocus);
                    fitted = await fit(beforeBudget);
                    await log('injection.budget',{policy:config.selectionFocus.length?'focused-event-priority-v1':'selection-priority-v1',limit:config.injectionTokens,tokens:fitted.tokens,kept:fitted.units,dropped:beforeBudget.filter(u=>!fitted.units.some(k=>k.id===u.id))});
                }
            }
            assertCurrent(snapshot, signal);
            if (JSON.stringify(snapshot.messages) !== JSON.stringify(host.context().messages)) throw new Error('검색 중 대화가 바뀌었어. 다시 시도해 줘.');
            const current=settings();
            if(searchPolicySignature(current)!==searchPolicySignature(config) || current.recentEventsEnabled!==config.recentEventsEnabled || current.recentEventsPercent!==config.recentEventsPercent || current.injectionTokens!==config.injectionTokens || current.mode!==config.mode || current.generousRecall!==config.generousRecall || JSON.stringify(current.selectionFocus)!==JSON.stringify(config.selectionFocus) || JSON.stringify(current.excludedSidePromptKeys)!==JSON.stringify(config.excludedSidePromptKeys))throw new Error('검색 중 기억 선별 설정이 바뀌어서 주입하지 않았어. 다시 시도해 줘.');
            timings.totalMs=Date.now()-started;timings.otherMs=Math.max(0,timings.totalMs-timings.cacheMs-timings.questionMs-timings.embeddingMs-timings.selectionMs);
            await log('recall.timing',timings);
            assertCurrent(snapshot, signal);
            fitted.recentSkipped=[...recentEvents.skipped,...(fitted.recentSkipped||[])];
            if(config.recentEventsEnabled)await log('injection.recent',{limit:fitted.recentLimit,tokens:fitted.recentTokens,kept:fitted.units.filter(u=>u.lane==='recent'),skipped:fitted.recentSkipped});
            const core=coreFor(fitted);
            lastRecall = { ...fitted, timings:{...timings}, questions: config.mode === 'questions' ? questions : [], pending,
                candidateTotal, core, selectionFocus:config.selectionFocus, emphasisQueries, records:keptRecords(fitted),shortened: recent.shortened, mode: config.mode, time: new Date().toISOString() };
            await log('injection.prepared',{core,recalled:fitted.text,guidance:fitted.guidance||'',guidanceTokens:fitted.guidanceTokens||0,guidanceOmitted:fitted.guidanceOmitted,tokens:fitted.tokens,coreTokens:fitted.coreTokens,injectionTotalTokens:fitted.injectionTotalTokens,selected:fitted.units,pending,candidateTotal,stateIndex:stateDiagnostics(fitted)});
            notify(`회상 완료 · ${(timings.totalMs/1000).toFixed(1)}초 · ${fitted.tokens}토큰${pending ? ` · 미임베딩 ${pending}구간` : ''}`);
            return { ...fitted, core, selected: new Set(fitted.units.map(u => u.entryId)), books: host.books() };
        }, options.kind || 'preview', options.trace);
    }
    return {
        prepareMaintenance, applyMaintenance, discardDraft:()=>{draft=null;},
        exportDraft:()=>structuredClone(draft), restoreDraft:value=>{if(active)throw Error('작업 중에는 초안을 복원할 수 없어.');draft=structuredClone(value);},
        markInjected:(elapsedMs,fitted)=>{if(lastRecall){if(fitted)lastRecall={...lastRecall,...fitted,records:lastRecall.records.filter(r=>isCore(r.entry)||fitted.selected.has(r.id))};lastRecall.timings={...lastRecall.timings,injectionMs:elapsedMs};host.changed?.();}},
        collect, recall, cancel: () => active?.abort(), clearRecall: () => { lastRecall = null; },
        index: (force = false) => job('임베딩 확인 중', async signal => {
            const snapshot=structuredClone(host.context()),config=settings();
            const result = await indexRecords(snapshot, signal, config, force);
            if(host.target())await hideCollected(snapshot,signal,config,host.target());
            notify(result.total?`임베딩 완료 · ${result.complete}구간`:'임베딩 대상 없음 · 코어·비활성 항목은 제외돼'); return result;
        }, 'index'),
        state: () => ({ busy: !!active, status, lastRecall }),
        dashboard:controllerDashboard,
        embeddingCounts,
        cachedEmbeddingCounts:()=>countCache?.key===countKey()?{...countCache.value}:null,
        invalidateEmbeddingCounts,
        prepareEmbedding:signal=>readEmbeddingCounts(true,signal),

    };
    async function readEmbeddingCounts(migrate=false,signal) {
        // Only the current book entries and vector presence are needed here.
        // Count-only callers do not clone the chat, restore jobs, read receipts or copy vectors.
        const snapshot=host.context(),config=settings();
        if(!snapshot.key)return {embedded:0,pending:0};
        const rows=await records(snapshot);signal?.throwIfAborted();
        const groups=await Promise.all(rows.filter(r=>!isCore(r.entry)).map(row=>chunksFor(row,config)));
        const keys=groups.flatMap(group=>group.map(chunk=>chunk.cacheKey));
        signal?.throwIfAborted();
        const presence=!migrate&&host.store.peekMany?host.store.peekMany.bind(host.store):host.store.hasMany?.bind(host.store);
        const present=presence?await presence(keys,{signal}):await Promise.all(keys.map(async key=>!!await host.store.get(key)));
        signal?.throwIfAborted();let offset=0,embedded=0,pending=0;
        for(const group of groups){const complete=group.length>0&&present.slice(offset,offset+group.length).every(Boolean);offset+=group.length;if(complete)embedded++;else pending++;}
        return {embedded,pending};
    }
    async function embeddingCounts() {
        const key=countKey(),revision=countRevision;
        if(countRead?.key===key&&countRead.revision===revision)return countRead.promise;
        const task={key,revision,promise:null};
        task.promise=readEmbeddingCounts().then(value=>{
            if(countRevision!==revision||countKey()!==key)throw new DOMException('기억이 변경되어 개수를 다시 확인합니다.','AbortError');
            countCache={key,value};return {...value};
        }).finally(()=>{if(countRead===task)countRead=null;});
        countRead=task;return task.promise;
    }
    async function controllerDashboard() {
            const snapshot = structuredClone(host.context()), config = settings();
            if (!snapshot.key) return { records: [], ranges: [], next: 0, embedded: 0, pending: 0 };
            const rows = await records(snapshot); let embedded = 0, pending = 0;
            const groups=await Promise.all(rows.filter(r=>!isCore(r.entry)).map(row=>chunksFor(row,config)));
            const keys=groups.flatMap(chunks=>chunks.map(chunk=>chunk.cacheKey));
            const present=host.store.hasMany?await host.store.hasMany(keys):await Promise.all(keys.map(async key=>!!await host.store.get(key)));
            let offset=0;
            for(const group of groups){const complete=group.length>0&&present.slice(offset,offset+group.length).every(Boolean);offset+=group.length;if(complete)embedded++;else pending++;}
            const book = host.target();
            const data = book ? await host.loadBook(book) : null;
            const ranges = validReceipts(data, snapshot.messages).map(r => r.source);
            return { records: rows, ranges, next: nextStart(validReceipts(data, snapshot.messages), host.initialStart()), embedded, pending };
    }
}
