// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';

test('notification module can load with DOM, global toastr and observers unavailable', () => {
    const url = new URL('./lore-scoped-toast.js', import.meta.url).href;
    execFileSync(process.execPath, ['--input-type=module', '-e', `
        for (const name of ['document','toastr','MutationObserver','ResizeObserver']) {
            Object.defineProperty(globalThis,name,{get(){throw Error('Startup accessed '+name)}});
        }
        const module = await import(${JSON.stringify(url)});
        module.configureArchiveToastTheme(()=>{throw Error('Theme reader accessed during cold startup')});
        module.configureArchiveToastNotifications(()=>{throw Error('Preference reader accessed during cold startup')});
        module.refreshArchiveToastTheme();
    `]);
});

test('all Archive notification call sites use the private binding and old installer remains disconnected', () => {
    const root = new URL('./', import.meta.url);
    const callers = new Set();
    for (const name of readdirSync(root)) {
        if (!name.endsWith('.js') || name.endsWith('.test.js') || name.endsWith('.build.js') || ['lore-scoped-toast.js','lore-toast-layer.js'].includes(name)) continue;
        const source = readFileSync(new URL(name,root),'utf8');
        assert(!source.includes('lore-toast-layer.js'), `${name} must not reinstall the retired global layer`);
        if (/\btoastr(?:\?|\.)/.test(source)) {
            callers.add(name);
            assert(source.includes("import { archiveToast as toastr } from './lore-scoped-toast.js';"),name);
            assert(!source.includes('globalThis.toastr'), `${name} bypasses the private binding`);
        }
        assert(!/from ['"]\.\.\/\.\.\/\.\.\/popup\.js/.test(source) || name==='lore-popup.js', `${name} bypasses the owned popup lifecycle`);
    }
    for (const name of ['index.js','clipManager.js','sidePrompts.js','profileManager.js','stmbProgress.js','addlore.js','sceneManager.js']) {
        assert(callers.has(name), `Notification audit must cover ${name}`);
    }
});

test('standalone Memory Books mode retains host notification calls', async () => {
    const {archiveToast} = await import('./lore-scoped-toast.js');
    const calls=[];
    globalThis.toastr=Object.fromEntries(['info','success','warning','error','clear'].map(level=>[level,(...args)=>{calls.push([level,...args]);return 'host-handle';}]));
    globalThis.archiveLoreFork=false;
    try {
        const options={timeOut:0};
        assert.equal(archiveToast.error('Failed','Title',options),'host-handle');
        archiveToast.clear('host-handle',{force:true});
        assert.deepEqual(calls,[['error','Failed','Title',options],['clear','host-handle',{force:true}]]);
    } finally {delete globalThis.toastr;delete globalThis.archiveLoreFork;}
});
