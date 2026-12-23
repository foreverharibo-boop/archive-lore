// Read-only verification after restarting the disposable ST audit server.
import assert from 'node:assert/strict';
const {request}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const api=await request.newContext({baseURL:'http://127.0.0.1:18137'});
try{
 const csrf=await (await api.get('/csrf-token')).json(),headers={'X-CSRF-Token':csrf.token};
 assert((await api.post('/api/users/login',{headers,data:{handle:'default-user',password:''}})).ok());
 const post=async(url,data)=>{const response=await api.post(url,{headers,data});assert(response.ok(),url);return response.json();};
 const chat=await post('/api/chats/get',{avatar_url:'NamespaceAudit.png',file_name:'AuditChat',ch_name:'NamespaceAudit'});
 assert.equal(chat[0].chat_metadata.ArchiveLore.highestMemoryProcessed,1);
 assert.equal(chat[0].chat_metadata.STMemoryBooks.highestMemoryProcessed,3);
 assert.equal(chat.length,7);assert.equal(chat[3].is_system,false);assert.equal(chat[4].is_system,false);
 const book=await post('/api/worldinfo/get',{name:'Archive Lore - Audit'});
 assert.equal(book.entries[1],undefined);assert.equal(book.entries[0].content,'An earlier event.');
 const original=await post('/api/worldinfo/get',{name:'Original Audit'});
 assert.equal(original.entries[0].stmemorybooks,true);assert.equal(original.entries[0].content,'Original unchanged');
 const settings=JSON.parse((await post('/api/settings/get',{})).settings);
 assert.equal(settings.extension_settings.ArchiveLore.namespaceVersion,1);
 console.log('PASS server restart: durable independent cursors, undo result, original book and chat preserved');
}finally{await api.dispose();}
