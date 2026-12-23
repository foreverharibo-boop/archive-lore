// SPDX-License-Identifier: AGPL-3.0-only
// Execute the installed host's actual WI position assembly, without a browser,
// provider calls, or changes to host files. Set ARCHIVE_TEST_ST_HOST to its root.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {entryId,normalizeSettings} from '../lore-core.js';
import {fitRecentInjection} from '../lore-recent-injection.js';
import {fitWithStates} from '../lore-state-recall.js';
import {prepareNativeInjection,installNativeInjection,activateNativeInjection} from '../lore-native-injection.js';

assert(process.env.ARCHIVE_TEST_ST_HOST,'Set ARCHIVE_TEST_ST_HOST to the SillyTavern root');
const host=readFileSync(path.join(process.env.ARCHIVE_TEST_ST_HOST,'public/scripts/world-info.js'),'utf8');
const start=host.indexOf('    // Forward-sorted list of entries for joining');
const end=host.indexOf('    if (shouldWIAddPrompt)',start);
assert(start>=0&&end>start,'Host WI assembly has changed; review this harness');
const constant=host.match(/export const world_info_position = (\{[\s\S]*?\});/);
assert(constant,'Missing native position map');
const positions=vm.runInNewContext('('+constant[1]+')');
const count=text=>text.length;

for(const position of [positions.after,positions.atDepth]){
    const records=[['First',1],['Second',2]].map(([book,uid])=>({id:entryId(book,uid),book,
        entry:{uid,position,depth:4,role:0,order:100,content:'Maren baked bread.',comment:'Old visit'}}));
    const units=records.map(row=>({entryId:row.id,index:0,text:row.entry.content,title:row.entry.comment}));
    const config=normalizeSettings({enabled:true,injectionTokens:3000,recentEventsEnabled:false});
    const states=[{id:'maren',type:'person',subject:'Maren',aliases:['Maren'],status:'Departed',
        description:'No longer employed at the palace.',history:[]}];
    const fitted=await fitWithStates({units,cores:[],view:{states,books:new Map()},budget:3000,count,
        fit:(rows,limit)=>fitRecentInjection(rows,[],{...config,injectionTokens:limit},count)});
    const plan=await prepareNativeInjection({...fitted,core:''},{records},config,count);
    const lists={chatLore:[]};
    installNativeInjection(lists,plan.entries,{books:['First','Second'],defer:true,generation:1});
    const ordinary={world:'Other',uid:0,position:positions.after,order:100,content:'Unrelated lore.'};
    const scan={sortedEntries:lists.chatLore,activated:{entries:new Map([['Other.0',ordinary]])}};
    activateNativeInjection(scan,plan.entries,1);
    const scope={allActivatedEntries:scan.activated.entries,sortFn:(a,b)=>b.order-a.order,
        world_info_position:positions,wi_anchor_position:{before:0,after:1},DEFAULT_DEPTH:4,
        extension_prompt_roles:{SYSTEM:0},getRegexedString:text=>text,regex_placement:{WORLD_INFO:1},console};
    vm.createContext(scope);
    vm.runInContext(host.slice(start,end)+'\nglobalThis.assembled={worldInfoBefore,worldInfoAfter,WIDepthEntries};',scope);
    const {worldInfoBefore,worldInfoAfter,WIDepthEntries}=scope.assembled;
    assert.equal(worldInfoAfter.split('<ARCHIVE_LORE_STATE_INDEX>').length-1,1);
    assert.ok(worldInfoAfter.endsWith('</ARCHIVE_LORE_STATE_INDEX>'));
    assert.match(worldInfoAfter,/Unrelated lore/);
    assert.doesNotMatch(worldInfoBefore,/Departed/);
    assert.doesNotMatch(JSON.stringify(WIDepthEntries),/Departed/);
    if(position===positions.after)assert.match(worldInfoAfter,/Maren baked bread/);
    else assert.match(JSON.stringify(WIDepthEntries),/Maren baked bread/);
    assert.ok(plan.result.tokens<=3000);
}
console.log('Host WI assembly: state block appears once in World Info After for both source placements; original lore and budget preserved.');
