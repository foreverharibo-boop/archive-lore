import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
import {convertLegacyData,namespaceChat,namespaceSettings} from './lore-namespace.js';
import {planCollectionUndo} from './lore-collection-undo.js';
import {createPendingProgressController,validatePendingProgress} from './pendingProgress.js';
import {consolidationSourceHash} from './consolidationReceiptPolicy.js';
import {cloneLorebookForBranch} from './branchLorebooks.js';
import {nextCollectionRange} from './lore-native-progress.js';
import {collectionResetInventory} from './lore-collection-reset.js';
const original=JSON.parse(readFileSync(new URL('./tests/fixtures/namespace-legacy-workflows.json',import.meta.url)));
const fixture=()=>structuredClone(original),hash=s=>createHash('sha256').update(s).digest('hex');

test('pre-upgrade side receipt restores prior text and cursor without deleting older/manual memories',()=>{
    const old=fixture(),data=convertLegacyData(old.data),metadata=old.metadata;
    namespaceChat(metadata,{ownedBook:true});
    metadata.ArchiveLore.highestMemoryProcessed=3;
    assert.deepEqual(nextCollectionRange(metadata.ArchiveLore,6),{highest:3,start:4,end:5,count:2});
    const result=planCollectionUndo([{name:'Archive Lore - Legacy',data}],{chatId:'legacy-chat',messages:old.messages,checkpoint:3});
    assert.equal(result.checkpoint,1);assert.deepEqual(result.range,{start:2,end:3});
    const saved=result.states[0].data.entries;
    assert.equal(saved[1],undefined);assert.equal(saved[2].content,'Previous side');
    assert.equal(saved[2].ARCHIVE_LORE_end,1);assert.equal(saved[0].content,old.data.entries[0].content);assert.equal(saved[3].content,'User note');
    assert.equal(old.data.entries[2].content,'Latest side');
    assert.equal(consolidationSourceHash(data.entries[1]),old.consolidationHash);
});

test('pre-upgrade pending save resumes after reload and leaves original extension cursor unchanged',async()=>{
    const old=fixture(),root={archiveLore:{enabled:true},STMemoryBooks:{pendingProgress:{version:1,records:{[old.record.id]:old.record}}}};
    namespaceSettings(root);namespaceChat(old.metadata,{ownedBook:true});
    const live={chatKey:old.record.chatKey,loaded:true,busy:false,metadata:old.metadata,messages:old.messages};
    assert.equal(validatePendingProgress(old.record,live,hash),null);
    let disk=[{chat_metadata:structuredClone(old.metadata)},...structuredClone(old.messages)];
    const controller=createPendingProgressController({settings:()=>root.ArchiveLore,current:()=>live,hash,
        persist:async()=>{},readChat:async()=>structuredClone(disk),saveCurrent:async()=>{disk=[{chat_metadata:structuredClone(live.metadata)},...structuredClone(old.messages)];}});
    assert.equal(controller.list().length,1);
    assert.equal((await controller.apply([old.record.id])).status,'applied');
    assert.equal(disk[0].chat_metadata.ArchiveLore.highestMemoryProcessed,3);
    assert.equal(disk[0].chat_metadata.STMemoryBooks.highestMemoryProcessed,1);
    assert.deepEqual(disk.slice(1),old.messages);assert.equal(controller.list().length,0);
});

test('migrated branch side receipts still undo within the branch without changing parent',()=>{
    const old=fixture(),data=convertLegacyData(old.data);
    const copy=cloneLorebookForBranch(data,{parentChatId:'legacy-chat',branchChatId:'branch',sourceName:'book',copyName:'copy',copyNameBySource:new Map([['book','copy']]),messages:old.messages});
    assert.equal(copy.entries[1].ARCHIVE_LORE_chatId,'branch');
    const result=planCollectionUndo([{name:'copy',data:copy}],{chatId:'branch',messages:old.messages,checkpoint:3});
    assert.equal(result.states[0].data.entries[2].content,'Previous side');
    assert.equal(data.entries[1].ARCHIVE_LORE_chatId,'legacy-chat');assert.equal(data.entries[2].content,'Latest side');
});

test('migrated recovery inventory recognizes historical ranges and protects manually authored entries',()=>{
    const old=fixture(),data=convertLegacyData(old.data);
    const inventory=collectionResetInventory([{name:'book',data}],{chatId:'legacy-chat',chatKey:old.record.chatKey});
    assert.equal(inventory.items.filter(i=>i.kind==='memory').length,2);
    assert.equal(inventory.items.filter(i=>i.kind==='side').length,1);
    assert(!inventory.items.some(i=>i.uid==='3'));
});
