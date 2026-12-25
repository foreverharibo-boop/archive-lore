import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {simpleMode} from './lore-simple-mode.js';
import {createCollectionDiagnostics} from './lore-collection-diagnostics.js';

const source=readFileSync(new URL('./index.js',import.meta.url),'utf8');
const start=source.indexOf('async function updateOverallCoreAfterCollection(');
const body=source.slice(start,source.indexOf('\n}',start)+2);
function fixture(error) {
    const warnings=[],calls=[],logs=[],d=createCollectionDiagnostics({enabled:()=>true});
    const scope={simpleMode,toastr:{warning:(...args)=>warnings.push(args)},console:{warn:(...args)=>logs.push(args)},
        archiveLoreCollectionDiagnostics:d,
        archiveLoreOverallCore:{update:async(book,ids)=>{calls.push({book,ids:[...ids]});if(error)throw error;}}};
    vm.createContext(scope);vm.runInContext(body,scope);
    return{run:scope.updateOverallCoreAfterCollection,warnings,calls,logs,d};
}
for(const enabled of [true,false])test(`failed core update preserves collection continuation and uses its settings snapshot (simple=${enabled})`,async()=>{
    const error=Object.assign(Error('Core response exceeded limit'),{code:'CORE_LIMIT'});
    const h=fixture(error),settings={moduleSettings:{archiveLoreSimple:{enabled}}};
    const before=structuredClone(settings);
    let continued=false;
    await h.run('saved-book',[1,1,2,null],settings);continued=true;
    assert.equal(continued,true);assert.equal(h.calls.length,1);assert.deepEqual(h.calls[0],{book:'saved-book',ids:['1','2']});
    assert.equal(h.warnings.length,1);assert.equal(h.warnings[0][0].includes('다음 기억 수집'),enabled);
    assert.equal(h.logs[0][1],error);assert.deepEqual(settings,before);
    assert.match(h.d.preview(),/저장 후 전체 코어 갱신/);assert.match(h.d.preview(),/Core response exceeded limit/);assert.match(h.d.preview(),/CORE_LIMIT/);
    assert.doesNotMatch(h.d.preview(),/settings is not defined/);
});
test('successful and canceled core updates do not create failure warnings or retry calls',async()=>{
    const success=fixture();await success.run('book',new Set(['1']),{});assert.equal(success.calls.length,1);assert.equal(success.warnings.length,0);assert.equal(success.d.preview(),'');
    const stopped=fixture(Object.assign(Error('Stopped'),{name:'AbortError'}));await stopped.run('book',['1'],{});assert.equal(stopped.warnings.length,0);assert.equal(stopped.calls.length,1);assert.equal(stopped.d.preview(),'');
    await success.run('book',[],{});assert.equal(success.calls.length,1);
});
test('diagnostic failure cannot replace the original core error or prevent follow-up work',async()=>{
    const warnings=[];
    const scope={simpleMode,toastr:{warning:text=>warnings.push(text)},console:{warn(){}},
        archiveLoreCollectionDiagnostics:{failure(){throw Error('diagnostic unavailable');}},
        archiveLoreOverallCore:{update:async()=>{throw Error('original core failure');}}};
    vm.createContext(scope);vm.runInContext(body,scope);
    await scope.updateOverallCoreAfterCollection('book',[1],{});assert.equal(warnings.length,1);
});
