// Archive Lore — AGPL-3.0-only. State is extension metadata, never a lore entry.
import {acknowledge} from './lore-followup-recovery.js';
import {createStateManager} from './lore-state-manager.js?v=collection-recovery-0554';
import {STATE_KEY,blankState,validEvidence,rebindStateBooks} from './lore-state-index.js';
import {entryId,matchesRange} from './lore-core.js';
import {EVENT_FIELD} from './lore-recent-events.js';

export const bookStateOwner=name=>JSON.stringify(['archive-lore-book',name]);
export function sourceChatId(key){try{const parts=JSON.parse(key);return Array.isArray(parts)?parts.at(-1):key;}catch{return key;}}

export function migrateBookState(doc,name,data,originKey='',mappings=[]) {
    if(!doc || doc.version!==1 || !Array.isArray(doc.changes))return blankState();
    const rebound=rebindStateBooks(doc,mappings);
    const rows=new Map(Object.values(data.entries || {}).map(entry=>[entryId(name,entry.uid),entry]));
    const evidence=value=>{
        if(!value?.anchors?.length || !value.anchors.every(a=>rows.has(a.id)))return null;
        const order=Math.max(0,...value.anchors.map(a=>Date.parse(rows.get(a.id)?.ARCHIVE_LORE_collectedAt || rows.get(a.id)?.archiveLore?.collectedAt || '') || 0));
        const next={...value,owner:bookStateOwner(name),bookScoped:true,originKey:value.originKey || value.owner || originKey,
            order:order || value.order || value.source?.end || 0};
        return validEvidence(next,[],rows)?next:null;
    };
    const changes=values=>(values || []).flatMap(change=>{const e=evidence(change.evidence);return e?[{...change,evidence:e}]:[];});
    const processed=values=>(values || []).map(evidence).filter(Boolean);
    const kept=changes(rebound.changes),ids=new Set(kept.map(c=>c.id));
    return {...blankState(),...rebound,changes:kept,processed:processed(rebound.processed),
        overrides:Object.fromEntries(Object.entries(rebound.overrides || {}).filter(([id])=>ids.has(id))),
        task:rebound.task?{...rebound.task,draft:{changes:changes(rebound.task.draft?.changes),processed:processed(rebound.task.draft?.processed)}}:null,
        bookScope:{version:1,name}};
}

// Copies remain independent. A branch cannot inherit its parent's future.
export function copyBookState(data,{sourceName,copyName,parentChatId,messages=[]}) {
    const copy=structuredClone(data),mappings=[{sourceName,copyName}];
    const fromParent=key=>sourceChatId(key)===parentChatId;
    const survives=e=>{
        if(!fromParent(e.originKey || e.owner))return true;
        if(e.source)return matchesRange(e.source,messages);
        return e.anchors.every(anchor=>{
            const [,uid]=JSON.parse(anchor.id),entry=Object.values(data.entries || {}).find(e=>String(e.uid)===uid);
            const events=entry?.[EVENT_FIELD]?.events;
            return events?.length && events.every(event=>matchesRange(event,messages));
        });
    };
    if(copy[STATE_KEY]){
        const doc=copy[STATE_KEY];
        const changes=doc.changes.filter(c=>survives(c.evidence));
        const ids=new Set(changes.map(c=>c.id));
        const future=new Set(doc.changes.filter(c=>!survives(c.evidence)).map(c=>c.id));
        copy[STATE_KEY]=migrateBookState({...doc,changes,processed:doc.processed.filter(survives),task:null,
            overrides:Object.fromEntries(Object.entries(doc.overrides || {}).filter(([id])=>ids.has(id)&&!future.has(id)))},copyName,copy,'',mappings);
    }
    for(const entry of Object.values(copy.entries || {})){
        const meta=entry[EVENT_FIELD];
        if(meta?.status!=='ready' || !fromParent(meta.key))continue;
        const events=meta.events.filter(event=>matchesRange(event,messages));
        entry[EVENT_FIELD]={...meta,events,status:events.length?'ready':'missing'};
    }
    return copy;
}

