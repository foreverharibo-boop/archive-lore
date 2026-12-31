import {collectionRunning,COLLECTION_LIMIT} from './lore-collection-followups.js';
import { isRetiredSideIntervalJob } from './lore-retired-side-interval.js';
import { isGroupChatJob } from './lore-solo-chat.js';
import { isRetiredMemoryAssistanceJob } from './retiredMemoryAssistance.js';
import { SIDE_PROMPT_CONCURRENCY } from './lore-side-write-mode.js';
// Copyright (C) 2024–2026 Aiko Hanasaki
// SPDX-License-Identifier: AGPL-3.0-only

import {
    eventSource,
    event_types,
    name2,
    saveSettingsDebounced,
} from '../../../../script.js';
import {
    extension_settings,
    getContext,
    openThirdPartyExtensionMenu,
} from '../../../extensions.js';
import {loadWorldInfo} from './lore-world-info.js';
import { translate } from '../../../i18n.js';
import { Popup, POPUP_RESULT, POPUP_TYPE } from './lore-popup.js';
import { guardPendingProgress, isProgressChatLoaded, updateProgress } from './stmbProgress.js';
import { createViewSort } from './viewSort.js';
import {
    buildJobRetryPlan,
    buildMemoryOnlyRetryPlan,
    buildRetryJobInput,
    collectCanceledAfterMemoryJobs,
} from './stmbJobRetryPolicy.js';

const MODULE_NAME = 'ArchiveLore-Jobs';
const TOP_INFO_BAR_ID = 'extensionTopBar';
const TOP_INFO_BAR_CHAT_NAME_ID = 'extensionTopBarChatName';
const TOP_INFO_BAR_EXTENSION_URL = 'https://github.com/SillyTavern/Extension-TopInfoBar';
const JOB_BUTTON_ROOT_ID = 'archive-lore-jobs-topbar';
const JOB_DRAWER_ID = 'top_chat_archive_lore_jobs';
const INSTALL_TOP_INFO_BAR_RESULT = POPUP_RESULT.CUSTOM1;
const ACTIVE_STATES = new Set(['queued', 'running', 'capturing_scene', 'assembling_prompt', 'generating', 'awaiting_approval', 'needs_review', 'saving', 'post_save']);
const TERMINAL_STATES = new Set(['completed', 'failed', 'canceled', 'blocked', 'skipped']);
const RECENT_LIMIT = 25;
const jobsViewSort = createViewSort();

function updateJobsSortButtons() {
    const bar = jobsRows?.previousElementSibling;
    if (!bar?.classList.contains('archive-lore-sort-bar')) return;
    for (const button of bar.querySelectorAll('[data-sort-field]')) {
        const field = button.dataset.sortField;
        const label = field === 'title' ? tr('ArchiveLore_Jobs_SortTitle', 'Job title') : tr('ArchiveLore_Jobs_SortStatus', 'Status');
        button.textContent = `${label} ${jobsViewSort.field === field ? (jobsViewSort.direction === 1 ? '↑' : '↓') : '↕'}`;
        button.setAttribute('aria-label', `${label}: ${jobsViewSort.field === field
            ? jobsViewSort.direction === 1 ? tr('ArchiveLore_SortAscending', 'ascending') : tr('ArchiveLore_SortDescending', 'descending')
            : tr('ArchiveLore_SortUnsorted', 'unsorted')}`);
    }
}
const CONCURRENT_JOB_TYPES = new Set(['sidePrompt']);

const jobStores = new Map();
const jobExecutors = new Map();
const writeLanes = new Map();
const pendingApprovals = new Map();
const jobListeners = new Set();

let jobsUiInitialized = false;
let jobsEnabled = false;
let jobsRenderTimer = null;
let topBarButton = null;
let topBarBadge = null;
let jobsPanel = null;
let jobsSummary = null;
let jobsRows = null;
let jobsActions = null;
let missingTopInfoBarNoticeShown = false;

function placeJobsTopBarButton(topBar, wrapper) {
    const chatName = document.getElementById(TOP_INFO_BAR_CHAT_NAME_ID);
    const anchor = chatName?.parentElement === topBar ? chatName : null;
    if (wrapper.parentElement !== topBar || wrapper.nextElementSibling !== anchor) {
        topBar.insertBefore(wrapper, anchor);
    }
}

function tr(key, fallback, params = null) {
    let value = translate(fallback, key);
    if (params) {
        value = value.replace(/{{\s*(\w+)\s*}}/g, (_m, name) => {
            const replacement = params[name];
            return replacement === undefined || replacement === null ? '' : String(replacement);
        });
    }
    return value;
}

function getStmbModuleSettings() {
    if (!extension_settings.ArchiveLore) {
        extension_settings.ArchiveLore = {};
    }
    if (!extension_settings.ArchiveLore.moduleSettings) {
        extension_settings.ArchiveLore.moduleSettings = {};
    }
    return extension_settings.ArchiveLore.moduleSettings;
}

function clampInt(value, min, max) {
    const number = Number(value);
    if (!Number.isFinite(number)) return min;
    return Math.max(min, Math.min(max, Math.floor(number)));
}

function getSidePromptJobLimit() {
    return SIDE_PROMPT_CONCURRENCY;
}