export function createBookStateManager(host){
    const managers=new Map(),ready=new Set(),progress=new Set();
    const selected=()=>host.target?.() || host.books()[0] || '';
    function get(name=selected()){
        if(!name)throw Error('상태 인덱스를 사용할 로어북을 먼저 연결해 주세요.');
        if(managers.has(name))return managers.get(name);
        const record={name,metadata:{},expected:undefined,virtual:undefined,loaded:false,syncing:null};
        const persistedBase=value=>record.expected===undefined&&value===record.virtual?undefined:value;
        const owner=bookStateOwner(name);
        const write=async(next,expected=record.expected,keys)=>host.writeLane(name,async()=>{
            const data=await host.loadBook(name);
            if(JSON.stringify(data[STATE_KEY])!==expected)throw Error('다른 작업에서 이 로어북의 상태가 변경됐어요. 다시 열어 주세요.');
            const scoped={...next,bookScope:{version:1,name}};
            const latest={...data,[STATE_KEY]:scoped};
            acknowledge(latest,'state',keys);
            await host.saveBook(name,latest);
            record.expected=JSON.stringify(scoped);record.virtual=undefined;record.loaded=true;
            record.metadata[STATE_KEY]=scoped;
        });
        async function sync(){
            if(record.syncing)return record.syncing;
            record.syncing=(async()=>{
                const data=await host.loadBook(name),saved=data[STATE_KEY];
                if(saved && (saved.version!==1 || !Array.isArray(saved.changes)))throw Error('로어북의 상태 인덱스 버전을 확인해 주세요.');
                let doc=saved,persist=true;
                if(!saved){
                    const live=host.context();
                    const legacy=await host.legacyStates?.(name,data,live) || [{doc:live.metadata?.[STATE_KEY],key:live.key}];
                    // Merely visiting a chat must not write empty Archive state
                    // into a lorebook owned by another extension.
                    persist=legacy.some(item=>!!item.doc);
                    doc={...blankState(),bookScope:{version:1,name}};
                    const changes=new Map(),processed=new Map();
                    for(const item of legacy){
                        let value=migrateBookState(item.doc,name,data,item.key,item.mappings || []);
                        const branch=live.metadata.ArchiveLore?.branchLorebookCopies;
                        if(branch?.mappings?.some(m=>m.copyName===name))value=copyBookState({...data,[STATE_KEY]:value},
                            {sourceName:name,copyName:name,parentChatId:branch.parentChatId,messages:live.messages})[STATE_KEY];
                        for(const c of value.changes)changes.set(JSON.stringify([c.id,c.evidence.key,c.quote]),c);
                        for(const e of value.processed)processed.set(e.key,e);
                        Object.assign(doc.overrides,value.overrides);
                        if(item.doc)doc.enabled=value.enabled;
                        if(value.task)doc.task=value.task;
                    }
                    doc.changes=[...changes.values()];doc.processed=[...processed.values()];
                }else if(saved.bookScope?.name!==name){
                    const sourceName=saved.bookScope?.name;
                    doc=migrateBookState(saved,name,data,'',sourceName?[{sourceName,copyName:name}]:[]);
                }
                record.expected=JSON.stringify(saved);
                record.virtual=!saved&&!persist?JSON.stringify(doc):undefined;
                if(persist && JSON.stringify(doc)!==record.expected)await write(doc);
                else {
                    // Keep task identity stable when opening a saved draft again.
                    if(JSON.stringify(record.metadata[STATE_KEY])!==JSON.stringify(doc))record.metadata[STATE_KEY]=doc;
                    record.loaded=true;
                }
            })().finally(()=>{record.syncing=null;});
            return record.syncing;
        }
        const context=()=>{
            const live=host.context();
            return {...live,key:owner,originKey:live.key,name,metadata:record.metadata,
                stateSequence:Math.max(0,...(record.metadata[STATE_KEY]?.changes || []).map(c=>c.evidence.order || 0))+1,
                save:(previous,keys)=>write(record.metadata[STATE_KEY],persistedBase(JSON.stringify(previous)),keys)};
        };
        const manager=createStateManager({...host,bookScoped:true,context,books:()=>[name],beforeRead:sync,
            stateSaves:{read:async()=>null,write:async(_key,bases,doc)=>{
                const data=await host.loadBook(name);
                if(!bases.map(persistedBase).includes(JSON.stringify(data[STATE_KEY])))throw Error('분석 이후 로어북의 상태가 바뀌었어요. 최신 상태를 확인해 주세요.');
                await write(doc,JSON.stringify(data[STATE_KEY]));
            }},
            persistDetached:async(ctx,next)=>write(next,persistedBase(JSON.stringify(ctx.metadata[STATE_KEY]))),
            changed:()=>host.changed?.(),
        });
        manager.subscribeReady(draft=>{draft.book=name;for(const fn of ready)fn(draft);});
        manager.subscribeProgress(value=>{if(value)for(const fn of progress)fn({...value,book:name});});
        const result={manager,sync,record};managers.set(name,result);return result;
    }
    const call=(method,...args)=>get().manager[method](...args);
    return {
        bookScoped:true,book:()=>selected(),
        run:async options=>{
            if([...managers.values()].some(r=>r.manager.busy()))throw Error('진행 중인 상태 분석을 먼저 완료해 주세요.');
            const scoped=get(options?.book || selected());await scoped.sync();
            if(options?.range && !scoped.manager.enabled())return 0;
            return scoped.manager.run(options);
        },
        resolve:options=>selected()?call('resolve',options):Promise.resolve({doc:blankState(),states:[],books:new Map()}),
        async lookup(){
            const states=[],books=new Map(),errors=[];
            let enabled=false;
            for(const name of host.books()){
                const view=await get(name).manager.resolve();
                enabled ||= view.doc.enabled;
                if(view.doc.error)errors.push(name+': '+view.doc.error);
                states.push(...view.states.map(state=>({...state,id:JSON.stringify([name,state.id])})));for(const [id,entry] of view.books)books.set(id,entry);
            }
            return {doc:{...blankState(),enabled,error:errors.join('\n')},states,books};
        },
        document:()=>selected()?get().manager.document():blankState(),enabled:()=>selected()?get().manager.enabled():true,
        busy:()=>[...managers.values()].some(r=>r.manager.busy()),
        cancel:()=>{for(const r of managers.values())r.manager.cancel();},
        cancelForeground:()=>{for(const r of managers.values())r.manager.cancelForeground();},
        restoreSaved:()=>selected()?get().manager.restoreSaved():Promise.resolve(),
        flushBackground:async()=>{for(const r of managers.values())await r.manager.flushBackground();},
        selectBackground:(draft,ids)=>get(draft.book).manager.selectBackground(draft,ids),
        isCurrentProgress:value=>value.book===selected(),
        subscribeReady:fn=>{ready.add(fn);return()=>ready.delete(fn);},
        subscribeProgress:fn=>{progress.add(fn);fn(null);return()=>progress.delete(fn);},
        wasOffered:task=>[...managers.values()].some(r=>r.manager.wasOffered(task)),
        finishReview:task=>{for(const r of managers.values())r.manager.finishReview(task);},
        ...Object.fromEntries(['editEnglish','editKorean','applyDraft','toggle','reset','edit','backup','prune'].map(method=>[method,(...args)=>call(method,...args)])),
        restore:async raw=>{
            const scoped=get(),name=selected();await scoped.sync();
            const data=await host.loadBook(name),doc=JSON.parse(raw);
            if(doc?.version!==1 || !Array.isArray(doc.changes) || !Array.isArray(doc.processed) || !doc.overrides)throw Error('상태 인덱스 백업 형식을 확인해 주세요.');
            const from=doc.bookScope?.name;
            const mapped=migrateBookState(doc,name,data,host.context().key,from&&from!==name?[{sourceName:from,copyName:name}]:[]);
            if(mapped.changes.length!==doc.changes.length)throw Error('백업의 근거가 현재 로어북과 일치하지 않아요. 기존 상태는 보존했어요.');
            return scoped.manager.restore(JSON.stringify(mapped));
        },
    };
}