function showMissingTopInfoBarNotice() {
    if (missingTopInfoBarNoticeShown) return;
    const moduleSettings = getStmbModuleSettings();
    if (moduleSettings.dismissMissingTopInfoBarJobsNotice === true) return;
    missingTopInfoBarNoticeShown = true;
    const noticeText = tr(
        'ArchiveLore_Jobs_TopInfoBarMissingNotice',
        'Chat Top Bar is either disabled or not installed.\n\nThe optional Memory Books job queue uses Chat Top Bar to show the Jobs button and queue drawer. Chat Top Bar is an official SillyTavern extension by Cohee1207.\n\nInstall or enable Chat Top Bar to use job queueing. If you do not want to use Chat Top Bar, STMB will still work normally; only the job queue function will be unavailable.\n\nOfficial extension:\nhttps://github.com/SillyTavern/Extension-TopInfoBar',
    );
    const noticeHtml = escapeHtml(noticeText)
        .replace(
            escapeHtml(TOP_INFO_BAR_EXTENSION_URL),
            `<a href="${TOP_INFO_BAR_EXTENSION_URL}" target="_blank" rel="noopener noreferrer">${escapeHtml(TOP_INFO_BAR_EXTENSION_URL)}</a>`,
        )
        .split(/\n{2,}/)
        .map((paragraph) => `<p>${paragraph.replace(/\n/g, '<br>')}</p>`)
        .join('');

    const content = `
        <div class="archive-lore-jobs-topinfobar-notice">
            ${noticeHtml}
            <label class="checkbox_label archive-lore-jobs-topinfobar-dismiss">
                <input type="checkbox" id="archive-lore-jobs-dismiss-topinfobar-notice">
                <span>${escapeHtml(tr(
                    'ArchiveLore_Jobs_TopInfoBarMissingDismiss',
                    'Dismiss and never show this notification again.',
                ))}</span>
            </label>
        </div>`;

    setTimeout(async () => {
        try {
            const popup = new Popup(content, POPUP_TYPE.TEXT, '', {
                okButton: tr('ArchiveLore_OK', 'OK'),
                cancelButton: false,
                wide: false,
                allowVerticalScrolling: true,
                customButtons: [{
                    text: tr('ArchiveLore_Jobs_TopInfoBarInstall', 'Install Chat Top Bar'),
                    result: INSTALL_TOP_INFO_BAR_RESULT,
                    classes: ['menu_button', 'whitespacenowrap'],
                }],
            });
            const result = await popup.show();
            if (popup.dlg?.querySelector('#archive-lore-jobs-dismiss-topinfobar-notice')?.checked) {
                moduleSettings.dismissMissingTopInfoBarJobsNotice = true;
                saveSettingsDebounced();
            }
            if (result === INSTALL_TOP_INFO_BAR_RESULT) {
                await openThirdPartyExtensionMenu(TOP_INFO_BAR_EXTENSION_URL);
            }
        } catch (error) {
            console.warn(`${MODULE_NAME}: missing TopInfoBar notice failed`, error);
        }
    }, 0);
}

function safeClone(value) {
    if (value === undefined) return undefined;
    try {
        return structuredClone(value);
    } catch {
        return JSON.parse(JSON.stringify(value));
    }
}

function normalizeParentJobOrder(value) {
    if (value === undefined || value === null || value === '') return null;
    const order = Number(value);
    return Number.isFinite(order) ? order : null;
}

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function normalizeLaneIdentity(identity) {
    if (identity && typeof identity === 'object') {
        return Object.entries(identity)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, value]) => `${key}:${String(value ?? '')}`)
            .join('|');
    }
    return String(identity || '').trim() || '__archive_lore_default_lane__';
}

export async function withStmbWriteLane(identity, task) {
    const key = normalizeLaneIdentity(identity);
    const previousTail = writeLanes.get(key) || Promise.resolve();
    const runPromise = previousTail.catch(() => {}).then(async () => {
        try {
            return await task();
        } finally {
            // The lane is advanced by storedTail below. This finally is intentionally
            // present so cancellation/throw paths cannot skip release semantics.
        }
    });
    const storedTail = runPromise.catch(() => {}).finally(() => {
        if (writeLanes.get(key) === storedTail) {
            writeLanes.delete(key);
        }
    });
    writeLanes.set(key, storedTail);
    return await runPromise;
}

function makeJobId() {
    return `archive-lore-job-${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
}

export function getCurrentStmbChatRef() {
    const context = getContext();
    if (context?.groupId) {
        const group = Array.isArray(context.groups)
            ? context.groups.find(item => String(item?.id) === String(context.groupId))
            : null;
        const chatId = String(context.chatId || group?.chat_id || '').trim();
        return {
            type: 'group',
            groupId: String(context.groupId),
            chatId,
            fileName: chatId,
            label: chatId || String(context.groupId),
        };
    }

    const character = Array.isArray(context?.characters)
        ? context.characters[context.characterId]
        : null;
    const fileName = String(context?.chatId || character?.chat || '').trim();
    const avatarUrl = String(character?.avatar || '').trim();
    return {
        type: 'character',
        characterId: Number.isFinite(Number(context?.characterId)) ? Number(context.characterId) : null,
        characterName: String(character?.name || name2 || '').trim(),
        avatarUrl,
        fileName,
        label: `${avatarUrl || 'char'}:${fileName || 'chat'}`,
    };
}

export function getStmbChatKey(chatRef = null) {
    const ref = chatRef || getCurrentStmbChatRef();
    if (ref?.type === 'group') {
        const id = String(ref.chatId || ref.fileName || '').trim();
        const groupId = String(ref.groupId || '').trim();
        return `group:${groupId}:${id || '__no_chat__'}`;
    }
    if (ref?.type === 'character') {
        const avatar = String(ref.avatarUrl || ref.characterId || 'char').trim();
        const fileName = String(ref.fileName || '').trim();
        return `character:${avatar}:${fileName || '__no_chat__'}`;
    }
    return `fallback:${String(ref?.label || 'char-chatname').trim()}`;
}

function isSameChatRef(left, right) {
    if (!left || !right || left.type !== right.type) return false;
    if (left.type === 'group') {
        return String(left.groupId || '') === String(right.groupId || '')
            && String(left.chatId || left.fileName || '') === String(right.chatId || right.fileName || '');
    }
    return String(left.avatarUrl || '') === String(right.avatarUrl || '')
        && String(left.fileName || '') === String(right.fileName || '');
}

function ensureStore(chatKey) {
    const key = String(chatKey || '').trim();
    if (!key) {
        throw new Error('STMB job chat key is required.');
    }
    if (!jobStores.has(key)) {
        jobStores.set(key, {
            queue: [],
            runningJobs: [],
            recentHistory: [],
            runnerActive: false,
            lastUpdated: Date.now(),
        });
    }
    return jobStores.get(key);
}

function getRunningJobs(store) {
    if (!store) return [];
    if (Array.isArray(store.runningJobs)) return store.runningJobs;
    store.runningJobs = store.runningJob ? [store.runningJob] : [];
    delete store.runningJob;
    return store.runningJobs;
}

function cloneJobForView(job = {}) {
    return {
        id: String(job.id || ''),
        chatKey: String(job.chatKey || ''),
        type: String(job.type || ''),
        state: String(job.state || 'queued'),
        title: String(job.title || ''),
        detail: String(job.detail || ''),
        error: job.error ? { ...job.error } : null,
        result: job.result ? safeClone(job.result) : null,
        createdAt: Number(job.createdAt || 0),
        startedAt: Number(job.startedAt || 0),
        updatedAt: Number(job.updatedAt || 0),
        finishedAt: Number(job.finishedAt || 0),
        chatTitle: String(job.chatTitle || ''),
        characterName: String(job.characterName || ''),
        lorebookName: String(job.lorebookName || job.payload?.lorebookName || ''),
        range: job.range ? { ...job.range } : null,
        approvalRequest: job.approvalRequest ? safeClone(job.approvalRequest) : null,
        parentJobId: String(job.parentJobId || ''),
        parentJobOrder: normalizeParentJobOrder(job.parentJobOrder),
    };
}

function touchStore(store) {
    store.lastUpdated = Date.now();
    notifyJobListeners();
}

function notifyJobListeners() {
    for (const listener of jobListeners) {
        try {
            listener();
        } catch (error) {
            console.warn(`${MODULE_NAME}: listener failed`, error);
        }
    }
    renderStmbJobsUi();
}

function retainInterruptedSides(store,parent) {
    // Some siblings can now finish before the parent. A parent retry must
    // replay only unfinished sides, including ones waiting for a request slot.
    const children=[...store.recentHistory,...getRunningJobs(store)].filter(child=>
        child.parentJobId===parent.id && child.type==='sidePrompt' && child.payload?.trigger==='onAfterMemory');
    if(!children.length)return;
    const interrupted=children.filter(child=>child.state==='canceled' || (child.cancelled && !child.result?.title))
        .map(child=>({...child,state:'canceled'}));
    const pending=collectCanceledAfterMemoryJobs(parent,interrupted);
    if(pending.length)parent.payload.retryAfterMemoryJobs=pending.map(buildRetryJobInput);
    else if(children.every(child=>child.state==='completed' || child.result?.title))parent.payload.skipAfterMemoryJobs=true;
}

function finishJob(store, job, state, patch = {}) {
    if(state==='canceled' && job.type==='memory' && job.result?.memorySaved)retainInterruptedSides(store,job);
    job.state = state;
    job.finishedAt = Date.now();
    job.updatedAt = job.finishedAt;
    Object.assign(job, patch);
    store.runningJobs = getRunningJobs(store).filter(item => item.id !== job.id);
    store.recentHistory.unshift(job);
    if (store.recentHistory.length > RECENT_LIMIT) {
        store.recentHistory.length = RECENT_LIMIT;
    }
    touchStore(store);
}

function buildContext(store, job) {
    return {
        store,
        job,
        signal: job.abortController.signal,
        isCancelled() {
            return job.abortController.signal.aborted || job.cancelled === true;
        },
        throwIfCancelled() {
            if (this.isCancelled()) {
                const error = new Error('Cancelled');
                error.name = 'AbortError';
                throw error;
            }
        },
        setState(state, options = {}) {
            if (this.isCancelled()) return;
            job.state = String(state || job.state || 'running');
            if (typeof options.detail === 'string') {
                job.detail = options.detail;
            }
            job.updatedAt = Date.now();
            touchStore(store);
        },
        setDetail(detail) {
            if (this.isCancelled()) return;
            job.detail = String(detail || '');
            job.updatedAt = Date.now();
            touchStore(store);
        },
        setResult(result) {
            if (this.isCancelled()) return;
            job.result = safeClone(result);
            job.updatedAt = Date.now();
            touchStore(store);
        },
        patch(patch = {}) {
            if (this.isCancelled()) return;
            Object.assign(job, patch);
            job.updatedAt = Date.now();
            touchStore(store);
        },
        enqueue(input = {}) {
            return enqueueStmbJob({ ...input, chatRef: safeClone(job.chatRef), chatKey: job.chatKey });
        },
    };
}

function canStartQueuedJob(store, job) {
    if (!job) return false;
    const runningJobs = getRunningJobs(store);
    const jobType = String(job.type || '');
    const isConcurrent = CONCURRENT_JOB_TYPES.has(jobType);

    if (!isConcurrent) {
        return runningJobs.length === 0;
    }

    const afterMemory = job.parentJobId && job.payload?.trigger === 'onAfterMemory';
    // Do not unblock another collection, manual prompts or unrelated jobs.
    for(const running of runningJobs){
        if(CONCURRENT_JOB_TYPES.has(String(running.type || '')))continue;
        if(!afterMemory || running.type!=='memory' || running.id!==job.parentJobId ||
           running.state!=='post_save' || !running.result?.memorySaved || running.cancelled ||
           !collectionRunning(running.id))return false;
    }
    if(afterMemory && runningJobs.filter(r=>r.type==='sidePrompt' && r.parentJobId===job.parentJobId).length>=COLLECTION_LIMIT)
        return false;

    const runningSameType = runningJobs.filter(running => String(running.type || '') === jobType).length;
    const limit = jobType === 'sidePrompt' ? getSidePromptJobLimit() : 1;
    return runningSameType < limit;
}

async function executeRunningJob(chatKey, store, job, executor) {
    try {
        const context = buildContext(store, job);
        await executor(job, context);
        if (context.isCancelled()) {
            finishJob(store, job, 'canceled', { detail: job.detail || 'Canceled' });
        } else if (!TERMINAL_STATES.has(job.state)) {
            finishJob(store, job, 'completed');
        } else {
            finishJob(store, job, job.state);
        }
    } catch (error) {
        const isAbort = String(error?.name || '') === 'AbortError' || String(error?.message || '').includes('Cancelled');
        const needsReview = String(error?.name || '') === 'StmbJobNeedsReview';
        finishJob(store, job, isAbort ? 'canceled' : needsReview ? 'blocked' : 'failed', {
            error: isAbort ? null : { message: String(error?.message || error) },
            detail: isAbort ? 'Canceled' : needsReview ? 'Needs review' : job.detail,
        });
    } finally {
        runNextJob(chatKey).catch(error => console.warn(`${MODULE_NAME}: queue runner failed`, error));
    }
}

function startQueuedJob(chatKey, store) {
    const job = store.queue.shift();
    getRunningJobs(store).push(job);
    job.state = 'running';
    job.startedAt = Date.now();
    job.updatedAt = job.startedAt;
    touchStore(store);

    if (isRetiredMemoryAssistanceJob(job) || isRetiredSideIntervalJob(job) || (globalThis.archiveLoreFork && isGroupChatJob(job))) {
        finishJob(store, job, 'skipped');
        return;
    }
    const executor = jobExecutors.get(String(job.type || ''));
    if (!executor) {
        finishJob(store, job, 'failed', { error: { message: `No executor registered for ${job.type}` } });
        return;
    }

    executeRunningJob(chatKey, store, job, executor)
        .catch(error => console.warn(`${MODULE_NAME}: queued job failed outside executor wrapper`, error));
}

async function runNextJob(chatKey) {
    const store = ensureStore(chatKey);
    if (store.runnerActive || store.queue.length === 0) {
        return;
    }
    store.runnerActive = true;
    try {
        while (store.queue.length > 0 && canStartQueuedJob(store, store.queue[0])) {
            startQueuedJob(chatKey, store);
        }
    } finally {
        store.runnerActive = false;
    }
}

function normalizeJobInput(input = {}) {
    const chatRef = safeClone(input.chatRef || getCurrentStmbChatRef());
    const chatKey = String(input.chatKey || getStmbChatKey(chatRef)).trim();
    return {
        id: String(input.id || makeJobId()),
        chatKey,
        chatRef,
        type: String(input.type || 'memory'),
        state: 'queued',
        createdAt: Date.now(),
        startedAt: null,
        finishedAt: null,
        updatedAt: Date.now(),
        title: String(input.title || ''),
        detail: String(input.detail || ''),
        lorebookName: String(input.lorebookName || input.payload?.lorebookName || ''),
        range: input.range ? safeClone(input.range) : null,
        payload: input.payload ? safeClone(input.payload) : {},
        chatTitle: String(input.chatTitle || chatRef?.fileName || chatRef?.chatId || ''),
        characterName: String(input.characterName || input.payload?.characterName || ''),
        error: null,
        result: null,
        approvalRequest: input.approvalRequest ? safeClone(input.approvalRequest) : null,
        parentJobId: String(input.parentJobId || ''),
        parentJobOrder: normalizeParentJobOrder(input.parentJobOrder),
        abortController: new AbortController(),
        cancelled: false,
    };
}

export function enqueueStmbJob(input = {}) {
    if (isRetiredMemoryAssistanceJob(input) || isRetiredSideIntervalJob(input)) return null;
    if (!areStmbJobsEnabled()) {
        return null;
    }
    const job = normalizeJobInput(input);
    if (globalThis.archiveLoreFork && isGroupChatJob(job)) return null;
    if (job.type === 'memory' && !job.payload?.resumeSavedMemory && guardPendingProgress(job.chatKey)) return null;
    const store = ensureStore(job.chatKey);
    store.queue.push(job);
    touchStore(store);
    runNextJob(job.chatKey).catch(error => console.warn(`${MODULE_NAME}: queue kickoff failed`, error));
    return cloneJobForView(job);
}

export function registerStmbJobExecutor(type, executor) {
    if (!type || typeof executor !== 'function') return;
    jobExecutors.set(String(type), executor);
}

export function subscribeToStmbJobs(listener) {
    jobListeners.add(listener);
    return () => jobListeners.delete(listener);
}

// Catch-up needs completion, not merely queue acceptance. Keep references while
// observing so a long chain of after-memory jobs can outlive the history limit.
export function awaitStmbJobCompletion(queuedJob) {
    if (!queuedJob?.id || !queuedJob.chatKey) return Promise.resolve(false);
    return new Promise(resolve => {
        const tracked = new Map();
        const check = () => {
            const store = jobStores.get(queuedJob.chatKey);
            const jobs = [...getRunningJobs(store), ...(store?.queue || []), ...(store?.recentHistory || [])];
            const root = tracked.get(queuedJob.id) || jobs.find(job => job.id === queuedJob.id);
            if (!root) { finish(false); return; }
            tracked.set(root.id, root);
            let added;
            do {
                added = false;
                for (const job of jobs) {
                    if (!tracked.has(job.id) && tracked.has(job.parentJobId)) {
                        tracked.set(job.id, job); added = true;
                    }
                }
            } while (added);
            const family = [...tracked.values()];
            if (family.some(job => !TERMINAL_STATES.has(job.state))) return;
            finish(family.every(job => job.state === 'completed'));
        };
        const finish = success => { jobListeners.delete(check); resolve(success); };
        jobListeners.add(check);
        check();
    });
}

export function hasActiveStmbJobs(chatKey = null) {
    if (chatKey) {
        const store = jobStores.get(String(chatKey));
        return Boolean(getRunningJobs(store).length || store?.queue?.length);
    }
    for (const store of jobStores.values()) {
        if (getRunningJobs(store).length || store.queue.length > 0) return true;
    }
    return false;
}

function captureCanceledAfterMemoryJobsForRetry(memoryJob, jobs) {
    const canceledAfterMemoryJobs = collectCanceledAfterMemoryJobs(memoryJob, jobs);
    if (canceledAfterMemoryJobs.length === 0) return;
    if (Array.isArray(memoryJob.payload?.retryAfterMemoryJobs)
        && memoryJob.payload.retryAfterMemoryJobs.length > 0) {
        return;
    }
    memoryJob.payload = {
        ...(memoryJob.payload || {}),
        retryAfterMemoryJobs: canceledAfterMemoryJobs.map(buildRetryJobInput),
    };
}

function cancelQueuedAfterMemoryJobs(store, memoryJob) {
    if (String(memoryJob?.type || '') !== 'memory') return;
    const parentJobId = String(memoryJob.id || '');
    const canceledChildren = store.queue.filter(job => (
        String(job?.parentJobId || '') === parentJobId
        && ['sidePrompt', 'sidePromptBatch'].includes(String(job?.type || ''))
        && String(job?.payload?.trigger || '') === 'onAfterMemory'
    ));
    if (canceledChildren.length === 0) return;

    const canceledIds = new Set(canceledChildren.map(job => job.id));
    for (const child of canceledChildren) {
        child.cancelled = true;
        child.state = 'canceled';
        child.finishedAt = Date.now();
        store.recentHistory.unshift(child);
    }
    captureCanceledAfterMemoryJobsForRetry(memoryJob, canceledChildren);
    store.queue = store.queue.filter(job => !canceledIds.has(job.id));
}

export function cancelActiveStmbJob(chatKey = null, jobId = null) {
    const key = String(chatKey || getStmbChatKey()).trim();
    const store = jobStores.get(key);
    const runningJobs = getRunningJobs(store);
    const id = String(jobId || '').trim();
    const job = id ? runningJobs.find(item => item.id === id) : runningJobs[0];
    if (!job) return false;
    job.cancelled = true;
    try {
        job.abortController.abort('archive-lore-job-cancel');
    } catch {}
    if(job.type==='memory'){
        for(const child of runningJobs.filter(r=>r.type==='sidePrompt' && r.parentJobId===job.id))
            cancelActiveStmbJob(key,child.id);
    }
    cancelQueuedAfterMemoryJobs(store, job);
    const approval = pendingApprovals.get(job.id);
    if (approval) {
        pendingApprovals.delete(job.id);
        approval.resolve({ decision: 'cancel' });
    }
    touchStore(store);
    return true;
}

export function cancelAllStmbJobs(reason = 'archive-lore-stop') {
    let count = 0;
    for (const store of jobStores.values()) {
        const runningJobs = getRunningJobs(store);
        for (const job of runningJobs) {
            count++;
            job.cancelled = true;
            try {
                job.abortController.abort(reason);
            } catch {}
        }
        for (const job of store.queue) {
            count++;
            job.cancelled = true;
            job.state = 'canceled';
            job.finishedAt = Date.now();
            store.recentHistory.unshift(job);
        }
        for (const memoryJob of runningJobs.filter(job => String(job.type || '') === 'memory')) {
            captureCanceledAfterMemoryJobsForRetry(memoryJob, store.queue);
        }
        store.queue = [];
        touchStore(store);
    }
    for (const [jobId, approval] of pendingApprovals.entries()) {
        pendingApprovals.delete(jobId);
        approval.resolve({ decision: 'cancel' });
    }
    return count;
}

export function cancelStmbJobsForChat(chatKey = null, reason = 'archive-lore-chat-rollback') {
    const key = String(chatKey || getStmbChatKey()).trim();
    const store = jobStores.get(key);
    if (!store) return 0;
    const runningJobs = getRunningJobs(store);
    let count = 0;
    for (const job of runningJobs) {
        count++;
        job.cancelled = true;
        try {
            job.abortController.abort(reason);
        } catch {}
        const approval = pendingApprovals.get(job.id);
        if (approval) {
            pendingApprovals.delete(job.id);
            approval.resolve({ decision: 'cancel' });
        }
    }
    for (const job of store.queue) {
        count++;
        job.cancelled = true;
        job.state = 'canceled';
        job.finishedAt = Date.now();
        store.recentHistory.unshift(job);
    }
    for (const memoryJob of runningJobs.filter(job => String(job.type || '') === 'memory')) {
        captureCanceledAfterMemoryJobsForRetry(memoryJob, store.queue);
    }
    store.queue = [];
    touchStore(store);
    return count;
}

function isCurrentJobChat(job) {
    return isSameChatRef(job?.chatRef, getCurrentStmbChatRef());
}

export async function awaitStmbJobApproval(context, approvalRequest = {}, options = {}) {
    const job = context?.job;
    if (!job?.id) {
        throw new Error('STMB job approval requires a live job.');
    }
    if (context.isCancelled?.()) {
        return { decision: 'cancel' };
    }

    return await new Promise(resolve => {
        const openApproval = async ({ force = false } = {}) => {
            if (!force && !isCurrentJobChat(job)) {
                context.patch({
                    state: 'needs_review',
                    detail: options.detail || tr('ArchiveLore_Jobs_NeedsReview', 'Needs review'),
                    approvalRequest: safeClone({
                        kind: approvalRequest.kind || 'approval',
                        title: approvalRequest.title || job.title,
                        detail: approvalRequest.detail || job.detail,
                    }),
                });
                return false;
            }
            try {
                context.setState('awaiting_approval', { detail: options.detail || job.detail });
                const result = await approvalRequest.open();
                pendingApprovals.delete(job.id);
                resolve(result || { decision: 'cancel' });
                return true;
            } catch (error) {
                pendingApprovals.delete(job.id);
                resolve({ decision: 'error', error });
                return true;
            }
        };

        pendingApprovals.set(job.id, {
            job,
            resolve,
            openApproval,
        });

        openApproval().catch(error => {
            console.warn(`${MODULE_NAME}: approval open failed`, error);
            pendingApprovals.delete(job.id);
            resolve({ decision: 'error', error });
        });
    });
}

function getJobLabel(job = {}) {
    const title = String(job.title || '').trim();
    if (title) return title;
    switch (String(job.type || '')) {
        case 'consolidation': return tr('ArchiveLore_Jobs_Consolidation', 'Consolidation');
        case 'sidePrompt':
        case 'sidePromptBatch': return tr('ArchiveLore_Jobs_SidePrompt', 'Side Prompt');
        case 'memory':
        default: return tr('ArchiveLore_Jobs_Memory', 'Memory');
    }
}

function getJobStateLabel(job = {}) {
    switch (String(job.state || '')) {
        case 'queued': return tr('ArchiveLore_Jobs_Queued', 'Queued');
        case 'running': return tr('ArchiveLore_Jobs_Running', 'Running');
        case 'capturing_scene': return tr('ArchiveLore_Jobs_CapturingScene', 'Capturing scene');
        case 'assembling_prompt': return tr('ArchiveLore_Jobs_AssemblingPrompt', 'Assembling prompt');
        case 'generating': return tr('ArchiveLore_Jobs_Generating', 'Generating');
        case 'awaiting_approval': return tr('ArchiveLore_Jobs_AwaitingApproval', 'Awaiting approval');
        case 'needs_review': return tr('ArchiveLore_Jobs_NeedsReview', 'Needs review');
        case 'saving': return tr('ArchiveLore_Jobs_Saving', 'Saving');
        case 'post_save': return tr('ArchiveLore_Jobs_PostSave', 'Post-save');
        case 'completed': return tr('ArchiveLore_Jobs_Completed', 'Completed');
        case 'failed': return tr('ArchiveLore_Jobs_Failed', 'Failed');
        case 'blocked': return tr('ArchiveLore_Jobs_Blocked', 'Blocked');
        case 'skipped': return tr('ArchiveLore_Jobs_Skipped', 'Skipped');
        case 'canceled': return tr('ArchiveLore_Jobs_Canceled', 'Canceled');
        default: return String(job.state || 'Queued');
    }
}

function getStateToneClass(job = {}) {
    const state = String(job.state || '');
    if (state === 'completed') return 'archive-lore-jobs-tone-completed';
    if (state === 'failed' || state === 'blocked' || state === 'canceled') return 'archive-lore-jobs-tone-failed';
    if (state === 'awaiting_approval' || state === 'needs_review') return 'archive-lore-jobs-tone-awaiting';
    if (ACTIVE_STATES.has(state)) return 'archive-lore-jobs-tone-running';
    return '';
}

function formatElapsed(job = {}) {
    const start = Number(job.startedAt || job.createdAt || 0);
    if (!start) return '';
    const end = TERMINAL_STATES.has(String(job.state || '')) ? Number(job.finishedAt || job.updatedAt || Date.now()) : Date.now();
    const seconds = Math.max(0, Math.round((end - start) / 1000));
    if (seconds < 60) return `${seconds}s`;
    return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function formatMessageRange(job = {}) {
    const rawStart = job.range?.sceneStart;
    const rawEnd = job.range?.sceneEnd;
    if (rawStart === null || rawStart === undefined || rawStart === ''
        || rawEnd === null || rawEnd === undefined || rawEnd === '') return '';
    const start = Number(rawStart);
    const end = Number(rawEnd);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start) return '';
    return tr(
        'ArchiveLore_Jobs_MessageRange',
        'Messages — Start: {{start}} · End: {{end}}',
        { start, end },
    );
}

export function getCurrentStoreRows() {
    const chatKey = getStmbChatKey();
    const store = jobStores.get(chatKey);
    if (!store) return [];
    return [
        ...getRunningJobs(store),
        ...store.queue,
        ...store.recentHistory,
    ].map(cloneJobForView);
}

function renderStmbJobsUi() {
    if (!jobsUiInitialized || !jobsRows || !jobsSummary || !topBarButton || !topBarBadge || !jobsActions) {
        return;
    }
    const rows = getCurrentStoreRows();
    const activeCount = rows.filter(row => ACTIVE_STATES.has(String(row.state))).length;
    const reviewCount = rows.filter(row => row.state === 'needs_review' || row.state === 'awaiting_approval').length;
    const failureCount = rows.filter(row => ['failed', 'blocked'].includes(String(row.state))).length;
    const totalBadge = activeCount + reviewCount + failureCount;
    const summary = activeCount > 0
        ? tr('ArchiveLore_Jobs_ActiveSummary', '{{count}} active job(s)', { count: activeCount })
        : reviewCount > 0
            ? tr('ArchiveLore_Jobs_ReviewSummary', '{{count}} need review', { count: reviewCount })
            : tr('ArchiveLore_Jobs_NoActive', 'No active jobs');

    jobsSummary.textContent = summary;
    topBarButton.title = summary;
    topBarButton.setAttribute('aria-label', `${tr('ArchiveLore_Jobs_Title', 'Memory Books Jobs')}. ${summary}`);
    topBarBadge.style.display = totalBadge > 0 ? 'inline-flex' : 'none';
    topBarBadge.textContent = totalBadge > 99 ? '99+' : String(totalBadge);
    topBarBadge.classList.toggle('archive-lore-jobs-badge-failed', activeCount === 0 && failureCount > 0);

    jobsActions.innerHTML = rows.some(row => TERMINAL_STATES.has(String(row.state)))
        ? `<button type="button" class="menu_button archive-lore-jobs-action-link" data-action="dismiss-terminal">${escapeHtml(tr('ArchiveLore_Jobs_DismissCompleted', 'Dismiss completed'))}</button>`
        : '';

    if (rows.length === 0) {
        jobsRows.innerHTML = `<div class="archive-lore-jobs-empty">${escapeHtml(tr('ArchiveLore_Jobs_Empty', 'No Memory Books jobs.'))}</div>`;
        return;
    }

    jobsRows.innerHTML = jobsViewSort.order(rows, {
        title: getJobLabel,
        status: getJobStateLabel,
    }).map(job => {
        const canReview = job.state === 'needs_review' || job.state === 'awaiting_approval';
        const canCancel = ACTIVE_STATES.has(String(job.state)) && job.state !== 'needs_review';
        const canRetry = ['failed', 'blocked', 'canceled'].includes(String(job.state));
        const attrs = canReview ? ` data-action="open-approval" data-job-id="${escapeHtml(job.id)}" tabindex="0"` : '';
        const action = canCancel
            ? `<button type="button" class="menu_button archive-lore-jobs-row-action" data-action="cancel-job" data-job-id="${escapeHtml(job.id)}">${escapeHtml(tr('ArchiveLore_Jobs_Cancel', 'Cancel'))}</button>`
            : canRetry
                ? String(job.type || '') === 'memory'
                    ? `<button type="button" class="menu_button archive-lore-jobs-row-action" data-action="retry-all" data-job-id="${escapeHtml(job.id)}">${escapeHtml(tr('ArchiveLore_Jobs_RetryAll', 'Retry All'))}</button>
                       <button type="button" class="menu_button archive-lore-jobs-row-action" data-action="retry-memory" data-job-id="${escapeHtml(job.id)}">${escapeHtml(tr('ArchiveLore_Jobs_RetryMemory', 'Retry Memory'))}</button>`
                    : `<button type="button" class="menu_button archive-lore-jobs-row-action" data-action="retry-job" data-job-id="${escapeHtml(job.id)}">${escapeHtml(tr('ArchiveLore_Jobs_Retry', 'Retry'))}</button>`
                : '';
        const messageRange = formatMessageRange(job);
        return `
            <div class="archive-lore-jobs-row ${getStateToneClass(job)}"${attrs}>
                <div class="archive-lore-jobs-row-main">
                    <div class="archive-lore-jobs-row-header">
                        <span class="archive-lore-jobs-row-icon"></span>
                        <strong>${escapeHtml(getJobLabel(job))}</strong>
                        <span class="archive-lore-jobs-row-status">${escapeHtml(getJobStateLabel(job))}</span>
                    </div>
                    ${job.detail ? `<div class="archive-lore-jobs-row-detail">${escapeHtml(job.detail)}</div>` : ''}
                    ${job.lorebookName ? `<div class="archive-lore-jobs-row-meta">${escapeHtml(tr('ArchiveLore_Jobs_Lorebook', 'Lorebook'))}: ${escapeHtml(job.lorebookName)}</div>` : ''}
                    ${messageRange ? `<div class="archive-lore-jobs-row-meta">${escapeHtml(messageRange)}</div>` : ''}
                    ${formatElapsed(job) ? `<div class="archive-lore-jobs-row-meta">${escapeHtml(formatElapsed(job))}</div>` : ''}
                    ${job.error?.message ? `<div class="archive-lore-jobs-row-error">${escapeHtml(job.error.message)}</div>` : ''}
                </div>
                ${action ? `<div class="archive-lore-jobs-row-actions">${action}</div>` : ''}
            </div>`;
    }).join('');
    protectJobsButtonLayout(jobsPanel);

    const currentStore = jobStores.get(getStmbChatKey());
    const reviewJob = getRunningJobs(currentStore).find(job => job.state === 'needs_review') || null;
    const approval = reviewJob ? pendingApprovals.get(reviewJob.id) : null;
    if (approval && isCurrentJobChat(reviewJob)) {
        setTimeout(() => {
            approval.openApproval().catch(error => console.warn(`${MODULE_NAME}: approval open failed`, error));
        }, 0);
    }
}

function toggleJobsPanel() {
    if (!jobsPanel || !topBarButton) return;
    const nextOpen = !jobsPanel.classList.contains('visible');
    if (!nextOpen) { jobsViewSort.reset(); updateJobsSortButtons(); }
    jobsPanel.classList.toggle('visible', nextOpen);
    topBarButton.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    renderStmbJobsUi();
}

function handleTopBarButtonKeydown(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    toggleJobsPanel();
}

function findMutableJob(jobId) {
    const id = String(jobId || '').trim();
    if (!id) return null;
    for (const [chatKey, store] of jobStores.entries()) {
        const running = getRunningJobs(store).find(job => job.id === id);
        if (running) return { chatKey, store, job: running };
        const queued = store.queue.find(job => job.id === id);
        if (queued) return { chatKey, store, job: queued };
        const recent = store.recentHistory.find(job => job.id === id);
        if (recent) return { chatKey, store, job: recent };
    }
    return null;
}

function handlePanelClick(event) {
    const target = event.target.closest?.('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    if (action === 'dismiss-terminal') {
        const store = jobStores.get(getStmbChatKey());
        if (store) {
            store.recentHistory = store.recentHistory.filter(job => !TERMINAL_STATES.has(String(job.state || '')));
            touchStore(store);
        }
        return;
    }
    const jobId = target.dataset.jobId || target.closest?.('[data-job-id]')?.dataset?.jobId;
    const record = findMutableJob(jobId);
    if (!record) return;
    if (action === 'cancel-job') {
        if (getRunningJobs(record.store).some(job => job.id === record.job.id)) {
            cancelActiveStmbJob(record.chatKey, record.job.id);
        } else {
            record.store.queue = record.store.queue.filter(job => job.id !== record.job.id);
            record.job.state = 'canceled';
            record.job.finishedAt = Date.now();
            record.store.recentHistory.unshift(record.job);
            touchStore(record.store);
            runNextJob(record.chatKey).catch(error => console.warn(`${MODULE_NAME}: queue runner failed`, error));
        }
        return;
    }
    if (action === 'retry-job' || action === 'retry-all' || action === 'retry-memory') {
        const retryPlan = action === 'retry-memory'
            ? buildMemoryOnlyRetryPlan(record.job)
            : buildJobRetryPlan(record.job, record.store.recentHistory);
        const consumedIds = new Set(retryPlan.consumedJobIds);
        record.store.recentHistory = record.store.recentHistory.filter(job => !consumedIds.has(job.id));
        enqueueStmbJob({
            ...retryPlan.retryInput,
            state: 'queued',
            detail: record.job.detail,
        });
        touchStore(record.store);
        return;
    }
    if (action === 'open-approval') {
        const approval = pendingApprovals.get(record.job.id);
        if (approval) {
            approval.openApproval({ force: true }).catch(error => console.warn(`${MODULE_NAME}: approval open failed`, error));
        }
    }
}

function handlePanelKeydown(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const row = event.target.closest?.('[data-action="open-approval"]');
    if (!row) return;
    event.preventDefault();
    row.click();
}

// Some themes enforce tiny button widths with high-specificity !important rules.
// Protect only the job drawer's text controls; preserve theme colors and fonts.
function protectJobsButtonLayout(root) {
    if (!root) return;
    const layout = {
        display: 'inline-flex', flex: '0 0 auto',
        width: 'max-content', 'min-width': 'max-content', 'max-width': 'none',
        height: 'auto', 'max-height': 'none',
        'writing-mode': 'horizontal-tb', 'white-space': 'nowrap',
        'word-break': 'keep-all', 'overflow-wrap': 'normal',
        'line-height': '1.4',
    };
    for (const button of root.querySelectorAll('.menu_button')) {
        for (const [property, value] of Object.entries(layout)) {
            button.style.setProperty(property, value, 'important');
        }
    }
}

function ensureJobsUiElements() {
    const topBar = document.getElementById(TOP_INFO_BAR_ID);
    if (!topBar) return false;

    let wrapper = document.getElementById(JOB_BUTTON_ROOT_ID);
    if (wrapper && wrapper.tagName !== 'I') {
        wrapper.remove();
        wrapper = null;
    }
    if (!wrapper) {
        wrapper = document.createElement('i');
        wrapper.id = JOB_BUTTON_ROOT_ID;
        wrapper.className = 'fa-fw fa-solid fa-book right_menu_button archive-lore-jobs-topbar';
        wrapper.title = tr('ArchiveLore_Jobs_NoActive', 'No active jobs');
        wrapper.tabIndex = 0;
        wrapper.setAttribute('role', 'button');
        wrapper.setAttribute('aria-expanded', 'false');
        wrapper.innerHTML = '<span id="archive-lore-jobs-topbar-badge" class="archive-lore-jobs-badge" style="display:none;"></span>';
    }
    placeJobsTopBarButton(topBar, wrapper);

    let drawer = document.getElementById(JOB_DRAWER_ID);
    if (!drawer) {
        drawer = document.createElement('div');
        drawer.id = JOB_DRAWER_ID;
        drawer.innerHTML = `
            <div class="archive-lore-jobs-panel-header">
                <div class="archive-lore-jobs-drawer-title"><strong>${escapeHtml(tr('ArchiveLore_Jobs_Title', 'Memory Books Jobs'))}</strong></div>
                <div id="archive-lore-jobs-summary" class="archive-lore-jobs-summary">${escapeHtml(tr('ArchiveLore_Jobs_NoActive', 'No active jobs'))}</div>
            </div>
            <div id="archive-lore-jobs-actions" class="archive-lore-jobs-actions"></div>
            <div id="archive-lore-jobs-rows" class="archive-lore-jobs-rows"></div>`;
        topBar.insertAdjacentElement('afterend', drawer);
    }

    topBarButton = wrapper;
    topBarBadge = wrapper.querySelector('#archive-lore-jobs-topbar-badge');
    jobsPanel = drawer;
    jobsSummary = drawer.querySelector('#archive-lore-jobs-summary');
    jobsRows = drawer.querySelector('#archive-lore-jobs-rows');
    if (!jobsRows.previousElementSibling?.classList.contains('archive-lore-sort-bar')) {
        const bar = document.createElement('div');
        bar.className = 'archive-lore-sort-bar';
        for (const field of ['title', 'status']) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'menu_button archive-lore-sort-button';
            button.dataset.sortField = field;
            button.addEventListener('click', () => { jobsViewSort.cycle(field); updateJobsSortButtons(); renderStmbJobsUi(); });
            bar.append(button);
        }
        jobsRows.before(bar);
    }
    updateJobsSortButtons();
    jobsActions = drawer.querySelector('#archive-lore-jobs-actions');
    protectJobsButtonLayout(drawer);
    return Boolean(topBarButton && topBarBadge && jobsPanel && jobsSummary && jobsRows && jobsActions);
}

export function initStmbJobsIfTopInfoBarEnabled() {
    if (jobsUiInitialized) {
        renderStmbJobsUi();
        return jobsEnabled;
    }
    if (!document.getElementById(TOP_INFO_BAR_ID)) {
        jobsEnabled = false;
        showMissingTopInfoBarNotice();
        return false;
    }
    if (!ensureJobsUiElements()) {
        jobsEnabled = false;
        return false;
    }
    if (!topBarButton.dataset.stmbJobsBound) {
        topBarButton.addEventListener('click', toggleJobsPanel);
        topBarButton.addEventListener('keydown', handleTopBarButtonKeydown);
        topBarButton.dataset.stmbJobsBound = '1';
    }
    if (!jobsPanel.dataset.stmbJobsBound) {
        jobsPanel.addEventListener('click', handlePanelClick);
        jobsPanel.addEventListener('keydown', handlePanelKeydown);
        jobsPanel.dataset.stmbJobsBound = '1';
    }
    eventSource.on(event_types.CHAT_CHANGED, renderStmbJobsUi);
    jobsRenderTimer = jobsRenderTimer || setInterval(renderStmbJobsUi, 1000);
    jobsUiInitialized = true;
    jobsEnabled = true;
    renderStmbJobsUi();
    return true;
}

export function areStmbJobsEnabled() {
    return jobsEnabled && Boolean(document.getElementById(TOP_INFO_BAR_ID));
}

export async function patchStmbMetadataForChatRef(chatRef, patcher) {
    if (!chatRef || typeof patcher !== 'function') throw new Error('Invalid STMB metadata patch request.');
    return withStmbWriteLane({ type: 'chat-metadata', chatKey: getStmbChatKey(chatRef) }, async () => {
        if (!isProgressChatLoaded(chatRef)) throw new Error('Chat must be loaded before updating metadata.');
        const context = getContext();
        const metadata = context.chatMetadata;
        const previous = metadata.ArchiveLore;
        const current = previous && typeof previous === 'object' ? { ...previous } : {};
        const patched = await patcher(current);
        if (!isProgressChatLoaded(chatRef) || getContext().chatMetadata !== metadata || metadata.ArchiveLore !== previous) {
            throw new Error('Chat metadata changed during the update.');
        }
        metadata.ArchiveLore = patched && typeof patched === 'object' ? patched : current;
        await getContext().saveMetadata();
        return metadata.ArchiveLore;
    });
}

export async function updateHighestMemoryProcessedForChatRef(chatRef, sceneEnd, options = {}) {
    const completedEnd = Number(sceneEnd);
    if (!Number.isInteger(completedEnd) || completedEnd < 0) return { status: 'conflict', reason: 'invalid' };
    return withStmbWriteLane({ type: 'chat-metadata', chatKey: getStmbChatKey(chatRef) },
        () => updateProgress(chatRef, completedEnd, options));
}

export async function loadLatestLorebookForJob(lorebookName) {
    const name = String(lorebookName || '').trim();
    if (!name) {
        throw new Error('Missing lorebook name.');
    }
    return await withStmbWriteLane({ type: 'lorebook', name }, async () => {
        const data = await loadWorldInfo(name);
        if (!data || typeof data !== 'object') {
            throw new Error(`Lorebook "${name}" could not be loaded.`);
        }
        return data;
    });
}
