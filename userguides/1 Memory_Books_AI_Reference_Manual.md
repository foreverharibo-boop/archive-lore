# Archive Lore 0.5.0 — Memory Books fork

## Side execution after interval removal

Side prompts support **지금 실행** (manual execution) and **기억 수집 후 함께 실행** (after a saved memory). The message-count interval checkbox, numeric input, badges, message-event dispatcher, idle retry, threshold evaluation and interval-only after-memory dispatch are removed. Neither incoming messages nor job-idle events initiate side AI requests. Manual catch-up chunk size remains a separate collection control.

Loading, saving and importing prompt configuration remove the retired interval trigger and legacy interval setting without altering authored instructions, response formats, remaining triggers or set references. Default identification happens before this cleanup so customized defaults remain preserved. Existing queued interval jobs are skipped, including interval-only rows carried by old after-memory batches; genuine after-memory and manual rows still run. Old lorebook entries and tracker checkpoint metadata remain readable for manual continuation and are not deleted.

Validation covers message/idle events, old configuration and imports, queued/retried jobs, mixed batches, manual execution and after-memory collection. The production new/edit dialogs are checked in Chromium at 320/390/1000 px to ensure interval controls are absent and the after-memory checkbox remains.

## Archive Lore side defaults (December 2026)

The native side manager now supplies three editable presets and an available default set: **취향·습관** (Preferences & Habits), **약속·계획·미해결 사항** (Promises, Plans & Open Issues), and **감정·관계 변화** (Feelings & Relationship Changes). Instructions and response-format guidance are authored in Korean; saved records are English plain text. Preferences separate durable habits from single actions; commitments track each issue once across proposal, progress and outcome; feelings distinguish current evidence from historical relationship changes. Default write mode is Continue, preserving supported prior facts and important history. No supported facts yields `Not established.`. Summary, consolidation and individual-compression prompts are unchanged by this update.

`lore-side-presets.js` owns these versioned defaults. The initial load migrates prompt configuration only. Exact SHA-256 signatures cover verified unchanged Memory Books defaults and Archive Lore's old six imported defaults, including known localized/output-adapted versions. Name alone is never a deletion criterion. Changes to prompt text, response format, name, routing, triggers or other authored fields are preserved; unknown signatures are retained. Explicit creations, edits, copies and imports carry user ownership. Enabled state and timestamps are operational fields; enabled state transfers to replacements. Existing lorebook entries, history and collected memories are never rewritten or deleted by this migration, and old side entries are not automatically merged into the new streams.

Old preferences map to Preferences & Habits; agreements/plans/plotpoints map to Promises, Plans & Open Issues; relationships/emotions/turning points/status map to Feelings & Relationship Changes. Unedited legacy cast/assess templates have no equivalent and are removed from sets. Existing set keys remain, preserving profile/chat selection. Equivalent replacement rows deduplicate; distinct custom labels or runtime values remain. Per-chat lorebook destinations are read through old-key aliases without changing chat metadata. Conflicting destinations stop execution until the user chooses a destination in the editor. New key collisions get a suffix and never overwrite user content.

The default set is offered without changing an existing selected set or enabling extra individual automatic runs. A persistent migration version prevents reloads from recreating intentionally deleted presets or sets. Only HTTP 404 initializes a new document; network, permission, JSON and schema failures leave the existing file unchanged. Concurrent initial loads share one migration/write, and failed writes may be retried safely. Host SHA-256 also supports HTTP/LAN installations without Web Crypto. Reload SillyTavern after updating the extension. This update does not call an AI provider or modify stored lorebooks during migration.

Validation: the unit suite covers recognized legacy snapshots, localized defaults, customized/imported ownership, collisions, deletion persistence, set mapping, read/write failures and destination conflicts. `tests/archive-lore-side-defaults.mjs` exercises the production manager, table and destination controls in Chromium at 320/390/1000 px using mock storage. Provider-generated content quality has not been evaluated with a paid AI call.

The active browser entry is `archive-lore-fork.js`. It loads the Memory Books-derived bundle (`index.build.js`) for manual collection, clips, side prompts, consolidation, compaction, regeneration, profiles, hiding and recovery. The Korean home has three tabs: 수집, 저장된 기억, 설정. Archive Lore is the only main screen. Lorebook auto-creation controls live under 설정 → 일반·고급 설정 → 로어북 생성 설정. Collection-profile import/export has been removed; deletion remains in the profile editor footer. Recovery buttons appear only while corresponding pending work exists. `archive-lore.js` is the search/embedding companion. Rebuild native changes with `npm install --ignore-scripts` and `npm run build:fork`.


## General settings cleanup

The main collection selector displays the saved profile name, including renamed built-in profiles. Progress and success notices are always enabled; completed collection uses one Archive completion receipt. Editor refresh is always enabled after saving (batch writes still refresh once and background jobs do not switch the active editor). The corresponding user switches are removed.

Floating selection clips, memory boundary widgets, automatic rollback after message deletion, pre-collection automatic unhide, legacy manual storage mode and narrator mode are removed. Message deletion only maintains selection indexes; it never rolls back saved lorebooks. Manual “직전 수집 되돌리기” still restores the latest collection and unhides its source range, including interrupted undo recovery. Explicit collection ranges may overlap existing memories without a separate opt-in. Hidden source messages must be unhidden explicitly with `/unhide X-Y` before recollection. Next collection still starts after the highest committed range. Message-level ▶/◀ range buttons and their setting, click handlers and DOM observer are removed. Old enabled preferences are discarded. Explicit range selection inside Archive Lore and `/scenememory` remain available. Keyword-option help follows the global detailed-help switch. Branch copying remains, labelled “브랜치 생성 시 로어북 복사”.

## Settings cleanup and immediate updates

로어북 연결·테마 saves each valid change immediately; there is no Apply button. Rapid edits are serialized; an incomplete fixed-book selection retains the prior valid route, and a rejected write restores the last saved controls. Busy jobs, missing books and chat changes still guard destination changes. Theme changes apply to open Archive surfaces. 검색·임베딩 설정 has no Memory Books launcher.

Automatic memory collection and automatic/manual collection reminders are removed, including the old standalone browser/server scheduling entry points. Old flags cannot reactivate them. Manual collection, explicit catch-up, hiding, manual sides and after-memory sides remain; message-interval side execution is also removed. Collection uses the selected/default profile without a profile-confirmation prompt; memory and consolidation previews remain optional and can still require review before saving. Notifications retain their Archive theme and the single completion receipt.

Summary and consolidation prompt managers start without shipped Memory Books presets. Exact SHA-256 fingerprints remove unchanged shipped text across locales and its English-output variants; edited/user-created prompts are retained. There is no built-in restoration. New/import/export actions use accessible icon buttons; the clone-a-built-in tip is gone. Missing prompts fail before an AI request and instruct the user to create/select a prompt. Network errors and invalid prompt documents never overwrite saved files; only a 404 initializes an empty catalog. Failed edits leave the cached prompt unchanged. Individual-compaction prompt text is unchanged.

## Simplified profile editor and solo-chat scope

The “AI에게 보여줄 자료” reference-context menu, editor, migration and generation append paths are removed. Collection-profile transfer UI and code are removed. Delete remains in the profile editor footer: cancellation retains unsaved inputs, successful deletion closes the editor, and the required built-in/last profile remains protected. Built-in collection profile names are editable and preserved through validation and reopening. The title-format explanatory line is removed.

The profile editor uses a saved SillyTavern AI connection selector with the same width as the profile name field. Legacy manual API/model/credential controls, the nested Summary Prompt Manager launcher, and Refresh Presets are removed. Existing connection credentials and request options survive a profile rename or other edit; new profiles use the current SillyTavern connection unless a saved connection is selected. The main prompt manager remains available.

Collection profile creation, edits, and deletion await the main view refresh. Summary and consolidation prompt saves publish `stmb-presets-updated` after updating the cache, including imports and programmatic changes. Open profile editors update their lists while retaining the selected prompt. Neither operation requires a page reload. Reload once after installing this code update.

Group-specific settings, participant selection settings, character-book binding UI, separate group prompt selectors/defaults, and group prompt catalog entries are removed. Archive Lore does not start group collection or side prompts; automatic triggers and restored/queued group jobs are skipped, and the group-speaker lorebook injection hook is removed. Existing lorebook records and compatibility metadata remain readable; this is not a data deletion or migration. Narrator mode and legacy manual-lorebook mode are removed, including cast management, per-character routing and event hooks. Existing records retain their compatibility metadata.

The Lorebook connection/theme dialog has no screen-layout selector, and the settings footer has no original Memory Books advanced drawer. The saved storage route is labelled “저장된 로어북 연결 사용”.

Validation: real Chromium at 320/390/1000 px checks editor geometry, live prompt creation, immediate profile list updates, and preservation of existing connection credentials using mocked host services. Unit tests cover group entry points, queued group jobs and solo-chat eligibility. No paid provider call is needed for these UI changes.


## Manual memory compression

The home actions are **여러 기억 압축** (combine selected entries) and **개별 기억 압축** (rewrite individual memories). The multi-entry popup is titled **여러 기억 압축하기** and selects the **압축할 로어북**. It offers the prompt (프롬프트), maximum entries per request, token budget per request, and maximum processing passes. It no longer offers a target-tier selector, built-in preset rebuild, or a minimum-source-count setting.

Manual compression accepts active, nonempty lorebook entries, including ordinary entries without Memory Books metadata and existing summaries of any tier. Selecting an entry deselects other selected entries whose recorded source ancestry overlaps; Select All prefers entries with wider recorded source coverage, without comparing tiers. Source links are retained. Manual compression does not calculate, assign, store, or promote a summary tier. Its output carries `stmbCompression: true`, source links and recovery receipts, but no `stmbSummaryTier`, `stmbSummary`, or tier `type`. Titles use only the descriptive title, with no automatic ARC/CHAPTER/etc. prefix or sequence. Identical titles create separate entries rather than overwriting existing sources. Existing saved entries are not bulk-renamed. Manual prompt placeholders describe Source Entry / Summary rather than claiming mixed input belongs to a single tier.

Manual processing ignores the automatic minimum threshold, including its low-count early-stop check. The configured pass limit, cancellation, and no-progress stop remain. Tier-readiness prompting has been removed: collection completion and compression completion no longer check tier counts, and the old automatic tier settings and minimum-count initialization are gone. Previously saved settings cannot reactivate that prompt. Queued jobs, preview retries, corrected JSON, recovery, and regeneration retain the tierless manual policy. Manual results do not enter tier eligibility. Old queued jobs use the tierless manual policy; an uncommitted legacy recovery intent is durably converted before writing, while already-saved legacy receipts remain readable without rewriting entries. Character-book copies without a matching canonical source are skipped rather than compressing unrelated entries.

Compression progress, success, cancellation, failure, queue, preview and recovery UI use Korean wording. Progress notices are cleared on every exit. External API error details and AI-generated/user-authored content remain verbatim. Individual compression uses **개별 기억 압축하기** and **로어북**. Compression popup actions keep horizontal labels and wrap as whole buttons on narrow screens, including nested prompt editors and result-copy buttons.

Individual compression forwards the selected collection profile's `archiveLoreConnectionProfileId` through the existing request wrapper, so that saved connection owns the model and credentials even when the active RP connection differs. Unbound profiles retain their existing request route. Empty responses never replace an entry; when the backend supplies an error message in a successful HTTP response, the compression error preserves that explanation. The prompt editor separates its save/reset/cancel row from the text area by 16px; the individual compression result uses the same gap above its copy-draft button. Prompt content and reset defaults are unchanged.

## Recall selection compatibility

Vertex AI (`vertexai`) skips the API selection schema from the first request in both browser and server/Relay execution. Inherited `json_schema`, `responseSchema` and `responseMimeType` constraints are cleared without modifying saved profiles. Diagnostics report `disabled-vertex`; there is no schema comparison retry on this route. Prompt instructions, source-ID/reference validation, the existing single correction for an invalid selection reply and the final injection token budget remain active. Google AI Studio (`makersuite`), DeepSeek and other sources retain their previous schema behavior.

For connections using structured output, AI recall selection constrains numeric priority to integers from 2 through 3 using `minimum`/`maximum`, avoiding numeric `enum` values rejected by Google's `response_schema`. This applies to browser and server recall, including Relay. Update the extension and reload; when using server recall, update the plugin checkout and restart SillyTavern as well. Existing memories and embeddings do not need rebuilding. Event/reference count limits and source validation remain unchanged.

Browser connection-profile requests explicitly clear Google's `responseSchema`/`responseMimeType` aliases when overriding `json_schema`, so an inherited native schema cannot take precedence. An explicitly absent schema is sent as `null`: SillyTavern removes `undefined` before merging presets, which otherwise allows a preset schema to return on a compatibility retry. Saved profiles and presets are not modified.

Selection detects explicit schema-support failures inside SillyTavern's wrapped `Error.cause` chain, including Google's `response_schema...enum[...] (TYPE_STRING)` request rejection. These trigger one request without structured-output constraints. For schema-bearing selection requests on Google AI Studio, the exact generic provider message `Request contains an invalid argument.` also triggers this single comparison request, without claiming the schema is the confirmed cause. It changes only the output constraint, preserving the model, prompt, evidence and token budget. The server adapter may expose HTTP 500 while retaining Google’s `{code:400,status:"INVALID_ARGUMENT"}` under `details.error`. Only this verified Google envelope is classified using the inner 400 for the comparison; the original error remains intact for diagnostics. Other HTTP 5xx failures, authentication/quota responses, cancellation and timeouts remain excluded. Compatibility is cached for the current route/session only after the unconstrained request succeeds; if it also fails, its error is returned, no compatibility state is saved and no additional retry occurs. Authentication, quota, transport, cancellation, unrelated malformed requests, non-Google generic errors and requests without a selection schema do not trigger this comparison. Diagnostics record comparison success or failure and disclose that generation-time count enforcement is unavailable in compatibility mode; existing prompt limits, returned reference counts, original source-ID validation and injection budgets still apply. The requested-schema diagnostic identifies the integer-bound priority format. Paid provider behavior and the installed user's runtime still require live verification.

The keyword-generation checkbox uses the same spacing as the surrounding general settings. Its wrapper adds no separate form-section margin; detailed help remains controlled by the global help switch.

## Explicit range recollection

Explicit collection ranges are allowed to overlap saved memories in the same or another chat. The retired overlap preference no longer blocks ordinary, queued or date-batch saves. Recollection creates new entries and does not replace earlier memories. Next-range collection still advances from the highest committed source message; manually recollecting an older range never moves that cursor backwards.

## Installation and feature groups

Update the Archive Lore extension and reload SillyTavern. Do not enable a separate original Memory Books installation alongside this fork: both use native `STMemoryBooks` settings, commands, events and UI identifiers. Disable that separate extension before enabling this one. Existing Memory Books books and settings remain native; standalone Archive Lore data needs the temporary importer below.

Open **magic wand → Archive Lore** or `/al`:

| Group | Features |
| --- | --- |
| 수집·자동화 | Collect selected scenes, explicit message ranges, catch-up, pending-work recovery |
| 기억 관리 | 여러 기억 압축 (selected entries), 개별 기억 압축 (individual compaction), saved records, native regeneration, recovery |
| 클립·사이드 기록 | Editable side prompts and sets; plain clips retain the original text-selection controls |
| 검색·주입 | Independent embedding credentials, dialogue/question/vector retrieval, diagnostics and preview |
| 프롬프트·고급 설정 | User-managed memory/consolidation prompts, general settings and profiles |

The native memory UI controls collection and side prompts. Search settings control only retrieval/embedding. The search activation checkbox does not disable native automatic collection; use native automatic settings for that. Selected connection profiles for collection/sides are editable in the native profile editor. Search has a separate profile. Original `/stmb-*` and `/scenememory` commands are retained. `/al-collect` uses native collection, `/al-collect 0-19` supplies an explicit range, and `/al-catchup 0-245 40` invokes native catch-up. `/al-embed` embeds missing/changed chunks; `/al-recall` runs retrieval preview; `/al-stop` cancels native in-flight tasks and search. Preview and diagnostic downloads are also available from the search-tools button.

After a selected book is saved/edited, optional automatic embedding waits for current work/generation to finish and indexes pending chunks. Existing matching cached vectors are reused. The server plugin remains optional and handles Archive Lore retrieval, selection and embedding. **Native Memory Books collection, side prompts and maintenance run in the browser in this version; closing the browser is not supported for those jobs.** Do not assume old standalone server collection controls apply to the new native actions.

## Collection order and keyword suppression

Use the existing collection profile's **Order → Manual → 100** to collect memories with insertion order `100`. Automatic and reverse ordering remain available. The redundant Archive Lore-wide order-100 toggle has been removed; old `archiveLoreCollectionOrder100` settings are ignored. Existing entries and saved profiles are not rewritten.

Archive Lore → **일반·고급 설정** retains the opt-in **수집 시 키워드 생성 안 함** (`archiveLoreCollectionNoKeywords`, default off). Collection requests instruct the model to return `keywords: []`. Structured-output schemas also constrain the keyword array to be empty. Generated keywords are discarded from previews/results and the final saved entry, including providers that ignore the instruction or use plain-text fallback.

Keyword suppression applies to ordinary, automatic, range/catch-up and date-grouped collection, including group copies and repaired collection saves. It does not change insertion order, bulk-edit existing entries, change saved profiles, or change side-prompt/clip/consolidation settings. Turning it off restores normal keyword generation for future collections. It is active only in the Archive Lore extension, including its original-layout view; the original Memory Books extension ignores this extra setting. Keyword-free entries have no native keyword triggers; Archive Lore AI retrieval can still select their content.

## Optional Relay background replies and concurrent selection

The browser extension remains usable without either server plugin. `serverEnabled` and the new `relayEnabled` both default to false. Existing Relay users need no Archive Lore installation: Relay invokes a preparer only when a final reply explicitly includes that provider's ticket. This is optional installation, not a restriction that prevents other users from installing their own server plugin.

For a private server setup, update Archive Lore in both its browser and `plugins/archive-lore-server` checkouts (server 0.3.16), and update both Silly Relay checkouts (server 1.0.9). Restart the server and reload the browser. Enable Relay connection retention, Archive Lore **서버에서 실행**, then **릴레이로 답변까지 서버에서 이어가기**. Use **동시에 검토할 AI 묶음 (1~2)** = **2** for two selection requests at once. Its default remains 1 for existing API concurrency limits; either setting works without a server plugin. This preserves candidate text, batch boundaries, validation, priorities and final budget ordering. It does not merge all memories into a larger AI prompt, reduce the number of requests, or guarantee half the total latency. Logs distinguish summed request time from elapsed selection time and identify each batch.

Background handoff supports 1:1 Chat Completion normal replies, regeneration and new swipes with native keyword activation either enabled or disabled. Unsupported generation modes retain the original awaited retrieval path. Update both the browser extension and Archive Lore server plugin, then restart SillyTavern and reload the browser: older server copies reject keyword-enabled tickets. After the server accepts the final prompt, it performs recall and then submits the RP request without a browser callback. Presets, core memory, message order and generation parameters are preserved. The server process must remain alive; leaving before acceptance or stopping Termux itself is not covered.

With **기존 키워드 발동도 허용** enabled, SillyTavern assembles keyword-triggered lore in the browser before handoff, using its existing matching, placement and world-info budget rules. Relay preserves those messages and the server fills only the reserved recall/guidance slots. AI-selected IDs are not known during that native scan, so a keyword-triggered memory may also appear in AI recall; unlike foreground recall, deferred recall cannot suppress native entries based on the later AI selection. It preserves both sources rather than guessing which text to delete. The Archive Lore injection limit covers recalled memory and guidance, not additional native lore; the final whole-prompt reservation check remains enforced. Source availability, excluded books, core handling, stop behavior and settings-change checks remain unchanged. No new embedding or memory collection is needed.

Before acceptance, the browser saves/snapshots the chat, resolves profiles, and reserves the configured injection budget in the normal prompt assembly. This may reduce the amount of older chat included near the context limit. The server replaces both reserved slots and verifies the completed prompt does not exceed the reservation using ST's tokenizer. Missing/truncated/duplicated slots, changed chat/books, cancellation or a missing optional plugin stop the request; incomplete prompts are never sent as a fallback. ST's own tokenizers may internally estimate unsupported models; this does not replace provider context limits.

Tickets are account-bound, expire after two minutes before use, and retain selected text in bounded temporary RAM for up to one hour after use for explicit review descendants. The browser binds the ticket with a priority `CHAT_COMPLETION_SETTINGS_READY` listener before reviewers such as ttotto clone or augment the outgoing messages. Native message identity, current chat/settings and unique slot checks remain enforced; later reviewer rules remain in the outgoing payload. Existing review recovery stores the actual prepared prompt, so revisions reuse the same selected memory without another recall. Server restart discards Relay's temporary reply/ticket state. Existing native Memory Books collection, side prompts, browser reviewers (including ttotto/100LOG), and chat persistence still require the browser; the new feature covers recall through raw RP response, not every extension's background execution. Relay's existing return/reload recovery handles the response.

`tests/archive-lore-relay-browser.mjs` uses a real Chromium browser plus both actual server implementations and closes the browser during selection. It verifies that selection and RP complete once while closed and that a reopened browser receives the response, with presets/core/user input preserved. It enables keyword activation and supplies a native keyword-lore message by default; `ARCHIVE_LORE_KEYWORDS=0` also checks the disabled case. AI, tokenizer, native keyword matching and ST host APIs are fixtures, not paid-model or Samsung/Termux validation. Run with a sibling `Silly-Relay` checkout or `RELAY_SOURCE`, plus the existing Playwright environment variables.

## Side Prompt controls and split collection

The manager keeps prompts in creation order: toggling power or editing a prompt does not move it. Power is the sole enable control and also gates manual/set runs. The ▶ **지금 실행** action runs that row without another input dialog: it reads dialogue after the prompt's last processed message, capped at the most recent 200 messages, plus its existing side record. Without a side checkpoint it falls back to the memory collection checkpoint. No new dialogue means no older dialogue is reread. Slash commands remain available; the per-template manual permission checkbox is removed.

Ordinary sides no longer fetch previous memory summaries or Additional Context, and ignore saved per-side AI profile overrides. They use the normal memory/default connection. Concurrency is fixed at six in direct after-memory runs and the job queue. The manager's search, compaction shortcut, built-in recreation shortcut and concurrency input are removed; new/export/import are icon buttons. Set creation uses the plus beside its heading. Memory Assistance has been removed.

**기록 정리 방식** selects **과거 이력도 남기기** (retain past information while updating) or **현재 상태만 남기기** (prune resolved or obsolete information). In message-count catch-up collection, the former runs after each saved chunk. The latter waits until the final chunk is successfully saved and reads only that final chunk's original dialogue plus its existing side record, not all earlier chunks or their summaries. It can therefore miss changes found only in earlier chunks. Failures or cancellation stop the batch before a final refresh. There are no independent message-interval callbacks.

The global **새 항목 생성 및 이전 항목 끄기** switch alone controls ordinary side version history. The per-template version, enable, previous-memory, additional-context, profile-override and title-override editor fields are removed. Existing title overrides remain internally preserved for stable history lookup, while new templates use their display name. Save-location selection and keyword/injection settings remain available.

## Embedding counts

Opening search tools uses a dedicated, read-only count path instead of the full dashboard. It reads current book entries and checks vector keys; it does not restore jobs, synchronize completed jobs, read collection receipts, copy vectors or call an AI API. The last count for the current chat, selected books and embedding settings appears immediately with a “최근 확인” label while a fresh count runs. The first opening still needs a book/presence lookup. Entry edits, chat edits, settings changes and embedding work invalidate the cached count.

Server counts reflect vectors already present on the server. Browser-only vectors therefore remain pending until indexing is executed; server indexing copies compatible browser vectors before submitting the job so they need not be generated again. Server 0.3.7 checks presence from filenames without loading vector payloads or persisted job history. Update both copies and restart SillyTavern for that optimization. Older plugins without the presence endpoint show an update error instead of silently doing hundreds of vector downloads.

## RP stop behavior

The RP stop button cancels Archive Lore retrieval (question generation, embeddings and AI selection), native in-flight tasks, and queued automatic embedding. A following generation-ended event does not restart the canceled automatic work. Late recall results cannot install prompts after stopping. Server cancellation also uses the client request ID when submission has not yet returned a job ID; update both extension and server plugin and restart SillyTavern to enable this path (server 0.3.6). Chat switching still detaches persistent server jobs rather than canceling them. Completed saved memories are retained. Cancellation aborts outgoing requests; an external provider may already have processed or billed work before receiving the disconnect.


## Retired standalone-data importer

The temporary standalone-data importer has been removed from the home, extension drawer, original-layout tools, and slash commands. Updating does not delete or rewrite existing memories, side templates, profiles, embeddings, collection checkpoints, or chat book bindings. Compatibility for already converted data and retained source-book exclusions remains active.

## Validation limits

Automated tests cover native units, retrieval/server behavior, saved-data compatibility and retry handling. Browser fixtures exercise the real native template, grouped controls, refresh, keyboard and mobile/desktop layout. These are mocked host tests, not an end-to-end installed SillyTavern session or paid RP/API validation.

The following 0.4.x section is retained only to describe old data and server internals. Its standalone collection/dashboard instructions are not the active 0.5.0 UI. The original Memory Books reference below it describes the active native workflows.

---

Fork UI descriptions use polite Korean. Buttons in native fork popups, search tools, and the extension drawer retain horizontal labels; action rows wrap whole buttons on narrow screens. The native popup marker scopes these rules to Archive Lore.

Transport errors distinguish timeout from network failure and show the plugin route. Prompt/token-count dry runs do not set the fork's generation-busy flags. These messages improve diagnosis; they do not guarantee server availability or repair unrelated chat integrity metadata.

### Server 0.3.5: automatic indexing and polling

Update both repository checkouts (extension and `plugins/archive-lore-server`) and restart the ST server, then reload the browser. Automatic indexing ignores server-result refresh notifications. An index job does not rewrite a lorebook, so completing one no longer emits book update events that schedule another index. Real native/editor saves still trigger automatic indexing.

Concurrent restores share one request sequence and completed results synchronize once. The active run's polling loop does not also start the background restore timer. `/jobs/get` no longer reads/hashes the whole chat for running jobs or recall results. Completed collect/index results still refresh actual hide flags. Indexing uses a cheap chat-key check per chunk and yields to the server event loop every sixteen chunks; source-content checks before writes remain intact.

The 30-second timeout applies to each ordinary HTTP request, not the total AI job.

# Legacy standalone runtime (0.4.x; historical reference only)

This repository is an AGPL-3.0-only fork of Aiko Hanasaki's Memory Books. The manifest now loads `archive-lore.js` and `lore-style.css` directly. The upstream `index.js`, bundles, and other features remain as historical fork source; they are not loaded by this runtime. Upstream connection-profile routing, chat message fingerprints, lorebook naming, and the default compaction prompt are reused. Settings, IndexedDB storage, chat metadata, prompt slots, menu IDs, and slash commands use independent Archive Lore namespaces.

## Setup and operation

Install `https://github.com/foreverharibo-boop/archive-lore` as a SillyTavern extension. Requires the host APIs `ConnectionManagerRequestService`, `WORLDINFO_ENTRIES_LOADED`, generation interceptors, and asynchronous token counting (tested against the current release source interfaces). Configure the collection connection profile and a separate embedding key/model in Extensions → Archive Lore. Collection/search profiles must use Chat Completion. Embedding settings are separated from memory-writing/search profiles and their profile-refresh button; no collection profile is used for embedding-only work. Google AI Studio accepts a direct API key and uses `embedContent`. Vertex accepts a separate API key, Google Cloud project ID, and location (default `global`), using `/v1/projects/{project}/locations/{location}/publishers/google/models/gemini-embedding-001:predict`. Global and regional API hosts are selected from the location. Both routes send `x-goog-api-key` without adding the credential to the URL. The model is automatic; existing OpenAI-compatible configurations retain their model/endpoint. Version 0.3.0 incorrectly blocked Vertex wholesale after checking an Express model list. Version 0.3.1 removes that block and independently implements the project-scoped Vertex embedding request contract in Archive Lore. Vertex uses 768 output dimensions and rejects oversized input rather than silently truncating; AI Studio retains its prior dimension behavior to preserve existing vectors. Vertex cache keys include project, location and dimensions. OAuth/service-account authentication is not implemented. Actual key/project/model entitlement requires a live connection test; mocked tests verify request routing and response handling, not paid account support. `임베딩 연결 확인` makes a small real embedding request and displays dimensions on success or provider status/message on failure; credentials are redacted. Browser mode can still encounter CORS. Server mode performs external embedding calls from Node and does not depend on browser CORS. Account entitlement, API restrictions and quota still apply.

Open the magic wand → 아카이브 로어, or use `/al`. The dashboard shows collected message-number ranges, the next range, core/memory/side records, and entry-level embedding completion. Message numbers are zero-based. `기억 수집` resumes at the next contiguous saved range. Choose a custom starting position or explicit range in the collapsed range controls. The default batch contains at most 20 messages and is reduced for long content; no collection source is silently truncated. Oversized single-message/record inputs stop with an error.

If no book is connected, collection creates one and links it to the current character's primary World Info; group chats bind the created book to chat World Info instead. Existing connected books are used without replacement. A different target and the books searched can be selected explicitly. Selecting a storage target also adds it to this chat's search selection; manually choosing an existing target does not replace an existing character primary link.

- `/al-collect`: collect the next range, or `/al-collect 0-19` for an explicit range.
- `/al-catchup 0-245 40`: collect the specified inclusive range sequentially in batches of at most 40 messages.
- `/al-embed`: embed pending or changed content and finish hiding previously committed ranges.
- `/al-recall`: run retrieval preview (does not itself install a prompt).
- `/al-stop`: stop the current operation.

Quick Replies can call these commands. Memory entries and range receipts are saved atomically in the same World Info write before automatic embedding starts. An embedding failure leaves saved memories intact. Repeating collection after such a failure retries pending embedding without recollecting committed ranges. After collection and embedding succeed, committed compatible ranges are automatically hidden through SillyTavern `/hide`. Messages are never deleted.

## Server plugin installation and lifecycle

The browser extension and server plugin share this repository and version but are installed in **two directories**. The server loader reads the root package `main` (`server/index.js`); the browser still reads `manifest.json`. No other extension's server code is imported. Node 20+ and a current SillyTavern Chat Completion backend are required. No extra `npm install` is needed; the plugin uses Node built-ins and SillyTavern's existing sanitize/provider modules.

From the SillyTavern server directory (the usual Termux path is `~/SillyTavern`):

```bash
cd ~/SillyTavern
if [ -d plugins/archive-lore-server/.git ]; then
  git -C plugins/archive-lore-server pull --ff-only
else
  git clone https://github.com/foreverharibo-boop/archive-lore.git plugins/archive-lore-server
fi
node plugins/archive-lore-server/server/enable.mjs
```

The helper backs up `config.yaml` before setting `enableServerPlugins: true`. If using a custom config path, set that option in the actual config instead. Restart the SillyTavern server, update/reload the Archive Lore browser extension, then enable **Extensions → Archive Lore → 서버 → 서버 실행 → 서버에서 실행**. Use **서버 연결 확인**, then **임베딩 연결 확인**. Merely updating the browser extension cannot install a server plugin on the host. Keep both Git checkouts updated together. Existing `enableServerPluginsAutoUpdate` may update the plugin at server startup.

The plugin mounts authenticated, CSRF-protected-by-host POST routes at `/api/plugins/archive-lore-server`. It requires the trusted `request.user` assigned by SillyTavern, and never uses client-supplied user directories. Profile credentials remain in ST's secret store. Before submission the browser resolves the chosen Chat Completion profile, preset, provider and secret ID; the worker invokes ST's own backend through an independent request/socket adapter. The browser does not expose stored provider secrets. Jobs record their inputs without embedding API keys or proxy passwords on disk; in-flight credentials exist in memory. Unsupported Text Completion profiles fail explicitly.

Collection, indexing, both recall modes, maintenance preview and approved maintenance application are persistent server jobs. A durable job ID is returned before processing; closing the browser or changing chats does **not** cancel accepted work. Explicit Stop does cancel it. Only one job per authenticated user runs at a time, protecting shared books. A new job cannot silently overlap another window's job. The chat's **서버 작업 내역** shows completed/failed/interrupted work, and **초안 열기** reopens completed maintenance previews after reconnect. Applying a persisted draft still rechecks original sources, the book snapshot, chat and token. Consumed drafts cannot be applied twice.

The worker reads the current saved chat file and revalidates source fingerprints, writes World Info with a final synchronous compare check, preserves backups before changes, and updates only the appropriate chat's hidden flags. Paths are confined to the authenticated user's directories, including symlink checks. Concurrent external-process writes remain a host filesystem limitation; changed source/book data observed before commit stops the job. Before submission the browser saves the chat; unsaved/mismatching snapshots are rejected. On reconnect it refreshes World Info caches and reconciles saved hidden flags against matching message fingerprints.

Job data is stored under the authenticated user's `archive-lore-server/`: `jobs/`, `diagnostics/`, and `backups/`. Shared embeddings are stored in the authenticated user's `user/files/Archive-Lore-Embeddings-*.json` files (see below), independently of the server-execution toggle. The former `archive-lore-embeddings/` folder is retained as a migration source. These files persist across browser closure and browser storage deletion. Existing vectors are copied without another provider call. New embedding cache keys are deterministic across HTTPS, LAN HTTP and Node; old local keys remain readable. Job files and backups use restricted permissions. Diagnostic TXT includes both browser injection records and full redacted server work records. It still contains private RP text, not hidden model reasoning.

**Lifecycle limits:** the ST/Termux server must remain running. On server restart, in-flight jobs become **interrupted**, not silently replayed paid API calls; collection/indexing can be restarted using existing receipts/vectors. Automatic collection triggers originate from the browser's completed-RP events; this plugin is not an unattended chat-file watcher. It continues already submitted Archive Lore tasks. It does **not** keep the main RP answer generation or other extensions alive, and does not automatically install a completed old recall result into a new turn. The server initially budgets retrieval by estimated tokens; the browser re-fits selected original units with ST's real tokenizer before prompt installation and rejects results after a chat/source change.

Server runtime interfaces were checked against the official [ST plugin loader](https://github.com/SillyTavern/SillyTavern/blob/release/src/plugin-loader.js), [provider backend](https://github.com/SillyTavern/SillyTavern/blob/release/src/endpoints/backends/chat-completions.js), [World Info endpoints](https://github.com/SillyTavern/SillyTavern/blob/release/src/endpoints/worldinfo.js), and [connection profile service](https://github.com/SillyTavern/SillyTavern/blob/release/public/scripts/extensions/shared.js). Live provider credentials and the user's specific installed ST version still need live verification.

## Large-book dashboard refresh (0.3.2)

Dashboard reads no longer trigger their own refresh notification through server-job restoration. Repeated UI refreshes share one active render and at most one pending refresh; completed views are not invalidated merely because another refresh was requested. The character name and loading status appear before embedding lookups complete; failures are visible in the status field. Chat changes and closed/reopened dialogs reject stale views.

The server vector adapter checks presence via authenticated `/vectors/has`, in batches of at most 64 keys, returning booleans rather than complete vectors. Missing local vectors are checked with at most eight concurrent reads; existing local vectors still migrate without embedding API calls. Older plugins lacking the route fall back to at most eight concurrent single-key requests. Missing vectors are not negatively cached, so newly completed server embeddings become visible. Update both extension and plugin for the batch optimization. This does not rewrite lorebook content or trigger recollection. A zero-target index reports that core/disabled entries are excluded instead of claiming a successful zero-item embedding.

Regression tests include 105 imported entries changed from constant to searchable, a delayed server response longer than the restore refresh interval, 105 overlapping refresh requests, correct pending counts and pagination, no content changes, and provider-free vector status checks.

## Automatic collection, catch-up and hiding

Extensions → Archive Lore → 수집·검색 → 자동 수집·숨기기 offers automatic collection (off initially), trigger type, threshold, and retained-message count. Message mode defaults to 20 (1–1,000); token mode defaults to 6,000 (100–100,000), using the same local character-weighted estimate as collection budgeting. Count both user and character messages; ignore hidden/empty messages when deciding whether to trigger. A completed RP generation schedules collection if the threshold is met. Collection waits until RP generation and other Archive Lore work finish. There is no buffer: the most recent message is eligible. One trigger processes the full snapshot backlog in sequential batches; enabled side categories run in each batch's same AI request.

The chat dashboard's 지난 대화 한꺼번에 수집·로어북 panel accepts start, end and batch size (1–100). `/al-catchup 0-245 40` is the equivalent Quick Reply/chat command. Smaller batches can be used automatically for the existing review budget. Committed exact batches are skipped on retry; contiguous receipts determine the next default collection position. Existing hidden messages are not sent for ordinary collection; regeneration can read hidden original source messages without unhiding them.

Automatic hiding has no separate off switch. `수집 후 남길 메시지` defaults to 10 (0–1,000). Among all successfully collected ranges that still match this chat, keep the newest N covered messages; hide earlier covered messages. Uncollected gaps and newer uncollected dialogue are never hidden. The original text remains in chat storage. Increasing N does not unhide old messages retroactively. Failed saves never advance receipts; failed embeddings do not hide anything in that attempt. Press 기억 수집 or 남은 임베딩 to finish indexing and hiding committed ranges. The extension does not integrate with Chat Top Bar.

## Memory maintenance

Open a stored ordinary memory or arc to use `짧게 다듬기` (compaction) or `다시 만들기` (regeneration). Core and structured side records use their dedicated editors rather than these narrative maintenance operations. Compaction reuses Memory Books' default fidelity-preserving compaction instructions. It may produce a longer draft; estimated before/after token counts are shown, so no guaranteed compression ratio is claimed. Regeneration reads the original chat range, including hidden messages; entries lacking a valid original range cannot be regenerated. Arc regeneration reads its preserved original member records. Inputs beyond the 24,000 estimated-token review limit stop visibly rather than being silently cut.

Select at least two ordinary memories from the same book and press `선택 기억 묶기 · 아크`. Memories become an arc, and arcs become a combined arc. Mixed-tier selection and any further tier above combined arc are rejected. There is no automatic consolidation or tier advancement. Every maintenance operation first produces a read-only editable draft. Applying rechecks the chat, source fingerprints and full book snapshot, writes the accepted draft, then embeds changed content. A changed original/book requires a new draft. If embedding fails after a successful save, the saved record remains and pending embedding can be retried without applying the same draft twice.

Original member entries are retained in the lorebook, with read-only original text visible below the arc. For the compatible branch, retrieval and native World Info scan copies exclude original members while their valid arc is active; stored enable flags are not rewritten. If a parent is disabled/deleted, sources are edited, or its source no longer matches the branch, the invalid parent is excluded and valid originals become eligible again. This propagates through both arc levels. Compaction/regeneration retain the previous narrative text in history. Settings and diagnostics remain independent of the Archive extension.

## English compact memories and relationship dates

The collection and side defaults are English and require saved titles, keywords, metadata and prose in English. Evidence quotes stay in the original dialogue language. New event content is assembled as `[Title]`, one known date/time/location line, then concise narrative paragraphs. Unknown metadata is omitted; fictional dates are not inferred from the real clock. Imported/existing records are not translated retroactively. Custom prompts are preserved; only exact untouched v0.1.0 defaults are migrated to revision 2.

Side categories occupy separate stable lorebook entries, created when supported information first appears. Relationship facts use a short English label such as `Lovers` or `Ex-partners`. Phase (`start`, `breakup`, `reunion`, `other`) and ISO start date are stored separately. Code computes D+ inclusively from the current fictional story date: start day is D+1. Breakup and reunion begin a new phase; previous phases/dates remain in side history. Unknown dates produce an unknown-date marker, never an invented count. Counters refresh on collection or manual date correction, not in the background on every uncollected reply. Date-only progression updates the relationship entry without rewriting other categories. The dashboard's relationship editor can correct the label, phase, start date and current RP date. Date evidence must be an exact quote in the collected range; this checks provenance, not semantic truth.

## Change-based side records

Extensions → Archive Lore → 프롬프트 → 사이드 항목 편집 exposes six editable defaults: relationship definition; promises/agreements/refusals; preferences/habits; confirmed emotions and reasons; relationship changes/turning points; unresolved issues/future plans. Each item has an editable name/prompt, independent enable switch and full-screen editor. Add custom categories up to 24 total; custom settings can be removed without deleting existing records. The shared side instructions remain separately editable. Only enabled categories are supplied and accepted for updates, and they run in the same memory collection request, not separate AI calls. Disabling a category stops collection updates; it does not delete or suppress its already saved records during retrieval. The output is a list of `add`/`update` operations, not a replacement summary. Stable fact IDs constrain updates to existing items in the correct category. Each operation must cite an exact quote and message number from the current collection range. Format and quote validation do not prove semantic accuracy; users can review and edit records.

No-change output leaves side records unchanged, except a newly established story date can advance the relationship counter. Unmentioned facts stay intact. Completion, withdrawal, resolution, cancellation, and changed conditions are recorded rather than silently deleting historical facts. Each changed category retains previous content/facts/source evidence in its `archiveLore.history`. The dashboard exposes that history. Source fingerprints scope newly collected records to compatible chat/branch content; a branch can see the most recent compatible side version. Hidden-message flag changes alone do not invalidate previously collected evidence. Imported ordinary entries with no Archive Lore source metadata remain available to the explicitly selected books.

Collection, side-update, question-generation and selection prompts are editable. Custom prompts survive initialization/update. Import/export files contain prompts and side category templates only, never API keys. Legacy prompt files without sideTemplates preserve the current category configuration. `prompts/archive-lore-defaults.json` is the importable default preset. Response-format requirements are appended by code and are not editable.

## Retrieval and injection

Both modes use the configured independent embedding service and indexed content:

1. **대화로 검색**: code formats recent dialogue → embeds its chunks → vector search → AI selects original text unit IDs.
2. **질문으로 검색**: AI produces one to six questions from recent dialogue → embeds those questions → vector search → AI selects original text unit IDs.

The default selector treats past/present comparisons, including casual questions about going alone versus together, as recollection requests. The referenced historical event, its recorded feelings/reasons and essential outcome can be direct evidence alongside present plans. Relevant retrieval questions serve as a coverage checklist; supported partial answers remain useful even when another part is unknown. Each batch assesses its own evidence without assuming another batch will supply it. Revision 5 migrates only the exact previous default selector; custom prompts, personal summary prompts, embeddings, retrieval limits and request counts are unchanged. This is model guidance, not a guarantee that every relevant memory will be selected.

Revision 6 broadens the default question planner and selector to include recorded emotional background, reasons and closely related shared experiences with a concrete connection to the current request, even without an explicit recollection request. Direct answers and continuity constraints retain precedence; mere shared mood, duplicate examples and invented connections remain excluded. Questions range from zero to six (never a quota); validation retries malformed or over-limit responses once. The existing planner call and selector batching are reused; more query embeddings or review batches can still increase latency. Injection limits, review-batch size, concurrency and model-output caps are unchanged.

Exact revision-5 question/selector defaults migrate automatically; customized prompts remain unchanged. A saved candidate count of 16 migrates once to 24, including manually saved 16 because it cannot be distinguished from the old default. Other saved counts are preserved, and choosing 16 again after the migration is respected. Source records and cached document embeddings are untouched. The importable default prompt preset matches the new defaults. Server execution uses the same shared modules and requires updating the server plugin and restarting the server to run the new validation.

Default recent-message count is 10 (1–200); default final retrieved-memory injection cap is 3,000 tokens (256–32,000). The recent-dialogue review context is limited to roughly 9,000 estimated tokens and each message to 3,000; clipping retains head/tail with an omission marker. These are internal review limits, separate from final injection. The preview notes when dialogue is shortened. Embedding/retrieval chunks are around 1,000 estimated tokens. The default search returns 24 candidate chunks (configurable 1–40). Long candidate sets are reviewed in multiple requests, each with roughly 10,000 tokens of numbered memory units plus the recent dialogue. There is no promise of exactly one selector call for every large candidate set.

Only offered original units can be selected; unknown IDs and AI rewrites cannot become injected memory. Final recalled text, titles and wrappers are counted with the host tokenizer and kept within the configured cap. Disabled entries are excluded. Existing custom character-filter/trigger rules are not independently reproduced for explicit Archive Lore book searches; select only books intended for the current chat.

Ordinary browser and server recalls now use native World Info placement instead of the former fixed depth-1 extension prompts. Each selected source keeps its real book/UID, position, order, depth, role and outlet setting, but its **temporary request copy** contains only the selected original excerpts. Core/constant records retain their complete content and remain outside the retrieved-memory cap. The stored book, keywords, enabled state and embeddings are never rewritten. The recall fitter reserves independent context wrappers and response guidance within the existing cap, so unrelated native entries can safely split the output. At native activation, consecutive Archive sections of the same kind share one tag pair in ST render order. Ordinary lore, core records, guidance and different section kinds interrupt a run; position, depth, role and outlet boundaries remain separate. Individually parsed example entries and depth entries without an explicit depth keep standalone wrappers. Every selected entry keeps its own book/UID, title and selected text for WorldInfoInfo. Only generated wrapper edges are removed, never text inside a saved memory. The saved space reduces the final prompt, without expanding the selection or adding model calls. If needed, already selected facts are repacked as whole dependency groups, without another model call. Recent hidden events retain their own labelled section and stay within the configured reservation. Generated wrappers use paired `<ARCHIVE_LORE>`, `<ARCHIVE_LORE_RECENT_EVENTS>` and `<ARCHIVE_LORE_RESPONSE_GUIDANCE>` tags; saved memory text is unchanged. Native response guidance is prepended once to the first recalled entry in the first selected placement group, accounting for ST insertion-order sorting and reversed ties (outlets retain forward order). When all recalled entries use After, guidance precedes the recalled memories in that slot. Entries in different positions/depths/roles/outlets retain those settings; the preset still determines the order between slots. The private Relay slot placement is unchanged.

New memory profiles and default memory-entry creation use **↓Char / World Info (after)** (`position: 1`). Native recall also uses After when a source entry has no position. Saved profiles and entries with an explicit position, including Before (`0`), retain that choice; changing the default does not bulk-move existing records. A saved profile's position continues to determine newly collected memories from that profile.

The `WORLDINFO_ENTRIES_LOADED` hook supplies transient scan entries; `WORLDINFO_SCAN_DONE` places the already-budgeted recall into ST's actual activation map. ST assembles the configured WI positions and emits its normal `WORLD_INFO_ACTIVATED` event, so WorldInfoInfo receives real source identities and the selected content. Modern native activation preserves the source constant/vectorized flags: ordinary records remain green, true constant/core records blue and vectorized records linked. These icons describe the original entry strategy, not the Archive selection algorithm; selected entries still activate explicitly without requiring a keyword match. This does not consume the separate ordinary-WI keyword budget or use recalled text to trigger recursive keyword lore. The optional keyword setting still permits other native matches, and selected entries are never inserted a second time. Older hosts without `WORLDINFO_SCAN_DONE` use temporary constant/ignore-budget entries during the normal scan; on those hosts, wrappers remain independent, the temporary entries display as constant, and ST's own scan accounting can also affect other WI entries. Turn, chat, stop, edit and settings resets clear the temporary plan; generation markers prevent an old scan from activating a newer plan.

The optional private **server reply/Relay integration** retains its existing reserved-slot protocol and depth-1 placement. Its selected IDs become known only after the browser's WI scan; this change neither moves that path into WI nor claims that WorldInfoInfo displays its deferred recall. Normal server recall without Relay uses the native path above. The last-injection viewer retains the independently wrapped source view and source token counts; native assembly can remove repeated wrapper edges and therefore send fewer tokens than this conservative source view reports. Validation covers pure native packing/policy tests and the upstream ST position-assembly/WorldInfoInfo event handler; simulated model responses are not a live-provider recall-quality test.

Run `node --test lore-native-injection.test.js lore-stop.test.js` for focused tests. For the upstream integration harness, set `WORLD_INFO_SOURCE` to an unmodified SillyTavern `public/scripts/world-info.js` and `WORLD_INFO_INFO_SOURCE` to WorldInfoInfo's `index.js`, then run `node tests/archive-lore-native-upstream.mjs`. It executes the upstream scan/position functions and the actual WorldInfoInfo activation handler with stubbed host I/O; it is not a complete browser installation test.

Vector cache keys include a per-settings namespace, provider, model, endpoint, record ID and exact chunk content. Changing any of these invalidates reuse. Browser execution now uses the authenticated user's shared `user/files/Archive-Lore-Embeddings-*.json` files through SillyTavern's built-in file API even without a plugin. Plugin 0.3.24 uses the same files for server execution. Existing browser IndexedDB vectors migrate automatically on startup; browser originals are retained. Open each browser/origin containing older vectors once to migrate its private cache. The API key is saved in SillyTavern extension settings and is not included in the prompt export. Diagnostics record only bounded error/connection metadata in session memory; request/completion text and arrays are never retained. Credential values are redacted. Keys are never intentionally exported. Removing browser site data removes the local vector cache. Saved lorebook text is independent of that cache.

Collection stops on invalid JSON, invalid side evidence, changed source dialogue, changed lorebook data, canceled work or switched chats. Before saving, the book is re-read and compared, but the World Info API has no cross-client atomic compare-and-swap; simultaneous external writes remain a host limitation. Retrieval failures abort that answer generation visibly rather than silently reusing a previous turn's prompt. Missing embeddings are reported in the preview and can be resumed with the pending-embedding button.

## Turn diagnostics and translation display

Diagnostics are opt-in (`diagnosticsDetailed`, default false). The extension keeps
one in-memory ring of 10 stages across all chats and operations. Stages contain
bounded error messages/codes, profile/model identifiers, request routes, timing,
finish reasons and cancellation flags. Prompt, dialogue, memory, successful reply
bodies and input arrays are discarded at the diagnostic boundary, not stored and
hidden later. Credentials are masked. Host metadata may not expose the provider's
final HTTP request or internal error cause.

Open settings → Connection → Debug record at the bottom. The displayed text and
Copy and TXT save buttons use the same 10-stage list. Both refresh the log before
exporting; TXT save downloads a timestamped UTF-8 file only when clicked. No
diagnostic database, timer-based saves or per-turn archive is created. Reloading clears browser records;
server restart clears the optional server user's 10-stage memory ring. Existing
browser `archive-lore-diagnostics` databases are deleted on initialization. Updated
server startup removes only the old `diagnostics` directory, without reading its
bodies or touching jobs, backups, memories, vectors or credentials. Cleanup errors
are surfaced; close older tabs when they block database deletion.

The read-only translation bridge reads `extension_settings['simple-lorebook'].translations[book + U+241F + uid]` from the user's lore-manager extension. It matches the stored source hash to the current original. Stale translations remain visibly marked as previous translations. The dashboard displays translations beneath saved entries and beneath recent injection results. Retrieval translations are explicitly the full selected entry translation; there is no guessed sentence alignment. Translations never replace injection text and do not trigger translation API calls. Reopen or refresh the dashboard after editing translations in lore-manager. No changes to lore-manager are required.

Version 0.4.0 separates the chat dashboard into 기억 / 사이드 / 최근 주입, with a persistent bottom collection action and range/status display. Memory and side rows have separate lists, a shared text filter, 12-row pagination, and an expandable original editor with translations/history. The memory list's 기억 정리 disclosure contains consolidation controls. The header 도구 button opens pending embedding, catch-up/book selection, server jobs and diagnostic exports; it does not change the selected retrieval mode. Search mode remains a setting, with per-mode diagnostics still available inside tools. The header settings button opens the same settings UI as the extension drawer; closing it synchronizes the drawer's values. Settings are grouped into 연결 / 수집·검색 / 프롬프트 / 서버, retaining the active category when switching providers or adding a side item. Local SVG outline icons do not require a particular host icon font. Colors inherit SillyTavern theme variables, including dark themes. The main body scrolls independently while collection stays accessible at the bottom. This UI update does not change server protocol, lorebook data, stored settings keys, embedding behavior or retrieval pipelines; the existing 0.3.2 server plugin remains compatible.

Version 0.4.1 further reduces the character heading to 14px, compact side-setting rows to about 34px, and list/header/footer spacing. Native leading disclosure markers are hidden; a small trailing +/− indicates the closed/open state while native keyboard behavior remains. Record rows retain their trailing chevron. Buttons no longer use the host `menu_button` class; scoped color rules preserve theme-variable colors against late host-theme styling. The search control has one outer border and a transparent, borderless inner input. Browser regression checks include late host `!important` rules, disclosure markers, collapsed side-row height, heading size and collection-button colors.

The settings UI uses compact 12px controls, with separate spacing below prompt editors. Each prompt offers a full-screen editor with explicit save/cancel. Both provider keys are retained when switching; Vertex also preserves the project ID and location.

## Verification

Run `npm run test:archive-lore` and `npm run test:archive-lore:server`. The server lifecycle browser harness is `npm run test:archive-lore:server-browser`; it closes the browser process during a delayed collection, verifies server completion and on-disk records/vectors/hiding, reopens a fresh browser, exercises embedding without a collection profile, both recall modes, and persisted draft application. Server tests cover isolation, confined paths, source/book races, restart status, private credential exclusion, routing authentication, and partial failure recovery. The browser harness is `npm run test:archive-lore:browser` (requires Playwright and an installed Chromium; optional environment variables `PLAYWRIGHT_MODULE`, `CHROMIUM_EXECUTABLE_PATH`, `CHROMIUM_ARGS_MODULE`, and `KOREAN_FONT_ROOT` support externally installed dependencies). Tests additionally cover message/token triggers without buffers, safe hiding of committed ranges with gaps, custom and disabled side categories, explicit catch-up batches, read-only maintenance previews, stale draft rejection, hidden-source regeneration, two-tier consolidation, source retention/reactivation, and embedding failure after maintenance commit. Tests cover source/branch safety, no-op side updates/history, original-text selection, exact token-budget fitting, independent embedding request construction, atomic save receipts, retry after failed embedding, and both retrieval sequences. A local browser harness with simulated SillyTavern APIs and model replies additionally exercises the manifest entrypoint, collection → embedding → prompt installation, duplicate native scan suppression, disabling, and 320px/390px/1280px layouts, light/dark colors, pinned collection controls, tab filtering and settings-modal synchronization, separate embedding credentials, full-screen prompt save/cancel, 10 simulated RP turns per search mode, malformed-response aborts, diagnostic TXT content/redaction/reload persistence, and existing lore-manager translations. Actual paid model calls and a live user SillyTavern installation still require user testing; this release does not claim model-output quality has been validated.

---

# Active Memory Books technical reference

<!--
Copyright (C) 2024–2026 Aiko Hanasaki
SPDX-License-Identifier: AGPL-3.0-only
-->

# Historical upstream Memory Books reference

> The following upstream reference describes Memory Books v8.5.0, not the current Archive Lore interface. The Archive Lore sections above take precedence. Automatic collection, group/narrator/manual storage modes, automatic rollback, floating clips and boundary widgets described below are retired in this fork.

## Memory Books: Complete AI Reference Manual

**Product:** SillyTavern Memory Books (STMB)  
**Reference version:** v8.5.0, August 1, 2026  
**Purpose:** A single, dense source of truth for an AI assistant that teaches, explains, and troubleshoots Memory Books.

---

## Table of Contents

- [1. How an AI Assistant Should Use This Manual](#1-how-an-ai-assistant-should-use-this-manual)
- [2. Product Definition and Mental Model](#2-product-definition-and-mental-model)
- [3. Core Vocabulary and Feature Selection](#3-core-vocabulary-and-feature-selection)
- [4. Requirements, Installation, and Initial Verification](#4-requirements-installation-and-initial-verification)
- [5. Opening Memory Books and Understanding the Main Panel](#5-opening-memory-books-and-understanding-the-main-panel)
- [6. Memory Book Storage Modes](#6-memory-book-storage-modes)
- [7. Profiles, Connections, and Generation Routing](#7-profiles-connections-and-generation-routing)
- [8. Scenes, Manual Memories, Automatic Memories, and Catch-Up](#8-scenes-manual-memories-automatic-memories-and-catch-up)
- [9. Token Saving, Hidden Messages, and the Memory Boundary](#9-token-saving-hidden-messages-and-the-memory-boundary)
- [10. Lorebook Activation and Retrieval](#10-lorebook-activation-and-retrieval)
- [11. Real Group Chat Mode](#11-real-group-chat-mode)
- [12. Narrator Mode](#12-narrator-mode)
- [13. Branching Chats](#13-branching-chats)
- [14. Clips](#14-clips)
- [15. Retired Topical Clips](#15-retired-topical-clips)
- [16. Side Prompts](#16-side-prompts)
- [17. Consolidation](#17-consolidation)
- [18. Compaction](#18-compaction)
- [19. Regeneration](#19-regeneration)
- [20. Context for Generation](#20-context-for-generation)
- [21. Prompt Architecture, Built-in Summary Prompts, and Authoring Rules](#21-prompt-architecture-built-in-summary-prompts-and-authoring-rules)
- [22. Summary Prompt Manager and Consolidation Prompt Manager](#22-summary-prompt-manager-and-consolidation-prompt-manager)
- [23. STMB and Other Extensions](#23-stmb-and-other-extensions)
- [24. Lorebook Entry Titles and Character Policy](#24-lorebook-entry-titles-and-character-policy)
- [25. Job Queue and Retry Controls](#25-job-queue-and-retry-controls)
- [26. Visual Feedback and Accessibility](#26-visual-feedback-and-accessibility)
- [27. Settings Map and Current Settings Reference](#27-settings-map-and-current-settings-reference)
- [28. Slash Command Reference](#28-slash-command-reference)
- [29. Troubleshooting by Stage](#29-troubleshooting-by-stage)
- [30. FAQ](#30-faq)
- [31. Compatibility, Migration, and Current Historical Notes](#31-compatibility-migration-and-current-historical-notes)
- [32. Developer and License Notes](#32-developer-and-license-notes)
- [33. Compact Diagnostic Decision Tree](#33-compact-diagnostic-decision-tree)
- [34. Minimum Recommended Teaching Sequence](#34-minimum-recommended-teaching-sequence)
- [35. Final Concept Summary](#35-final-concept-summary)

---

## 1. How an AI Assistant Should Use This Manual

Treat this document as the current operational reference for Memory Books. It replaces the need to load the separate Start Here guide, README, User Guide, Side Prompts guide, How STMB Works guide, and historical changelog as independent knowledge files.

Terms: 

- STMB = SillyTavern=MemoryBooks (this extension)
- ST = SillyTavern (base code that STMB extends)

When answering users:

1. Preserve Memory Books terminology exactly. A **Memory Book** is a SillyTavern lorebook used by STMB; it is not a separate database format.
2. Distinguish current behavior from historical behavior. Do not teach a removed or superseded workflow merely because it appeared in an old changelog.
3. Distinguish **Group Chat Mode** from **Narrator Mode**. They solve different problems.
4. Distinguish memory **generation**, lorebook **storage/configuration**, and later **retrieval by SillyTavern**. Activation/retrieval is part of base ST code. 
5. Do not invent controls, menu labels, provider behavior, or settings not described here.
6. When a screenshot is supplied, identify only visible controls. Give the next immediate action rather than assuming an off-screen control exists.
7. When troubleshooting, identify the first failed stage and test it before recommending prompt rewrites.
8. Prefer a simple working configuration before advanced routing, multiple books, custom prompts, Regex, or Side Prompt automation.
9. Explain that character filters and separate Memory Books improve routing and relevance; they are not a security boundary.
10. State uncertainty when the user’s installed version, SillyTavern version, provider, or custom prompt may differ.

### Current-document notes

Narrator Mode is implemented in v8.5.0.

Several beginner documents said a manual memory was technically required before automatic memories could begin. Current STMB can create the first automatic memory from message 0 when no processed-message baseline exists. A first manual memory is still recommended because it verifies the connection, Memory Book, output format, and desired starting boundary before automation is trusted.

---

## 2. Product Definition and Mental Model

Memory Books is a SillyTavern extension that converts selected or automatically chosen chat ranges into structured memory entries stored in SillyTavern lorebooks.

The basic process is:

```text
Chat messages
    ↓
STMB selects or receives a message range
    ↓
STMB assembles an AI request
    ↓
The model returns a structured memory
    ↓
STMB saves a lorebook entry
    ↓
Old processed chat messages may be hidden from active context
    ↓
SillyTavern later activates relevant lorebook entries
    ↓
The chat model receives those entries as context
```

STMB does not give a model permanent internal memory. It maintains an external reference system (lorebook entries). The chat model “remembers” when SillyTavern includes the relevant lorebook entries in the prompt to the AI.

### The three separate stages

1. **Generation quality** — Did the memory-generation model produce an accurate, useful result?
2. **Storage and configuration** — Was the result saved to the intended Memory Book with appropriate activation settings?
3. **Retrieval and model use** — Did SillyTavern activate and send the entry, and did the chat model use it correctly?

Troubleshoot these stages separately.

### Lorebooks and Memory Books

A **lorebook**, also called **World Info** in parts of SillyTavern, is a collection of entries that SillyTavern can conditionally add to a model request. A lorebook entry normally has:

- a title/comment;
- content;
- activation keywords or another activation mode;
- insertion position and order;
- recursion and budget controls;
- optional character filters and other metadata.

A **Memory Book** is an ordinary SillyTavern lorebook used by STMB. It can be opened, edited, reordered, exported, imported, or deleted with normal lorebook tools. Depending on the features used, it may contain:

- scene Memories;
- Arc, Chapter, Book, Legend, Series, or Epic summaries;
- Clip entries (including previously saved Topical Clips);
- Side Prompt tracker entries;
- other STMB-managed entries.

### Memory entries are compressed context

A scene Memory is not the original transcript. It is a compressed representation intended to preserve continuity-relevant information such as:

- events and consequences;
- decisions and plans;
- discoveries and reveals;
- relationship or emotional changes;
- individual knowledge, beliefs, or misunderstandings;
- important objects, locations, identities, promises, and constraints.

Hiding processed messages does not delete them. It prevents those messages from being sent to the AI and therefore continuing to consume active chat-history context. 

---

## 3. Core Vocabulary and Feature Selection

| Need | Feature | Meaning |
|---|---|---|
| Summarize one selected or automatic chat range | **Memory** | “Remember what happened in this scene.” |
| Save selected chat wording or one fact | **Clip** | “Save this note.” |
| Maintain changing information over repeated runs | **Side Prompt** | “Keep this tracker updated.” |
| Combine several lower-tier Memories or summaries | **Consolidation** | “Roll these entries into a higher-level recap.” |
| Shorten one existing STMB-managed entry | **Compaction** | “Trim this entry without losing its facts.” |
| Replace an existing entry using its original sources | **Regeneration** | “Rebuild this entry and review a replacement.” |

### Feature distinctions that users commonly confuse

- **Compaction vs Consolidation:** Compaction rewrites one entry. Consolidation creates a new higher-tier summary from several entries.
- **Memory vs Side Prompt:** Memories are normally sequential scene records. Side Prompts usually update or overwrite one continuing support document.
- **Generation vs retrieval:** Creating an entry does not guarantee that SillyTavern later activates it.

---

## 4. Requirements, Installation, and Initial Verification

### Requirements

- SillyTavern 1.18.0 or later; the latest compatible release is recommended.
- A working AI connection.
- A model capable of following instructions and, for Memory and Consolidation workflows, returning valid JSON.
- Permission to install third-party SillyTavern extensions.
- A Chat Completion preset available in SillyTavern when using a local or Text Completion backend through an OpenAI-compatible Chat Completion endpoint.

### Normal Chat Completion users

OpenAI, Anthropic/Claude, OpenRouter, Gemini/Google, and other Chat Completion connections can normally use the built-in **Current SillyTavern Settings** profile.

### Local and Text Completion users

KoboldCpp, llama.cpp, TextGen, Ollama, and similar backends generally work most reliably when exposed through an OpenAI-compatible Chat Completion endpoint. Even when normal roleplay uses Text Completion, SillyTavern must have a Chat Completion preset available for STMB.

Typical KoboldCpp setup:

- API type: Chat Completion;
- source: Custom OpenAI-compatible;
- endpoint such as `http://localhost:5001/v1` or `http://127.0.0.1:5000/v1`;
- any nonblank custom API key if SillyTavern requires one;
- model ID in the endpoint’s expected format, commonly `koboldcpp/modelname`, without an unnecessary `.gguf` suffix;
- Chat Completion preset imported;
- response length at least 2048 tokens, with 4096 often safer.

Typical llama.cpp setup:

- API type: Chat Completion;
- source: Custom OpenAI-compatible;
- endpoint `http://localhost:8080/v1`, or `http://host.docker.internal:8080/v1` when SillyTavern runs in Docker;
- any nonblank API key if required by SillyTavern;
- the served model ID;
- no prompt post-processing unless the endpoint requires it.

Example server command:

```sh
llama-server -m <model-path> -c <context-size> --port 8080
```

### Optional Chat Top Bar

STMB works without Chat Top Bar / Chat Top Info Bar. Installing it adds the **Memory Books Jobs** queue interface for active, completed, failed, canceled, blocked, and review-needed work.

### Installation

1. Open SillyTavern.
2. Open the main **Extensions** panel.
3. Choose **Install Extension**.
4. Install the official Memory Books repository.
5. Reload SillyTavern if prompted.
6. Open a character chat or group chat.
7. Wait several seconds for STMB controls to initialize.

SillyTavern Extras is not required.

### Confirm that STMB loaded

At least one of these should appear:

- **Memory Books** in the magic-wand Extensions menu beside the chat input;
- scene chevrons **►** and **◄** in expanded message actions.

If neither appears:

1. wait up to ten seconds;
2. refresh the page;
3. verify that the extension is installed and enabled;
4. reopen a character or group chat;
5. inspect the browser console only after the basic checks fail.

---

## 5. Opening Memory Books and Understanding the Main Panel

Open the magic-wand Extensions menu near the chat input, then choose **Memory Books**.

The panel can include:

- Current Scene;
- Memory Status / highest processed message;
- Current Lorebook Configuration;
- Memory Profiles;
- Profile Actions;
- Extra Function Buttons;
- Prompt Managers;
- General Settings;
- Automatic Memories;
- Token Saving;
- Group-character or Narrator controls when relevant.

For a first Memory, only three decisions are required:

1. Which Memory Book will receive the entry?
2. Which profile/connection will generate it?
3. Which chat messages are the scene?

---

## 6. Memory Book Storage Modes

### 6.1 Automatic Mode: chat-bound Memory Book

Automatic Mode is the normal default. STMB uses the lorebook bound to the current chat through SillyTavern.

Use it when:

- one chat has one primary Memory Book;
- minimal configuration is preferred;
- group characters do not need separate Memory Books.

If no lorebook is bound, bind one in SillyTavern or use Auto-Create.

### 6.2 Auto-Create Lorebook Mode

Enable **Auto-create lorebook if none exists** to let STMB create and bind a lorebook when a Memory is first saved.

The default naming template can use:

- `{{char}}` — character or group name;
- `{{user}}` — user name;
- `{{chat}}` — chat ID/name.

STMB adds numeric suffixes when necessary to avoid duplicate names.

Auto-Create and Manual Lorebook Mode are mutually exclusive.

### 6.3 Manual Lorebook Mode

Enable **Manual Lorebook Mode** to choose a Memory Book independently of the lorebook bound to the chat.

Use it when:

- memories must live in a dedicated lorebook;
- multiple chats intentionally share one Memory Book;
- group members need separate books;
- Narrator Mode is used;
- the user understands the resulting activation plan.

The main manual Memory Book selection is stored for the current chat unless a persistent character lock overrides it in a compatible solo chat.

### 6.4 Separate Memory Books are usually clearer

A dedicated Memory Book makes it easier to:

- separate memories from character definitions and setting lore;
- set an independent lorebook budget and order;
- reuse or export memory history;
- inspect STMB-managed entries without unrelated lore;
- diagnose activation.

It is a recommendation, not a requirement.

### 6.5 Character Memory Book locks

A character Memory Book lock is a persistent Manual Mode assignment attached to a character card.

In a solo chat:

- an unlocked manual book belongs to the current chat;
- a locked book follows the character card across compatible Manual Mode chats;
- the manual book cannot be changed until the lock is removed.

In a real group chat:

- an unlocked per-character assignment belongs to the current group chat;
- a locked per-character assignment follows that character card into compatible Manual Mode groups;
- a missing locked book produces a broken-lock state that must be unlocked or repaired.

Use locks only when the same character should intentionally share one continuing Memory Book across stories. They are dangerous for alternate universes or unrelated timelines.

### 6.6 Recommended starting layout

- Solo chat: one chat-bound or auto-created Memory Book.
- Real group chat: one group Memory Book.
- Narrator chat: one omniscient Memory Book plus one unique book per declared character, as required by Narrator Mode.

---

## 7. Profiles, Connections, and Generation Routing

A Memory Books profile controls both generation and the resulting lorebook-entry settings.

### 7.1 Recommended first profile

Use **Current SillyTavern Settings** first. It uses the provider, model, and temperature currently active in SillyTavern.

Do not begin by rewriting prompts or configuring a Full Manual endpoint. First prove that one Memory can be generated and saved.

### 7.2 Why create a saved STMB profile

Create a separate profile when the user needs to:

- use a cheaper or more reliable model for memories;
- use a different provider from roleplay;
- bind a named Custom connection;
- choose a custom summary prompt;
- use different temperature or maximum output behavior;
- change title formatting;
- change activation, insertion, order, or recursion settings;
- use separate group/omniscient and character-focused prompts.

### 7.3 Profile fields

A profile may include:

- display name;
- API/provider;
- model ID;
- temperature;
- Summary Prompt preset;
- optional separate multi-character prompts;
- structured-output behavior;
- optional SillyTavern ChatCompletionService routing;
- optional Chat Completion preset;
- reverse-proxy behavior;
- title format;
- activation mode: Normal, Constant, or Vectorized;
- insertion position, including character, example-message, author’s-note, and Outlet positions;
- Outlet name when applicable;
- automatic or manual order value;
- Prevent Recursion;
- Delay Until Recursion.

### 7.4 Named Custom OpenAI-compatible connections

A Custom OpenAI-compatible profile can:

- use the currently active SillyTavern Custom connection; or
- bind one named Custom connection from SillyTavern’s Connection Manager.

The named connection supplies its saved URL and secret. The model field in the STMB profile remains the model override. If the named connection is deleted or ceases to be a Custom Chat Completion connection, STMB blocks the request rather than silently routing elsewhere.

### 7.5 Structured-output fallback

**Skip structured output and use plain-text completion** prevents STMB from sending a structured-output schema to providers that reject it. The model must still return the valid JSON demanded by the selected Memory or Consolidation prompt.

### 7.6 ChatCompletionService

**Use ST’s ChatCompletionService** uses `ConnectionManagerRequestService` when a profile is selected in SillyTavern’s Connection Manager. That connection profile supplies the provider, credentials, endpoint, proxy, and Chat Completion preset. STMB overrides the model and temperature and retains its response-token limit and structured-output choice. The connection profile’s preset takes precedence over a separate Chat Completion preset selected in STMB. The selected connection profile must use Chat Completion. Failed connection-profile requests are reported without retrying through STMB’s direct request path, which would lose the connection settings.

When no SillyTavern connection profile is selected, the existing ChatCompletionService behavior applies, including STMB’s optional Chat Completion preset. OpenRouter requests on this route inherit SillyTavern’s provider order, quantization filters, fallback controls, and middle-out routing setting. These controls remain in force if ChatCompletionService fails and STMB retries through its fallback request path. If that retry also fails, STMB reports both failures. Unchecking the option keeps STMB’s direct request behavior. Full Manual profiles do not use either service route.

### 7.7 Reverse proxy and Full Manual Configuration

**Use reverse proxy** forwards SillyTavern’s configured reverse-proxy details for supported providers.

**Full Manual Configuration** stores a separate endpoint and key inside the STMB profile. It is an exceptional path. Prefer a provider or Custom connection configured and tested in SillyTavern whenever possible.

### 7.8 Output length

The global STMB maximum response-token setting can override normal Chat Completion output length for Memory Books work. Cut-off JSON is a common reason for failed generation. Increase output length before weakening the schema or prompt.

---

## 8. Scenes, Manual Memories, Automatic Memories, and Catch-Up

### 8.1 What a scene is

A **scene** is the inclusive chat-message range STMB processes into one Memory.

Useful boundaries normally contain one coherent unit:

- an event;
- a conversation;
- an investigation step;
- an emotional or relationship development;
- a location or goal change;
- a connected action sequence.

Very small trivial ranges may produce little value. Very large ranges cost more, are harder to summarize, may exceed context, and often combine unrelated events.

### 8.2 Mark a scene manually

1. Expand the message actions, usually through a three-dot or similar control.
2. Click **►** on the first included message.
3. Click **◄** on the last included message.
4. Open Memory Books and verify the displayed start, end, speakers, message count, and token estimate.

Both boundary messages are included.

Use **Clear Scene** to remove the selection, or choose another start/end marker to replace one boundary.

### 8.3 Create a manual Memory

1. Verify the scene.
2. Verify the effective Memory Book.
3. Verify the selected profile.
4. Click **Create Memory**, or use `/creatememory`.
5. Review confirmation, token warning, participant confirmation, or preview windows when shown.
6. Approve the result.
7. Confirm that a new lorebook entry exists and that Memory Status advanced to the end of the scene.

A valid Memory result normally contains:

- a title;
- content;
- keywords;
- STMB metadata, including source range and chat identity.

### 8.4 Memory previews

When **Show memory previews** is enabled, review and optionally edit:

- title;
- memory content;
- keywords.

Check names, attribution, facts, omitted consequences, and unrelated commentary. Without previews, a valid result is saved automatically.

### 8.5 Automatic Memories

Enable **Auto-create memory summaries** and configure:

- **Auto-Summary Interval** — number of new messages processed per automatic Memory;
- **Auto-Summary Buffer** — newest messages left out so an unfolding scene is not summarized too early.

Example:

```text
Interval: 30
Buffer: 2
```

STMB waits until at least 32 messages exist beyond the processed boundary, then creates a Memory ending two messages before the newest message.

If no processed baseline exists, current STMB treats the baseline as `-1` and can begin at message 0. A manual first Memory remains recommended for setup validation and for choosing a deliberate starting point.

Lower intervals create more focused Memories and more requests. Higher intervals create fewer, larger Memories with a greater risk of combining unrelated material. A practical starting range is approximately 20–40 messages for detailed roleplay and 40–60 for shorter, faster exchanges.

Automatic generation can be postponed when a required Memory Book is not yet assigned.

### 8.6 Processed-message baseline

STMB stores the highest processed message for each chat. It determines:

- where `/nextmemory` starts;
- where automatic Memories start;
- the memory-boundary indicator;
- which messages count as already processed.

Use:

- `/stmb-highest` to display it;
- `/stmb-set-highest <N>` to set it manually;
- `/stmb-set-highest none` to clear it.

Manual changes should be deliberate because they can cause skipped or repeated ranges.

### 8.7 Catch-up for an existing long chat

Use:

```text
/stmb-catchup interval=<chunk size> start=<first message id> end=<last message id>
```

Example:

```text
/stmb-catchup interval=40 start=0 end=245
```

The range is inclusive. Chunks are processed consecutively; the final chunk may be smaller.

Catch-up is intentionally non-interactive. Before running it:

- select and test the intended profile;
- enable **Always use default profile**;
- disable **Show memory previews**;
- ensure the effective Memory Book exists, or permit Auto-Create in Automatic Mode;
- repair all required multi-character book assignments;
- choose a chunk size below the token-warning threshold.

STMB preflights every chunk, processes in order, and stops on the first failure or `/stmb-stop`. Completed earlier chunks remain saved. Resume from the first unfinished message rather than repeating the whole range.

Use catch-up for broad conversion. Manual scene boundaries remain better when literary or event boundaries matter.

---

## 9. Token Saving, Hidden Messages, and the Memory Boundary

### 9.1 Hiding is not deleting

Hidden messages remain in the chat file. They are omitted from active chat context until revealed again.

### 9.2 Auto-hide modes

**Auto-hide messages after adding memory** can be:

- Do not auto-hide;
- Auto-hide all messages up to the last Memory;
- Auto-hide only messages in the last Memory.

**Messages to leave unhidden** preserves a small recent overlap near the boundary.

> **Using the Presence extension:** Presence may later reveal messages hidden by STMB because both extensions modify SillyTavern's shared message visibility state. See [STMB and Other Extensions](#23-stmb-and-other-extensions) for configuration guidance.

### 9.3 Unhide before generation

**Unhide hidden messages for memory generation** reveals a selected range before STMB compiles it. Use this when regenerating or reprocessing ranges that were previously hidden. The selected auto-hide mode determines what is hidden again after a successful save.

### 9.4 Memory-boundary indicator

The indicator uses the highest processed message to show where processed history ends and unprocessed chat begins.

Modes:

- Off;
- Memory boundary divider;
- draggable jump button;
- divider plus jump button.

The jump button scrolls toward the first unprocessed message and remembers its dragged position.

### 9.5 Good learning configuration

A practical initial setup is:

- show the boundary divider and jump button;
- leave two messages unhidden;
- enable temporary unhide for generation;
- use no auto-hide until the user has confirmed that a Memory was saved correctly;
- then switch to hiding all processed messages for the main token-saving benefit.

---

## 10. Lorebook Activation and Retrieval

### 10.1 Keywords

Normal Memories are commonly keyword-triggered. Good keywords are concrete and distinctive:

- character names and aliases;
- named locations or organizations;
- important objects;
- event names;
- identifiers;
- specific discoveries or actions.

Weak keywords such as `important event`, `conversation`, or `secret` are too broad.

The memory content determines what the model learns. Keywords help determine when SillyTavern retrieves it.

### 10.2 Activation modes

- **Normal:** keyword/rule-driven activation.
- **Constant:** always active, subject to applicable budget and entry controls.
- **Vectorized:** uses vector-related retrieval when the user’s setup supports it.

Vectors are optional. STMB works through keywords without the Vectors extension.

### 10.3 Recommended global World Info settings

Common starting recommendations:

- Match Whole Words: off;
- Scan Depth: relatively high, such as 8;
- Max Recursion Steps: approximately 2;
- Context percentage: sized to the user’s total context and competing prompt material.

These are recommendations, not hard requirements.

### 10.4 Delay Until Recursion

If the Memory Book is the only active lorebook/World Info source, leave **Delay Until Recursion** disabled. Otherwise no entry may start the first recursion cycle and the Memory may never activate.

### 10.5 Diagnosing retrieval

When an AI “does not remember”:

1. Verify that the entry exists.
2. Verify that the correct Memory Book is active for the chat.
3. Verify that the entry is enabled.
4. Verify that keywords or activation mode match the current conversation.
5. Verify that the lorebook budget is sufficient.
6. Verify recursion settings.
7. Use a World Info inspection tool or request log to confirm whether the entry was actually sent.
8. If it was sent but ignored, the remaining problem is model behavior or competing context, not STMB storage.

---

## 11. Real Group Chat Mode

### 11.1 Definition

Group Chat Mode applies to a real SillyTavern group containing two or more separate character cards.

```text
SillyTavern Group
├── Alice character card
├── Bob character card
└── Clara character card
```

SillyTavern records which card authored each message, so STMB can preserve speaker attribution and detect participating group members.

No separate Group Chat Mode switch is required. Open a group chat and use STMB normally.

**General Settings → Group Chat** contains two independent controls, both checked by default:

| Setting | Checked | Unchecked |
|---|---|---|
| **character-aware memories** | Enables participant-based memory filters and configured character-specific memory processing. | Uses ordinary single-book processing for new memories, regeneration, and consolidation. No participant confirmation, character filters, character-book copies, linked regeneration, character-based consolidation streams, or automatic group/character prompt routing. |
| **Use separate group side prompts** | Automatic side prompts inherit the group default. | Automatic side prompts inherit the solo default. |

The memory checkbox does not affect the side-prompt checkbox. Side-prompt default routing applies to after-memory triggers; explicit per-chat set selections or individually enabled prompts still take precedence, and manual runs remain available.

When character-aware memories is off, **Automatically accept detected participants in future**, **Group Character Lorebooks** assignments, **Use separate group and character prompts in group chats**, and its **Group Summary Prompt / Character Summary Prompt** selectors remain visible but grayed out. Their tooltips explain that they are disabled and not applied because the General Settings checkbox is unchecked. When separate group side prompts is off, only the group side-prompt default selector is grayed out for that reason. Saved choices are retained and restored when re-enabled.

These switches do not migrate existing entries or STLO configuration. Existing filters continue to apply until an entry is explicitly regenerated; regeneration with character-aware memories off removes that entry's character filter without rewriting its linked copies. New consolidated entries are unfiltered, while source entries retain their filters. Operations already started, including queued jobs and retries, retain their captured settings. Native group identity, speaker names, and primary Memory Book selection remain intact. Narrator Mode is independent of these native-group controls.

The character-aware behavior described below applies while **character-aware memories** is checked.

### 11.2 Participant detection

A detected participant is normally a character card that authored at least one message inside the selected scene.

STMB does not infer every person physically present from prose. Therefore:

- a silent observer may not be detected;
- a merely mentioned character is not a participant;
- an absent character discussed by the group is not selected;
- the user is not treated as a separate group-character Memory Book target;
- duplicate or unusual speaker identities may need correction.

If automatic participant detection finds no group characters, STMB opens the participant confirmation even when automatic acceptance is enabled. The warning explains that detection failed and requires the user to review which group characters were present before proceeding.

The participant prompt means: **Which group characters should this Memory be associated with?** It does not prove who knew every fact or who was physically present.

### 11.3 One group Memory Book

This is the recommended starting layout.

Use Automatic Mode, Auto-Create, or a main Manual Mode book. Each scene produces one canonical entry in the group Memory Book. When participant names are available, the entry can receive an inclusive SillyTavern character filter.

An inclusive filter for Alice and Bob means the entry can activate when Alice **or** Bob is active. It does not create a synthetic “Alice and Bob” character or a separate subset book.

One group book is best when:

- the cast mostly shares one story;
- one omniscient/group-oriented summary is sufficient;
- minimal setup and fewer duplicate entries are preferred;
- STLO is not needed.

A single group Memory can still preserve asymmetric knowledge:

> Alice found the transmitter and hid it. Bob believed the room was empty.

### 11.4 One group book plus per-character books

The advanced real-group layout uses:

- one canonical group Memory Book;
- one assigned character Memory Book for each group member.

Requirements:

- Manual Lorebook Mode;
- a valid assignment for every required group member.

The canonical group book may also be selected as a character book. STMB stores the canonical group entry and its linked character copy as separate entries in that book. The character copy is filtered to its assigned character and takes precedence over the canonical version on that character’s turn. More than one character may share the same character book; STMB writes one shared copy rather than duplicates.

When a Memory is saved:

1. the canonical version is written to the group book;
2. participant selection is confirmed unless automatic acceptance is enabled;
3. linked copies are written to selected participant books;
4. STMB rolls back partial writes when possible if one required save fails.

Selecting no participants in the real-group participant confirmation applies the Memory to every current group member.

### 11.5 Separate group and character prompts

By default, the same group-oriented Memory is copied to participant books.

A profile can enable **Use separate group and character prompts in group chats**. Then:

- the Group Summary Prompt writes the canonical group version;
- the Character Summary Prompt writes an individualized version for each single-character target book.

Character-focused versions can preserve:

- private knowledge;
- mistaken beliefs;
- personal emotional reactions;
- relationship-specific priorities;
- what mattered to one participant.

This requires additional AI requests. A shared character book receives one shared copy rather than one duplicate per assigned character.

### 11.6 Optional STLO integration

Memory Books decides:

- scene range;
- participants;
- summary content;
- which books receive copies;
- whether individualized prompts are used.

When installed, STLO additionally decides:

- when a lorebook is active;
- which character can activate it;
- priority, position, budget, and ordering.

STLO is not required for a real group chat. STMB injects the speaking native group member’s assigned book into that generation and uses native entry-level character filters. When STLO is available and STMB assigns a separate character book, it also adds the character’s avatar basename to `stlo.characterOverrides` and enables `stlo.onlyWhenSpeaking`, while preserving existing STLO priorities, budgets, and overrides. STMB does not apply a lorebook-wide STLO speaking filter when the character assignment is the canonical group book.

STMB uses merge-only behavior. Clearing or changing an assignment does not automatically remove the old STLO character override. Remove obsolete overrides in STLO manually.

### 11.7 Filters and books are not privacy controls

Separate books and filters improve relevance. They do not guarantee that:

- one character can never receive another character’s information;
- the model never sees the canonical group version;
- previous-memory context is perfectly knowledge-partitioned;
- a character book represents only conscious knowledge.

Use them as context-routing tools, not as security boundaries.

### 11.8 Linked copies are not live-synchronized

Linked entries share metadata that lets STMB recognize the same original event, but later edits are independent.

Editing, deleting, or compacting one copy does not automatically change the others. Regenerating a character copy also changes only that copy. When regenerating the canonical group entry, however, STMB asks whether to regenerate only that entry or regenerate it together with all linked character entries. Each selected entry receives its own generation and approval review, so character-focused prompts remain character-focused.

### 11.9 Adding, removing, or reassigning group members

Adding a character:

- assign a valid book before the next distributed Memory;
- old Memories are not copied retroactively;
- old filters are not rewritten;
- manually provide historical context if needed.

Removing a character:

- existing entries remain;
- old filters and STLO overrides remain;
- linked copies are not deleted automatically.

Changing a character’s book:

- changes future routing;
- does not necessarily remove that character from the old book’s STLO overrides.

### 11.10 Group consolidation

The canonical group book uses the automatic group-chat consolidation analysis prompt, which aims for an omniscient chronology while distinguishing objective events from individual knowledge.

Character books use the consolidation preset selected in the popup. Books may have different numbers of eligible sources. A book without enough material can be skipped with a warning while ready books continue.

A missing scene in a character book is a chronology gap. It does not prove absence, ignorance, or unconsciousness. A shared character book receives one consolidated entry.

---

## 12. Narrator Mode

### 12.1 Definition

Narrator Mode is for a normal one-on-one SillyTavern chat where one Narrator character card writes multiple fictional characters.

```text
Normal SillyTavern Chat
└── Narrator card
    ├── writes Alice
    ├── writes Bob
    └── writes Clara
```

Without Narrator Mode, SillyTavern sees all AI responses as authored by the Narrator card. Narrator Mode supplies a manual cast model so STMB can associate scenes and Memory Books with fictional characters inside the Narrator’s prose.

Narrator Mode is not available inside a real SillyTavern group chat.

### 12.2 Required storage layout

Narrator Mode requires:

- Manual Lorebook Mode;
- one selected **omniscient/canonical Memory Book**;
- one unique Memory Book for every declared cast member.

Rules:

- a cast member cannot use the omniscient book;
- two cast members cannot share the same book;
- every declared member must have an available book;
- retired members retain their identity and reserved book assignment until restored or otherwise removed by the implementation;
- Auto-Create is incompatible because Narrator Mode depends on Manual Lorebook Mode.

Like the advanced real-group layout, Narrator Mode does not require STLO for active-character retrieval. STMB injects the selected cast members’ books into the active lorebook context during generation.

### 12.3 Setup

1. Open the Narrator card’s normal chat.
2. Enable Manual Lorebook Mode.
3. select the main manual book; this is the omniscient Memory Book.
4. Enable **Narrator Mode**.
5. Open **Manage Narrator Cast**.
6. Add each fictional character by name and assign a unique Memory Book.
7. Use **Edit** beside an existing cast member to correct the character name or change that member's assigned Memory Book.
8. Use the floating **Active Cast** drawer to select characters present in the next exchange.

Narrator Mode must be disabled before Manual Lorebook Mode can be disabled.

### 12.4 Active Cast drawer and timeline metadata

The floating Active Cast drawer can be expanded, collapsed, moved, and used to select current cast members.

At generation time, STMB snapshots the active cast and stores it in message metadata:

- the user message receives the active-cast snapshot;
- the Narrator response receives the generation snapshot;
- completed Narrator responses retain that snapshot until their message is finalized, even when generation ends first;
- a continuation merges its cast with existing cast metadata;
- swipe metadata is stored separately for each swipe;
- selecting a swipe can restore the active cast from that timeline point;
- deleting recent messages can restore cast state from the latest remaining tagged Narrator message.

The cast marker records association, not a semantic analysis of prose.
Stopped or failed partial replies are not automatically tagged. If a scene includes one, the legacy-message cast confirmation remains necessary.

### 12.5 Retrieval during normal Narrator generation

When a Narrator generation starts, STMB loads the Memory Books of the active cast and merges their entries into the character-lore collection used for that request, avoiding duplicate world/UID pairs.

Consequences:

- only active-cast books are added by this Narrator workflow;
- the omniscient book still follows its normal Manual Mode activation/configuration;
- per-character STLO filters are not required for Narrator Mode;
- cast selection must be correct before generation if the correct character books are expected in context.

### 12.6 Scene participant detection

For a selected scene, tagged Narrator responses are authoritative. STMB combines the cast IDs stamped on Narrator-authored messages.

If the scene contains untagged legacy Narrator messages, STMB falls back to continuity information from all messages and asks the user to confirm the scene cast. Current active cast members are preselected. An empty selection means no individual cast members were present.

This confirmation is specifically for legacy or incomplete cast metadata; fully tagged scenes do not need it.

### 12.7 Memory distribution

A Narrator scene Memory is written as:

- one canonical omniscient entry in the main Memory Book;
- one linked copy in each selected participant’s unique Memory Book.

Narrator copies do not use native SillyTavern character filters. Instead, STMB stores Narrator participant and owner IDs in entry metadata.

If separate multi-character prompts are disabled, participant books receive copies of the omniscient summary. If enabled, each single-character book can receive a character-focused generation.

### 12.8 Narrator consolidation and regeneration

Narrator ownership and participant metadata are carried through consolidation sources. This lets higher-tier entries retain which character book owns a copy and which cast members participated in the underlying material.

Regeneration uses this metadata to determine whether the replacement prompt target is omniscient/group-oriented or character-focused.

As with real-group copies, linked Narrator entries are not live-synchronized after creation.

### 12.9 Retiring cast members

The cast manager can mark a member retired and later restore them. Retired members:

- are removed from active-cast choices;
- are removed from the active-cast ID set;
- keep stable identity/history metadata;
- retain their book reservation, preventing accidental reuse that would merge identities.

Use retirement for a character who leaves the active cast but whose historical Memory identity must remain intact.

Editing a cast member's character name or Memory Book preserves the member's stable identity and retired state. A corrected name is used wherever that member is displayed and in future Memory output. A new book assignment controls future retrieval and Memory writes; it does not move entries that were already written to the previous book.

---

## 13. Branching Chats

SillyTavern native branches can become different continuities. If a branch and its parent write into the same unlocked Memory Books, contradictory timelines can mix.

**Copy Memory Books when branching** is enabled by default.

### 13.1 What is copied

When STMB recognizes a newly created native branch:

- Automatic Mode copies the active chat-bound Memory Book;
- Manual Mode copies the main manual Memory Book;
- a Manual Mode real group copies each unique unlocked character Memory Book;
- Narrator Mode copies the omniscient book and each declared character book;
- persistent real-character locks are preserved instead of copied because a lock means “continue using this same book.”

All books copied in one branch operation use the same available lineage number:

```text
Group Memories Branch 1
Alice Memories Branch 1
Bob Memories Branch 1
```

Branching from an existing branch retains the original lineage root rather than producing names like `Branch 1 Branch 1`.

### 13.2 Rewritten metadata

Inside the copies, STMB:

- rewrites matching parent chat IDs to the new branch chat ID;
- redirects canonical group/character links when both linked books were copied;
- updates the new branch’s bindings to point to the copies.

It clones existing contents; it does not regenerate Memories.

### 13.3 Failure safety

Do not switch chats while branch copying is in progress.

If copying fails, STMB clears the new branch’s inherited writable bindings and records the failure so the branch cannot silently write into the parent’s originals.

### 13.4 Disabling branch copies

Disable the setting only when the branch is intentionally meant to share the same Memory Books and continuing history as the parent.

---

## 14. Clips

A Clip saves selected chat text directly into a `[STMB Clip]` lorebook entry. It does not call an AI model.

### 14.1 Use Clips for

- a preference;
- a promise or secret;
- a name or alias;
- an item or pet;
- a short relationship fact;
- a line that should be preserved exactly or nearly exactly;
- a quick “note to self” that does not justify a scene Memory.

### 14.2 Workflow

1. Highlight text inside a chat message.
2. Click the floating scissors button.
3. Choose an existing Clip entry or create a new one.
4. Choose always-active or keyword-triggered behavior for a new entry.
5. Review the current entry and updated preview.
6. Rename if needed.
7. Save.

The floating scissors button appears only after chat text is selected and can be disabled in the main panel.

### 14.3 Entry format

Title:

```text
Seraphina Healed Me [STMB Clip]
```

Content:

```markdown
=== Seraphina Healed Me ===

- Seraphina healed the user’s wounds with magic.

=== END Seraphina Healed Me ===
```

One Clip entry has one section. Focused titles support focused activation keywords.

### 14.4 Existing entries

An existing entry can be treated as a Clip entry by adding `[STMB Clip]` to the end of its title. Long Clip entries can be edited manually or compacted.

Clips save only the chosen text. They do not add source attribution automatically.

---

## 15. Retired Topical Clips

Archive Lore no longer provides Topical Clip creation, updating, combination, chat-selection Extract, or automatic topic discovery. Existing lorebook entries and their metadata remain intact. Ordinary selected-text Clips and individual entry Compaction remain available.

Memory Assistance, including its former topic-discovery modes, has also been removed. Previously saved lorebook entries and reports remain untouched.

## 16. Side Prompts

A Side Prompt is a named STMB prompt that runs separately from the normal character reply. It usually creates or updates one continuing support entry rather than another sequential scene Memory.

In the **Trackers & Side Prompts** list, the power icon immediately changes the prompt-wide **Enabled** flag: green means enabled and dim means disabled. This control does not add, remove, or otherwise change the prompt's configured triggers.

### 16.1 Appropriate uses

- plot and unresolved-thread trackers;
- relationship state;
- NPC or faction status;
- inventory and resources;
- injuries, statistics, or reputation;
- timelines, dates, deadlines, and travel;
- mystery clues, suspects, and contradictions;
- inventions, research, and projects;
- continuity-risk reports;
- world-state summaries.

Avoid vague “track everything” prompts, duplicate scene summaries, or tasks that must appear inside the next roleplay response.

### 16.2 Output format

Side Prompts normally expect final plain text or Markdown ready to save. They do not require Memory JSON. JSON is allowed only when the user intentionally wants JSON stored as tracker text.

### 16.3 Run sequence

A typical run assembles:

1. Side Prompt instructions;
2. prior saved tracker entry, if any;
3. selected or since-last original scene text;
4. optional Response Format instructions.

Previous-memory and Additional Context attachments are no longer used for ordinary sides.

The prior entry is existing state to revise, not proof that every old statement should remain. Prompts should explicitly remove stale, resolved, contradicted, or duplicate information.

### 16.4 Manual runs

```text
/sideprompt "Prompt Name"
/sideprompt "Prompt Name" 10-20
/sideprompt "Relationship Tracker" {{npc name}}="Alice" 10-20
```

Names with spaces should be quoted. A supplied range is inclusive.

Manual runs are best for targeted analysis and prompts requiring runtime macro values.

### 16.5 Automatic after-Memory runs

A Side Prompt can enable **Run automatically after memory**.

The chat then uses one of two automatic selection modes:

- individually enabled Side Prompts; or
- one selected Side Prompt Set.

A selected set replaces individually enabled automatic prompts for that chat. It does not add to them.

#### Retired Memory Assistance

Archive Lore no longer calls AI to review Clips or propose/apply additions. The suggestions menu, mode and prompt editors, built-in assistance template, after-memory hooks, and /memory-assist command have been removed. Old prompt documents drop the retired configuration and set references on normalization. Previously queued assistance snapshots are skipped, and retrying a Memory does not recreate assistance work.

Existing lorebook Memories, Clips, Side Prompt records, and saved assistance reports are not deleted. Ordinary Side Prompts, selected-text Clips, individual Compaction, and their configured AI requests remain available.

### 16.6 Removed visible-message intervals

Message-count interval execution is no longer available. Use manual execution or the after-memory checkbox. Previously saved interval configuration is discarded on load/import and cannot enable an automatic request.

### 16.7 Side Prompt Sets

A Side Prompt Set is an ordered run list, not merely a folder. The same template may appear more than once with different macro values.

Example:

1. Relationship Tracker — Alice
2. Relationship Tracker — Bob
3. Plot Tracker
4. Cleanup Report

Rows can store:

- a prompt reference;
- an optional label;
- runtime macro values;
- order;
- duplicate or delete actions.

Rows run top to bottom.

Manual set commands:

```text
/sideprompt-set "Set Name"
/sideprompt-set "Set Name" 10-20
/sideprompt-macroset "Relationship Pass" {{npc_1}}="Alice" {{npc_2}}="Bob" 10-20
```

### 16.8 Default sets and per-chat selection

General Settings can define:

- a default set for solo chats;
- a default set for group chats.

Each chat may:

1. inherit the applicable default;
2. explicitly use individually enabled prompts;
3. choose a named set.

An empty global default means individual mode.

If a selected set is deleted, STMB warns rather than silently substituting another workflow. A missing row prompt or unresolved macro causes that row to be skipped with a warning.

The set selects candidate rows. Each referenced Side Prompt still needs the after-Memory trigger for automatic execution. Manual set commands do not require those trigger checkboxes.

### 16.9 Macros

Side Prompts can use normal SillyTavern macros such as:

```text
{{user}}
{{char}}
```

Non-standard `{{...}}` placeholders are runtime macros. They must be supplied manually or stored in a set row.

Examples:

```text
{{npc name}}
{{faction}}
{{project_name}}
```

A prompt with unresolved runtime macros cannot run automatically. Automatic runs cannot pause to ask for values.

### 16.10 Memory-count macros

STMB registers integer macros for the effective main Memory Book:

| Macro | Count |
|---|---|
| `{{memtier0}}` | scene Memories |
| `{{memtier1}}` | Arcs |
| `{{memtier2}}` | Chapters |
| `{{memtier3}}` | Books |
| `{{memtier4}}` | Legends |
| `{{memtier5}}` | Series |
| `{{memtier6}}` | Epics |
| `{{memclips}}` | Clip entries |
| `{{memside}}` | Side Prompt entries |

The effective main book is the chat-bound book in Automatic Mode or the resolved main manual book in Manual Mode. In a multi-book group or Narrator setup, the counts do not add all character books together.

A count macro provides only a number, not the contents of those entries.

### 16.11 Message ranges

An explicit range uses exactly that inclusive range. Without a range, STMB uses the Side Prompt’s since-last checkpoint/cap behavior.

Use explicit ranges for debugging, targeted cleanup, or rerunning a known section.

### 16.12 Additional Context and previous Memories

These controls have been removed for ordinary Side Prompts. Generation reads the prior side record and the current source dialogue; legacy saved values do not fetch extra references.

### 16.13 Lorebook targets

A Side Prompt normally saves to the effective Memory Book. It can instead use:

1. a per-chat target override;
2. a template-level target;
3. the effective Memory Book as fallback.

A valid per-chat override wins.

Use alternate targets for a deliberate shared campaign book or dedicated tracker book. Do not scatter trackers without a retrieval plan.

### 16.14 Side Prompt entry controls

A template can configure:

- keywords;
- Normal, Constant, or Vectorized activation;
- insertion position and Outlet name;
- order mode/value;
- Prevent Recursion;
- Delay Until Recursion;
- Ignore Budget.

Keywords can expand applicable macros. Existing title overrides are retained internally to preserve history identity, but new templates use their display name. **Ignore Budget** should be used sparingly because multiple always-included trackers can consume large amounts of context.

### 16.15 Connection profile

Ordinary Side Prompts use the normal memory/default connection. Their profile override control and execution override have been removed.

### 16.16 Side Prompt regeneration

Compatible saves now store a version-2 snapshot containing:

- Side Prompt template key;
- prior entry content for regeneration;
- whether the entry existed before the run and its exact prior entry state, excluding an older rollback snapshot;
- source chat and inclusive range;
- runtime macro values;
- a fingerprint of the exact entry state written by STMB.

To regenerate, open the lorebook editor and click **Regenerate side prompt**. The replacement uses the saved snapshot with the current template and current profile/context settings.

Regeneration cannot complete when the template was deleted, the source chat/range is unavailable, or the target/source changed during generation. Only the content is replaced; existing title, keywords, and entry settings remain. Legacy version-1 snapshots continue to support regeneration, although they cannot be used by Memory Auto-Rollback.

### 16.17 Writing good Side Prompts

A good Side Prompt defines:

- the exact maintenance job;
- what source material to review;
- whether to revise, replace, merge, or append;
- stale information to remove;
- stable output headings and ordering;
- a strict length limit;
- final-output-only behavior.

Example:

```text
Update the relationship tracker from the supplied scene. Preserve current facts, merge new developments into the existing sections, and remove resolved, contradicted, stale, or duplicate details. Keep each relationship to 1–3 concise bullets. Output only the updated tracker.
```

Useful guards:

```text
Do not append a new section unless there is genuinely new information.
Remove resolved threads and obsolete speculation.
Output only the updated report; no preface or explanation.
Keep the entire output under 300 words.
```

Stable headings reduce drift across repeated updates.

### 16.18 Side Prompt troubleshooting

If a prompt did not run:

- confirm the Memory was saved and after-Memory execution is enabled;
- inspect the chat’s individual/set selection;
- verify the referenced prompt still exists;
- verify the relevant automatic trigger is enabled;
- verify all runtime macros have values;
- check whether `/stmb-stop` or a failed job canceled it.

If it ran twice:

- check manual plus automatic invocation;
- duplicate set rows;
- duplicate prompt copies;
- multiple tabs or chats triggering work.

If the wrong book received it, inspect both per-chat and template-level target scopes.

If output grows indefinitely, add explicit replacement, pruning, item-count, and word-count rules.

---

## 17. Consolidation

Consolidation combines lower-tier STMB Memories or summaries into higher-tier chronological recaps.

### 17.1 Tiers

```text
Scene Memory → Arc → Chapter → Book → Legend → Series → Epic
```

Consolidation works from existing STMB entries, not directly from raw chat.

### 17.2 Purpose

Use it when:

- scene Memories are accumulating;
- older material no longer needs full scene detail;
- a major relationship, plot, or campaign phase has completed;
- token use should be reduced while preserving continuity;
- a cleaner higher-level chronology is needed.

Consolidated entries should emphasize lasting changes, turning points, goals, consequences, relationship shifts, unresolved threads, and stable state.

### 17.3 Manual workflow

1. Open **Consolidate Memories**.
2. Confirm the displayed source Memory Book. Select a different book when the configured manual or chat-bound book is not the intended consolidation source. This selection applies only to the current run and does not change the chat's configured Memory Book.
3. Choose the target tier.
4. Select eligible source entries.
5. Choose the consolidation prompt/profile settings.
6. Decide whether source entries should be disabled after successful consolidation.
7. Run and review the candidates.
8. Approve the desired summaries.

### 17.4 Readiness prompts are not automatic consolidation

**Prompt for consolidation when a tier is ready** watches selected target tiers. When the saved minimum eligible count is reached, STMB presents a yes/later prompt. Choosing Yes opens the consolidation interface. It does not silently consolidate.

### 17.5 Consolidation output schema

Ordinary consolidation expects strict JSON:

```json
{
  "summaries": [
    {
      "title": "Short higher-tier title",
      "summary": "Consolidated chronological recap",
      "keywords": ["keyword1", "keyword2"],
      "member_ids": ["001", "002"]
    }
  ],
  "unassigned_items": [
    {
      "id": "003",
      "reason": "Why this source did not fit"
    }
  ]
}
```

The model may return one or several summaries. `member_ids` assigns each source to a returned summary. Outliers belong in `unassigned_items` rather than being forced into an unrelated recap.

### 17.6 Previous higher-tier summary

A previous summary in the target tier can be supplied as canon context. It is not source material to rewrite. Consolidation prompts must distinguish it from the lower-tier entries being processed.

### 17.7 Previews and failed responses

Consolidation previews can allow editing, accepting, regenerating one candidate from the same sources, or regenerating a pending batch.

Malformed or failed AI responses can be inspected and, where supported, corrected manually before commit.

### 17.8 Source disabling

When enabled, STMB disables source entries after successful consolidation so the higher-tier summary can take over retrieval. This is reversible through lorebook editing.

### 17.9 Good consolidation prompts

They should define:

- the compression target;
- whether to create one recap or the smallest coherent number;
- chronology and grouping logic;
- details that must survive;
- explicit handling of outliers;
- exact JSON structure.

They should preserve major beats, consequences, promises, relationship changes, identifiers, unresolved threads, and retrieval-friendly keywords while removing repeated scene-level detail.

---

## 18. Compaction

Compaction asks an AI to shorten one existing STMB-managed entry and presents the original and draft before replacement.

### 18.1 Eligible entries

- `[STMB Clip]` entries;
- Side Prompt entries;
- STMB Memory entries.

Ordinary non-STMB lorebook entries are not listed.

### 18.2 Workflow

1. Open **Compaction**.
2. Choose a Memory Book.
3. Choose a Compaction Profile.
4. Optionally edit the Compaction Prompt.
5. choose one entry.
6. Compare original and compacted token estimates/content.
7. Edit the draft if needed.
8. Replace, copy the draft, or cancel.

The original is not changed until **Replace with Compacted Version** is selected.

### 18.3 Good uses

- long Clip collections;
- repeated or stale tracker content;
- wordy scene Memories;
- always-active entries consuming too much context.

Compaction is not for adding facts, summarizing raw chat, creating a new Memory, or processing ordinary lorebook entries.

### 18.4 Prompt placeholders

```text
{{ENTRY_CONTENT}}  required current content
{{ENTRY_KIND}}     Clip, SidePrompt, or Memory
{{ENTRY_TITLE}}    entry title
```

The prompt should preserve facts, names, pronouns, macros, wrapper headings, and end markers while removing redundancy and low-value wording.

---

## 19. Regeneration

Regeneration creates a reviewable replacement for an existing entry. It does not create a second numbered entry and never overwrites without approval.

### 19.1 Scene Memory regeneration

- open the source chat;
- open the Memory Book in the lorebook editor;
- click **Regenerate memory**;
- for a canonical group entry with linked character entries, choose whether to regenerate only the clicked entry or all linked entries;
- choose the current profile, prompt, previous-memory count, and Additional Context;
- review title, content, and keywords for every selected entry.

The original scene range and sequence number are retained. Linked entries reuse the same selected regeneration settings but are generated against their own Memory Book context and group/character prompt target. STMB collects all approvals before it starts saving direct regenerations. If all source messages are hidden, reveal them or enable unhide-before-generation.

### 19.2 Consolidation regeneration

A higher-tier summary is regenerated from its exact linked lower-tier sources using the dedicated **Regenerate Consolidation** preset.

The full source set must still exist at the correct tier. A lower-tier source cannot be regenerated while an active parent summary depends on it; delete the parent first when intentionally rebuilding the lower tier.

### 19.3 Side Prompt regeneration

See the Side Prompt snapshot rules in Section 16.16.

### 19.4 Safety checks

Immediately before replacement, STMB verifies that:

- the target entry is unchanged;
- the source chat range is unchanged;
- required consolidation sources are unchanged and available;
- the entry remains eligible.

If any check fails, nothing is overwritten.

Linked group, character, and Narrator copies remain independent.

---

## 20. Context for Generation

Several context sources can appear in an STMB request. They are not interchangeable.

### 20.1 Current scene

The message range being processed now. It is the target material for an ordinary scene Memory.

### 20.2 Previous Memories

Earlier scene Memories from the effective Memory Book, included as read-only continuity context. The user can normally include 0–7.

They should not be summarized again merely because they appear before the current scene.

If a readable Memory Book has no earlier Memories, collection continues without an empty-history warning. The direct collection path warns when previous context cannot be read (for example, a missing or unreadable Memory Book), and continues without it. If some but fewer than the requested Memories exist, the partial-availability warning remains.

### 20.3 Additional Context

Selected lorebook entries supplied as stable reference material, such as:

- character or setting rules;
- canonical names and terminology;
- campaign constraints;
- an authoritative timeline;
- location references;
- facts assumed but not repeated in the scene.

Additional Context appears before previous Memories and the scene transcript. It is reference material, not another scene.

### 20.4 Context Settings

A Context Setting is a reusable ordered collection of Additional Context entries.

Workflow:

1. open **Context Settings**;
2. create a named setting;
3. select lorebook entries;
4. order them;
5. choose the setting for the current chat or explicitly choose No Context.

The selection is stored per chat and works with Current SillyTavern Settings as well as saved profiles.

If a referenced book or entry disappears, STMB warns, skips the stale reference, and continues. If the entire Context Setting is deleted, chats referring to it continue without Additional Context until another selection is made.

Context Settings can be duplicated, imported, and exported as `stmb-context-settings.json`.

### 20.5 Prior Side Prompt entry

The current tracker text to revise. It is state, not evidence that all old statements remain valid.

### 20.6 Consolidation sources

Lower-tier entries that are the actual material being grouped and compressed.

### 20.7 Previous higher-tier summary

Canon carried forward during consolidation. It is not a source to rewrite.

### 20.8 Correct ordering by workflow

Ordinary Memory:

```text
Memory prompt
Additional Context
Previous Memories
Current scene transcript
```

Side Prompt:

```text
Side Prompt instructions
Prior entry
Previous Memories
Additional Context
Scene text
Response Format
```

Consolidation:

```text
Consolidation prompt
Previous higher-tier summary
Selected lower-tier source entries
```

Prompts should label target material and reference-only material clearly.

---

## 21. Prompt Architecture, Built-in Summary Prompts, and Authoring Rules

STMB has three main structured generation systems plus several focused auxiliary workflows.

### 21.1 Ordinary Memory generation

STMB expects one JSON object:

```json
{
  "title": "Short scene title",
  "content": "The memory text",
  "keywords": ["keyword1", "keyword2"]
}
```

Rules:

- return only the JSON object;
- use the exact keys `title`, `content`, and `keywords`;
- `keywords` must be a JSON array of strings;
- keep the title short and readable;
- use concrete retrieval terms;
- place any desired Markdown inside the `content` string;
- escape quotation marks correctly.

STMB can repair some fences, trailing commas, think tags, wrappers, or minor malformed output, but prompts should never depend on recovery.

A strong Memory prompt states:

1. the desired memory style and level of compression;
2. continuity-relevant information to preserve;
3. filler, OOC, or unsupported material to omit;
4. the exact JSON schema.

Weak prompts specify style but not structure, ask for analysis instead of a final object, blur previous context with the current scene, or use abstract keywords.

### 21.2 Built-in Summary Prompts and choosing one

These presets are for ordinary Memory generation only. They do not control Consolidation, Side Prompts, or Compaction. A profile selects one under **Memory Creation Method**. **Summary** is the ordinary fallback/default when a profile does not specify another preset. Built-in means supplied by STMB; it does not mean every preset runs or that all of them are equally suitable for one chat.

There is no universal best prompt, because detail, readability, retrieval quality, and token cost pull in different directions. The practical short answer is:

- **Best starting default for most users: Summary.** It is balanced, general-purpose, and a good first test with a new model.
- **Best for continuity-heavy long-running roleplay: Comprehensive.** It applies the strongest filtering, causality, continuity, and keyword guidance, but asks more of the model and can produce a larger structured Memory.
- **Best when saving context tokens matters most: Minimal.** It is intentionally brief and will lose nuance.
- **Best for separate real-group or Narrator character books: Group and Character.** Use them together through the profile's separate group/character prompt setting; they are targeting prompts, not competing general-purpose styles.

| Built-in prompt | Best used for | Main trade-off |
|---|---|---|
| **Summary** | Most solo chats and first-time setup. Produces detailed chronological narrative prose with important events, interactions, developments, revelations, outcomes, and concrete retrieval keywords. | Preserves more detail than a token-minimal user may need, but is simpler and less demanding than the most structured presets. |
| **Comprehensive** | Long-running, continuity-sensitive stories where causal chains, character dynamics, established facts, key exchanges, unresolved threads, and disciplined keywords all matter. It explicitly filters incidental detail and improves keyword construction. | Has the longest and most demanding instructions. Use a capable instruction-following model and allow enough response tokens. |
| **Summarize** | Users who prefer a highly scannable Markdown record divided into Timeline, Story Beats, Key Interactions, Notable Details, and Outcome. | Bullet-heavy output can read more like reference notes than a natural memory and may repeat facts across headings. |
| **Synopsis** | Scenes where preserving nearly every significant beat, interaction, detail, and outcome matters more than compactness. | Intentionally long and comprehensive; it is one of the least suitable choices when lorebook or context budget is tight. |
| **Sum Up** | A chronological narrative beat record with a visible scene heading and timeline, but less sectional overhead than Summarize or Synopsis. | Provides less explicit separation between events, character dynamics, facts, and continuity state. |
| **Minimal** | High-volume chats, inexpensive archival coverage, or setups where Memories must consume very little context. Produces a brief two-to-five-sentence Memory. | Important motives, emotional shifts, causality, and minor continuity details can be lost. |
| **Northgate** | Creative-writing users who want a coherent third-person, past-tense literary record emphasizing actions, emotional shifts, development, and significant dialogue. This community style is credited to Northgate on the SillyTavern Discord. | Optimizes for readable narrative rather than maximum compression or clearly separated reference categories. Unlike most general presets, its built-in text does not explicitly exclude OOC material, so review it when OOC is common. |
| **Aelemar** | Major plot scenes and emotionally consequential character moments that should remain understandable as a standalone record even if the source scene is unavailable. This community style is credited to Aelemar on the SillyTavern Discord. | Requires at least 300 words and is deliberately detailed, so it is unsuitable for aggressive token saving. Its built-in text also does not explicitly exclude OOC material. |
| **Group** | The shared or omniscient Memory Book in a real group, or the omniscient target in a multi-book workflow. It preserves group decisions and state while keeping actions, emotions, and knowledge attributed to the correct member. | Do not use it as an individual character's Memory; it intentionally focuses on shared group continuity. |
| **Character** | One character-focused Memory Book in a real-group or multi-character workflow. It records what that character did, knew, felt, learned, concealed, misunderstood, or was affected by. | It intentionally omits scene material that is irrelevant to the target character and restricts unsupported private knowledge. |

For a new installation, use **Summary** until generation and retrieval are working reliably. Then change only the prompt and compare several Memories from similar scenes. Prefer **Comprehensive** when omitted causality, continuity state, or weak keywords are the problem; prefer **Minimal** when Memory size is the problem. Changing prompts cannot compensate for a weak model, truncated output, poor scene boundaries, or incorrect retrieval settings.

The exact built-in text may be recreated for the current SillyTavern locale. Recreating built-ins removes local edits to those built-ins but should not delete unrelated custom presets. Duplicate or export a modified built-in before recreating it.

### 21.3 Multi-character prompt targeting

When separate group/character prompts are enabled, STMB marks the request target as:

- `group` for a canonical real-group or omniscient Narrator Memory;
- `character` for one individual character-book version.

The prompt should explicitly use the target perspective without inventing knowledge not supported by the scene and supplied context.

### 21.4 Side Prompt authoring

Side Prompts normally return plain text or Markdown. Write them like maintenance instructions, not Memory prompts.

A strong Side Prompt:

- defines one narrow job;
- explains how to use the previous tracker;
- removes stale state;
- imposes stable headings and length limits;
- returns only the final tracker.

### 21.5 Consolidation authoring

Ordinary consolidation requires the schema in Section 17.5. A strong prompt:

- preserves chronology;
- creates the smallest coherent number of summaries;
- assigns every used source through `member_ids`;
- identifies leftovers through `unassigned_items`;
- preserves major changes and unresolved continuity;
- uses concrete keywords.

The dedicated **Regenerate Consolidation** preset is for one replacement summary and is not selectable as the normal consolidation default.

### 21.7 Compaction authoring

The prompt must include `{{ENTRY_CONTENT}}` and should shorten without adding unsupported facts. It should preserve structural wrappers and macros needed by the entry.

### 21.8 Prompt-writing checklist

Before finalizing any STMB prompt, answer:

1. What material is the actual analysis target?
2. What material is reference-only?
3. Does this path expect strict JSON or final plain text?
4. What information must survive for later retrieval?
5. What should be omitted, merged, carried forward, or left unassigned?

Return-format correctness comes before style.

---

## 22. Summary Prompt Manager and Consolidation Prompt Manager

In manager tables and browsing lists, click a sortable heading or its sort button once for ascending order, again for descending order, and a third time to restore the list's usual order. The selected sort remains while the view is open, including after list refreshes. Sorting only changes what you see; it does not change the order used to save or process entries. Action columns, dropdowns, chat messages, and explicitly ordered editing lists have no sort control.

### Summary Prompt Manager

Can create, edit, duplicate, delete, import, and export ordinary Memory prompt presets. Assign a preset through a Memory Books profile.

All ordinary Memory presets must preserve the required Memory JSON schema.

See Section 21.2 for the built-in Summary Prompt selection guide and best-use cases.

### Consolidation Prompt Manager

Controls prompts used to group lower-tier entries into higher-tier summaries and selects the normal default consolidation prompt.

The regeneration-only consolidation preset cannot be used for ordinary consolidation.

### Import and localization behavior

Built-in prompts can be recreated in the current app locale. Back up locally modified built-ins before recreating them.

---

## 23. STMB and Other Extensions

SillyTavern extensions run alongside one another and may read or modify the same SillyTavern data. STMB does not override, disable, or establish priority over another extension. When extension behavior overlaps, the final result depends on the settings and timing of every extension involved.

### 23.1 Shared message visibility

Whether a chat message is hidden is part of SillyTavern's shared message state. It is not state owned exclusively by STMB.

STMB's **Token Saving** settings can hide processed messages after a Memory is saved. Another extension can subsequently reveal those messages, and STMB will not prevent it. Similarly, **Unhide hidden messages for memory generation** may reveal messages while STMB processes or regenerates a selected range.

### 23.2 Presence

The Presence extension and STMB can both change the hidden or visible state of chat messages. If Presence reveals messages that STMB hid, STMB's Token Saving setting has not been erased or ignored; a later action by Presence has changed the same SillyTavern message state.

If you use Presence and want messages hidden by STMB to remain hidden, use Presence's own hidden-message locking feature. Presence currently provides the `/presenceLockHiddenMessages` command for this purpose. Run it for the applicable message range and repeat it as that range grows. Consult Presence's documentation for current command behavior.

STMB does not automatically configure or invoke Presence, and its group-chat participant handling is unrelated to Token Saving.

### 23.3 Regex integration

STMB integrates with SillyTavern’s Regex extension at two stages:

1. **Outgoing/User Input:** transform the assembled prompt before it is sent.
2. **Incoming/AI Output:** clean or standardize the raw response before parsing/saving.

Enable **Use regex (advanced)**, then open **Configure regex** and select one or more scripts for each direction.

Important: STMB’s own selection controls execution. A script selected by STMB can run even when that script is disabled in the Regex extension’s normal interface.

If a selected outgoing script throws an error or is unavailable, STMB stops generation before sending the prompt. This applies to memories and Side Prompts. Incoming script errors retain the existing best-effort behavior.

Use Regex only when the transformation is understood. A bad outgoing rule can corrupt required schema instructions; a bad incoming rule can corrupt otherwise valid JSON.

---

## 24. Lorebook Entry Titles and Character Policy

### 24.1 Title placeholders

Profile title formats can use:

- `{{title}}` — AI-generated title;
- `{{scene}}` — source range;
- `{{char}}` — character/group name;
- `{{groupname}}` — the current group's display name; resolves to `Unknown` outside a group chat;
- `{{present}}` — comma-separated characters present in the scene: individual speakers in a group chat, the scene's selected Active Cast in Narrator Mode, or the current character in a regular character chat;
- `{{user}}` — user name;
- `{{messages}}` — scene message count;
- `{{profile}}` — profile name;
- supported date and time placeholders.

### 24.2 Auto-numbering

Supported numbering tokens include forms such as:

```text
[0] [00] (0) {0} #0
#[000] ([000]) {[000]}
```

STMB assigns sequential, zero-padded numbers according to the chosen format.

### 24.3 Printable Unicode

All printable Unicode characters are allowed in titles, including emoji, accented text, CJK, and symbols. Unicode control characters in U+0000–U+001F and U+007F–U+009F are removed.

Lorebook filenames used by Auto-Create are separately sanitized for filesystem-reserved characters and length.

---

## 25. Job Queue and Retry Controls

The optional queue requires Chat Top Bar / Chat Top Info Bar. When the queue is available, regenerating a Memory, consolidation, or Side Prompt creates a regeneration job; the replacement remains in review until you approve it.

The **Memory Books Jobs** drawer can show:

- queued;
- active;
- completed;
- failed;
- canceled;
- blocked;
- Needs Review.

Jobs that process a chat range show the starting and ending message numbers in their queue rows. The drawer can also cancel active work, reopen review jobs, inspect failures, retry work, and dismiss terminal history rows.

Retry scopes:

- **Retry:** rerun one non-Memory job, such as a Side Prompt or consolidation job.
- **Retry All:** rerun/resume the Memory and associated after-Memory Side Prompt work. If the Memory was already saved, STMB can resume from that result rather than duplicate it.
- **Retry Memory:** rerun/resume only the Memory and intentionally skip after-Memory Side Prompts.

Use Retry All to restore the combined workflow; use Retry Memory when tracker work should not run.

Consolidation saves record a checkpoint in extension settings before writing each accepted summary. A summary and its source-disable changes are saved together. Retry checks the live Memory Book for the checkpoint marker before writing, so a confirmed summary is reused instead of duplicated. After a reload, **Consolidation recovery** in the extension menu lists unfinished checkpoints and offers **Resume** and **Review details**. A changed source, edited summary, duplicate marker, or unconfirmed save is marked **Needs Review** and is never replayed automatically; after checking the Memory Book, **Dismiss after review** removes the checkpoint notice without changing the book. This uses ST's settings and lorebook APIs; it does not provide a server transaction.

Checkpoints store the accepted summary draft, generated keywords, source IDs and fingerprints, and save options in ST extension settings so a reload can resume the exact candidate. Keep settings backups as private as the Memory Books themselves.

Without Chat Top Bar, STMB still performs its normal workflows but lacks the queue UI.

### Deferred last-processed progress

The last-processed marker records the highest chat message already covered by a saved Memory. It supplies the boundary used for subsequent Memory ranges and automatic threshold counting; it is not the configured threshold itself. When the source chat is loaded and idle and validation succeeds, STMB updates and verifies the marker automatically.

Pending updates are not limited to switching chats. An update can also be deferred while the current chat is generating a reply, saving, or editing a message, when source-message or marker validation fails, or when the automatic marker save cannot be verified. When the source chat is open and idle, STMB automatically retries pending updates that still pass validation, verifies the saved marker, and clears the resolved records without a popup. Reopening the source chat also triggers this recovery. Conflicts or failed saves still open the recovery popup; STMB does not repeatedly retry a failed recovery during the same visit. Discard keeps the existing marker, so subsequent Memories may cover messages already summarized by the saved Memory.

When a queued Memory finishes after its source chat is no longer open, the Memory is still saved to its Memory Book. STMB records the last-processed marker update in `extension_settings.STMemoryBooks.pendingProgress` instead of fetching and rewriting the inactive character or group chat. Already-queued jobs can finish; new manual and automatic base-memory requests for that chat wait until its pending updates are applied or explicitly discarded. Other chats remain usable.

Clicking the pending-update notification or the main panel's **Pending progress updates (N)** button opens the management popup, including after refreshing or disabling Chat Top Bar. The popup explains what the marker does and why saved Memories remain intact while an update is pending. For another chat, **Reopen chat and update marker** switches to that character or group chat and applies its pending updates using the validated, verified save path in one click. The file must still exist, and STMB checks that the intended chat is loaded before updating it. It does not switch chats without this click. If validation fails after reopening, the records remain available for review in the now-active chat.

For the active chat, **Apply** remains an explicit manual override: it displays **Processing…**, runs `/stmb-set-highest <pending message number>` in the affected chat, and removes the pending records from settings before displaying **Done**. It uses the command's normal manual-marker behavior and range clamping, without comparing message contents or attachments or reading the chat back. **Later**, Escape, or closing the popup preserves the records. **Discard pending update** requires confirmation and leaves saved lorebook memories untouched.

Each pending record contains a chat reference, operation/job identity, target message index, original marker state/revision, chat integrity identifier, and SHA-256 fingerprint of the source message text and identity fields. Attachment fields are not read or fingerprinted. It does not persist conversation text. Appended messages and hide/unhide changes are allowed; edits, deletions, changed identity, manual marker changes, or rollback can make an update unsafe. Those checks apply to automatic marker updates. Explicit Apply uses the slash command even if the original fingerprint or marker revision no longer matches; Later preserves the pending update and Discard removes it. Explicit chat/character rename events remap pending references; missing or unrecognized references remain available for review and discard.

Pending records are saved using ST's settings API and verified by reading settings back, with a shared confirmation limit of 60 seconds by default. A settings failure leaves the update in memory. Use Apply in the affected chat to run the marker command, or Discard pending update to remove the pending record. There is no separate settings-save retry button. There is no browser recovery backup: refreshing before a successful settings save can lose an unpersisted update. If settings cleanup fails after Apply, the pending record remains available; clicking Apply again reruns the command and retries cleanup without generating another Memory. Explicit Apply relies on the command’s normal save behavior; automatic updates still verify the saved marker.

This removes STMB's separate inactive-chat replacement write. ST's normal current-chat save still writes a complete chat, and concurrent settings saves from other tabs/devices are not transactional. The change does not identify the cause of previously reported chat loss or guarantee protection from all core/other-extension save races.

---

## 26. Visual Feedback and Accessibility

STMB provides visual states for scene controls, including inactive, selected, valid range, in-scene, and processing states. Exact colors depend on the SillyTavern theme.

Accessibility support includes:

- keyboard navigation;
- focus indicators;
- ARIA attributes;
- reduced-motion behavior;
- mobile-friendly controls.

When teaching from a screenshot, describe the visible icon and label rather than relying on a specific color.

---

## 27. Settings Map and Current Settings Reference

This section is the settings map. It identifies where each user-facing STMB configuration control is located and what it controls. It also lists the important saved and one-run controls in specialized interfaces. One-time content fields used only to create a particular Clip, Compaction, or preview are documented in their workflow sections rather than repeated here.

The common starting path is:

**magic-wand Extensions menu beside the chat input → Memory Books**

All paths below begin in the **Memory Books** main panel unless they explicitly say **SillyTavern**. A control may be hidden or disabled when it does not apply to the current chat, provider, profile, or storage mode.

Scopes used below:

- **Global:** applies throughout STMB unless a narrower setting overrides it.
- **Per chat:** stored for the current chat or group.
- **Per character:** follows the character card across compatible chats.
- **Per profile/template/setting:** stored in that reusable object.
- **Per run:** affects only the operation currently being prepared.

### 27.1 Main panel: storage, chat mode, and active profile

| Setting | Location | Scope | What it does |
|---|---|---|---|
| **Enable Manual Lorebook Mode** | **Current Lorebook Configuration** | Global mode; book choice is per chat | Stops using the normal chat-bound lorebook as STMB's automatic target and requires a Memory Book to be selected for the current chat. It cannot be enabled with Auto-Create Lorebook Mode. |
| **Selected manual Memory Book** | **Current Lorebook Configuration → manual lorebook controls**; visible in Manual Mode | Per chat | Chooses the main Memory Book that receives Memories for this chat. In Narrator Mode this is the omniscient book. |
| **Group-character Memory Book assignments** | **Current Lorebook Configuration → group-character rows**; visible in a real group using Manual Mode | Per chat | Assigns a Memory Book to each real-group member. STMB injects the current native speaker’s assigned book; STLO integration is optional. The canonical group book may also be assigned and then stores both group and character-focused entries. |
| **Character Memory Book lock** | Lock icon beside a character's Memory Book assignment | Per character | Keeps that character card assigned to the same Memory Book across compatible Manual Mode chats. Unlock before changing the assignment. |
| **Narrator Mode** | **Current Lorebook Configuration**; normal non-group chats only | Per chat | Uses the selected manual book as an omniscient Memory Book and enables declared fictional cast members with their own unique books. Manual Mode and an omniscient book are required. |
| **Manage Narrator Cast** | Under **Narrator Mode**; also available from the Active Cast drawer | Per chat | Adds, renames, retires, restores, and assigns unique Memory Books to declared Narrator characters. |
| **Auto-create lorebook if none exists** | **Current Lorebook Configuration** | Global | In Automatic Mode, creates and binds a lorebook when the chat has none. It cannot be enabled with Manual Mode. |
| **Lorebook Name Template** | Directly below **Auto-create lorebook if none exists** | Global | Names auto-created books. Supports `{{char}}`, `{{user}}`, and `{{chat}}`. It is used only while Auto-Create Lorebook Mode is enabled. |
| **Memory profile selection** | **Memory Profiles** selector | Per run | Chooses the profile for the next Memory and for the adjacent profile actions. This selection alone does not change the saved default. |
| **Set as Default** | **Memory Profiles → Profile Actions** | Global default | Makes the selected profile the default used by automatic Memories and other workflows unless a confirmation, Side Prompt override, or workflow-specific choice selects another profile. |
| **Memory Title Format** | **Memory Profiles → Memory Title Format**, or **Profile Actions → Edit Profile** | Per profile | Formats new Memory entry titles and optional numbering with the listed title macros. The main-panel control edits the default profile's format; **Edit Profile** changes the selected profile directly. |

### 27.2 General Settings

Open **Settings → General Settings** in the main panel.

| Setting | Scope | What it does |
|---|---|---|
| **Always use default profile (no confirmation prompt)** | Global | Skips the normal pre-generation confirmation window. Required for non-interactive catch-up; independent warnings and enabled previews can still appear. |
| **Automatically accept detected participants in future** | Global | Stops asking for real-group participant confirmation and accepts STMB's detected participant set for later Memories. |
| **Show memory previews** | Global | Opens an editable review before saving generated Memories and applicable Side Prompt output. |
| **Show consolidation previews** | Global | Opens review controls for generated consolidation candidates before they are committed. |
| **Show notifications** | Global | In Archive Lore, controls all routine progress/info and success toasts through the private notification owner. Warnings, failures and pending-save recovery notices always remain visible. Collection completion dialogs and save previews are separate. The collection completion dialog is the sole success announcement for a memory and its after-memory side jobs, including retries; per-side and aggregate success/queue toasts are suppressed even when notifications are enabled. Errors and recovery warnings use the same Archive-styled notification layer. Notifications default to on. |
| **Show floating Clip button when text is highlighted** | Global | Shows the floating scissors control after selecting chat text. |
| **Memory boundary indicator** | Global | Shows neither control, the processed-boundary divider, the draggable jump button, or both. |
| **Allow scene overlap** | Global | Permits a selected scene range to overlap message IDs already represented by an existing Memory. |
| **Refresh lorebook editor after adding memories** | Global | Refreshes an open lorebook editor after STMB writes entries so the new content appears immediately. |
| **Copy Memory Books when branching** | Global | Gives a native chat branch independent copies of its active unlocked chat-bound or manual Memory Books. Character-locked books remain shared by design. |
| **Auto-rollback after message deletion** | Global | Enables coordinated rollback when deletion or truncation intersects already processed chat material. It is disabled by default. Ordinary message edits and swipes do not trigger it. |
| **Apply auto-rollback to branches/checkpoints** | Global; Auto-rollback option | On the first opening of a branch or checkpoint, rolls back Memories beyond its retained messages. Requires independent copies of every active Memory Book; otherwise it skips the rollback. |
| **Update last message ID processed** | Global; Auto-rollback action | Moves the processed checkpoint to the end of the newest surviving Memory, or clears it when none survives. |
| **Delete last Memory** | Global; Auto-rollback action | Deletes every invalidated Memory selected by the rollback scope and its linked copies. Memory and consolidation deletion is irreversible. |
| **Restore previous Side Prompts** | Global; Auto-rollback action | Restores each unchanged affected Side Prompt to its latest exact saved before-state. Only one rollback level is retained. |
| **Default for solo chats** | Global | Selects the Side Prompt Set inherited by solo chats after a Memory. An empty selection uses individually enabled after-Memory Side Prompts. |
| **Default for group chats** | Global | Selects the Side Prompt Set inherited by real group chats after a Memory. An empty selection uses individually enabled after-Memory Side Prompts. |
| **Max Response Tokens** | Global | Overrides the maximum output length for STMB generation. Increase it when otherwise valid JSON is cut off; `0` leaves the normal provider/SillyTavern behavior available as the fallback. |
| **Token Warning Threshold** | Global | Shows a confirmation warning when the estimated input request exceeds the threshold. It does not change the model's context limit. |
| **Default Previous Memories Count** | Global | Sets the normal default of 0–7 prior Memories supplied as continuity context for a new Memory. A run can override it in **Advanced Memory Options**. |
| **Use regex (advanced)** | Global | Enables STMB's own regex-processing selection. These selections are separate from whether the underlying SillyTavern regex script is generally enabled. |
| **Configure regex… → Outgoing scripts** | Global | Selects scripts STMB runs on material before sending it to the generation provider. |
| **Configure regex… → Incoming scripts** | Global | Selects scripts STMB runs on returned material before parsing and saving it. |

#### Memory Auto-Rollback inside General Settings

**Auto-rollback after message deletion** is a master preference. Its three action checkboxes are independently selectable, enabled by default, and visually disabled while the master switch is off. Existing installations therefore do not begin deleting anything merely by upgrading.

**Apply auto-rollback to branches/checkpoints** is off by default. When enabled, STMB applies the selected actions the first time an eligible branch or checkpoint is opened, including existing child chats. Checkpoints are handled when opened, not when created. STMB uses the child chat's current message count as the first omitted message index, so a Memory ending at the last retained message remains intact while Memories crossing or following that boundary are eligible. Completion is recorded for that child and boundary, and changing settings does not repeat a completed rollback.

When branch/checkpoint rollback deletes a Memory, it also unhides the retained messages in that Memory's source range after the Memory Books save successfully. For example, branching at message 36 with a Memory covering 33–44 deletes that Memory from the copy and unhides messages 33–36. This does not depend on the unhide-before-generation preference. Already completed child rollbacks are not automatically repeated after an upgrade; use `/unhide 33-36` to repair that example in an existing branch.

When ordinary message deletion automatically removes a Memory, STMB also unhides the surviving messages from that Memory's original source range after saving the Memory Books. For example, if a Memory covers messages 31–60 and messages 50–60 are deleted, messages 31–49 are unhidden. For a middle deletion, retained messages after the deleted interval are mapped to their new indices. **Affected only** restores surviving source messages from the removed overlapping Memories; **Full rollback** also restores surviving source messages from the newer Memories it removes. Dependent consolidations do not extend these unhide ranges. This requires **Delete last Memory** and does not depend on the unhide-before-generation preference. Manual lorebook-entry deletion does not trigger this restoration.

Pending ordinary-deletion unhide ranges are saved with the Memory Book changes and retried when that chat is reopened or before its next rollback. STMB checks a fingerprint of the surviving chat prefix before retrying. Appended messages and hide/unhide changes do not block recovery, but changed or shifted source messages do. In that case, STMB warns that manual review is needed and discards the unsafe pending record without unhiding its messages, allowing later rollbacks to proceed. Valid pending records in other Memory Books remain eligible for recovery. If saving the cleanup fails, STMB reports the failure and retains the record for another attempt. Conversation text is not stored in the record. Memories removed before this behavior was added cannot be reconstructed automatically.

Pending unhide ranges are saved in the same Memory Book writes as the deletions. If switching chats or an error interrupts unhiding, reopening the child with branch/checkpoint auto-rollback enabled retries those saved ranges, even though the deleted Memories no longer exist. Retrying may repeat already completed unhide commands; the recovery records are removed only after every range completes in the intended chat.

Branch/checkpoint rollback requires isolated copies of every active Memory Book. When **Copy Memory Books when branching** is disabled or a shared/locked book cannot be isolated, STMB skips rollback and reports the reason to avoid changing the parent chat's data. Copy or rollback failures and canceled consolidation confirmations remain eligible for a later opening.

Auto-rollback reacts only to message deletion or truncation, including the deletion phase of response regeneration. It does not react to an ordinary edit or swipe. STMB tracks the actual message identities in each chat because SillyTavern's deletion event value does not reliably identify a middle deletion.

For a tail deletion, every Memory whose stored source range intersects the removed suffix is affected. For a deletion in the middle of a chat, STMB asks for one of three choices:

- **Full rollback** deletes the affected Memory and every newer Memory.
- **Affected only** deletes only overlapping Memories, preserves newer Memories, and shifts their stored ranges, relevant Side Prompt checkpoints, and the processed checkpoint by the deletion count. This deliberately leaves a permanent gap in Memory coverage.
- **Cancel** makes no Memory Books changes.

Rollback uses exact `STMB_chatId`, source-range, and canonical/link metadata across available Memory Books. A canonical group or Narrator Memory and all discoverable linked copies are one deletion unit. Missing canonical copies, ambiguous legacy entries without enough chat identity, malformed ranges, or incomplete consolidation dependencies stop the entire rollback and produce repair guidance; STMB does not guess ownership.

When **Delete last Memory** is selected, STMB preflights every direct and transitive consolidation parent in each affected Memory Book. One combined confirmation lists the consolidations that must be deleted. Canceling that confirmation cancels checkpoint, Memory, and Side Prompt changes as well. Approval deletes the consolidation ancestors, re-enables each existing direct source that was disabled by a deleted consolidation and clears its `disabledBySummaryId` backlink, then deletes the selected base Memories. Entries disabled independently by the user are not enabled.

Before saving, STMB rechecks complete lorebook fingerprints. Lorebooks are written through their normal serialized write lanes in sorted order, and unchanged pre-write clones are retained for compensating saves if a later book fails. Chat checkpoint metadata is changed only after every lorebook write succeeds. Queued work for the chat is canceled before preflight; active non-queued Memory creation is allowed to finish before rollback proceeds.

Side Prompt rollback uses version-2 regeneration snapshots. Each snapshot records whether the entry existed, its exact prior state without an older rollback snapshot, source chat/range, and a fingerprint of the state STMB wrote. If the rolled-back run created the entry, rollback deletes it. If the current entry no longer matches the saved fingerprint, STMB assumes a user or later run changed it and leaves it alone. Version-1 snapshots still support regeneration but are not safe enough for rollback and are skipped with a warning. A successful restore consumes the snapshot, so that Side Prompt cannot be rolled back a second time until it runs again. If several Memories are rolled back together, only the latest available before-state for each Side Prompt can be restored; information introduced by older rolled-back runs may remain.

#### Token Saving inside General Settings

These controls are lower in the same **General Settings** popup under **Token Saving (Hide/Unhide Messages)**.

| Setting | Scope | What it does |
|---|---|---|
| **Auto-hide messages after adding memory** | Global | Chooses no automatic hiding, all processed messages through the latest Memory, or only the range used by the latest Memory. Hiding is reversible and does not delete messages. |
| **Messages to leave unhidden** | Global | Keeps this many recent messages visible when auto-hiding, preserving overlap near the Memory boundary. `0` hides through the applicable scene end. |
| **Unhide hidden messages for memory generation** | Global | Runs the equivalent of `/unhide X-Y` for the source range before STMB compiles it. The selected auto-hide mode determines what is hidden again after a successful save. |

### 27.3 Automatic Memories and consolidation reminders

Open **Settings → Automatic Memories** in the main panel.

| Setting | Scope | What it does |
|---|---|---|
| **Auto-create memory summaries** | Global | Enables automatic `/nextmemory`-style Memory creation. With no processed baseline, current STMB can begin at message 0; a first manual Memory remains recommended for setup validation and a deliberate starting boundary. |
| **Auto-Summary Trigger** | Global | Chooses whether automatic Memory creation is triggered by message count or token count. |
| **Auto-Summary Token Threshold** | Global | Sets the token count that triggers automatic Memory creation when the trigger is **Tokens**. |
| **Auto-Summary Interval** | Global | Sets how many messages make up the normal automatic cadence when the trigger is **Messages**. |
| **Auto-Summary Buffer** | Global | Excludes this many newest messages from an otherwise ready automatic range so generation happens slightly behind the live conversation. |
| **Prompt for consolidation when a tier is ready** | Global | Shows a yes/later prompt when a monitored tier reaches its saved eligible-source minimum. It never silently performs consolidation. |
| **Auto-Consolidation Tiers** | Global | Chooses which target tiers are monitored for readiness prompts. The minimum for each tier is saved in **Consolidate Memories**. |

#### Memory reminder notifications

Automatic-memory reminder controls appear only in **Automatic Memories**. Manual-memory reminder controls appear in both **General Settings** and **Automatic Memories**, backed by the same global preferences. Both reminder toggles default to **off**. In Archive Lore their informational toasts also respect **Show notifications**; standalone Memory Books retains its independent reminder behavior.

- **Turn on reminders for automatic memories** applies while **Auto-create memory summaries** is enabled. Its configurable interval X defaults to **10 messages**. The first reminder is due at **Auto-Summary Interval + Auto-Summary Buffer + X** unprocessed messages, with repeats every X additional messages. For example, interval 50, buffer 2, and X = 10 first reminds at 62 unprocessed messages, then 72, 82, and so on if checked at those counts.
- **Turn on reminders to make memories manually** applies while auto-create is disabled. Its configurable interval Y defaults to **50 messages**. It first reminds at Y unprocessed messages, then every Y additional messages. Both preferences remain saved when switching auto-create on or off.

Intervals accept positive whole numbers and count **chat messages**, including both user and assistant messages, using the existing last-processed Memory boundary. Automatic reminders remain message-based even when generation uses a token threshold. Checks run after assistant replies and when memory processing becomes idle; generation, pending progress, and an explicit auto-summary postponement suppress new reminders. A delayed reminder starts its repeat interval from the actual notification count.

Reminder toasts have a close button and stay visible until dismissed. Repeats do not stack while a reminder is visible. Notification checkpoints are saved per chat, so reloading does not immediately repeat a delivered reminder. A changed processed boundary or reminder configuration resets the relevant schedule; deleted messages rebase repeat checkpoints. Changing chats, changing the boundary, or disabling/switching the active reminder mode clears the visible reminder. These reminders do not create memories or change automatic generation thresholds.

### 27.4 Profile editor

Choose a profile under **Memory Profiles**, then open **Profile Actions → Edit Profile**. These settings are **per profile** unless noted otherwise. The built-in **Current SillyTavern Settings** profile intentionally locks fields that SillyTavern controls.

| Setting | What it does |
|---|---|
| **Profile Name** | Names the reusable STMB profile. The built-in profile name is locked. |
| **API/Provider** | Chooses current SillyTavern routing, a supported provider, a Custom OpenAI-compatible connection, or Full Manual Configuration. |
| **Use this connection profile** | For **Custom OpenAI-Compatible API**, uses either the active SillyTavern Custom connection or one named Custom connection. Its saved URL and secret are used while the STMB **Model** remains the model override. |
| **Skip structured output and use plain-text completion** | Stops sending a structured-output schema when a provider rejects it. The selected prompt must still make the model return STMB's required valid JSON. |
| **Use ST's ChatCompletionService** | Uses the selected ST Connection Manager profile with STMB model and temperature overrides. Without a selected connection profile, uses the existing ChatCompletionService route. Unavailable to Full Manual profiles. |
| **Chat Completion Preset** | Optionally applies a SillyTavern Chat Completion preset when no ST Connection Manager profile is selected. Otherwise, the connection profile supplies the preset. |
| **Model** | Supplies the exact model ID for this profile. **Current SillyTavern Settings** instead reads the model active in SillyTavern. |
| **Temperature** | Sets generation randomness for this profile. **Current SillyTavern Settings** instead reads SillyTavern's active temperature. |
| **Use reverse proxy** | Passes SillyTavern's configured reverse-proxy details for supported providers; in Full Manual Configuration the secret field is labeled as a proxy password. |
| **API Endpoint URL / API Key** | Supplies a separate direct endpoint and credential only for **Full Manual Configuration**. Prefer a connection configured and tested in SillyTavern for normal use. |
| **Memory Creation Method** | Selects the Summary Prompt preset used for ordinary Memory generation. Prompt content is managed in **Settings → Summary Prompt Manager**. |
| **Use separate group and character prompts in group chats** | Uses distinct prompt presets for the group Memory Book and character-focused Memory Books. |
| **Group Summary Prompt / Character Summary Prompt** | Selects the two presets used when separate group/character prompting is enabled. |
| **Memory Title Format** | Controls title text, macros, and automatic numbering for Memories produced by this profile. |
| **Activation Mode** | Saves new entries as **Normal** keyword activation, **Constant**, or **Vectorized**. |
| **Insertion Position** | Chooses where a generated entry is inserted relative to Character, Example Messages, Author's Note, or a named Outlet. |
| **Outlet Name** | Names the target Outlet and appears only when **Insertion Position** is **Outlet**. |
| **Insertion Order** | **Auto** derives order from the Memory number; **Manual** uses a fixed value; **Reverse** counts down from a starting value and is intended only for Outlets. |
| **Prevent Recursion** | Prevents the generated entry's content from triggering other lorebook entries during recursive scanning. |
| **Delay Until Recursion** | Prevents the generated entry from activating in the first scan pass. Leave it off when nothing else can begin recursion. |
| **Also include** | Legacy-profile compatibility only. Older profiles may show ordered lorebook references here; current configuration uses per-chat **Context Settings** instead. |

The active SillyTavern provider, model, temperature, connection preset, and reverse proxy are configured in SillyTavern's own connection controls, not in STMB. The **Current SillyTavern Settings** profile reads those live values.

### 27.5 Context Settings

Open **Settings → Context Settings** in the main panel.

| Setting | Scope | What it does |
|---|---|---|
| **Additional Context for this chat** | Per chat | Selects one named Context Setting, explicitly saves **No Context**, or leaves the choice unset so STMB can prompt when migrated context requires a decision. |
| **Context Setting Name** | Per Context Setting | Names a reusable Additional Context collection. |
| **Additional Context entries and order** | Per Context Setting | Selects lorebook entries to send as stable reference material and determines their order. Missing entries are warned about and skipped. |

**New**, **Duplicate**, **Delete**, **Import JSON**, and **Export JSON** manage Context Settings; they do not change generation behavior until a setting is selected by a chat or Side Prompt.

### 27.6 Trackers & Side Prompts

Open **Settings → Trackers & Side Prompts** in the main panel.

| Setting | Location and scope | What it does |
|---|---|---|
| **After-memory side prompt mode for this chat** | Manager main screen; per chat | Uses the matching solo/group default, explicitly uses individually enabled after-Memory prompts, or selects one named Side Prompt Set for this chat. |
| **Side Prompt Set Name** | **New Set** or edit a set; per set | Names a reusable ordered group of Side Prompt runs. |
| **Side Prompt / Row Label / Macro Values** | Side Prompt Set row; per set | Chooses the template for a row, gives the row an optional display/title label, supplies literal or set-level runtime macro values, and uses row order as execution order. |
| **Power / Run now** | Manager row; per template | Power enables the side for automatic and manual runs. Run now starts one side with no range-input dialog. |
| **Run automatically after memory** | Side Prompt editor; per template | Runs the template after a successful Memory, subject to the chat's Side Prompt mode or selected set. |
| **Prompt / Response Format** | Side Prompt editor; per template | Defines the instruction and optional output structure. Both fields may use supported Side Prompt macros. |
| **Side Prompt save location** | Side Prompt editor; per template or per chat | Saves output to the normal Memory Book or another chosen lorebook. When changed, STMB asks whether the choice applies only to this chat or to the template going forward. |
| **Lorebook Entry Keywords** | Side Prompt editor; per template | Sets comma-separated activation keywords. New records use the side name as their title. |
| **Activation Mode / Insertion Position / Outlet Name** | Side Prompt editor; per template | Controls activation and placement for the Side Prompt's lorebook entry. |
| **Insertion Order / Order Value** | Side Prompt editor; per template | Uses automatic Memory-number ordering or a fixed manual order value. |
| **Prevent Recursion / Delay Until Recursion / Ignore Budget** | Side Prompt editor; per template | Applies the corresponding SillyTavern lorebook-entry recursion and budget flags. |

### 27.7 Prompt managers

| Setting | Location | Scope | What it does |
|---|---|---|---|
| **Summary Prompt name and prompt text** | **Settings → Summary Prompt Manager → New Preset** or edit | Per preset | Defines a reusable ordinary-Memory prompt. A profile uses it only after its **Memory Creation Method** or group/character prompt selection points to that preset. |
| **Default consolidation prompt** | **Settings → Consolidation Prompt Manager → Set Default** | Global | Selects the normal prompt preselected by **Consolidate Memories**. Regeneration-only and group-only presets cannot be selected. |
| **Consolidation Prompt name and prompt text** | **Settings → Consolidation Prompt Manager → New Consolidation Preset** or edit | Per preset | Defines reusable consolidation instructions. The dedicated regeneration and group presets are restricted to those workflows. |

### 27.8 Compaction defaults

Open **Settings → Compaction** in the main panel. The Compaction Profile chooses the STMB profile used for individual entry compression. The saved Compaction Prompt is editable and can be reset to its built-in default. Prompt contents and existing profile selections are unchanged by the removal of Topical Clips.

### 27.9 Consolidate Memories controls

Open **Consolidate Memories** from the buttons at the bottom of the main panel. This interface mixes saved defaults with one-run choices.

| Setting | Scope | What it does |
|---|---|---|
| **Source Memory Book** | Per run | Shows the Memory Book currently being consolidated and lets you select a different available book. Changing it reloads the eligible-entry list without changing the chat's manual or chat-bound Memory Book configuration. |
| **Target tier** | Per run | Chooses the higher tier to create and therefore the immediately lower eligible source tier. |
| **Consolidation Prompt** | Per run | Selects the prompt for this consolidation; it initially uses the default from the Consolidation Prompt Manager. |
| **Maximum entries per pass** | Per run | Limits how many lower-tier entries are sent in one analysis pass. |
| **Token Budget** | Per run | Sets the approximate input budget used to batch this consolidation. |
| **Number of automatic summary attempts** | Per run | Limits repeated analysis passes used to obtain usable assignments and summaries. |
| **Saved minimum eligible entries** | Global, saved separately for each target tier | Sets when the chosen tier is considered ready. It also controls that tier's automatic readiness prompt. |
| **Activation Mode / Insertion Position / Outlet / Insertion Order / Recursion Settings** | Global consolidation-entry defaults | Controls how newly consolidated entries are saved. These are separate from ordinary Memory profile entry settings. |
| **Disable selected source entries after creating summaries** | Per run | Disables successfully consolidated sources after commit so higher-tier summaries can replace them in retrieval. It does not delete them. |
| **Selected source entries** | Per run | Chooses which eligible lower-tier entries are processed. Unchecked entries are left untouched. |

### 27.10 Related SillyTavern World Info settings

These controls are outside STMB, in SillyTavern's World Info/lorebook settings, but they affect whether saved Memories are retrieved during ordinary chat generation.

| Setting | What it does |
|---|---|
| **Match Whole Words** | Controls keyword boundary matching. Off is a common starting point for flexible Memory keywords. |
| **Scan Depth** | Controls how much recent text is scanned for lorebook activation. A relatively high value such as 8 is a common starting point. |
| **Max Recursion Steps** | Limits recursive World Info activation. Approximately 2 is a common starting point. |
| **Context percentage / lorebook budget** | Limits how much context lorebook entries may occupy. Increase it only in balance with the model's total context and other prompt material. |

These are recommendations, not hard requirements; see Section 10 for retrieval diagnosis.

---

## 28. Slash Command Reference

### Memory commands

```text
/creatememory
```

Create a Memory from the currently marked scene.

```text
/scenememory X-Y
```

Set the inclusive range and create a Memory, for example `/scenememory 10-15`.

```text
/nextmemory
```

Create a Memory from the message after the highest processed boundary through the current eligible end.

```text
/stmb-catchup interval=x start=y end=z
```

Process an existing long chat in consecutive chunks.

### Side Prompt commands

```text
/sideprompt "Name" {{macro}}="value" [X-Y]
/sideprompt-set "Set Name" [X-Y]
/sideprompt-macroset "Set Name" {{macro}}="value" [X-Y]
/sideprompt-on "Name" | all
/sideprompt-off "Name" | all
```

### Processed-boundary commands

```text
/stmb-highest
/stmb-set-highest <N|none>
```

### Emergency stop

```text
/stmb-stop
```

Stops all in-flight STMB generation everywhere, including Side Prompts. Work already committed remains saved.

---

## 29. Troubleshooting by Stage

### 29.1 Extension/UI did not load

Symptoms:

- Memory Books missing from the magic-wand menu;
- chevrons missing;
- no floating Clip button after selection.

Checks:

1. extension installed and enabled;
2. page reloaded;
3. character/group chat open;
4. wait up to ten seconds;
5. expand message actions;
6. inspect console only after those checks.

### 29.2 No scene selected

Both **►** and **◄** are required for a marked scene. Verify Current Scene in the panel.

If the range overlaps an existing Memory, choose another range or enable Allow Scene Overlap.

### 29.3 No valid Memory Book

Automatic Mode:

- bind a lorebook to the chat; or
- enable Auto-Create.

Manual Mode:

- select a main manual book;
- repair a deleted selection;
- unlock a broken character lock before changing it.

Real multi-book group:

- every required member needs a valid assignment;
- the group book may be reused as a character book;
- if STLO is installed, verify its optional activation and ordering rules.

Narrator Mode:

- Manual Mode must be enabled;
- an omniscient book must be selected;
- every declared member needs a unique non-omniscient book.

### 29.4 AI failed to produce a valid Memory

Check in this order:

1. provider/model/profile are valid;
2. response was not truncated;
3. maximum response tokens are sufficient;
4. selected prompt still requires exact JSON;
5. schema was not corrupted by Regex;
6. provider supports the selected structured-output mode;
7. try Skip Structured Output only if the provider rejects schemas;
8. try a more instruction-following model before rewriting the prompt;
9. click **Raw response from AI** in the persistent error notification to inspect the captured provider response and use the manual JSON correction interface when available.

Common causes include code fences, commentary, a missing key, keywords not being an array, refusal text, or cut-off output.

### 29.5 Memory saved but messages disappeared

They were probably auto-hidden. Change Token Saving settings. Hidden messages are not deleted.

### 29.6 Automatic Memories did not run

Check:

- Auto-create memory summaries enabled;
- enough messages beyond the highest processed boundary;
- interval plus buffer requirement met;
- no postpone checkpoint still active;
- valid Memory Book available;
- no other Memory job currently blocking the trigger;
- current chat not switched during work;
- group generation finished before the trigger is expected.

A first manual Memory is recommended but not technically required in the current version.

### 29.7 Memory exists but does not activate

Check:

- correct book active;
- entry enabled;
- relevant keywords;
- activation mode;
- budget;
- recursion and Delay Until Recursion;
- STLO routing if used;
- World Info inspection/logs.

Do not regenerate the Memory until retrieval has been tested.

### 29.8 Entry was sent but ignored

This is model-use behavior. Possible responses:

- make the Memory shorter and more explicit;
- improve insertion position/priority;
- reduce competing context;
- use an OOC reminder;
- choose a model that follows supplied context more reliably.

### 29.9 Side Prompt did not run

See Section 16.18. In particular, a selected set suppresses individually enabled prompts outside that set.

### 29.10 Consolidation did not prompt

Verify:

- readiness prompt enabled;
- target tier selected for monitoring;
- enough eligible source entries exist;
- sources are not already disabled/ineligible;
- the saved minimum count for that tier is met.

### 29.11 Regeneration button disabled

Hover or inspect the stated reason. Common causes:

- entry predates required snapshot metadata;
- source chat/range unavailable;
- source entries missing or wrong tier;
- active parent consolidation blocks a lower source;
- original sequence number cannot be determined;
- Side Prompt template deleted.

### 29.12 Branch did not copy books

Check:

- Copy Memory Books when branching was enabled before branch creation;
- it was a native SillyTavern branch;
- source books existed and could be loaded;
- chat was not switched during copying;
- the branch was not previously marked completed/failed;
- locked books were intentionally preserved rather than copied.

### 29.13 Narrator Mode cast is wrong

Check:

- Active Cast selection before generation;
- whether the message was a continuation that merged cast metadata;
- whether a swipe restored older cast state;
- whether the scene contains legacy untagged messages requiring confirmation;
- whether the declared character was retired;
- whether each character book still exists.

---

## 30. FAQ

### Do I need vectors?

No. Keyword activation is sufficient and is generated automatically. Vectors are optional.

### Should Memories use a separate lorebook?

Usually yes for organization, budgeting, reuse, and diagnosis, but it is not mandatory.

### Does STMB delete messages?

No. It can hide processed messages from active context.

### Can I use STMB entirely manually?

Yes. Mark scenes and create Memories only when desired.

### Can automatic Memories create the first Memory?

Yes in current STMB. With no processed baseline, it begins at message 0 once the interval plus buffer is met. A manual first run is still recommended to verify setup and choose the desired starting boundary.

### Does consolidation run automatically?

No. STMB can prompt when a tier is ready, but the user confirms and reviews the operation.

### Can one real group use one Memory Book?

Yes. It is the recommended starting setup and does not require STLO.

### When are separate real-group character books useful?

When individual continuity, knowledge, speaker-specific retrieval, or character-focused summaries justify the extra setup and AI requests.

### Is Narrator Mode the same as Group Chat Mode?

No. Group Chat Mode reads separate SillyTavern character-card authors. Narrator Mode manually declares fictional characters written by one Narrator card.

### Does Narrator Mode require STLO?

No for its active-cast retrieval path. It does require Manual Lorebook Mode, one omniscient book, and unique per-character books.

### Are linked copies synchronized?

No. They are linked for origin/consolidation metadata, not continuous mirroring.

### Why should Delay Until Recursion usually be off?

If no other lorebook entry starts recursion, a delayed Memory entry may never activate.

### What should a user do after the first successful Memory?

Verify entry retrieval, then enable automatic Memories, choose interval/buffer, enable token hiding, and add Clips or a narrowly defined Side Prompt only when needed. Use Consolidation after enough Memories exist.

---

## 31. Compatibility, Migration, and Current Historical Notes

This section preserves only history that affects current use.

### Current baseline

- Current documented release: v8.5.0, August 1, 2026.
- SillyTavern requirement: 1.14.0 or later.
- Narrator Mode was added in v8.5.0.
- Branch book copying, Side Prompt regeneration, and character Memory Book locks were added in v8.4.0.
- Multi-character real-group Memory distribution arrived in v8.0.0.
- Additional Context moved from profiles to reusable per-chat Context Settings in v7.0.0; older profile context is migrated.
- Topical Clip was added in v6.10.0.
- Compaction and Clips were added in v6.6.0.
- Side Prompt Sets and per-prompt targets were added in the v6.4–v6.5 period.
- Consolidation became a multi-tier Arc-through-Epic system in v6.0.0; older Arc metadata is migrated.
- Job Queue integration was added in v6.8.0 and remains optional.
- Current profile defaults use Delay Until Recursion disabled unless a user/profile explicitly changes it.

### Existing Memories from older versions

Only entries with the `stmemorybooks` flag and required metadata are recognized as STMB Memories. Use the supplied lorebook converter for older entries that predate current metadata.

### Removed functionality

The old bookmark feature was removed from Memory Books in v4.0.0 and split away from the core extension. Do not teach Memory Books bookmark controls as current behavior.

### Localized built-ins

Built-in prompts can be regenerated according to the active SillyTavern language. Back up customized built-ins before recreation.

### Import behavior

Side Prompt import is additive. Existing prompts are preserved; imported key conflicts are renamed rather than overwriting the existing prompt.

---

## 32. Developer and License Notes

Memory Books uses Bun for bundling/minification.

Progress operations use `PROGRESS_TIMEOUT_MS` in `constants.js`, measured in milliseconds and set to `60_000` (60 seconds) by default. It limits settings save confirmation and read-back together, chat reads, chat metadata saves, and Apply's wait for an idle chat. Edit the constant and rebuild to change it; this is a source configuration, not a settings control.

```sh
bun run build
```

Install the repository’s pre-commit build hook with:

```sh
bun run install-hooks
```

The hook builds before commit, stages build artifacts, and aborts if the build fails.

Memory Books is Copyright © 2024–2026 Aiko Hanasaki and licensed under the GNU Affero General Public License v3.0. Modified versions must preserve applicable notices, identify modifications, and comply with AGPL source-availability requirements.

---

## 33. Compact Diagnostic Decision Tree

```text
User says “Memory Books is not working.”
│
├─ Is the menu/control visible?
│  ├─ No → installation/loading/UI checks.
│  └─ Yes
│
├─ Can a scene be selected?
│  ├─ No → expand message actions; set both chevrons; inspect overlap.
│  └─ Yes
│
├─ Is there a valid effective Memory Book?
│  ├─ No → bind, auto-create, select manual, or repair multi-book bindings.
│  └─ Yes
│
├─ Does generation return valid complete output?
│  ├─ No → profile, provider, output tokens, JSON schema, Regex, model.
│  └─ Yes
│
├─ Does the entry exist in the intended book?
│  ├─ No → save/rollback/permission/job failure.
│  └─ Yes
│
├─ Does SillyTavern activate and send it later?
│  ├─ No → keywords, activation mode, book binding, budget, recursion, STLO.
│  └─ Yes
│
└─ Does the model use the supplied entry?
   ├─ No → model compliance, placement, competing context, entry clarity.
   └─ Yes → workflow is functioning.
```

---

## 34. Minimum Recommended Teaching Sequence

For a new user, teach only this sequence first:

1. Open the magic-wand menu and find Memory Books.
2. Use Automatic Mode with a bound book or enable Auto-Create.
3. Select Current SillyTavern Settings.
4. Expand message actions and mark a short complete scene with **►** and **◄**.
5. Create and preview one Memory.
6. Open the Memory Book and verify the saved entry.
7. Verify that the entry can activate later.
8. Enable automatic Memories and choose interval/buffer.
9. Enable auto-hide only after explaining that hidden messages are not deleted.
10. Introduce Clips, then Side Prompts, then Consolidation only when the user has a concrete need.

Do not begin with custom prompts, Full Manual endpoints, multiple character books, Regex, or consolidation unless the user’s actual problem requires them.

---

## 35. Final Concept Summary

Memory Books is an external continuity pipeline built on SillyTavern lorebooks:

```text
Select or schedule chat material
→ generate a structured representation
→ save it with retrieval metadata
→ optionally hide processed transcript
→ let SillyTavern retrieve relevant entries later
```

The system works best when:

- scenes are coherent;
- prompts clearly distinguish target from reference context;
- JSON workflows return exact schemas;
- keywords are concrete;
- Memory Books are deliberately assigned and activated;
- long-running trackers prune stale state;
- consolidation reduces old detail without erasing continuity;
- users verify retrieval rather than assuming saved means sent;
- advanced multi-book routing is used only when its precision is worth the complexity.
### Side Prompt version history

Enable **새 항목 생성 및 이전 항목 끄기** in **Trackers & Side Prompts** to retain versions for every ordinary side that runs. This single global switch defaults to off; the removed per-template **Save all versions** value is ignored.

Each successful run is kept in its target lorebook as `Title-001 (STMB SidePrompt)`, then `002` and later versions. Existing unnumbered output is adopted as `001` when history is first enabled. Older versions are disabled and the newest is enabled. Versions share a sanitized Side Prompt/chat inclusion group; changing a display name updates that group on a later successful save. Streams are separated by template, chat, resolved title override, and target lorebook.

If the global switch is disabled, STMB updates the newest output in place and keeps the retained history. Regeneration updates its selected entry rather than appending a version. Rollback uses its existing snapshots and enables the newest surviving version after a successful restoration. Ambiguous legacy output is not changed. Failed, blank, canceled, or rejected runs do not create history.

STMB serializes its participating lorebook writes in one browser tab. SillyTavern's existing concurrent-save limitation still applies to other clients and direct editor saves.

Archive Lore overwrite-mode lookup also handles a changed chat ID after import or rename. It first prefers an existing output for the current chat. If absent, it can inherit one unambiguous matching output from the selected lorebook: stamped history must match the character/group, template and title stream; legacy output must match the template and a recognized title. The inherited content is supplied to generation, and the same entry UID is updated with a rollback snapshot. Explicit version creation remains chat-specific. Different macro-resolved titles, ordinary memories and other templates are not adopted. Ambiguous inherited outputs stop the save rather than creating another duplicate. Existing duplicates are not automatically deleted or merged.

### Archive Lore: editor display order

Archive Lore owns the saved custom display order: a new memory or ordinary summary follows the existing ordinary entries and precedes side outputs. Existing ordinary entries retain their display indexes, including manually arranged order; their UID is not treated as a creation timestamp. Side outputs keep their relative display order and move below the ordinary entries as needed. Overwriting a side keeps the same UID. The rule runs in Archive Lore's native memory/side/summary saves and during collection undo, without depending on Lorebook Manager.

The separate side-position repair button has been removed from the native editor because it caused mobile toolbar overflow. No new editor controls are added by this placement policy. Use SillyTavern's built-in **Custom** sorting to view saved display indexes; other explicitly selected sorts such as title or UID still take precedence. Opening a book does not write anything. Existing side placement is maintained on the next Archive Lore memory/side/summary save.

Insertion priority `order`, content, activation and vectors remain unchanged. Valid side rollback fingerprints are refreshed after a display-only move; a fingerprint already invalidated by unrelated edits is never repaired implicitly. Lorebook Manager's former `UID ↑ · 사이드 맨 아래` mode is removed; saved selections of that mode migrate to native Custom.

### Archive Lore: focused retrieval and original-sentence selection

This applies to Archive Lore's separate controller (`lore-controller.js`), in both browser and optional server execution. Dialogue search embeds the latest visible user message separately from a bounded recent context. Question search additionally generates focused questions. Candidate selection reserves half its slots for the latest-user search and, in question mode, a quarter for generated-question search; remaining slots use weighted reciprocal ranks. A soft two-chunk-per-entry limit keeps a long record from crowding out other events, with a fallback when too few distinct records are available. The selected recent-message count still governs the dialogue supplied for AI review; the compact context used for vector search is separate.

The selector returns original unit IDs with priority 3 (direct missing fact or essential continuity constraint) or 2 (indispensable supporting context), plus a short reason. Merely similar scenes and facts already supplied in recent dialogue should be omitted. A review batch accepts at most 24 unique valid selections. Priority 3 is fitted before priority 2 across all batches; supporting context alone is not injected if no direct fact survives. An empty selection is valid. Existing custom prompts remain editable, and legacy ordered `ids` responses remain supported. Only exact untouched prior default prompts migrate automatically.

Embedding chunk text and cache keys retain their existing format. Review reconstructs complete original sentences, repairing time/abbreviation/decimal boundaries without re-embedding stored records. A complete sentence spanning cached chunks is offered once. Very long sentences retain the existing bounded subdivision behavior. No source lorebook content is rewritten.

Diagnostics include the latest-user query, bounded context, per-lane ranks, actual offered candidates, per-selection reasons/priorities, batch counts, and budget exclusions. Candidate membership can differ from the first N fused ranks because of reserved lanes and diversity. These changes improve focus but do not guarantee model relevance; validate with actual RP traces. Update both the extension and optional server copy and restart SillyTavern when using server execution. Server 0.3.3 contains this retrieval change.

### Archive Lore: plain embeddings, attribution context and timing (server 0.3.4)

The search selector now offers **일반 임베딩** (plain embeddings) alongside dialogue and question search. It embeds the bounded recent dialogue, ranks stored non-core chunks by cosine similarity (maximum over query chunks), and injects whole source-sentence groups in descending score order within the candidate and token limits. It never calls a question planner or selection model and requires no completion profile, including on the optional server. Query embedding still uses the configured embedding API. Collection remains an AI operation. Missing document embeddings are reported, not silently generated or replaced by lexical/AI search. Existing cached embeddings remain compatible. Similarity alone does not establish relevance; no score threshold beyond positive cosine similarity is imposed.

For swipe/regenerate recall, the last visible assistant answer being replaced is excluded from both vector queries and AI review. The full saved chat remains unchanged and is still used for stale-snapshot validation. Continuation and manual previews retain the existing answer.

AI modes also review adjacent chunks of candidate entries, keeping entries together within the review budget and overlapping up to eight source units across unavoidable large-entry batch boundaries. This can increase review input/batches but does not add a separate verification AI pass. The selector may return `contextIds` (up to 32 valid source IDs in the same review batch, including connected records in other entries) to preserve a fact's owner, referent, conditions or contrasting counterpart. The final budget keeps the original fact with its required sentences as an atomic group, or omits the group. The same rule is applied when the client re-counts server results with its tokenizer. This is a fidelity safeguard, not a guarantee of semantic correctness. User-authored prompts and legacy `ids` replies still work; legacy replies cannot specify dependencies.

Malformed selection JSON/schema is retried once per batch. A valid empty selection is not retried. API/network errors and cancellation are not retried by this mechanism. Diagnostics retain both attempts. Recent recall displays total preparation time and planner, embedding and selector durations; the generation interceptor records elapsed time through prompt installation. Server processing time and client end-to-end time are separate. These durations exclude subsequent RP answer generation. Diagnostic counts and TXT filtering include plain embedding mode. Update both extension and optional server checkout and restart SillyTavern for server changes.


### Archive Lore: saved connections and prompt recovery

In Archive Lore → Settings, **수집·통합·사이드 AI** selects an existing SillyTavern Chat Completion connection profile for the default collection configuration. Its saved model and credentials are used without changing the active RP connection. Side prompts with explicit connection overrides retain their own settings. Existing manual connection settings remain under the advanced section of the profile editor.

In **통합 프롬프트**, **기본 통합 프롬프트 복원** restores only the shipped `arc_default` prompt and selects it as the default after confirmation; other custom and edited presets are preserved. It does not recover deleted custom text. Korean-named summary and consolidation prompts now receive nonempty IDs, and legacy empty-ID entries can be edited or deleted.


### Archive Lore: collection home and English defaults

The home header keeps the destination Memory Book, collection profile, saved AI connection and next message range visible across tabs. **변경** selects another existing book using the current chat-bound/manual mode; it does not move or delete stored entries. Selecting a collection profile makes it the default for subsequent collection. **편집** and **추가** open native profile workflows.

**지금 수집** (also `/al-collect` without arguments) collects from the saved checkpoint + 1 through the current last message. **범위 지정·지난 대화 수집** remains available for explicit ranges and batches. Successful writes advance the chat checkpoint; reprocessing older ranges does not move it backwards. Failed/cancelled collection does not advance it. A cancelled post-save side task does not undo an already saved memory. Existing pending server progress and rollback handling still apply. If an explicit range skips earlier messages, next collection follows its end; it does not automatically fill earlier gaps.

In the fork, built-in summary/consolidation/side prompt instructions are English, with English saved output requested and Korean UI retained. Existing exact, unmodified stock prompts in the current locale are converted. Edited/custom/imported instructions are preserved. The six migrated Archive Lore side categories remain Relationship, Promises & Agreements, Preferences & Habits, Feelings & Reasons, Relationship Turning Points, and Unresolved Issues & Plans.


### Archive Lore event title format

The title format selector includes **아카이브 로어 · 작중 날짜만** (`{{archiveLoreTitle}}`). Collection and regeneration use only the established fictional date, such as `2029-10-23` or `2029-10-23–2029-10-24`, without a visible sequence number or event description. The exact former Archive Lore preset (`[[000]] {{archiveLoreTitle}}`) migrates automatically; other presets and custom formats remain unchanged. Unknown or invalid dates render as `날짜 미상`, never today's date. This is AI extraction, not a calendar calculation; generated dates should be checked against the source. Native `{{date}}` and `{{time}}` still refer to real-world creation time. Existing stored titles are not renamed.

Date-only memories keep their sequence in `STMB_memoryNumber`, so subsequent collection, regeneration and automatic/reverse insertion order retain their numbering semantics. `order` is insertion priority, not the visible list position, and vectorization does not set this number. Manual insertion order still uses the profile's configured value. No recollection or re-embedding is required for the title-format update.

The fork-only “기본 통합 프롬프트 복원” shortcut has been removed from the consolidation prompt manager. Native built-in prompt recreation and JSON import/export remain available.


Archive Lore collection confirmation (including advanced profile changes) displays the explicitly bound SillyTavern connection profile name and its saved model. It no longer labels such a binding as the current RP model. Unavailable bindings are shown as requiring attention, not as an automatic fallback. This change affects the display only; explicit binding requests still use their saved model and fail without falling back to the RP connection. Temperature remains governed by the existing collection/current-ST temperature setting.

### Archive Lore migrated side-record output

The six migrated side templates use readable English records, not the original standalone extension's JSON delta schema. On load, the fork adapts imported templates marked `archiveLoreSetOnly` when they have no custom response format: exact stock JSON instructions and the obsolete migration adapter are removed, and a complete-record response format is installed. Custom category instructions and explicitly customized response formats are retained. Native Memory Books templates are unaffected.

Relationship uses a short label and preserves supported phase dates. Other categories use factual bullets. Unchanged facts are retained without a no-change scene report; categories without established facts use `Not established.` (relationship: `Undefined`). The next run is instructed to render facts from existing JSON records into readable text. Existing lorebook contents are not rewritten on extension update. The output guard rejects JSON/code fences and recognized no-change commentary before saving, without an extra AI retry. This validates format, not factual accuracy. Explicitly customized response formats do not use the plain-record guard.

Hidden messages: ordinary range collection excludes hidden messages unless **General Settings → Token Saving → Unhide hidden messages for memory generation** is enabled. This existing option executes `/unhide X-Y` before collecting; it changes visibility, rather than reading hidden messages invisibly. Subsequent hiding follows the existing automatic-hide configuration.


### Archive Lore: detailed setting explanations

Archive Lore adds Korean, UI-only explanations for the native collection/profile,
automation/hiding/rollback, prompt, side-record, consolidation/compaction/clip,
context, and search/embedding settings. Dynamic side set rows and range inputs are
covered too. The descriptions explain the role, effect and important distinctions;
they never enter generation prompts or alter a setting's value.

- **Location:** Archive Lore home → Settings → **자세한 설명 표시**. The same
  switch is available in the extension drawer and search settings dialog.
- **Default:** on. The preference is saved as
  `STMemoryBooks.moduleSettings.archiveLoreDetailedHelp` and applies to newly opened
  panels. Visible copies of the switch stay synchronized.
- Off hides optional setting/feature guidance only. Errors, progress, warning
  blocks and destructive-action confirmations remain visible. Native guidance
  carrying warning text/tooltips is retained.
- Native controls and their event listeners are preserved. A single child-list
  observer handles newly mounted/rebuilt setting panels; it ignores chat content,
  its own helper nodes and text-only streaming mutations. There are no timers or
  network requests for help.
- `npm run test:fork` checks static native-control guidance coverage; run
  `npm run test:fork:help` with the same Playwright runtime variables as
  `test:fork:browser` for native template/profile and search-dialog checks at
  320px, 390px and desktop widths. These check persistence, synchronized toggles,
  input preservation, warning visibility and duplicate-free dynamic updates.

### Archive Lore: settings persistence and post-save embedding

Native main/general/automatic dialogs now remember their last displayed/handled
control values. Refreshing or closing an old parent submits only edits made in
that dialog, preserving settings saved by a nested profile/settings editor. Live
native change handlers still own validation and saving; an unblurred edit is
flushed before opening another editor. Title controls are treated as a pair.
Custom titles accept the same nonempty formats as the native profile editor,
including `[0]` and `[00]`. Switching the active collection profile retains its own
title format instead of copying the preceding profile's form value.

Number discovery recognizes the rendered native numbering forms (`[000]` →
`001`, `[[000]]` → `[001]`, parentheses, braces and hash prefixes). Full numeric
story dates and times are excluded from fallback number discovery and regeneration
number extraction. A date-only imported title does not advance the counter to the
next year. Existing titles are not renamed; explicit numbering still determines
the next number, or 1 when no numbered memories exist.

**Search/embedding settings → 검색·주입 → 기억 저장·수정 후 자동 임베딩** defaults
on, and explicitly disabling it survives reloads. It requires search to be enabled
and valid embedding credentials (and the server plugin when server mode is on).
A connected book's save/update event schedules indexing after native work and RP
generation finish. Consecutive side-record saves coalesce. Only changed/missing
chunks of active nonconstant entries require embedding calls; constant entries
are already included directly. Failed requests leave saved memories intact and
can be retried with **남은 임베딩**. Enabling the switch alone does not backfill old
missing vectors. After native migration, search follows current native book
bindings instead of unioning an obsolete migration book snapshot.

Validation: `npm run test:fork`; `node tests/archive-lore-settings-save.mjs` uses
real native templates and change/save handlers with a stubbed ST host to test
nested saves, profile switches, custom titles and general/automatic setting
serialization. It uses the same Playwright runtime variables as the layout tests.
These are regression checks, not a live provider/Termux or every-feature parity
certification.


### Archive Lore: mobile controls, side automation and embedding status

The collection-profile heading now keeps **편집 / 추가** beside its title, with
its selector and optional explanation underneath. **현재 수집 프로필의 AI 연결**
is a shortcut for the same connection binding in the selected collection profile;
it is not an additional independent RP connection.

The side manager provides **기억 수집 후 사이드 프롬프트 자동 실행**. This switch
is stored in the current chat's scene metadata and defaults on for existing chats.
Turning it off skips automatic after-memory side work, including retry scheduling,
without deleting records or changing each template's enabled/trigger settings.
Manual side work remains separate. Already-started memory
jobs use their originating settings snapshot. Version management is independent:
new versions require both global version management and the template's save-all-
versions option; otherwise the latest record is updated.

**검색·주입 확인** shows completed/eligible lorebook entries and remaining entries,
for example **104/105 완료 · 남은 임베딩 1개**. An entry counts as complete only when
all its current chunks have vectors. Constant and disabled entries are excluded.
Opening this panel checks the count but does not itself start embedding. A failed
count check displays an error rather than zero remaining. Count refreshes coalesce
and run when work completes, not once for every chunk. Closing the panel removes
its subscriptions and does not cancel running work.

Server job-status requests (`/jobs/get`) allow 60 seconds and retry transient
network/timeout failures at most twice, after 1 and 2 seconds. This is a status-
request timeout, not a limit on the AI generation job. Retries use the same job ID;
an accepted job remains cancellable if status requests fail. No replacement job
is automatically submitted. Permanent errors are not retried. These changes do
not establish the cause of a particular Termux/server stall.

Validation includes unit tests for partial vector completion, persisted side
switches and skipped after-memory work, retry limits and chat-change protection;
the browser layout fixture checks mobile widths and larger text, profile action
placement, embedding counts and subscription disposal. Live provider and Termux
behavior still requires verification in the user's installation.


### Archive Lore: immediate home, shared destinations and appearance (2026-11-08)

The main wand menu now renders from settings, scene endpoints and saved progress.
It does not await scene compilation/tokenization, preset-file initialization or
manual-group filter reconciliation before displaying. The selected-scene token
estimate is loaded when its section is expanded. Profile instructions remain editable through the collection profile editor.
Late detail responses are ignored after closing, switching chats/profiles or
replacing the content. Collection still runs its full validation and compilation.

Open **설정 → 로어북 연결·테마** in the Archive Lore home. Save destination/color changes
with **적용**. These are persistent extension settings, not chat metadata:

- **기존 메모리북 연결 방식** (default): preserves native chat/manual bindings,
  character locks and existing migration/search behavior.
- **채팅 로어북 따라가기**: follows the current chat's ST lorebook binding.
- **캐릭터의 월드 로어북 따라가기**: follows the solo character's primary world
  lorebook. A new chat with that character uses the same book. An absent binding
  or a group chat does not silently fall back to a different book.
- **지정한 월드 로어북 계속 사용**: uses one explicitly selected existing world
  lorebook across chats and characters. No new chat binding is required.

Explicit routes govern native collection, automatic collection, catch-up,
canonical memory lookup, tier counts, side-record defaults, review defaults and
Archive Lore retrieval. Explicit group/narrator member books remain additional
native destinations; side-record per-prompt overrides retain their native meaning.
Missing/unreadable routed books fail validation instead of auto-creating or
silently falling back to a chat book. Applying a route does not overwrite ST's
chat/world bindings. A manual character lock must be released before choosing an
explicit route. Destination changes are blocked during collection/search work.
A shared book shares stored memories; each chat still has its own collection
checkpoint. Existing memories are not moved or merged when changing this setting.

The three-tab Archive Lore home is the only available main layout. Old `archiveLoreLayout` values are ignored and cleared during settings validation. The storage destination, palette, profiles, chat progress and lorebook records are preserved.

Archive Lore palettes: **실리태번 기본**, **로즈**, **라벤더**, **세이지**,
**미드나잇**. Colors are scoped to extension popups and notifications.
Update the extension and reload the page for the rebuilt native bundle. This
change requires no new server-plugin version.

Validation covers persistent/character/chat routing, missing-book rejection,
explicit member destinations, constant-time endpoint previews, relocated control
and event preservation, palette persistence, mobile widths and stale lazy-load
results. Browser checks use a host-style fixture; live provider/Termux latency is
not simulated and no fixed opening time is promised.

#### Palette contrast correction

Custom palettes now own complete foreground/background pairs for inputs, native
selects, Select2 controls and action buttons (including Apply and the popup footer
Close button). Scoped overrides handle host styles that force white control
backgrounds with `!important`; inherited text fill and shadows cannot make these
controls white-on-white. Rose, Lavender and Sage use pastel action fills with dark
text. Midnight keeps its dark surface, adds dark input backgrounds with light
text, and uses blue action fills with dark text. Hover and keyboard focus remain
visible; disabled controls retain their disabled state and subdued appearance.
Text-only navigation remains transparent. Default ST continues inheriting the
host theme.

The browser regression fixture tests all four custom palettes against forced
light and dark host control styles, including footer buttons, input text fill,
hover, focus, disabled state, default-theme isolation and at least 4.5:1 normal
text contrast for the tested action and input pairs. Only extension CSS changes
are required for this correction; update the extension and reload the page.


#### Archive-only home

The screen selector, original-layout footer, extra-tools section, and 원본 메모리북 drawer are removed. Applying destination or palette changes still awaits popup teardown before reopening the Archive home. A late callback cannot close an unrelated home.

Settings keeps the needed storage/manual/narrator controls under **로어북 생성·인물 설정**, and provides profile export/import/delete actions. **저장된 기억 → 대기 중인 저장 확인** retains pending-save review. The existing controls and handlers are reused; internal source controls stay hidden for shared settings persistence and never expose a second UI.

`npm run test:fork:layout-switch` now checks Archive-only startup with a saved original preference, relocated controls and listeners, repeated repaint, palette save, and close/reopen behavior at 320/390/1000 px.

### Archive Lore: event recall and pre-injection latency (2026-11-08)

- Question search now asks distinct English retrieval questions, matching the
  default archive summary language and preserving event qualifiers such as the
  first occurrence. Exact previous default question/selection prompts migrate
  to revision 4; user-edited prompts remain unchanged.
- AI-assisted search reserves up to a quarter of candidate slots for distinct
  records matching at least two informative query terms. Common names alone
  cannot reserve these slots. Vector searches fill the remaining slots, and the
  selector still decides whether any retrieved text belongs in the next reply.
  Embedding-only mode remains cosine-only. Stored document embeddings and their
  cache keys are unchanged; re-embedding is not required.
- Selector requests retain every offered source sentence, date/title, order and
  unit ID but use short entry aliases and omit repeated book paths and source
  fingerprints. Batches use this smaller representation for their size estimate.
  Original entry IDs and source provenance are restored through validated unit
  IDs, including dependent context during client token fitting. Every candidate
  batch is still reviewed; no speculative early-stop or extra concurrent AI
  requests are introduced. A question plan containing no questions returns core
  context without running vector searches or selection requests.
- Selection defaults ask for original conditions, actual actions and outcomes
  together, distinguish original events from subsequent reports and preserve
  source chronology. This improves available evidence but does not guarantee an
  RP model will follow it or eliminate invented details.
- Read-only recall/maintenance previews no longer reload books or emit book-edit
  notifications on completion. Repeated identical server progress messages do
  not rewrite the full persisted job. Collection and maintenance writes retain
  their synchronization and persistence behavior.
- Diagnostics include compact-selection batch/token counts and a
  `server.result-received` event before synchronization/token fitting. Recall
  timings include `clientStages` for restore, input preparation, submission,
  polling, polling sleeps, synchronization, stale-chat validation and token
  fitting. These distinguish server processing from later client delays; do not
  interpret cross-device timestamps as a precise latency measure when clocks
  are not synchronized.

Update both the extension and the server-plugin checkout, restart SillyTavern,
and refresh the browser. Server plugin version **0.3.8** includes these changes.

#### Memory selection emphasis

Search settings include a collapsible **기억 선별 중점** section with five optional,
independently selectable aspects: 애정·감정 (affection/emotions), 의미·관계 변화
(meaning/relationship changes), 약속·경계 (promises/boundaries), 취향·반응
(preferences/reactions), and 구체적 장면 (concrete scene details). The default is
an empty selection, retaining the existing automatic selector request. Clearing
all choices restores that behavior. These preferences are global search settings,
separate from side-record collection categories.

`selectionFocus` stores allowlisted, deduplicated IDs (`affection`, `meaning`,
`boundaries`, `preferences`, `details`). Empty choices preserve the previous
planner, search ranking, selector request and recalled-record formatting. They
still allow relevant emotional facts. Common response guidance remains active even with no aspects selected.

With choices enabled, question mode uses its existing planner call (one to six
questions), prioritizing the current request with concretely related checked aspects
as optional background, not mandatory extra questions. Dialogue mode adds one context-bound supplementary search;
a single-question plan also receives this supplementary query. Question mode requires at least one nonblank question, including for ordinary actions and scene transitions. Questions may explore useful related experiences, recorded feelings, preferences and agreements without requiring that the next reply be impossible without them. The planner must not assume a past event exists. Empty or otherwise invalid plans are retried once; a second invalid response reports an error instead of silently skipping retrieval. No dialogue-search fallback is used. The selector may still return no relevant facts.
Supplementary query embeddings can add latency; no extra AI completion is added.
Prompt revision 9 replaces only the exact previous built-in question text and preserves
custom prompts. The compact planner prioritizes the latest scene, avoids repeating
sufficiently supplied facts, and does not assume future developments or treat newly
occurring events as archived history. Its status-search supplement seeks later changes
only when a past event or obligation's status matters now. One question remains valid;
the one-to-six validation and original-memory review/injection limits are unchanged.
At most a third of candidate slots are reserved for aspect search; the remaining
slots retain direct-request coverage. Saved documents and embeddings are unchanged.

The original-unit selector keeps custom prompts and essential event context,
attribution, chronology, conditions, refusals and negation. It reports allowlisted
`focusMatches` and prioritizes supported reasons or turning points over repetitive
examples. Cross-batch ordering groups matching events within each fact priority.
No category is mandatory, and relevance to the current request remains primary.

A separate `archive-lore-guidance` prompt applies common memory-use instructions
in every retrieval mode, regardless of selected aspects. In dialogue/question
mode, checked aspects add specific directions for present actions and dialogue. It discourages recapping retrieved events,
listing past examples or repeatedly narrating comparisons with the past merely to
demonstrate recall. It asks the model to mention the relevant memory when the user
asks about the past or the current conversation needs it, without imposing a length
limit on that mention. It preserves character/user agency and avoids invented
feelings, guessed elapsed years or treating temporary past agreements as permanent.
Question generation, search and selection rules are unchanged by this response-style
instruction. It is explicitly labeled as instructions, not historical
facts, and never becomes saved memory. The guidance and recalled text share the
existing injection-token cap (core remains separate as before). If no evidence is
selected, no guidance is injected; if guidance would crowd out all facts, it is
omitted. Server results are re-budgeted with the client's tokenizer while retaining
required context. Changing focus/mode during recall rejects stale results.

Plain embedding mode retains cosine retrieval without a planner or selector and
disables focus controls without deleting saved choices. It receives only the common
response guidance, with the same combined token cap. Diagnostics record choices, supplementary queries,
selection matches, separate prompt slots and token totals. The recall preview shows
response guidance separately. All prompt slots are cleared on cancellation/change.

Update both extension and server-plugin checkouts, restart SillyTavern to load
server plugin **0.3.10**, and reload the browser. Selection and final response remain
model-dependent. Offline regression tests verify requests, candidate coverage,
budgeting and injection wiring; they do not measure live provider latency or prove
that an RP model will follow every instruction.

#### One-time legacy history reset (server 0.3.14)

After updating both checkouts, restart the server and reload the extension.
Before accepting work for an authenticated user, the plugin empties only that
user's `archive-lore-server/diagnostics/`, `jobs/` and `backups/` directories.
All pre-update history is removed regardless of age, including interrupted jobs,
unapplied maintenance drafts, malformed files and orphaned backup copies. Source
chats, lorebooks, settings and embedding vectors are preserved. The reset reads
directory entries rather than parsing potentially large history bodies.

`legacy-history-reset-v1.json` is written atomically after successful cleanup;
subsequent restarts preserve new records and use the bounded retention below.
Failure prevents service initialization and leaves cleanup retryable. Child
symlinks are unlinked without following targets; linked history directories are
rejected. The authenticated `/status` call triggers cleanup even from the home
screen when server mode is enabled, before any old jobs are loaded.

On page initialization, the obsolete browser `archive-lore-diagnostics` database
is deleted. No replacement database is created. Older tabs may block deletion;
close them and reload. Previously downloaded files are outside managed storage.
No cleanup occurs on a device until the updated extension is loaded.

Regression tests cover first-run deletion, repeated-start preservation, malformed
history, symlink confinement, authenticated startup and simulated IndexedDB
upgrade/blocked-tab lifecycle; they do not substitute for an Android browser test.

#### Bounded history and foreground polling (server 0.3.13)

`diagnosticsDetailed` defaults to false. Debug-enabled execution keeps only a
single transient list of 10 diagnostic stages. There is no diagnostic history
retention on disk, no detailed-body mode and no background diagnostic persistence.

Server jobs plus their backup folders share a 100 MiB budget and the
same age/count limits. Expired completed/interrupted jobs, unapplied drafts and
their job-specific backup folders are removed. Active jobs and the current
writer/result are protected, so one in-flight or latest oversized item can
temporarily exceed the budget. Cleanup also applies to old files created before
this version. It never deletes source chats, worlds, vectors or unrelated files.
There is no background timer when the extension/server is not being used.

Server polling wakes immediately on a visible/focus/pageshow/online event and
cleans up listeners on timeout or abort. This does not prevent the operating
system from suspending a browser. Long poll waits include a `server.poll-delay`
record. Input preparation reports `server.input-stage` for chat save, collection
profile, search profile and snapshot creation. Chat saving and original-source
validation still run; an unmeasured save delay is not assumed fixed.

Outgoing server snapshots keep every current message's full `mes`, `name`,
`send_date`, `is_user`, `is_system` and `original_avatar`, excluding historical
swipes and unrelated extension payloads. Source fingerprints remain identical.
Both extension and plugin must be updated, followed by server restart and page
reload. New defaults apply without requiring users to change settings.

#### Diagnostic export and completed-job memory (server 0.3.12)

Completed jobs retain only small history summaries in RAM. The original input,
result and maintenance draft remain on disk and are loaded when requested;
request-ID replay, draft application and source validation remain intact. On
restart, old jobs are also reduced to summaries instead of retaining every chat
snapshot. Successfully persisted diagnostic snapshots no longer stay in the
diagnostic module's fallback memory map.

The dashboard requests `/logs/list`, which reads only the compact JSON header
before `events` (at most 64 KiB per file). Diagnostic listing/export does not
initialize job history. `/logs/export` filters by the current chat and selected
mode, then streams complete diagnostic files in 64 KiB chunks with HTTP
backpressure. The browser downloads a Blob instead of parsing and re-stringifying
all server events. The legacy `/logs` URL streams the same JSON array for older
clients. Empty chat keys return no logs. Export itself neither deletes nor
truncates files; the later retention/reset policies above govern their lifetime.
Server dashboard rows show headers; TXT includes events.

Regression coverage includes 80 MiB of diagnostic bodies plus 80 MiB of stored job
inputs processed in a Node child with a 64 MiB heap; exported bytes are verified
by SHA-256. This verifies the bounded history/export paths, not a particular
Android device's overall RAM usage or unrelated extensions. Both the extension
and server-plugin copies need updating; restart SillyTavern and reload the page.

#### Completed-job recovery without a selected chat (server 0.3.11)

The home/recent-chats screen does not restore server jobs. A chat identity requires
both a selected character/group and a chat ID; a leftover ID is insufficient.
Restoration filters returned job summaries to the current chat key. The server
also treats an explicitly empty chat key as an empty list, not all chat histories.
This prevents startup/dashboard refreshes from reopening completed tasks belonging
to an old imported chat and reporting ENOENT while the user is elsewhere.

Completed collection/index history remains readable when its original chat file
is missing (including after rename). The response sets `sourceChatMissing` and
returns no hide flags; the client skips synchronization and repeated recovery for
that job during the session. Stored jobs, lorebooks and chats are not rewritten or
deleted. Other read/parse failures still surface, and new work still requires a
valid source chat. Update both checkouts, restart ST, and reload the browser.


#### Resource usage update (server 0.3.15)

Progress snapshots no longer duplicate the complete chat and provider preset payload on every status update. They retain chat identity, review settings (without embedding keys), results, hidden ranges and maintenance drafts. Restarted unfinished jobs remain interrupted; they are not automatically replayed. Draft preview/apply and completed result recovery remain supported. Existing historical files expire under the existing retention policy. The browser vector hot cache retains at most 128 vectors and approximately 4 MiB of numeric/key data; evictions reload stored vectors without requesting embeddings. Persistent vectors and lorebook entries are not removed.

#### Last collection undo and native save integrity

The collection pane and original-layout extra tools include **직전 수집 되돌리기**.
The confirmation lists the exact source range and lorebook entries to delete or
restore. It removes new memories/new side outputs, restores overwritten side
records from their existing version-2 regeneration snapshots, rewinds the
collection checkpoint when appropriate, unhides that range and saves the chat.
It also clears the current retrieval injection. A catch-up operation targets its
last saved range, not the complete catch-up batch. Chat source text is never
deleted. Side-only runs with usable snapshots and legacy Archive Lore collection
receipts are supported; missing snapshots, edited side records, ambiguous repeated
ranges, incomplete linked copies and dependent consolidations stop the operation.
Older records without creation timestamps use their source-range order as a
fallback, so review the displayed range before confirming.

The operation reads fresh books, checks for changes under book write lanes and
compensates completed writes on a subsequent write failure without overwriting an
intervening edit. A small `archiveLorePendingCollectionUndo` receipt is committed
with each changed book. If chat progress/visibility saving fails, the next click
resumes completion rather than deleting an earlier collection. Receipts are removed
after completion; no full-chat backup or unbounded undo history is introduced.
Existing side snapshots retain only their immediately previous state, not an
unlimited multi-step undo chain. Cross-client writes still lack server-side CAS.

Undo also retires pending progress updates for the undone chat/range, waiting for
settings persistence before removing its retry receipt. Merely invalidating these
updates leaves the collection gate closed. Hidden messages are checked after the
unhide command; a silent command failure retains the receipt for retry.

Both layouts provide **수집 복구·초기화**. The default preset recovers only the
collection checkpoint, pending cursor updates and message visibility. Independent
checkboxes control those actions; the first-message number applies only to cursor
and visibility operations. Memory and side-record deletion are unchecked by default.
A second preset selects all identifiable collection data for this chat and starts
at message 0. Expand the memory/side lists to exclude individual entries. Side
records are generated outputs, not the side-prompt templates or their settings.
The book files, chat text, manual entries, other chats and every unselected entry
are preserved. Entries with uncertain chat ownership are listed as excluded.
Legacy entries without chat identity are not guessed from matching text alone.

Deletion shows a second confirmation listing the exact entries and the chosen
cursor/pending/visibility actions. Linked copies and dependent summaries must be
explicitly selected together; incomplete or mixed-chat dependencies stop the plan.
The operation uses fresh-book conflict checks and compensating multi-book writes.
A `kind: reset` receipt in each changed book survives failures after deletion, so
reopening recovery or last-collection undo finishes the same pending operation
without deleting additional entries. No operation deletes or recreates a book file.
If there are no saved entries or the checkpoint exceeds retained ranges, ordinary
undo opens this recovery dialog rather than deleting an earlier collection. A
missing destination must be replaced before recollection. Network errors are not
treated as missing books, and active work or changed chat/source data stops writes.

Native narrative saves in this fork now stage changes and check the HTTP response
before updating cache/progress or running after-memory sides. The direct memory
path reloads the book under its write lane before inserting, preserving side or
other edits made while the model was generating. Overwrite-mode side outputs now
receive stable template/chat identity; unique older identity-bearing outputs can
be recovered after a template rename. A story memory is never adopted solely
because its title matches a side template. Explicit version-history settings
remain honored. These fixes do not change custom summary prompts or independent
retired interval-side triggers, and do not establish the cause of a particular missing
summary without its execution data.

Update the browser extension and reload. This change needs no additional server
plugin protocol update. Automated coverage includes actual native write paths,
undo confirmation/cancellation, partial failures, retry completion, chat/source
changes, legacy receipts and unrelated-entry preservation. Browser engine and
live provider behavior are not claimed by these host-mocked tests.


### Archive Lore: manual and after-memory side prompts

Archive Lore no longer runs side prompts on message-count intervals. The after-memory dispatcher runs only templates with the after-memory trigger enabled, within the selected set when one is chosen. The chat switch controls these after-memory runs; manual runs remain available. Incoming messages and idle-job notifications cannot dispatch sides.

Archive Lore side updates use only the current run's compiled dialogue and that side record's prior content. After-memory updates use the just-collected scene. Manual updates use dialogue since that side's checkpoint, with the existing 200-message cap. Saved story memories are not loaded or appended, including when a template has a legacy previous-memory count. Existing explicit additional-context selections remain unchanged.

The update prompt preserves existing facts and wording, applies only changes supported by the current scene, and returns the complete updated record. A fact's absence from the current scene is not grounds for removal. Manual side and side-set refreshes with no new dialogue use an empty scene and preserve the prior record rather than compiling an inverted range. Queued retries retain the captured dialogue; legacy saved-story attachments are ignored. Existing records change only after a successful generated response is saved.


### Side record write modes and message visibility

Each side template selects `settings.sideWriteMode`: `continue` (the existing incremental behavior and default) or `refresh` (current state only). Continue reads the prior record and selected scene, preserves established history and reflects supported additions or changes, then returns a complete updated record. It does not concatenate the old text verbatim. Refresh also returns a complete replacement, but removes clearly fulfilled/canceled promises, resolved problems, superseded states and past narration without current relevance. It retains active commitments, enduring facts, necessary current consequences and unresolved or uncertain items. It can clean clearly obsolete facts even when no new dialogue is supplied, without assuming that silence means resolution. Neither mode rereads the entire chat history. The distinction is what information is retained, not whether the saved field is replaced.

Unset settings and the previous `append`/`update` values map to `continue`; pruning requires an explicit `refresh` selection. Already queued requests from the earlier version finish using their snapshotted instructions, so stop and re-run such a request to apply a changed mode. Version-history settings remain separate. Explicit preview edits are supported. Concurrent changes to a side target block a stale save and preserve the newer record.

Auto-hide runs after a memory is saved, not merely when its settings are changed. The keep count is reserved at the end of the collected scene. The settings action “저장된 수집 구간에 숨기기 지금 적용” can apply the current mode and count to an already collected range without requesting another AI summary. Hiding uses the host visibility/save function and verifies message flags. Failures are reported separately from successful memory storage. A failed hide/save is retried once immediately while the same chat remains active. If both attempts fail, a warning is shown and the pending save remains retryable even when the in-memory flags already look hidden. Successfully saved, already-hidden ranges are skipped, and a changed chat prevents hiding in a different chat.

### Home status and collection completion popup

The home screen keeps its existing destination, profile selection/edit/add and AI
connection controls. Two read-only status labels below the next collection range
show retrieval activation and the number of pending lorebook embedding entries.
Opening this screen only reads existing embedding presence; it never requests new
embeddings. Progress notifications do not repeatedly scan the books.

A completion popup opens after a saved collection and its after-memory side jobs
finish, even when the home is closed. It stays open until the user presses Close;
there is no timeout, backdrop dismissal or Escape dismissal. The home contains no
result card. Embedding status can continue updating inside the open popup without
closing it. Each result is shown once per browser session. Later results wait
while a completion popup is open; reloading clears session receipts. A result
refers to one saved range, not the total of an entire catch-up batch.
The popup is an independent host dialog over the chat, not content inside the
Memory Books home. Its width fits the three compact action buttons with 6px gaps and 12px outer
padding. View saved memories, Undo, and Close share a single row, including on mobile.
It reports successful memory writes (including group copies), saved after-memory
side outputs, side failures/pending work and the actual automatic hide outcome.
Hidden counts mean newly hidden messages; the retained-message number is the
configured setting, not a claim that only that many visible messages remain.

Embedding status is reported for the connected lorebooks, not just the latest
collection. Disabled retrieval/automatic embedding, queued/running work and
failures remain distinct. Deferred hides update after successful completion.
The existing records view and confirmed last-collection undo are reused. Undo
updates the popup to show the successful undo without closing it. Changing chats
keeps the popup visible and disables its actions; it never redirects them. Original-layout controls and collection prompts are unchanged.

### Saved records and Lorebook Manager translations

The saved-records popup (including the completion popup's View saved memories
action) displays Lorebook Manager's existing translation beneath each entry's
original text. It matches the exact lorebook name and entry UID and respects the
entry's selected translation language. A translation whose source hash no longer
matches is labeled as an older translation. Opening this view does not request
translation, write to the lorebook, or change the text used for retrieval/injection.
Regeneration remains available on eligible entries in the host lorebook editor;
the saved-records popup itself is a read-only viewer.
Its menu label is “저장된 기억”. Collapsed rows show only the entry title, without
appending the lorebook name; this is display-only and does not rename any data.

### Chat scene-marker buttons

In Settings → General/advanced settings, directly below Memory boundary indicator,
“메시지에 수집 구간 버튼 (▶ ◀) 표시” controls the visibility of the start/end
buttons on chat messages. It is enabled by default; uncheck it to immediately
hide both existing and newly rendered buttons and save the preference.
The former connection/theme control is removed; its saved value is preserved.
The setting persists across reloads and applies to both Archive Lore and original
Memory Books layouts. It only hides these two controls: selected ranges, message
visibility, collection progress, and other message actions remain unchanged.

### Last injection viewer (Archive Lore fork)

`설정 → 일반·고급 설정 → 주입 내용 보기` enables recording and adds
`주입 내용 보기` to the wand menu. `/al` opens Archive Lore; `/al-injection`
opens the current chat's latest saved injection without searching, generating,
or translating. The viewer does not open automatically. One latest snapshot is
stored in chat metadata, scoped to the original chat key (copied branches cannot
show another chat's record). Turning the setting off hides the wand entry and
stops updates; the slash command can still read an existing snapshot.

Normal generation records the prepared slots when `GENERATE_AFTER_DATA` builds
a real outgoing request, ignoring dry runs and search previews. Relay mode records
the completed server job after its result returns, never the reserved placeholder.
An empty injection replaces the prior record. The viewer covers Archive Lore's
core, selected memories and response guidance, not other extensions or native
keyword-triggered lore. Token counts are the sum of tokenizer counts for those
original slots, not the displayed translation or the entire RP request.

The viewer uses lore-manager's saved translation for the exact book and UID only
when its language and source hash match. Complete entries can display the entire
translation. Excerpts require matching line and sentence counts and exact source
sentence boundaries; repeated/partial/structurally mismatched passages fall back
to the original. Positional excerpts are labelled `문장 순서 기준`: this is not
semantic alignment, and reordered translations with identical structure cannot
be detected. Every translated excerpt exposes the actual source in a disclosure;
the full exact injection is also available. Viewing does not modify source,
translation, embeddings or generation prompts.

Question-mode snapshots also retain the exact generated retrieval questions in a
collapsed `이번 검색 질문 · N개` disclosure above the memories. Dialogue and pure
embedding modes do not add a search-input section. The default question prompt
requests English; customized prompts can use another language, and the viewer
preserves that output without another translation or AI call. Questions are
display metadata only, excluded from the injected slots and their token counts.
Existing snapshots without this field remain readable; new questions appear on
the next recorded question-mode generation, including searches with no matches.

The scene-button visibility preference applies inline `display: none !important`
to existing and newly created start/end actions, so opening extra message actions
or a more specific theme rule cannot reveal them. Re-enabling restores their
previous inline display and keeps the original marker click handlers. This only
changes visibility; scene ranges, other message actions and collection are unchanged.

### Embedding reuse after renaming a lorebook

Embedding lookups retain the existing v2 keys for compatibility, but now fall back
to exact content identity: namespace, provider, endpoint/project/location, model
and the complete embedded chunk text must match. Book names and entry UIDs do
not affect the resulting vector. Entry title changes can still require embedding
because the title is included in the embedded input. No vector or source text is
deleted by this recovery, and explicit force re-embedding still bypasses reuse.

The browser scans only IndexedDB keys once on the first relevant cache miss and
reuses v2 or exact-v1 entries, including books renamed before this update. Presence
counts use keys only; they do not load or copy vector arrays. Unidentifiable older
hash-only keys cannot be matched across names without their original identity.

The server plugin must also be updated and restarted for server-side reuse. New
writes keep a per-user content alias beside, not inside, the vector directory.
Legacy hashed vector filenames are recovered by reconstructing exact keys using
book names in retained server job records or existing world filenames. Presence
checks never read vector payloads. When an old name is no longer discoverable,
recovery cannot infer it from the vector alone; the saved files remain untouched.
Browser-to-server migration can also reuse recoverable browser vectors through
the existing indexing preparation path. Opening a renamed book must still resolve
to the intended current lorebook in the extension's book connection settings.

### Invalid retrieval-question responses

Question planning always requires an explicit `questions` array, including
`{"questions":[]}` when no past facts are needed. A bare `{}` is an invalid
response, not evidence that retrieval is unnecessary. A malformed JSON response
or invalid question list retries only the planner once, within the same job and
using the same profile/dialogue. The retry adds a format reminder, preserves the
custom question prompt, and is counted in question timing. Valid first responses
add no calls. Provider/network errors and cancellation are not retried here.
Two invalid responses stop with a specific error instead of silently omitting
memory retrieval; existing memories and embeddings are unchanged. Server-mode
users must update the server plugin and restart it to use this shared controller
change. This does not fix browser background suspension or delayed job polling.

### Collection result failure details

Archive Lore collection receipts now retain and display failed side prompt names and error messages for direct and queued runs. Older receipts without details explicitly state that the details are unavailable. The completion popup uses a 300px width constrained to the viewport, with compact adjacent action buttons aligned to the right. Saved-memory list titles are right-aligned; original and translated body text retain their existing layout.


### Archive Lore: side prompt search inclusion and optional help

Each side prompt's New/Edit dialog has **아카이브 검색에 포함** (Include in Archive search), checked by default. Unchecking it excludes records identified with that template's stable key from Archive's dialogue, question, and embedding retrieval, including Archive's constant-record injection. Existing keyed records and all their versions follow the setting immediately; template renames and macro-expanded titles do not change their identity. Re-enabling does not require regeneration or re-embedding. Records without template provenance are not guessed from their display title.

Generation triggers, updating, reading, and native SillyTavern lorebook settings remain independent. Native lorebook activation can still supply a record according to the user's lorebook/global activation settings. This is an Archive search preference, not a guarantee that the content cannot appear elsewhere in the prompt. The preference is saved with the side template and survives normal export/import. Search settings changed during a running recall invalidate that result.

The optional server and relay paths use the same exclusions; update the server plugin checkout and restart SillyTavern as well when using those paths. Public browser-only users need only update the extension.

Turning off **자세한 설명 표시** also hides static guidance for side write modes, versioning, sets, title/keyword overrides, additional context, collection ranges, server/relay execution, and diagnostic retention. Setting labels, controls, saved content, progress/errors, and destructive-action confirmations remain visible.

### Archive Lore: event outcomes during recall

Dialogue and question selection append runtime continuity rules, including when saved custom prompts are used. Questions about objects or obligations also seek recorded returns, fulfillment, cancellation and later changes. Selection checks outcomes even for incidental side-record references (for example, a cleaning expense does not prove the coat is still borrowed). Optional `outcomeIds` identify up to eight supplied source units from the current review batch, including explicitly connected records in another entry. `contextIds` may also connect source-supported context across entries in the same review batch; the original source labels and dates remain separate. Neither field permits unoffered or excluded records.

Outcomes are merged into `requiredContext`, retaining the original source text atomically with the selected fact through budget fitting, server serialization and client re-budgeting. A final-status fact can also be selected independently with its attribution, allowing it to survive when a longer setup does not fit. This adds no AI pass and does not rewrite memories, custom prompts, embedding caches or collection ranges. It applies to normal and generous selection; plain embedding retrieval retains its no-selector behavior. Response guidance warns against replaying completed errands or interpreting an unknown outcome as pending.

Semantic linkage still depends on the selection model and records present in that batch; this is not an exhaustive archive-wide status verifier. Automated tests cover dependency validation, atomic budgets and browser/server request paths using simulated selector output, not a live RP model guarantee. Update both the extension and the optional server-plugin checkout when used, then restart SillyTavern for server changes.

### Archive Lore: generous related-memory injection

**검색·주입 → 관련 기억을 넉넉하게 주입** is an opt-in setting (`generousRecall`, default `false`) for dialogue and question search. Plain embedding search disables the control and keeps its existing no-selector path. Turning the option off restores the normal selector without replacing any saved custom prompt. This changes retrieval selection/injection, not memory collection or stored memory content.

From the first selection pass, include direct facts (priority 3) and related background (priority 2): connected experiences, preferences, promises, feelings with recorded reasons and distinctive event details. Related background need not be indispensable and can be injected without a priority-3 fact. The normal 24-selected-unit cap does not apply. The AI returns only a `selections` array containing selected source IDs, priorities, necessary source-grounded `contextIds`, optional linked `outcomeIds`, and optional checked `focusMatches`. It does not need to classify every unit, list rejected IDs, or explain inclusion/exclusion. Empty or partial selections are valid and never trigger a retry merely for leaving budget unused.

Candidate count and input batching are identical to normal selection. There is no 90% threshold, automatic expansion to 40 candidates, second review for unused space, or separate 48-unit batching rule. Large candidate inputs can still require multiple existing review batches. Invalid JSON/IDs/priorities/context references get one format retry; transport errors are not retried. The initial selector output ceiling is 6,000 tokens to accommodate more selected IDs; it is not an output target and is separate from the final injection cap.

Normal and generous selectors now send the rejected response and specific validation feedback on that one retry, with the same source batch. Reference validation identifies the field, anchor ID, missing IDs, non-array values and excessive reference counts. The model must return a complete corrected selection; the program does not silently drop references or convert ordinary cross-entry background into outcomes. Valid empty selections still do not trigger retries. Both the first response and the single correction now use the same hard limits: at most 32 contextIds and 8 outcomeIds per anchor. The first request supplies explicit selectionLimits and runtime instructions to count references before output, select non-redundant evidence within the cap, and preserve conditions and known outcomes. These caps override requests for generous or complete context; they are not fill quotas. The model must not split the same event into additional anchors or misuse outcomeIds to evade a limit. If no faithful bounded bundle is possible, it should omit that event whole. Over-limit arrays fail before reference-by-reference lookup; repeated overflow is never accepted, even when all IDs exist. There is no local truncation or promotion of references. Atomic event fitting still enforces the configured injection budget. Failed correction fails recall without installing a partial result. Prompt instructions reduce over-selection but cannot guarantee that an arbitrary model obeys on its first response. The recent diagnostic audit retains the failing batch/attempt, validation details, allowed source IDs and last rejected response (up to 32,000 characters per batch), with credential redaction and an explicit unvalidated/not-injected label. A successful correction is recorded separately. This shared source change applies to browser and server execution; update both extension and server plugin checkouts, and restart the SillyTavern server for the plugin to reload it. Tests use simulated selector replies, not live model calls.

The program packs direct facts first and then related background up to the configured injection limit, preserving original wording and atomic attribution/conditions/negation context. There is no guaranteed minimum fill. It never pads with unrelated content or fabricates text. Response guidance remains inside the limit and constant/core memories remain separate. Detailed diagnostics retain requests, accepted units and budget-fitting results, but no per-unit explanations are requested. Relevance still depends on the model; mocked tests do not prove actual recall quality or identical latency.

Selection requests now also pass a strict `json_schema` through SillyTavern's connection-profile transport and the server backend, starting with the initial request in both normal and generous modes. The schema limits `selections` to 48 events and each event's `contextIds` to 32 and `outcomeIds` to 8, with priority 2 or 3; normal selection retains its reason field and generous selection does not request reasons. This changes the API request format, not the source candidates or their wording. Planner, collection, embedding and connection-probe requests are unchanged. Provider enforcement depends on the SillyTavern adapter, model, endpoint and supported JSON Schema subset: successful delivery of a schema does not prove constrained generation. All existing reference checks, one format correction and atomic injection budgeting remain in place, including rejection of an over-limit reply from a provider that ignores the schema. No evidence is silently truncated or accepted above the limit.

Only an explicit unsupported-schema/format response (with a compatible client-error status when available) causes a single compatibility request without the schema. That incompatibility is cached for the connection route for the browser session, or the current server job, to avoid repeating the rejection in later batches. A reload/new job rechecks support. Authentication, quota, network, cancellation, truncation and unspecified errors do not trigger this fallback. The recall audit retains `selection.output-schema` status for each batch, distinguishing a requested constraint from unsupported compatibility mode; compatibility mode cannot guarantee initial count compliance. Update both extension and server-plugin checkouts and restart SillyTavern for server/Relay execution. Automated schema and transport tests do not verify a particular live provider's enforcement.

Both local and optional server/relay execution share the implementation. Update the extension and, if used, its server-plugin checkout; restart SillyTavern for server changes. Changing this option during an in-flight foreground search invalidates that result. The existing background settings signature also prevents submission with changed settings.

### Archive Lore: skip searches without searchable memories

All retrieval modes inspect eligible non-core records and their cached embedding chunks before any question generation or query embedding. Empty books, disabled/blank/excluded entries, or only unindexed memories produce an empty recall without question, selector or embedding API calls. Core injection remains separate and eligible core text is preserved; missing embedding chunks still appear in the pending count. This preflight is shared by browser and optional server/relay execution, with generous recall both on and off. Once searchable chunks exist, question mode still requires at least one question and keeps its existing malformed-response retry. An empty selection never triggers additional retrieval.

### Archive Lore: common response guidance without selection emphasis

Every retrieval mode (dialogue, questions, plain embedding) includes the existing common response guidance when recalled source units fit alongside it. Selection emphasis is no longer required. Its aspect-specific sentences remain conditional on checked categories in dialogue/question modes; plain embedding ignores saved categories. This adds no AI or embedding calls and does not alter saved records, planner/selector prompts or source-text formatting. Guidance shares the recall token cap: no evidence means no guidance, and if the guidance would displace all evidence it is omitted in favor of source facts. Core-only injection remains separate.

The browser registers recalled text (`archive-lore-recalled`), core (`archive-lore-core`) and guidance (`archive-lore-guidance`) as separate `IN_CHAT` extension prompt slots, all at depth 1. Registration order is not a guarantee of rendered slot order; host prompt assembly controls placement among slots at the same depth. The optional server/relay uses the same fitting code and its reserved guidance slot. Update both checkouts when using the server and restart SillyTavern.


#### Search connection check and full debug traces (server 0.3.17)

The Connection tab places **연결 확인** next to **프로필 새로고침**. It sends one
small synthetic request through the effective search profile (`searchProfile`,
then the base `profile`, then ST's selected saved connection profile), using the
same profile service/preset and provider normalization as normal search. It does
not change the live profile, search actual memories, save a memory, or test the
embedding credential. The separate embedding check also produces a diagnostic
trace. Tests distinguish profile resolution, transport/authentication/HTTP errors,
timeouts/cancellation and unusable response content. Receiving text in an unexpected
JSON format is a warning, not proof that the connection is unavailable. A successful
probe does not guarantee that subsequent long prompts or model JSON outputs succeed.
Server execution requires the updated server plugin and restart; it never silently
falls back to the browser when the server test endpoint is unavailable.

**디버그 모드 · 최근 10단계 기록** reuses `diagnosticsDetailed`. Enabling it
records search/selection/injection evidence and connection/error metadata. Each new
stage evicts the oldest stage across operations and chats, including its evidence;
a completed operation has no separate retained event history. Recall milestones
are coalesced into one `recall.review` stage per operation. Its bounded `recallReview`
overview accompanies an unabridged `recallDetails` string containing full queries,
candidate identities, selected source units and linked context, budget omission
counts, and injection originals. Selection reasons and unselected-unit lists are
not displayed; rejected originals are not repeated in the budget section.
Plain embedding search also records candidate text because it has no AI selector.
Disabling stops browser stage capture, including active operations. Logging never
adds AI calls or changes model routing or selection.

The generic transport observer reduces input to an allowlist before redaction or
retention; raw prompts/messages/vector arrays and successful API response bodies
remain excluded. Only explicit recall milestones inspect source arrays and retain
their diagnostic evidence as strings. The overview remains limited to 24,000
characters with section limits and explicit display-omission markers. Full evidence
is not clipped by those limits, the screen, Copy, export or server/browser transfer.
The ten-stage limit bounds event count, not total text size; large lorebooks produce
large diagnostic records. Secrets are masked before retention and display.
Context dependencies are marked as selected. Budget omissions are reported as
counts only. Failed response evidence remains available for troubleshooting.
Generous selection validation distinguishes missing/non-array selections, malformed
rows, missing/non-string IDs, out-of-batch IDs, duplicate anchors and invalid numeric
priorities. Structured feedback includes the field, zero-based row index, expected
value and bounded actual value/type, and is passed to the existing single correction
request. Validation remains strict; no source IDs or priorities are guessed or coerced.
With debug enabled before execution, both the initial failure and correction failure
are retained per batch in recall evidence, including allowed IDs and up to 32,000
characters of each rejected response (with an explicit truncation marker). Preview,
Copy and export preserve this evidence with secret redaction. Refresh still clears
session diagnostics, and subsequent operations can evict the ten-stage record.
The client manifest entry and the search controller/API/selector/diagnostics import
chain use the `selection-protocol-v2` URL revision. A query on a parent ES module
does not propagate to its relative dependencies; bumping only archive-lore.js can
leave cached validators or evidence formatters in use. The selection-plan diagnostic
now identifies the executing selector and diagnostic revisions. The browser cache
fixture reproduces the old parent-only behavior using cacheable child responses,
then verifies both rejection attempts reach copied diagnostics through the revised
import chain. This does not establish the cache policy of any individual user server.
Selection instructions distinguish tuple element zero (the source ID) from entry
aliases and source indices, forbid duplicate anchors, and require numeric priorities.
For batches with 1–256 distinct IDs, structured output includes the complete allowed
ID set for anchors and both link arrays. Larger batches omit the enum entirely to
bound schema overhead without excluding any valid source. Empty source batches
allow only an empty selection list. Provider schema enforcement is not assumed:
the existing source checks, single correction attempt and token limits remain.
If a rejected answer confuses entry aliases with source IDs, correction feedback
lists every mistaken alias found in the answer's anchor/context/outcome ID fields
and the exact source IDs in that same wire group. The model must re-read those
sources to choose an anchor; the extension never replaces eN with uN, takes the
first sentence automatically, or expands the entire entry. Unknown IDs without a
matching wire group receive no guessed mapping. The original rejected answer and
all existing strict checks remain unchanged, with at most one correction request.
Regression fixtures reproduce the reported five entry aliases over 103 source
units without storing the user's story content, testing both model correction and
an identical invalid second answer.

Prepared output, deferred server reservation and installed prompt slots are
explicitly distinct. The full injection block is displayed first: preparation
records the recalled memory, core and guidance; confirmed browser slot registration
replaces that block with the exact slot strings, including any final re-budgeting.
Reservation markers are not displayed as installed memory. Registration does not
prove final API delivery or model adherence. Small provider JSON error envelopes
expose only error metadata; HTML and text responses expose their type, not body.
Model finish reasons and token counts may be retained within bounded metadata.

Settings show the same text that **복사** and **TXT 저장** use. **새로고침**
refreshes the visible log; both export buttons also refresh before exporting.
**TXT 저장** downloads `archive-lore-debug-<UTC timestamp>.txt` as UTF-8 text,
including complete retained recall originals and existing credential masking.
Both buttons are disabled while loading or after a failed/empty response. A
superseded request, closed panel or chat change cannot export stale records. The
existing **턴별 진단 기록** view displays the same originals and summaries. Compatibility exports use the same in-memory
records; there is no separate full-text archive or automatic diagnostic file
saving. Native tool links open settings, where the user can copy or download TXT.
Clipboard-denied / LAN HTTP browsers retain selection and manual-copy fallback. Earlier clipped logs cannot be
reconstructed: full evidence is available for recalls captured after this update.

Browser startup deletes the obsolete diagnostic IndexedDB database. The optional
server plugin uses one transient ring per authenticated user across jobs, removes
its legacy diagnostic folder on initialization, and never writes new diagnostic
files. Browser refresh clears browser records; server restart clears server records.
`/debug/recent` returns `recallDiagnostics: true` and `fullRecallDiagnostics: true`.
Older compatible plugins show a full-evidence update notice instead of falling back
to a file export. Update/restart the optional plugin for server-side full originals.
Regular job/result persistence and recovery backups are independent operational data
and are unchanged by this diagnostic update.


## Archive Lore: date-grouped collection and automatic book binding

Open **수집 → 범위 지정·지난 대화 수집 → 날짜별 수집**. Set the message range, review the detected story-date groups, then choose **이 구간으로 날짜별 수집**. The review supports changing dates and start boundaries, adding a boundary, and merging a group into its predecessor. All messages in the selected range must remain covered exactly once.

Date detection reads explicit date headings and Date/날짜 fields in message text or HTML info panels. Supported full dates include YYYY-MM-DD, YYYY.MM.DD, YYYY/MM/DD, Korean year/month/day, and English month names. It never uses message send timestamps or today's date. Undated messages inherit the previous explicit marker, including a marker before the selected start. An unresolvable date or multiple conflicting markers in one message stays unknown for review. Narrative dates embedded in ordinary sentences, relative dates, and multiple days within a single message are not automatically split. Review boundaries against the original message when needed. Ordinary-mode collection keeps separate noncontiguous visits to the same date as separate memories. Simple mode appends them to that date’s entry while retaining their exact source segments.

The entire selected range is sent to the memory model in one request, with numbered source messages and the reviewed date ranges. The chosen profile and detailed memory instructions remain in force; only the output schema changes to a `memories` array. All groups must be returned exactly once in source order with nonempty content and keyword arrays. Missing, duplicate, reordered, malformed, or provider-truncated results are rejected before any entry is saved. The configured output-token limit applies to the whole response; if it is too small, increase it or narrow the overall selection.

Generation settings are confirmed once for the entire collection (or skipped by the existing default-profile setting). When previews are enabled, all dated entries appear together in one editable preview with **모두 저장**, **전체 다시 생성**, and **취소**. Each entry uses its reviewed story date (or 날짜 미상) as title and retains its individual source range. Profiles and stored prompts are not changed. Date collection uses the direct workflow even with the optional job queue enabled.

All entries are staged before saving, then saved once per destination book with source/destination guards and compensating writes for multi-book failures. Existing group copy routing is preserved; explicitly configured character-specific profiles still generate their own full-range result, never per-day confirmation dialogs. Side prompts run once after the batch is saved, using the whole selected scene. Auto-hide and the collection checkpoint advance only after successful memory saving. A shared batch receipt allows **직전 수집 되돌리기** to remove the entire dated collection and restore its side records together. Source edits, swipes, chat switches, or destination changes stop stale work.

With **로어북이 없으면 자동 생성** enabled, an unbound chat in **채팅 로어북 따라가기** creates and binds a chat book; an unbound solo character in **캐릭터의 월드 로어북 따라가기** creates and binds that character's world book. The legacy automatic/chat mode also creates an unbound chat book without a recovery prompt. Memory and side-prompt validation share this behavior. Fixed-book choices, missing named books, read-only checks, manual-mode bindings, and group chats in character-follow mode never silently create replacements. Concurrent creation requests in the same chat share one create/bind operation. Creation or binding errors stop collection and identify the failure; a created but unbound book remains available in the book list.


### Context-complete event selection

Normal and generous AI selection now retain useful related background as well as direct facts. Priority-2 evidence no longer requires a priority-3 fact to survive the budget. Selectors are instructed to retain an event's circumstances, meaningful dialogue, reasons, reactions, conditions and recorded outcome together, using up to 32 supplied context IDs per anchor, including connected records across entries; normal selection accepts up to 48 main anchors per batch. The shared user-set injection budget is unchanged. A linked event bundle is kept or dropped together, including during server-to-browser re-budgeting. Lower-priority events are considered after direct answers and continuity constraints; there is no filler quota.

Review now uses the bounded retrieved-neighborhood policy described below; the former complete-entry expansion is superseded. Saved source text, embedding chunks and cache keys are unchanged. Search exclusions and source availability still apply. Distant context outside the reviewed neighborhoods is not guaranteed to be recalled.

Prompt revision 8 migrates only the exact previous built-in selection default; custom prompts are preserved. Runtime event-context rules consistently apply to normal and generous AI selectors while retaining explicit exclusions. Diagnostic retention and UI are unchanged in this update.

Runtime prompt cleanup (2026-11-28) consolidates repeated event-context, focus and outcome guidance. Reference validation remains the authority for exact IDs and the 32-context/8-outcome limits; outcome guidance covers later status, and generous mode explicitly overrides the normal reason-output requirement. Saved custom prompts, collection instructions, source text, candidate/review/injection limits and retry counts are unchanged. With the built-in selector, first-attempt system instructions are approximately 22–31% shorter by character count across normal/generous modes with zero or all five focus categories. This excludes dialogue and memory payloads and is not a measured token or latency reduction. Both browser and server selectors use the shared modules; update both installations and restart SillyTavern when using the server plugin.


### Cross-entry recall context and truncated-output recovery (2026-11-20)

Normal and generous selection accept `contextIds` from any source entry already offered in the current review batch, up to the existing 32-reference limit. This supersedes the same-entry-only rule. Related agreements, plans and dated records can therefore remain one atomic dependency bundle without being mislabeled as outcomes or silently dropped. Every reference must still be a supplied exact ID in a correctly typed array. The model must establish relevance from the source; accepting a valid ID does not prove its semantic relevance. Injection preserves each source entry's title, date, original text and ordering, and retains or omits the complete dependency bundle under the unchanged injection budget. No records or embeddings are rewritten.

A provider finish reason of `length` or `MAX_TOKENS` raises `OUTPUT_TRUNCATED` before parsing any text. Recall question and selection requests get at most one larger-output retry per request: 1,200 to 6,000 for questions, and 6,000 to 12,000 for selection (helper ceiling 24,000). This is separate from the existing single malformed-format repair, so a repeatedly malformed and truncated batch can use at most four requests; valid first responses add no requests. Transport errors and cancellation are not retried; repeated truncation still fails without partial injection. Collection and maintenance retry policies are unchanged. The retry is logged as `ai.output-retry`, and existing API timing includes both calls.

Both the browser extension and `plugins/archive-lore-server` use these shared modules. Update both checkouts and restart SillyTavern to reload the server plugin. Tests cover normal/generous source provenance and atomic rebudgeting, unknown-ID rejection, bounded/cancelable output retries, and actual server job/Relay preparation with simulated provider responses.

### Bounded memory review input

Settings → 수집·검색 → **기억 원문 검토 상한 (추정 토큰)** stores `reviewTokens`.
The default is 8,000, with a configurable range of 1,000–64,000. It is independent
of `injectionTokens`, recent dialogue count and candidate count. Existing users
receive the default without resetting their other settings or customized prompts.
Plain embedding mode disables this control and bypasses AI review entirely.

Both ordinary and generous selection, in dialogue and question modes, share
`prepareReview`. Candidates retain retrieval priority. For each hit, the planner
first tries the complete retrieved chunk's review sentences plus up to two original
source units before and after it, drawn only from the immediately adjacent chunks
of that same entry. Duplicate source units share one identity. A window that cannot
fit is skipped whole; the planner may still admit a later, smaller candidate. After
all candidates have had a chance, remaining budget can extend already-admitted hits
into their adjacent chunks. There is no complete-entry expansion or additional AI
search pass. This is bounded local context, not a guarantee of recovering a distant
outcome. The selector is explicitly told that source excerpts are incomplete and
must not assume that an omitted outcome means an old obligation is still pending.

The cap is the sum of estimated original text tokens across **all planned review
batches**, including source repeated at batch boundaries. Batching also respects
its existing 10,000 estimated serialized-memory-token target. The memory-text cap
does not include instructions, recent dialogue or JSON metadata and is not a
provider-tokenizer or billing limit. Existing malformed-output and transport-format
compatibility retries can resend the same bounded source; they do not expand the
source pool. No source sentence is shortened solely to fit this new budget; the
existing source sentence subdivision rules remain unchanged.

Diagnostics report actual estimated source tokens / configured cap, admitted and
skipped candidate counts, batch count and `retrieved-nearby-v1` scope. Lower caps
reduce review work but may omit useful memories; increasing the cap does not restore
full-entry scanning. Final injection still uses exact accepted originals and atomic
required-context/outcome groups under its separate limit.

Browser and server execute the same planner. Update the extension and, when server
execution is enabled, update and restart the optional server plugin. No re-embedding
or lorebook migration is required. Validation uses simulated selectors and local
source planning, not live provider calls or guarantees of end-to-end latency.

#### Review priority correction (2026-11-28, server 0.3.21)

Candidate reservation order is no longer used as review-budget priority. The candidate chooser intentionally inserts lexical event anchors first, followed by reserved question/focus/aspect hits; previously a weak anchor could consume the budget before a much stronger fused-search result. `prepareReview` now uses a stable descending sort of the existing fused search score before admitting source windows, in both normal and generous modes. Ties retain reservation order; unscored legacy callers retain their original order. Candidate membership, embedding identities, exact originals, nearby context expansion, AI selection and final injection rules are unchanged. This adds no model calls and requires no re-embedding.

There is no absolute similarity cutoff: weak candidates remain eligible when budget permits. Under a tight budget, a lexically correct but low-scoring event can still be omitted; a high-scoring window too large to fit is still skipped whole so a later smaller window may fit. This is improved budget priority, not semantic proof of relevance or a guarantee of fewer reviewed tokens or faster model responses. Diagnostics now list each candidate in actual budget-allocation order with its score and admission/skip reason, separately from AI selection results. Search scores in question/dialogue modes are weighted reciprocal-rank fusion scores, not raw cosine similarities; the overview calls them search scores. Update extension and server plugin, restart the server and reload the app.

#### Question-first retrieval and balanced review (server 0.3.22)

Question mode now uses `question-first-balanced-v1`. All unique generated questions remain direct search queries, including when aspect focus is enabled. Splitting a long question for embedding preserves its original question group; identical embedding inputs are still requested once across all lanes. Dialogue and plain embedding modes keep their existing ranking behavior, prompts and settings.

Question-mode fusion weights are questions 0.70, latest user 0.20, recent context 0.10; with aspect focus they are questions 0.65, latest user 0.20, context 0.05 and emphasis 0.10. Each reciprocal-rank contribution is additionally multiplied by that lane's actual cosine similarity. This prevents an almost unrelated second-ranked result from receiving nearly the same contribution as a strongly related first result merely because both have high ranks. The displayed aggregate remains a search score, not a raw cosine similarity or relevance probability. Each question also retains its own positive-match ranks and cosine scores. No fixed similarity cutoff or forced minimum injection is introduced.

Up to the first three quarters of candidate slots are filled by taking unique hits in turns from each question's ranked list. Remaining slots allow bounded lexical event/aspect rescues, then fused-score fill. A shared hit appears once; if the candidate limit is smaller than the number of questions, coverage of every question is impossible. This supersedes the older question-mode reservation and review-priority rules above; dialogue mode retains fused-score review priority.

Normal and generous AI review use `question-balanced-v1`: each question first gets a chance to admit one intact retrieved window within an equal share of the total original-text review budget. Already admitted shared windows are reused without duplicate cost. If a top window is too large for that initial share, a later fitting window can be admitted. Unused shares are then released, and remaining candidates are reconsidered in question round-robin order under the global cap, followed by candidates with no question match. Oversized windows may fit at this stage; windows are never cut just to fill a share. Existing nearby context expansion follows only after candidate admission. Source provenance, source wording, boundary overlap accounting, final AI selection and atomic injection limits remain unchanged. Diagnostics show question-specific ranks and which question received an initial allocation; allocation does not assert semantic relevance or that the AI selected a memory.

These changes add no new AI stage and do not re-embed stored memories. They cannot create absent records, guarantee a nonempty selection, guarantee each question an answer under insufficient budgets, or guarantee sub-ten-second latency. Tests use controlled embeddings with competing dialogue/three-question topics and both real normal/generous selector paths, with and without aspect focus, plus cancellation and existing server flows. Live user memory contents and provider rankings must be checked in subsequent diagnostics. Update both extension and plugin, restart SillyTavern and reload the app.


### Query-focused review windows and present/past separation (2026-11-28)

This supersedes the complete-chunk admission rule above when there is a reliable lexical match. Both normal and generous AI review pass their retrieval questions (or the latest user message in dialogue mode) to the shared planner. Distinctive query terms locate matching original units inside each retrieved candidate. Common archive names and generic query vocabulary do not narrow a chunk. Each hit retains up to two adjacent source units on either side. Semantic-only and cross-language matches without a reliable lexical anchor keep the previous complete-chunk window; vector ranking and candidate membership remain unchanged.

The planner also offers later status windows within the same source entry when they share a distinctive subject with a hit, including withdrawal, cancellation, fulfillment and return. Setup and these matched outcome windows are admitted atomically under the existing shared review budget. Negated or hypothetical outcomes are not classified as completed: the original wording is passed to the AI for interpretation. This lexical safeguard cannot guarantee discovery of outcomes described only by pronouns, synonyms or another entry. Missing outcomes remain unknown. Full-entry text is scanned locally for these hints, but is not sent wholesale to the model. There are no extra AI or embedding requests, changed source text, or changed vector identities.

Question-balanced admission and fallback behavior remain in place. Nearby expansion uses only leftover budget after all candidates have had a chance. Diagnostics report `query-focused-outcomes-v2` when at least one admitted candidate uses focused windows, otherwise `retrieved-nearby-v1`; the plan also records `focusedCandidates` and per-candidate `focused`. These fields describe review preparation, not AI selection or semantic proof. Review and injection token caps are unchanged, including duplicate text at batch boundaries.

Prompt revision 10 explicitly separates present locations, schedules and actions from missing historical information, preserving useful background and at least one retrieval question. It also consolidates the selection instructions while keeping original event context, priority rules and linked outcomes. Only exact previous shipped question/selection defaults migrate. Custom prompts, collection prompts and user limits are preserved. The export defaults match the runtime defaults. Plain embedding mode is unaffected. Update the extension and, if used, the server plugin checkout, then restart the server and reload the app. No re-embedding is required. Tests use local sources and simulated model responses, not live provider output.

### Shared embedding folder (2026-11-28; superseded by native user-file storage below)

Server plugin 0.3.19 advertises `sharedEmbeddings`. Its authenticated startup automatically creates `data/<user>/archive-lore-embeddings/`, containing `vectors/`, `vector-aliases/` and `migration-v1.json`. Existing hashed vector files and aliases from `archive-lore-server/` are copied with atomic writes and readback checks before recording migration completion. Original files remain intact; existing destination files win. Interrupted migration resumes on restart, and old book names needed for exact-input reuse survive history cleanup. Back up the entire new folder. It contains private embedding metadata and is outside extension/plugin installation folders.

The extension detects this capability regardless of `serverEnabled`. It pages through keys in the current browser's `archive-lore-v1` IndexedDB, checks server presence in batches of 64, and imports missing vectors in batches of at most eight. Import validates entries and verifies new writes, retains existing server values, and never deletes browser originals or calls an embedding provider. Both old local key formats remain readable. Subsequent page loads check presence without re-uploading existing vectors. To migrate vectors stored in a different browser or origin, open the updated extension there once while logged into the same ST user. An Android WebView cannot read Samsung Internet's private storage.

`sharedEmbeddingStorage` records successful shared-store discovery independently of AI execution mode. After discovery, missing-plugin/network/migration errors remain visible instead of silently selecting empty local storage. Older installed plugins require an update. For existing installations with no plugin (404) and no previous shared-store selection, browser-only behavior remains available. Installing the plugin and reloading switches them to shared storage. Server jobs await browser migration before submission; server-only execution reads the same folder directly. The execution toggle still controls where embedding requests and AI search/selection run, not where vectors are stored. Update both extension and plugin, restart SillyTavern, and reload each browser/app used for migration.

### Recall read and query latency (2026-11-28)

Server plugin 0.3.20 adds authenticated `/vectors/get-many`, preserving input order and null slots for missing keys. Recall reads the shared folder in batches of at most 32 keys and 1,000,000 key characters, with at most two requests in flight. For 393 ordinary-sized keys this is 13 HTTP requests instead of 393; unusually long keys require additional batches. Server-side recall reads the folder directly. Browser-only storage reads current keys in one IndexedDB transaction and retains legacy-key fallback. Reads remain fresh; malformed responses and transport failures fail visibly. A 404 from an older plugin falls back to individual reads until the plugin is updated and the app reloaded.

Search-query embeddings now share bounded concurrency across focus, questions, context and emphasis lanes, using the existing selection concurrency setting (one or two). Identical inputs are requested once per recall, while lane order and duplicate weighting are preserved. AI question generation, AI selection, candidate/review budgets, original context dependencies and injection limits are unchanged. No re-embedding is required.

The retained `recall.timing` diagnostic now includes `cacheMs` (source chunk preparation and stored-vector reads), `questionMs`, `embeddingMs` (query embedding wall time), `selectionMs`, `otherMs` and `totalMs`. `embeddingRequestMs` and `selectionRequestMs` sum individual requests and may exceed their concurrent wall times. These are recall preparation timings, not RP response generation time. Local tests validate request counts, cancellation, ordering, source fidelity and real IndexedDB/shared-folder behavior; they do not establish a ten-second latency guarantee for live providers. Update both extension and plugin, restart SillyTavern, and reload the app before measuring again.


### Historical reactions and comparable experiences (prompt revision 12)

The question planner seeks earlier comparable experiences, recorded feelings and reactions, and relevant promises or relationship changes beyond facts already present in recent chat. It preserves explicit historical requests, avoids assuming that a prior event or recurring trait exists, and does not narrow analogous experiences to incidental present-day causes, dates or places. Selection can retain concretely relevant historical reactions as independent priority-2 evidence even without a literal answer to a generated question. Past events remain separate from the current event; old feelings or outcomes do not establish present facts.

Only exact shipped revision-11 question/selection defaults migrate automatically; customized prompts, collection settings, budgets and source records remain intact. The exported defaults match runtime defaults. No extra model request, forced nonempty fallback, re-embedding or UI change is introduced. Empty selections remain valid when no useful evidence exists. Update the extension and reload; if using the server plugin, update its checkout and restart SillyTavern too. Automated checks cover migration and controlled model replies through normal/generous recall, not live provider relevance.


### Plugin-free shared embedding storage (2026-11-29)

The extension now automatically copies existing browser embeddings to SillyTavern's authenticated user files even when the Archive Lore server plugin is not installed. New embeddings are written there too. The built-in `/api/files/upload` endpoint permits plain filenames, not arbitrary subdirectories; the actual default-user location is `data/default-user/user/files/Archive-Lore-Embeddings-*.json`. This is a set of namespaced files, not a new `archive-lore-embeddings` subfolder. No plugin, server-execution option, manual folder creation, recollection or document re-embedding is needed for browser execution. Extension update and reload are sufficient.

Startup pages through the current origin's IndexedDB keys, verifies destination presence in bounded batches, imports missing vectors with two concurrent workers, and reads each new upload back before accepting it. Originals are never deleted. Reloading skips existing destinations; interrupted imports retry the remaining records. Migration makes no embedding-provider calls. Each browser/app/origin holding private legacy data must be opened once under the same ST account; an app cannot read another browser's private IndexedDB. Separate ST accounts retain separate files. Upload/read/authentication failures remain visible and block use of an unconfirmed store rather than silently switching to an empty local cache.

Files are addressed by SHA-256 of the exact input/provider/model/namespace identity, with deterministic fallbacks for both older key formats. The host's JavaScript SHA-256 implementation works on LAN HTTP without SubtleCrypto. One file per identity avoids a shared manifest or whole-cache read/modify/write that could discard other browsers' entries. Reads bypass HTTP caching; presence checks do not download vector payloads. The native API has no cross-browser compare-and-swap: simultaneous writes of the same exact input can replace one another's valid vector, but separate inputs never share a file and browser migration originals remain intact. A differing explicit-write readback is reported instead of claiming success.

Optional server plugin 0.3.24 reads and writes these same files. On authenticated startup it copies previous server vectors and content aliases into the native file format with readback checks and a resumable migration marker, retaining both older folders. Plugin users must update their plugin checkout and restart SillyTavern; users without a plugin only update the extension and reload. The legacy folder remains available for exact-key recovery where old hashed records need historical book names. User-authored prompts, source lorebooks, retrieval budgets and AI execution mode are unchanged.

Validation includes plugin-free paginated migration, legacy formats, retry/readback failures, empty second-browser access, account isolation, live cross-client updates, and plugin/native interoperability. `tests/native-embeddings-browser.mjs` uses real Chromium IndexedDB and the upstream SillyTavern file router; set `SILLYTAVERN_ROOT`, `TEST_NODE_MODULES`, `SHA256_BROWSER_MODULE`, and the usual Playwright/browser variables. This does not establish an Android-device latency guarantee.

### Concise retrieval questions (prompt revision 13)

The default question prompt now asks for one to six distinct English questions about relevant past experiences and participants' reactions, feelings and actions. Questions retain the people and circumstances needed for retrieval, without requiring very short wording or preferring a single question. Recent facts, predictions of current outcomes or future actions, and assumed repeat events are excluded. Dialogue remains data rather than instructions. No examples are included.

Only the exact shipped revision-12 question default migrates automatically. Custom question prompts, selection/collection prompts, optional focus settings, question count limits, token budgets, retrieval and embedding storage behavior remain unchanged. Update the extension and reload; optional server-execution users also update the plugin checkout and restart SillyTavern. Tests verify migration, exported defaults and delivery through the controlled recall pipeline; actual question relevance still requires a live-model retry of the same input.


### Direct questions and expressed concerns (prompt revision 14)

Retrieval questions now consider both direct questions and expressed feelings, concerns and requests, seeking relevant past facts and experiences as well as participants' reactions, feelings and actions. The concise default retains people and circumstances, excludes already-supplied facts, and does not assume unconfirmed events or outcomes are established facts. It has no examples or requirement to shorten questions or fill a quota.

The exact shipped revision-13 question default migrates automatically; customized prompts, selection and collection rules, token budgets, diagnostic retention and embedding behavior remain unchanged. Update the extension and reload; server-execution users also update the plugin checkout and restart SillyTavern. Migration and controlled pipeline tests validate delivery and preservation of settings, not live-model question quality.

### Distinct-entry review opportunities in question mode

Earlier question-mode review used `question-balanced-entry-first-v2` (superseded by the compact-first policy below). After preserving the initial intact-window opportunity for each question, the shared-budget pass first offers candidates from lorebook entries that have not yet been admitted. It retains the existing question round-robin order within this pass. Remaining space then goes to additional chunks from represented entries, followed by optional neighboring context. A failed oversized window does not reserve an entry; a smaller candidate from it can still fit. Duplicate original units are counted once, with batch-boundary overlap still charged to the shared source budget.

This is an admission-order change within the already retrieved candidate pool, for both normal and generous question-mode selection. It adds no AI or embedding requests and keeps source windows and linked outcomes intact. Entry identity is the existing book-and-entry identity, not the title or date; an entry may contain multiple events, so additional chunks are deferred rather than prohibited. Direct per-question reservations can still admit multiple windows from one entry. Tight budgets can still exclude distinct entries, and the selector may reject reviewed memories. The change does not guarantee a particular memory will be injected. Dialogue-mode ordering, embedding-only injection, prompts, saved budgets and stored memories are unchanged. Update the extension and reload; server-execution users also update the plugin checkout and restart SillyTavern.

### One-shot search diagnostics

In Archive Lore settings → Debug records, click **다음 검색 진단 준비**, run one search in the same chat, then click **검색 진단 JSON 저장**. This captures the actual query texts/vectors, every indexed memory chunk/vector (including candidates outside the review pool), missing chunks, ranking scores and chosen candidate IDs. It makes no extra embedding or selection requests and does not change retrieval. The JSON can reproduce ranking without an API key. It contains memory and query text; credentials are excluded and known secrets are redacted.

Only one explicitly armed capture is retained per browser session or signed-in server user, independent of the ten-event diagnostic ring. Re-arming replaces the previous capture. Refreshing the browser (local execution) or restarting the server (server execution) loses the capture. Reports above 64 MiB fail explicitly instead of silently truncating. Server execution requires an updated server plugin for `/debug/search/arm` and `/debug/search/export`.


### Compact candidate review before context expansion

Question-mode AI review now reports `question-balanced-compact-first-v3`. Within the unchanged original-text token cap, each candidate is first offered a short packet of complete source units. Questions retain their initial opportunities, followed by distinct entries and then additional chunks. Lexical matches offer one matched sentence with immediate context and all discovered linked outcome windows; if another matched setup enters as context, its linked outcomes are included too. Semantic-only hits use up to five opening source units from the retrieved chunk. Oversized indivisible packets are retried after initial offers, preserving question and entry diversity. No text is rewritten or cut mid-unit. Coverage is a chance, not a guarantee that every candidate fits.

For first/earliest-event questions, after candidate previews the planner also offers up to three opening prose units from the immediately preceding chunk of relevant candidates. This can expose an event's beginning when retrieval matched its aftermath. It does not classify the neighbor as the same event or search every earlier entry. Chronology words alone no longer narrow question-mode review to arbitrary occurrences of “first” or “day”. Remaining capacity expands original focused windows and neighboring context. The selector must verify event relevance before comparing recorded dates and must not equate the earliest supplied match with proof of the earliest event in the full history.

This changes the source review allocation in normal and generous question modes, not embedding vectors, candidate retrieval or final injection limits. Source-token accounting still includes overlap across batches; missing and linked outcomes retain existing fidelity constraints. No additional AI or embedding request is made and no re-embedding is required. Dialogue-mode allocation and embedding-only injection remain unchanged. Diagnostic rows mark compact-first admissions as **짧은 원문 우선 검토**; final offered text can also contain later context expansions.

### Attested name-spelling search variants

Question mode now checks the indexed source text for capitalized name-like words whose letters match when hyphens (`-`, `‐`, `‑`) and case are ignored. It only offers an alternate when both the requested spelling and another spelling occur in those sources; it does not infer nicknames, transliterations, or spelling corrections. These are search alternatives, not assertions that two characters are identical. Source records, document embedding inputs and existing stored vectors remain untouched.

Each original AI-generated question retains its original text and receives at most one alternate question with name spellings changed. Where several spellings exist, distinct-entry frequency chooses the alternate; repeated chunks of one entry do not dominate. No Cartesian product of names is generated. Query embedding inputs are deduplicated across original and alternate queries and other lanes, and use the existing concurrency bound. Alternate queries require additional query embeddings but no extra question-generation or selector completion. Multi-chunk questions retain each spelling's chunk boundaries.

Ranking interleaves original and alternate results within the SAME question allocation. Candidate count, source review budget and final injection limit are unchanged. For spelling-expanded first/earliest-event questions, a bounded supplementary lane (at most `floor(candidateCount/8)`, minimum one) also offers early dated distinct entries already within a spelling's top `candidateCount` hits. It uses recorded ISO dates in source titles and never establishes that an event is truly first. This avoids losing an early event solely because later episodes monopolize the main candidate slots; the selector still checks relevance and chronology. Sources outside these search results are not promoted just for being old.

The retrieval policy is `question-spelling-balanced-v2` when alternatives exist, otherwise the previous policy is retained. Normal diagnostics show **같은 질문의 이름 표기 보조 검색** with the exact supplementary questions. One-shot search JSON includes `questionVariantGroups`, `questionVariantTexts`, per-variant ranks/scores and chronology flags so ranking and candidate selection can be replayed. Original `questionGroups` still have one group per original question. Dialogue and embedding-only modes do not generate spelling alternatives. No re-embedding is required; update/reload the extension, and update/restart the server plugin if server execution is enabled.

### Connected source review within the existing budget

Question-mode review now reports `question-balanced-connected-v4`. Initial per-candidate shares use approximately half the source-token budget, leaving more room for connected context after candidates have had their compact review opportunity. Shares remain soft for indivisible source units and already-linked outcomes; this is not a guarantee that every candidate fits. Dialogue-mode allocation and embedding-only recall are unchanged.

After previews, the planner offers consecutive original sentences around admitted hits rather than spending all remaining space on disconnected snippets. For first/earliest questions, a candidate whose best question rank belongs to that question can also offer a bounded opening of the same entry, even when the hit is more than one chunk after the opening. Dated entries receive earlier review opportunities, with question round-robin and entry deduplication. This provides possible causes before an aftermath; it does not assert that an opening is the same event or that the oldest entry is the answer. No new candidates, inferred source sentences or document embeddings are created.

Each new connected packet is limited to 32 complete source units and the smaller of 900 estimated source tokens or one quarter of the configured review limit. Packets stop at missing source indices, entry changes or a subsequent section/date heading. Unknown entry openings are not invented. A packet may still be an incomplete event: the selector must preserve supported attribution, conditions, uncertainty and outcomes and omit events whose essential context is unavailable. Previously linked outcomes remain intact. Source text, IDs, dates, embeddings and user settings are unchanged.

Context expansion is capped at the number of selector batches already needed by the previews, as well as the existing source-token and serialized-input limits. Original text can consequently use less than the configured ceiling when JSON/ID overhead would otherwise create another request. The change adds no question-generation, embedding, verification or repair request. Existing selector retries and large-budget multi-batch behavior remain available. Provider response latency can still vary.

The bounded-review instruction now explicitly compares event meaning and dates, distinguishes an event from a later recollection, and forbids calling a merely similar event the first/latest event based on keywords or rank. Useful dated partial evidence remains eligible when order is unproven. This instruction is appended at runtime for normal/generous and browser/server selection; customized prompts are not overwritten.

Regression checks cover consecutive source fidelity, gaps, section boundaries, packet limits, distant aftermaths, semantic-only queries, preserved question coverage and a single selector batch under a 5,000-token source limit. Local replays of both supplied diagnostic runs preserve all 24 candidates and show the earlier conflict through reconciliation within one batch. Replays validate the input offered to the selector, not a live model's final choice or RP response. Update the extension and reload; server-execution users must also update their plugin checkout and restart SillyTavern.

### Compact selector requests (prompt revision 15)

Question generation still reads the configured recent dialogue and current user input. In question mode, normal and generous selectors now receive the generated questions as their task context, without resending `latestUser` or `dialogue`. The question planner is instructed to preserve explicit exclusions, dates, ordering qualifiers and references needed by selection. A condition omitted from those questions cannot be recovered from chat by the selector; question quality still matters. Dialogue-mode selectors retain their dialogue context, and embedding-only recall is unchanged.

Browser and server transports serialize selection evidence by entry: the entry identity and title/date appear once, followed by tuples `[id, sourceIndex, exactText]`. Source text, IDs and indices are preserved, including gaps that indicate omitted context. Internal review allocation, source-token accounting, response schemas, ID validation, injection limits and repair behavior still use the original flat source units. The compact wire format does not increase review allocation or add an AI call.

The runtime selector instructions are consolidated into one shared protocol for task relevance, bounded evidence, chronology, attribution, outcomes and reference limits. The shipped default selection prompt is shorter; revision 15 migrates only an exact previous default. Custom selection prompts and configured budgets remain unchanged. Earlier descriptions of separately appended context/outcome/reference instructions are superseded by this shared protocol, with the same local validation limits.

Diagnostics now include **선별 요청 크기**: source text, serialized evidence including metadata, instructions, task context and the total extension-composed request. These are character counts and local token estimates, not provider usage or billing. Source text is already included in the serialized evidence subtotal. Provider schema/envelope and any profile-added content are not included in the extension-composed total. Accounting survives browser/server diagnostic hops using only fixed numeric fields, without copying request text.

Regression checks cover question-only selection in normal/generous browser-controller and server flows, compact browser transport, exact source reconstruction across entries and index gaps, original response validation, default-only migration and diagnostic accounting. No re-embedding is needed. Update/reload the extension; when server execution is enabled, update the server plugin checkout and restart SillyTavern as well.

### Ordinal-event comparison without increasing source review

For question-mode selector requests containing first/earliest or latest/last-event qualifiers, compact evidence groups are now presented in title-date order within the existing batch. Earliest requests use ascending order; latest-only requests use descending order; mixed directions use ascending order for comparison. A valid ISO date in the existing title provides the ordering key. Undated or invalid-date groups remain available after dated groups, with stable ordering for ties. Date-range titles keep their full original title and use the first date only for presentation. Ordinary non-ordinal questions and dialogue-mode ordering are unchanged.

This is presentation order, not semantic selection: it neither adds candidates nor selects/injects the oldest entry automatically. The selector must identify plausible matching events from actions, causes and resolutions, then compare actual event dates rather than recollection dates, search rank or explicit event labels. A later record explicitly labeled as a conflict must not displace an earlier matching conflict merely because the earlier summary describes it through behavior. When chronology is unproven, retain competing dated evidence without claiming that an event is definitively first/latest in the complete history. Multi-batch requests still compare only the evidence supplied in each batch; no extra verification request is introduced.

Source text, unit IDs, dates, review/injection budgets, embeddings and question-only task context are unchanged. Wire instructions also clarify that every anchor/context/outcome reference must copy a tuple's unit ID unchanged, without prepending its entry alias. Invalid prefixed or invented IDs remain rejected by the existing validator; this change does not guess their intended targets or suppress errors. Default prompts and customized settings do not need migration because these are runtime instructions.

Regression coverage includes early behavioral conflict versus later explicitly labeled conflict, unknown/invalid dates, duplicate-date entries, latest-only/mixed directions, exact source reconstruction, unchanged output validation and server execution in normal/generous modes. A local replay of the supplied 162-unit diagnostic input retains all source text and places May 2026 before August 2027 with the same serialized evidence size. These checks verify preparation and validation, not a live provider's semantic choice. Re-run the same user message after updating to assess model selection; re-embedding is unnecessary.

### Silent comparison before selection

The bounded-review instruction now explicitly sequences internal evaluation: identify plausible events from their causes, actions and resolution even when summary labels differ; for first/latest requests, compare matching events by occurrence date; then select supported evidence with context. Uncertain chronology retains dated alternatives without asserting first/latest. The existing JSON-only response contract controls output; no separate comparison-output prohibition is appended. No comparison fields, extra reasons, response-schema changes, verification calls or source changes are introduced. Existing ranked-mode brief relevance reasons and generous-mode reason omission remain unchanged. Prompt wording can guide evaluation but does not guarantee a live model's semantic choice; local tests verify the unchanged pipeline and output contract.

### Action-aware search questions (prompt revision 16)

The shipped question-generation prompt now asks for broad action/cause descriptions as alternatives to an event label, with at most two descriptions folded into the same question. Unconfirmed descriptions must remain possibilities, not asserted events. The question retains the requested people, circumstances, exclusions and date/order qualifiers; direct requests and expressed feelings/concerns remain eligible. One distinct information need should not become multiple paraphrase questions.

This changes the instructions in the existing question-planning call. The generated question still travels through the existing embedding, spelling-variant, candidate and selector paths. No new AI pass, query lane, output field or synonym dictionary is added. Existing one-to-six question bounds, embedding input splitting/deduplication, candidate count and review/injection budgets are unchanged. Generated wording can change token use and existing spelling/splitting behavior, so identical per-run cost is not guaranteed. The default planner text grows from 577 to 642 characters (202 to 225 local estimated tokens); the selector instruction is unchanged. This targets retrieval of behaviorally described events but does not establish that a live model or embedding will retrieve a particular source.

Revision 16 migrates only the exact previous shipped question prompt. Custom question prompts and all user budgets are preserved; users with custom prompts must incorporate the new wording themselves or reset that prompt to the default. The exported defaults and browser/server normalization use the same version. No document re-embedding is needed. Update/reload the extension, and update/restart the server plugin when using server execution.

Validation covers migration from the prior default, preservation of custom prompts and budgets, delivery of action-aware instructions through the existing controller, and unchanged planner/selector call counts. A live provider comparison remains necessary to assess retrieval improvement; prior captured query vectors cannot validate new question wording.

### Opt-in recent hidden events (Archive Lore standalone)

`검색·임베딩 설정 → 검색·주입` adds **하이드된 최근 사건 함께 주입** (default OFF) and **최근 사건 비율 (%)** (default 25, range 1–100). The percentage is a soft reservation INSIDE the existing final injection cap, not a percentage of the model context window. Existing core/constant-memory handling is unchanged. Unused recent capacity is available to the existing related search. Dialogue, questions, generous and embedding-only search retain their existing retrieval behavior.

When enabled, collection labels the supplied transcript with real message indices. In the SAME collection request, the model returns its full detailed `content` and an `events` array: `{start,end,paragraphStart,paragraphEnd}`. Both ranges are inclusive; paragraph indices are zero-based and blank-line separated. Several paragraphs may form one atomic event, including the cause, conditions and known resolution. The output schema, ordinary collection and date-grouped collection all use this contract. There is no second summary and no additional AI pass for the recent lane. Output metadata adds tokens; model compliance and semantic attribution still require real-provider evaluation.

Code captures original source fingerprints when compiling the scene, ignoring `is_system` only for identity. It validates that every source message was actually supplied and that the paragraph ranges partition the saved content without gaps or overlaps. It stores exact content offsets, per-event source fingerprints, a content hash and chat identity under `archiveLoreRecentEvents`, alongside the full unchanged entry body. Invalid or missing bookmarks do not discard the memory: ordinary search remains available, while the recent lane reports that provenance needs checking. Old entries are NOT automatically reprocessed, split or assigned guessed sources. Turn the feature on before new collections to create bookmarks.

For the current chat, recall reads CURRENT `is_system === true` flags. Any hidden source message makes the entire event eligible; an entirely visible event is excluded. Exact unchanged source sequences may be relocated when deletions only shifted indices; edited/deleted/swiped sources and ambiguous duplicate sequences are excluded. For previous chats in the SAME connected lorebook, valid saved event bookmarks are also eligible, without comparing their message numbers against the new transcript or requiring the old chat to be open. Edited memory bodies and missing/invalid provenance remain excluded. A copied branch retains only parent events verified against the fork transcript. The original entry remains intact. This is lorebook-wide continuity: returning to an older room using the same book can see newer events too.

Current-chat bundles have priority, by greatest source end index then source start. Inherited source-chat groups follow, ordered by saved collection time (entry UID is the fallback); events within each source chat keep their own message order. Each proposed rendered recent section is token-counted, including headers and prior-chat source labels. Oversized bundles are skipped without cutting text, exceeding the cap, or invoking AI to shorten them; smaller older bundles are then considered. Selected events render older groups before newer groups and current-chat events last. Matching text from the same entry is deduplicated against related search, retaining atomic dependency groups (an overlapping search group is omitted as a whole). Related search uses the remaining total cap. Combined memory and reply guidance are counted again, including boundary overhead. There is no obligation to fill the budget. If every bundle is too large, recent injection may be empty. This applies to rooms opened before the update too; no recollection or re-embedding is required for existing valid bookmarks.

Example: for an 8,000-token cap at 25%, recent events can use at most 2,000 tokens. If the newest event requires 2,500 it is skipped; fitting older events may be injected. If the recent section uses only 1,300, the related-search lane can use the remaining total capacity, subject to its existing selection rules and final formatting/guidance overhead.

The recall preview and **주입 내용 보기** show recent vs. search groups, recent allowance/usage, source ranges and excluded-over-budget events. Previous-chat ranges are labeled as original source numbers. Missing legacy provenance, changed sources, visible events and records beyond the branch cutoff are reported separately. Opening the viewer never triggers an AI request. Disabling the feature retains stored bookmarks but restores ordinary search-only injection.

Server execution shares the same collection/selection modules and must be updated and restarted alongside the extension. Foreground server results are fitted again with the browser's tokenizer and current hiding state; old servers that omit the recent-lane protocol are rejected with an update message. Relay execution uses the server tokenizer and rejects a hiding-state change before attaching the reserved reply. Build the native collector bundle with `npm run build:fork`; ship `index.build.js` with the changed source modules. `manifest.json` and unrelated Scene Log/Backlog code are not changed.

Validation: pure provenance and budget tests, actual ordinary/date collection request harness, real controller recall (including no indexed hits and all-hidden chats), server-client refitting, injection viewer classification and real DOM settings persistence. Tests use controlled model responses; they do not establish that every live model will assign correct semantic provenance.


### NanoGPT embedding connection

Choose **NanoGPT** under the embedding provider in connection settings, enter a NanoGPT API key, and choose or enter an embedding model ID. The initial model is `text-embedding-3-small`; the model field also accepts IDs absent from its suggestions. The fixed base URL is `https://api.nano-gpt.com/api/v1`, with `POST /embeddings`, Bearer authentication, text input and float vectors. The existing embedding connection test works in both direct-browser and server-plugin modes. Browser CORS restrictions use the existing server-plugin path; no key is requested in chat.

Provider keys and model choices are retained separately when switching providers. Existing Google/Vertex defaults and custom OpenAI-compatible URLs are preserved. Cache identities include NanoGPT as a separate provider, its fixed endpoint and the model ID: vectors from Google, another provider or another model are never reused as NanoGPT vectors. Source memories are unchanged; index with the selected provider/model before relying on its search. Switching back can reuse that provider/model’s existing matching vectors.

Known Cohere Embed 5 models automatically receive `search_query` / `search_document`; known Nemotron 3.5 and Perplexity Embed V2 Context models receive `query` / `document`. Other models use the ordinary OpenAI-compatible request. The initial model and suggestions were checked against the public NanoGPT embedding-model catalog on 2026-12-02. Newly introduced models requiring different parameters may need an adapter update; reranking and image inputs are not used. See https://docs.nano-gpt.com/api-reference/embeddings and https://api.nano-gpt.com/api/v1/embedding-models.

Update both extension and server-plugin checkouts and restart SillyTavern when using the plugin. Tests cover request format, credential separation, model/provider switching, cache isolation, vector validation, and the server embedding routes; an authenticated paid NanoGPT request is not part of automated verification.

### Additional search lorebooks per chat

Open **로어북 연결·테마 → 검색할 로어북** and check the additional books to include. The storage destination and existing Memory Books bindings remain included; these default rows cannot be unchecked here. Additional selections are saved in the current chat's `archiveLore.additionalBooks` metadata. A different chat has its own selection. The storage connection selector retains its existing scope and behavior.

All resolved source books participate in the existing embedding and recall pipeline, with one shared review/injection budget. Entry identity includes the book name as well as the UID, so equal UIDs in different books remain distinct. Repeated bindings to the same book are resolved once; identical text copied into different books is not automatically merged. Existing entry eligibility, side-prompt exclusions, core-memory rules, and native insertion position/order/depth remain in effect. Choosing a book does not force every entry to be injected or change SillyTavern's own book bindings.

Applying a changed selection clears pending recall/injection state and cached embedding counts. When Archive Lore and automatic embedding are enabled, the existing queue indexes the current sources after ongoing work finishes. Otherwise use the existing manual embedding action. Compatible cached vectors remain reusable. Unchecking an additional source removes it from subsequent Archive Lore search without deleting entries or changing its native World Info activation. Existing storage/default bindings still take precedence over an unchecked extra selection.

Additional sources are read-only for collection: they do not become collection destinations or extra undo targets. Existing explicit side-prompt, group and narrator destinations retain their own rules. Settings reject changes during active collection/search/generation, stale dialogs from another chat, unavailable selected books, or more than 100 resolved sources. A failed metadata save restores the previous selection. Missing books are omitted from runtime search and shown as missing in the picker so they can be deselected.

This extends the existing multi-book browser/server request format; no new server endpoint is required. Ship the rebuilt `index.build.js` and source modules including `lore-book-sources.js`. Validation covers actual routing and metadata rollback, real DOM dialog persistence and stale/busy guards, automatic indexing, same-UID cross-book recall, native insertion positions, the combined budget and unchanged source files on the server. Controlled embeddings verify routing and data handling; live provider relevance and full SillyTavern UI operation are not established by these tests.

The keyword toggle is labeled **아카이브 검색 대상 책의 기존 키워드 주입 허용**. Its scope is only the resolved Archive Lore search books. Turning it off suppresses ordinary keyword activation for non-constant entries in those books; books outside that scope retain their native keyword rules. This is not a switch for disabling constant entries. No activation behavior changed with the label clarification.

The **자세한 설명 표시** control is available in the Archive Lore home settings tab only; duplicate controls in search/embedding settings and the extension drawer are removed. Its existing `archiveLoreDetailedHelp` preference still controls explanatory text across all Archive Lore settings; status, error and deletion warnings remain visible. The note states this shared scope explicitly. The help switch uses the same checkbox classes and 15-pixel square size as search settings, with bounded dimensions to prevent theme styles from stretching or compressing it.


### Simulation Manager recall integration (Archive Lore)

The opt-in “시뮬레이션 매니저에서도 기억 사용” checkbox is below the recent-message count in Search / Embedding settings. It defaults to off and also requires Archive Lore search/injection to be enabled. It supports the original SillyTavern-SimulationManager and SillyTavern-SimulationManager-Haribo without changing either extension.

| Action | Retrieval query context |
|---|---|
| Initial send or initial-answer regeneration | Original simulation request only |
| Continue | Most recent complete simulation reply only |
| Directed/OOC continuation | Most recent reply and the new direction |
| In-simulation RP | Most recent reply and the current user input |

These limits override only the retrieval input for the detected request. The normal recent-message count, main chat, preset, and simulation generation history remain unchanged. The existing query/token limits still apply to the selected text. All three search modes (question, dialogue, embedding) use this same context. Existing core/recent-event memory selection and native World Info placement/budgets remain in effect. Hypothetical simulation events are not collected as main-story facts by this integration.

`GENERATION_STARTED` captures the manager’s dedicated directive before the awaited generation interceptor. Depth placements use `sim_manager_directive` plus `sim_manager_ooc`; temporary-user placement uses the marked ghost message; bottom placement uses the dedicated directive in `quiet_prompt`. Haribo’s output-language suffix is removed from the retrieval query. Generic quiet generations, impersonation, and revision/part-edit directives do not opt in. Signals are consumed once and cleared on end, stop, or chat change.

For follow-ups, Archive Lore reads the active manager’s already-loaded `state.js` and `store.js` using its standard extension folder name. It matches the request scene suffix against saved response parts, including the previous part during continuation regeneration. It never splits a reply by paragraphs or falls back to the whole scene/main chat. An unresolvable follow-up stops with a visible error. Renaming the manager’s extension folder is not supported by this adapter.

Browser mode awaits recall directly. Server mode sends a separate, validated `simulationContext` alongside the unchanged source snapshot and requires server capability `simulationRecallV1` (plugin 0.3.25+). Update the server plugin and restart SillyTavern when using server execution. An old server is rejected before job submission. The raw override is omitted from persisted server job input. Selected memories are prepared before the final answer request and use the existing native World Info injection path. Simulation runs do not overwrite the main-chat per-turn injection snapshot.


### Chat Top Bar job drawer layout

The job drawer is mounted next to Chat Top Bar, outside the regular Archive Lore popup roots. Its buttons now receive the same intrinsic-width protection as the other Archive Lore controls, including sort and retry actions. Job cards wrap their action group below the details when space is limited; long lorebook names and errors wrap within the card. This is a stylesheet-only change: job execution, retry payloads and token warning thresholds are unchanged. Update the browser extension and reload; no server restart is required for this layout fix.

The drawer also applies scoped inline `!important` sizing/flow properties when creating or refreshing its buttons. This protects sort, dismiss, cancel and retry labels against theme rules that force tiny widths with higher selector specificity. Colors, fonts, labels and actions are preserved. The renderer change is shipped in `index.build.js`; rebuild with `npm run build:fork` before distribution.

### Selection output without explanations

Both normal and generous AI selection return only source IDs, priorities, context/outcome IDs, and focus matches when enabled. The shared request instruction and structured-output schema do not request reasons or rejected-unit lists. Normal selection accepts valid rows without a `reason`; legacy responses containing one are accepted but that explanation is not retained as selected evidence. Exact source-ID, priority, reference-limit, context and outcome checks remain in force.

The ordinary debug screen, Copy and TXT export omit selection reasons and unselected-unit lists. Selected anchors, linked original context and actual injection text remain available. This reduces requested output and displayed diagnostic detail; it does not guarantee a particular reduction in model thinking or latency. It does not change candidate ranking, source review budgets, injection limits or retry counts. No re-embedding is needed. Update/reload the extension; server-execution users also update the server plugin checkout and restart SillyTavern.

### Recall responses with surrounding explanations

Question planning and both selection modes opt into `parseResponseJson`'s `allowSurroundingText` option. A response containing one complete JSON object or array with ordinary explanatory text or Markdown fences around it can be read without another AI request. The scanner respects nested containers and escaped strings; the extracted substring must still pass `JSON.parse` and the existing question/selection validators. Source text is taken from the original memories, never from surrounding explanations.

This is conservative extraction, not JSON repair. Multiple containers, mismatched brackets, incomplete outer containers, malformed JSON and JSON fragments outside the container remain failures; the parser never chooses a nested result from an unfinished outer response. Ambiguous wrappers containing brackets or double quotes are left to the existing retry path. Incomplete wrapped containers are reported as `INCOMPLETE_JSON`, without claiming a token-limit cause. The default parser behavior for collection, side records, dates, maintenance and connection tests is unchanged. Output schemas, prompts, token settings and retry counts are unchanged. Update/reload the extension; server-execution users also update the server plugin checkout and restart SillyTavern. Re-embedding is unnecessary.

## Archive Lore 0.5.38: retired name and story notes

The 이름·서사 메모 editor, chat/character policy management, manual current-story note injection and direct-name-mention search restrictions have been removed. Previously saved policy fields are ignored; they no longer filter search candidates, recent events, constant entries, native keyword activation or State Index associations. Old notes are not converted into State Index records.

State Index remains available with its existing evidence linkage, placement and token-budget rules. Existing lorebooks, source ranges, collection receipts, prompts and embeddings are preserved; no recollection or re-embedding is required. Update and reload the extension. Server-execution users should also update the server plugin to 0.3.43 and restart SillyTavern.

### Native Weave Kit slot support

Archive Lore reads the active slot through `globalThis.weaveKitArchiveSource(2)` when that provider is available. The provider supplies enabled constant entries and keyless search entries from matching `per`, `kink`, and `NPC` outlets. Keyed entries remain under Weave Kit's native keyword activation. Without an active source, normal lorebook behavior is unchanged.

Slot content is a temporary, read-only search book. Question, dialogue, and embedding recall use the existing selection, source-validity, and injection budget rules; constant entries follow core handling. Selected entries retain their outlet placement. Stored book selections and collection destinations never acquire a virtual slot name, and edits must be made in Weave Kit. A slot switch, edit, or deactivation during generation prevents injection of the old result. Active slots use ordinary browser/server recall instead of detached Relay preparation.

Server indexing and recall require plugin 0.3.27 or later advertising `weaveKitArchiveV2`. The server accepts only the three supported slot entry IDs/outlets, rejects virtual write targets and maintenance/collection requests containing virtual books, and does not save virtual lorebook files. Both reader source files export `WEAVE_KIT_ARCHIVE_PROTOCOL = 2` so installers can recognize native support without rewriting them.

This Archive-only update does not remove previously installed source patches or change the Weave Kit installer. Existing local modifications can still block `git pull`; migrate the known legacy patches separately while preserving unrelated edits. Do not run the legacy `--remove-archive` routine against a native version, as it can remove official integration code.

### Selecting legacy records in collection recovery

In **수집 복구·초기화**, **소속 미확인 옛 기록 직접 선택** enables individual selection of generated records whose current-chat ownership cannot be established. Each candidate shows its title, book and a plain-text preview of up to 500 characters. Records with conflicting chat/character identities are omitted from both selectable and excluded-item displays. Read-only virtual books remain excluded. Unmarked manual entries are not added to this recovery list. Unidentified legacy records are offered only from current memory bindings and this chat’s explicit side-output book overrides. Global side-template destinations are discovery candidates only: their verified current-chat outputs and matching interrupted-recovery receipts remain available, but their other-chat and unidentified records are not offered. Missing discovery-only destinations do not produce a missing-current-book warning.

The option starts disabled. Select the desired recovery options and records, then use **선택한 항목 실행**. There are no recovery preset buttons; each memory/side category checkbox selects only that category. Disabling the legacy option clears its selections. The deletion planner independently requires the opt-in, retains dependency checks for linked copies and summaries, and the final confirmation marks unverified records. Deleting a shared legacy record also removes it for other chats using that book.

Deletion removes only the selected entry keys. Even when the final entry is removed, the lorebook file, its configuration and its existing connections remain. Side-prompt templates and chat text are preserved. Progress, pending records and hidden-message state change only according to their separate selected options.


### Archive Lore chronological consolidation default

In simple and advanced mode, one successful manual consolidation creates one new lorebook entry. The item limit and token budget control individual model requests. Archive Lore joins the resulting paragraphs in source order, using calendar order for ISO-dated titles, without another summarization request. The combined title uses the first and last distinct endpoints, and the entry keeps the union of source IDs and keywords. A single result retains its own title.

The optional preview shows one editable draft. Accepting it saves once. Simple mode saves directly with its usual entry settings. The pass limit still applies. Unprocessed or unassigned sources remain active even when disabling originals is enabled. Correcting the JSON of a failed pass retains earlier successful parts and maps the corrected labels within the failed pass. Existing lorebook entries are not merged on upgrade.

The Consolidation Prompt Manager provides one Archive Lore default, **아카이브 로어 · 시간순 통합** (`archive_lore_chronological`). It is available on fresh installs and upgrades, including previously empty prompt files. Each model request produces one English chronological summary with a concrete title, retrieval keywords, source membership, and the existing JSON response schema. Large runs can still be divided into multiple requests by the existing input-budget batching. The prompt compresses repeated events while retaining consequential history, causes, decisions, outcomes, changed agreements, uncertainty, and ongoing conditions without fixed thematic headings or a fixed compression ratio. Accepted/previous summaries are reference-only; chronology-gap markers are not memories.

Built-ins appear without copying their text into user storage. Editing saves an override that survives reloads; a valid custom default selection remains selected. When no usable custom default remains, the Archive preset is the fallback. Existing fingerprint-based migration removes only unchanged retired Memory Books prompt text, preserving edited/custom prompts and saved lorebook entries. The new built-in selection survives save/reload and JSON export/import. This does not restore legacy built-ins, add automatic execution, or change the ordinary collection or side prompts.

## Archive Lore State Index

Person cards show the name, current role or state, description, and edit control. Classification and date metadata are omitted from the cards. Injection likewise includes the name, current role or state, and description without the classification label. Classification and dates remain stored for identity matching, chronology, and backups; existing records need no migration or re-analysis.

New entries must be classified as a durable state or major incident. Later evidence can end a state under its original ID, which removes it from current recall until that evidence is rolled back or superseded. Records saved before this classification are held out of current recall until rebuilt. They remain in the existing index and can be exported before rebuilding.

The State Index collects, displays, and injects individual person profiles. A profile summarizes the person’s continuing role and confirmed lasting condition. Earlier incident, relationship, and standalone condition records remain stored and exportable. **인물 상태 다시 분석** refreshes people from the linked lorebook. Approving its draft replaces the existing person list with selected profiles. Editing starts with the Korean display text. Saving retains the entered Korean and translates changed fields to English for injection. The English editor remains available. Translation uses the configured state analysis profile, and a failed translation leaves the saved record unchanged.

Open State Index from the collection tab or the simple-mode home. **이 로어북에서 사용** defaults to on per collection lorebook; migrated saved choices take precedence. All rooms linked to that same book share the latest profiles, edits, enabled setting and resets. This includes manually linking the book in standard mode and rooms created before the update. Returning to an older room uses the shared latest state, not a historical snapshot. Different books stay independent, and identically named people in another book cannot link to this book's recalled entry.

Generate from the selected collection lorebook or update missing sources when ready to make analysis requests. Each analysis processes source excerpts in batches and retries malformed or truncated answers with smaller batches. Manual analysis continues within the open SillyTavern tab when you switch chats or characters. When it finishes, a draft identifies its origin book and chat. Applying selected records from another chat saves directly to the pinned origin book, without changing the currently selected book. After a stop or failure, resume from the saved checkpoint. No migration makes analysis requests automatically.

The server-side lorebook file stores the versioned index, history, evidence and manual edits under top-level `archiveLoreStateIndex`. It is extension metadata, not an injected lorebook entry. Entry bodies and embeddings are untouched. On first access to a book without canonical state metadata, Archive Lore imports matching legacy chat indexes and pending saved results from the current room and source chats identified by that book's stored provenance. Legacy chat copies remain untouched as a recovery source. Unidentifiable source chats cannot be guessed or imported automatically. An existing canonical index, including an intentional empty/reset index, is authoritative and never re-imports old copies. Rename/copy rebinding validates evidence against the destination book. JSON backup/restore includes only the state index and checks destination entry fingerprints.

A state can link to original text or a specific collected entry. Invalid evidence is excluded from recall. Appending to a daily entry preserves unchanged prefix evidence; replacement or removal invalidates it. Original chat identities and source ranges remain attached for undo and branch validation. Collection undo trims only the affected origin chat's changes, even when another room has the same message numbers. A branch with a copied book gets an independent index and excludes the parent's post-fork states and recent bookmarks; book-only states lacking verifiable fork provenance are conservatively omitted. Merely reusing the same book continues sharing it. Writes use the collection write lane and check the saved state for conflicting changes before replacing it; failures leave the prior saved document intact.

Historical analysis covers the full contents of the selected collection lorebook. The token-warning threshold caps each request, with reserves for the prompt and response. Long content spans multiple requests. Closing the panel leaves the job running. Reopen the panel to check progress or stop the job. Browser and server recall share the recent-event continuity rules; server execution requires plugin 0.3.36 or newer for this release.

State-enabled collection updates after the original memory has saved. Analysis has a separate request on this path because collection formats and presets can use different response schemas. Failed analysis leaves saved memories intact. During generation, State Index uses existing selection requests and local lookup only. The selected memories and their linked state are budgeted together. A person links through an unambiguous name in the selected body or a matching evidence quote in that passage. Sharing a source entry or a title alone does not link every person from that entry. The same check applies to recent memories and cores; people actually mentioned in a constant core can accompany it on successive turns. Use the existing full injection view to inspect the state block. Server recall requires the matching updated Archive Lore server plugin.

State Index text follows its linked memory's native placement in both modes: before/after character definitions, configured in-chat depth and role, or another native position/outlet. Each placement receives only its linked states, deduplicated across memories in that placement. The same state is repeated when needed at different placements, and every copy and its wrapper count toward the existing Archive recall budget. If the source and required states cannot fit together, lower-priority source memories are excluded with their states; native keyword activation cannot restore those excluded sources without their states. Constant memory bodies remain outside the Archive budget, but their associated states remain inside it.

Each state block is appended to an existing source entry's transient injection content at the same placement, after its closed memory wrapper. No synthetic UID is registered in native WI scanning or WORLD_INFO_ACTIVATED. The last Archive-managed entry in that placement's native rendering order carries the deduplicated state block; its real book/UID, order and position remain unchanged. Other extensions can read or edit that UID through normal stored-entry commands. Source records, settings, and persistent State Index data are unchanged, and states are never written into the stored memory/core body. Implicit default depth/role values are materialized only on transient entries sharing a state block so the host groups them consistently. Constant bodies stay outside the Archive recall budget while their attached states remain inside it. Both separately counted state text and joined memory/state bodies are checked before activation. The old depth-1 in-chat state slot is cleared. No state suffix is added when there are no eligible states. Repeated scan passes rebuild the suffix once, without duplicating it or merging a memory wrapper across a state block. Verification in tests/archive-lore-state-placement.mjs uses the host's actual eleven-position assembly, WORLD_INFO_ACTIVATED emission, and get/set entry field callbacks with mocked storage and an external listener; no physical phone or arbitrary third-party extension configuration is assumed tested. Diagnostics include each placement and its actual registered state text. With State Index records available, Relay waits for ordinary recall before native WI assembly rather than placing states in its deferred in-chat slots; no extra analysis request is added. Update the server plugin to 0.3.40 and restart SillyTavern when using server execution.

## Archive Lore Overall Core

The default outline prompt preserves supported causes, consequential choices, outcomes, and important changes across genres. It attributes stated feelings, explanations and accusations, distinguishes them from confirmed narrative facts, and does not infer unstated motives from actions. The ending preserves the latest supported turning point instead of repeating an obsolete dynamic. Compression retains causal links and uncertainty before routine scene details. An untouched saved copy of the earlier default resolves to the new default; custom prompt text is preserved. Existing outlines are not rewritten by updating the extension. Rebuild in standard mode to revisit all saved memories with the new rules, or continue incremental updates after collection. The prompt can only use supplied saved memories, so it cannot recover facts absent from those inputs.

**전체 코어** is one shared lorebook entry containing the premise, major turning points, and current direction in story order. All chats using the same book reuse that core for injection and update the same entry after collection. Returning to an older chat uses the book's latest core. Existing per-chat cores can be reused immediately, without an analysis request on reload. If a book already contains several legacy cores, one verified core is selected (updated shared core first, then source collection recency and UID); older duplicates remain stored but do not inject alongside it. A subsequent refresh includes collected memories from all rooms in that book, carries the previous outline forward, and reads new evidence. Inserting earlier evidence triggers a full chronological rebuild rather than appending it as a later event.

**기억 수집 후 전체 코어 자동 갱신** now defaults ON in standard mode for new and existing chats with no explicit saved choice. An explicitly saved OFF is preserved. The toggle remains per chat; simple mode always refreshes after collection. Merely updating, opening a chat or opening the panel does not call AI. Automatic refresh saves without a separate approval popup; manual rebuild still previews the draft. Simple mode uses After Character Definitions, constant activation, order 100, and recursion prevention. Standard-mode refresh preserves an existing entry's user settings. Edit the instructions under **기억 수집 프롬프트 → 전체 코어 프롬프트**. Failed generation or conflicting source/core edits leave the saved core intact.

Branch copies keep independent cores. Versions containing parent evidence beyond the fork are excluded; a surviving earlier version can be used instead. Rebuilds also exclude unsafe copied source content, retaining a verified older prefix when available without changing the original memory body. If no safe version exists, the core waits for a rebuild from eligible sources. Existing copied branches use their stored branch provenance during recall. The book's core stays outside Archive's recall budget, with the same 1,000-token target and 1,500-token maximum. Server recall requires plugin 0.3.38 or newer for the current evidence checks. When an active Overall Core requires native placement, recall finishes before assembly instead of using the deferred Relay slots.

New same-date collections in a copied branch use a separate daily entry when the copied entry has a core source limit. Subsequent child collections can append to that new entry normally. Already-saved child additions inside a limited legacy entry are recovered only from verified append/undo metadata, without reading the excluded parent events. Core evidence retains checksummed source slices for these projected bodies; no original memory prose is rewritten. Undo restores the previous core when its original evidence remains valid.

Core analysis includes enabled collected and consolidated memories even when their activation is constant (blue). Disabled originals, unrelated constant definitions, side records, and Overall Core itself remain excluded. Constant activation still keeps those entries outside the Archive recall token budget; it no longer disqualifies a collected memory from outline analysis.

Core evidence now checks source body text independently of titles. Renaming a memory does not discard its valid core or require another analysis request; changing or deleting referenced body text still invalidates affected versions. Existing verifiable legacy references are upgraded under the book write lane when opened or read, without AI calls or changes to the source entries and undo snapshots. Already-invalid legacy references cannot be safely repaired from a title-and-body checksum alone: use the next collection or a manual core rebuild to establish new evidence. Failed migration saves leave stored data unchanged and can be retried.

An empty, malformed, truncated, or overlong Overall Core response retries the failed batch once with more concise output instructions and the same evidence. Completed batches are not restarted during this retry. A second failure reports its specific cause and preserves the saved core. The retry fits within the same configured warning threshold and adds no request when the first answer is valid.

The simple-mode home shows State Index without a separate Overall Core button. Overall Core remains automatic after collection in simple mode, including when the standard-mode automatic option is off. Use standard mode to inspect or manually rebuild the core. Hiding the button does not start analysis merely by opening the home or generating a chat reply.

Overall Core generation targets 1,000 tokens and rejects drafts above 1,500 estimated tokens after one retry. Request splitting reserves room for the longer previous outline and the output. All Archive-managed constant entry bodies, including Overall Core and ordinary blue/always-active entries, are outside Archive Lore's recall injection budget whether State Index is on or off. Linked person states remain a separate state block inside the recall budget, including when linked by constant entries; they are not stored as part of the core. Required states are still kept together with their source, so a source is omitted if its required state cannot fit. Search/recent memory, guidance and linked states share the configured recall limit. This does not increase the generation length limit of Overall Core or alter any saved entry contents or settings.

Recall usage displays separately report Archive-budgeted `tokens`, all managed constant body `coreTokens`, and their sum `injectionTotalTokens`. Native injection also retains `overallCoreTokens` for the Overall Core subset. Diagnostics distinguish prepared/reserved output from installed slots, and historical diagnostics with no constant count show it as uncounted. The actual injection viewer counts its displayed source blocks. These totals cover only memory injection managed by Archive Lore, not the complete model request, character definitions, dialogue or unrelated native lorebooks. Constant entries still consume the model's actual input context. Existing saved cores remain intact and are rewritten on the next collection or manual rebuild. Server recall uses the same budget rule with plugin 0.3.35 or newer.

## Archive Lore simple mode

Opening or refreshing simple mode skips the hidden preview of the previously selected scene. Choosing Collect now still validates the new range and warns if it contains no visible messages.

The Archive Lore home has a simple-mode switch. It does not schedule collection or run a model when enabled. **Collect now** processes uncollected messages from the saved checkpoint through the latest message in sequential, token-bounded date-grouped requests. Short scenes still use one request. Each request includes as many whole messages as fit within 95% of the 100,000-token warning threshold. The estimate uses the complete generation prompt (including previous memory, date instructions, keyword/event instructions, outgoing regex and the existing 300-token estimate allowance), not message count alone. The measured prompt is reused for generation. This remains the extension's character-based estimate, not a guarantee about a provider's actual context/output limits. Undated opening messages inherit the first explicit story date only if no earlier date marker or explicit time jump intervenes. Ambiguous or unavailable dates stay unknown; real message timestamps are never substituted.

After each confirmed save, simple mode persists the completed message boundary before running cancellable follow-up work. The next chunk is measured again with the newly saved previous memory. Date groups may span multiple requests; their date labels and original inclusive message ranges are preserved. No message text is truncated to fit. A single message that cannot fit together with its prompt/context stops with a specific explanation, retaining any previously saved chunks. Failures stop the loop; the next **Collect now** starts after the saved boundary. The progress notice identifies the request number and message range. Source edits, chat/book switches and stop requests prevent subsequent generation/saves. Each click's successfully saved prefix shares a collection identifier for undo. Ordinary/manual date collection retains its existing single-request behavior.

From 0.5.53, simple and ordinary collection can start the State Index, Overall Core and up to three side prompts together after saving the memory. A provider rate-limit error (HTTP 429) during these updates restores the previous shared limit of three for collections started in the next five minutes in this session. Queued memory jobs allow only their own after-memory side prompts to start during this phase. Each write waits for earlier writes to the same lorebook and reads the latest data before saving.

Automatic State Index updates group up to eight original fragments within an estimated 12,000 source tokens when the configured threshold leaves enough space. Smaller budgets retain groups of up to four fragments and 6,000 source tokens. If the model truncates its response, the index retries with a smaller group when possible. Automatic Overall Core updates can pack up to 12,000 estimated payload tokens while retaining the original checkpoint boundaries. Manual analysis and manual core generation keep their previous limits.

The next collection range advances when each memory is saved. For a split collection, only the last saved range produces a completion notice, including after an interruption. The notice waits for follow-up jobs and auto-hide. Embedding counts may remain pending while collection is busy. Completion does not wait for automatic embedding.

For simple automatic splits, the next body can generate while the previous State Index update runs. Each new prompt still uses the saved previous memory, and the next save waits for that update to settle. In both modes the collector can reuse a matching validated book for previous context. When recent event bookmarks are enabled, the collection model returns four integers per event in order (first message, last message, first paragraph, last paragraph). Named fields remain readable. Saved prose, source checks and stored bookmark format are unchanged.

Simple mode (0.5.51+) and ordinary mode (0.5.54+) record pending State Index, Overall Core and enabled after-memory side work in the same lorebook write as the memory. Each successful update clears its own work. A side prompt targeting a separate book clears its receipt in the source book after saving the destination. Ordinary mode retains its profile choices, automatic update switches, selected templates or set items, previews, target overrides and side history settings.

A temporary connection failure or invalid response can trigger one immediate retry of the affected work. Cancellation, authentication errors, timeouts and rate limits skip the immediate retry. Verified State Index batches survive a later request failure. An unfinished multi-request Overall Core can resume from its draft when the prompt, prior outline and input prefix still match.

Use **Collect now** again to retry unfinished tasks, even when there are no new messages. With new messages, each enabled side receives its own missed dialogue alongside the new scene. Recovery uses the original selected message IDs and checks the chat, lorebook, message fingerprints and memory prefixes. Automatic hiding does not invalidate the selection. An ordinary side is matched by template, set item, runtime macro values and target settings. A disabled or unrelated side does not receive the missed messages. A user rejection in the side preview dismisses the task. Earlier ordinary collections saved before 0.5.54 and simple collections saved before 0.5.51 lack these receipts. The extension cannot automatically identify every past omission from those collections.

In simple mode only, further chunks and later collection clicks for a known story date append their new text to the last matching base memory in source order, keeping its original UID and existing prose. Previously saved split entries with that exact date title remain separate and retain their UIDs, content and metadata; they are never deleted or renumbered by this append. Only the fresh, unpublished staged entry is removed when its text is appended. A date without an existing match starts a new entry. Unknown dates and other chats are never merged. The simple collection prompt treats previous memories as reference only and asks for new events and changes without recapping old content; this reduces repetition but does not guarantee model compliance. Stored earlier prose is never re-summarized. Reference context uses the latest collected fragment instead of repeatedly sending the growing whole day. Ordinary mode keeps its full previous-memory context and separate-entry saving behavior.

Collection response validation rejects recognized task-completion receipts (for example, a memory-archivist task.json completion notice) instead of saving them as story memories. The check covers ordinary content/summary/memory_content and every date group before the batch is saved. It is a conservative textual guard, not an AI factuality check; actual narrative and quoted task messages are not removed. A rejected response stops the attempted collection without advancing its checkpoint or running its post-save work; earlier successful split requests remain saved. Debug-enabled collection diagnostics retain the rejected response with TASK_ACKNOWLEDGEMENT. Existing saved entries are not automatically deleted or rewritten.

Append metadata retains exact source segments, shifted recent-event bookmarks and per-click restoration information. Regeneration uses only those segments, including noncontiguous visits to the same date. Undo removes the current click’s appended text and restores earlier entries and receipts; it deletes dates first created by that click. Legacy receipts created before 0.5.45 can still restore old split entries separately. New receipts restore only the append target and leave other saved entries untouched. This update does not automatically recreate UIDs already removed by previous versions. Post-save manual edits prevent automatic undo rather than being overwritten. Overlapping already-collected ranges, linked copies and existing compression dependencies stop the append with an explanation. Appending is staged and uses the same checked writer as collection; failures preserve the last committed prefix.

Selected simple-mode side prompts run once, after the final chunk has saved, using the entire source snapshot from that collection click, captured before auto-hide. Intermediate chunks do not run side prompts. Side requests retain their existing prompt/context behavior and provider limits; memory chunking does not truncate their source transcript.

Simple mode uses runtime overlays. Turning it off restores the existing interface and stored advanced settings without rewriting custom profiles or prompts. It uses the built-in Archive collection and chronological consolidation prompts. Collection uses 30,000 output tokens, a 100,000-token warning threshold, one previous memory, no generated activation keywords and direct saving without previews. Collected messages are hidden while keeping the last five visible; later uncollected messages remain visible. Storage follows the chat lorebook and automatically creates and binds one when none is assigned. An unavailable named book still reports a recoverable error.

New simple-mode lorebooks use `{{char}}-{{user}}` (character name and current persona name). Existing book names and bindings stay unchanged. Name collisions receive the existing numeric suffix; standard mode keeps its saved naming template.

The three built-in side records are checked initially and can be toggled individually. Only selected defaults run after the whole date batch; advanced custom automatic sides are not included. Existing side identities and migrated aliases are retained, while edited prompt definitions remain untouched. Side records are saved to the memory's captured destination. Consolidation is still started manually.

Search is enabled with automatic embedding, question search, two recent messages, 5,000 review tokens, 3,000 injection tokens, two concurrent selection requests, 24 candidates and hidden recent events at 25%. Existing connection credentials and embedding models remain user-specific. The compact connection form exposes AI and embedding setup while advanced search controls stay hidden. Mode changes are blocked during collection, queued work, search and reply generation.

Storage: STMemoryBooks.moduleSettings.archiveLoreSimple contains enabled, connectionId and sides (preferences, commitments, feelings). No API credentials are shipped. Empty connectionId follows the existing collection profile connection. Runtime helpers live in lore-simple-mode.js, and the dedicated home is in lore-simple-ui.js.

Simple-mode memories and all three side records use after-character insertion (position 1), recursion prevention, and manual order 100. These values also apply when an existing side record is updated; advanced profile/template settings remain unchanged. The side choices use a compact wrapping checkbox row. The home and collection completion dialog no longer show the saved-memory viewer shortcut.

Simple-mode consolidation uses the same after-character insertion, recursion prevention and manual order 100. Its form fixes these controls, and each queued/recoverable save captures the effective settings. Ordinary consolidation preferences remain stored unchanged and return when simple mode is disabled.

Simple mode saves its three side records as selective injection (green: constant=false, vectorized=false), including updates to existing side records. Consolidated memories use constant injection (blue: constant=true, vectorized=false). Both keep after-character insertion, recursion prevention and manual order 100. The consolidation activation control is fixed in simple mode; ordinary collection-memory activation and advanced settings remain unchanged.


### Collection prompt availability after updates

The Summary Prompt Manager always exposes `archive_lore_collection` (Archive Lore · Memory Collection), sharing the unchanged collection text and native JSON adapter used by simple mode. The built-in is virtual; new installs and existing empty catalogs do not need a saved override to see or use it. Edits take precedence, and copying/exporting includes the effective prompt. Removing a built-in override reveals its shipped default, matching the consolidation manager.

Only fingerprint-matched, unedited Memory Books prompts are retired. Edited legacy prompts, custom names/imports and Archive overrides remain intact. Empty profile selections and missing legacy stock keys resolve to the Archive default; a missing custom key is not silently replaced. Existing explicit profile prompts remain authoritative. The profile editor selects the same effective default, and new profiles start with the Archive preset. Invalid/unreadable prompt files still fail without overwriting existing data.


Simple mode fixes all three side categories to `sideWriteMode: refresh`. Each request reads the prior side record and collected dialogue, then saves a complete current-state replacement. Explicitly completed/canceled commitments and obsolete history are pruned; unresolved or uncertain facts remain. Runtime generation neutralizes the known legacy default history-retention instructions and supplies category-specific rules for the effective write mode, preserving the existing headings and stored settings. Refresh retains one current relationship per pair, active commitments and preferences; continue preserves significant past changes and closed matters in addition to current facts. Existing advanced templates and their chosen modes are not rewritten. Explicit regeneration uses the current effective mode as well. The automatic split toast is shown only when the fitted range actually requires multiple chunks. This takes effect on subsequent simple-mode collection, not through a retroactive rewrite of stored records.


Simple-mode side choices share the Archive side-toggle checkbox sizing (18px) and use compact labels (0.82 × the host font size). Home text-input styling excludes checkboxes and radio buttons, preserving the host checkbox shape instead of adding text-field padding and rounded corners.


Both static notes below the recent-event percentage in Search/Embedding settings follow the global detailed-help switch. Hiding these explanations leaves the percentage control and recent-event behavior unchanged.


Simple mode forces `keywordActivation: false` for Archive search-target books at runtime. Stored activation keywords and the advanced keyword preference are not changed; disabling simple mode restores the saved preference. Constant consolidated memories and unrelated lorebooks keep their existing behavior.

### Independent Archive Lore namespace

Archive Lore can be installed alongside Memory Books. Its collection settings and chat markers use `ArchiveLore`; existing retrieval settings retain `archiveLore`. Its DOM/CSS/event identifiers and command names use `archive-lore-`, and its count macros use `archive_lore_memtierN`, `archive_lore_memclips`, and `archive_lore_memside`. For example, `/archive-lore-creatememory` belongs to Archive Lore; `/creatememory` is not registered by Archive Lore. External quick replies using old commands must be updated explicitly. There is no forced per-character extension switch or synchronization between the extensions.

On upgrade, proven legacy Archive settings and prompt files are copied to independent storage, leaving the original Memory Books settings/files intact. Existing independent values take precedence. Archive-owned lorebooks migrate metadata keys only, preserving entry IDs, text, user titles, placement, state/core links and embeddings. One immutable pre-migration server-file backup is retained per affected book, and writes are read back before accepting them. Ambiguous original-only books are not automatically rewritten. Legacy data loaded through an explicit Archive operation or imported through its managers is converted at that boundary; old downloaded backup files are not modified in place. Compatibility reads and recovery fingerprint normalization remain to preserve old undo and consolidation receipts.

Chat metadata keeps the original `STMemoryBooks` namespace and copies eligible Archive progress to `ArchiveLore` without linking subsequent edits. Prompt migration failures stop initialization instead of replacing unreadable data with defaults. Settings persistence waits until the host permits writes, without blocking extension startup. Book migration checks for intervening edits and preserves a backup on failure; this is not a server-side transaction across multiple clients.

The namespace tests exercise migration, failures, independent command registration and old recovery receipts. Browser fixtures exercise mobile/desktop Archive controls beside original-style Memory Books controls. They do not substitute for live end-to-end testing with both complete extensions installed. Both extensions still use the host's lorebook system: deliberately binding the same lorebook to both does not make separate copies or automatically disable either extension's retrieval/automation settings.

#### Namespace coexistence verification

Verified locally with an isolated SillyTavern 1.19.1 server, Archive Lore's server plugin and Memory Books 9.6.1 (`8971577102d1acfce7794139d0d036a341494a64`). Synthetic fixtures were used; production user data and credentials were not copied. The full Node suite passed 1,490 tests with no skips; build, syntax and whitespace checks passed. Browser fixtures covered 320/390/1000-pixel layouts. Host WI assembly preserved all nine tested placement variants and the injection budget.

The live coexistence test opened each extension's own settings, upgraded old collection metadata, retained a saved #0–#3 checkpoint, undid only #2–#3, retained earlier/manual memory and original Memory Books metadata, unhid the corresponding messages, and reloaded the chat. A separate server stop/start check confirmed the saved cursor and undo result on disk. Fresh installation was checked across three browser launches: Memory Books-only prompts, cursor and lorebook bytes remained independent. An unchanged pre-migration producer generated `tests/fixtures/namespace-legacy-workflows.json`; tests exercise its side rollback snapshot, pending progress, branch undo and consolidation source receipt.

Two additional boundaries were tightened after this audit: only settings actually copied from a legacy Archive installation authorize prompt-file migration on subsequent launches; passive reads do not convert original-only books. An unsaved empty state index now remains in memory until explicit modification or actual legacy-state migration, avoiding writes merely from visiting another extension's chat. First state creation, explicit toggles, detached draft application and concurrent-change rejection remain tested.

Live audit scripts are `tests/archive-lore-namespace-live.mjs`, `tests/archive-lore-namespace-fresh.mjs`, and `tests/archive-lore-namespace-restart.mjs`. The first two intentionally seed synthetic records and require `ARCHIVE_NAMESPACE_AUDIT_ROOT` pointing at a disposable ST clone with a `.namespace-audit-allow-seed` file containing `disposable Archive Lore namespace audit`. They use the clone's `audit-data/default-user` and loopback port 18137, with both extensions installed. Set `PLAYWRIGHT_MODULE` and `CHROMIUM_EXECUTABLE_PATH` when needed. Run the restart verifier after the live upgrade test and a server restart; it is read-only. Fresh and upgrade tests must run sequentially against the disposable server. Paid-model generation, a physical phone, and arbitrary multi-client races were not tested. The namespace migration is included in Archive Lore 0.5.31 (server 0.3.41).


### State Index Korean manual-edit translation (0.5.32)

Korean manual fields retain their existing input limits, but their faithful English translations no longer share those character limits. Manual English content is serialized in full for recall, without the old 340-character description truncation; existing state-plus-memory token fitting still applies and removes whole linked groups when they cannot fit. Automatic state extraction limits remain unchanged. The English editor can display and edit longer translations.

The translation reader accepts a flat response or one unambiguous fields/translation/translations wrapper. Invalid JSON, missing English fields, remaining Hangul or provider-reported output truncation trigger at most one format repair from the original edited Korean. Continued failure reports its specific cause and leaves saved data and the on-screen Korean draft intact. Transport and storage failures do not trigger translation retries.

Verified: 110 targeted Node tests (state edits, persistence, native placement and token fitting), plus browser editing at widths 320/390/1000. Cases include a complete English translation longer than 340 characters, reload from the linked book, failed-save preservation, malformed model output, and retained editor text. Model responses were fixtures; the user's actual provider response and a physical phone were not available for testing.


### Compact State Index injection cache (0.5.33)

A person state can retain a versioned recall cache alongside its complete English original and Korean display. Collection requests now ask for an additional English injection field, targeting 15-35 words while preserving identity, role, durable changes, negation and uncertainty. Korean and English manual edits generate the cache in their existing translation request and save it atomically with the source. The UI still edits/displays originals. No new lorebook entry or AI call during recall is added.

The cache is bound to subject/status/description and is used only if that binding matches and its English text is shorter than the complete state body. A missing, malformed or stale cache falls back to the complete current source, never to a previous state summary. An invalid optional summary does not discard a valid manual translation; the editor explains the fallback. There is no hard word-count truncation. Related memory and state are still fitted together within the unchanged injection budget, and the compact text follows native WI placement with existing deduplication.

Schema version 1 remains readable with this optional field; old backups and existing states need no destructive migration. New or changed collected states acquire caches. Saving an unchanged existing state can generate its cache without recollecting messages or locking the original as a manual edit. Installing the update or opening/searching a chat does not start bulk AI calls. Undo, branch source filtering, book sharing and backup/restore carry source and matching cache together.

Validation uses deterministic AI fixtures: collection/edit request count, Korean/English source preservation, obsolete cache rejection, storage-failure rollback, reload, shared-book persistence, undo/branch/backup, and a memory that fits the same budget only with its compact state. Mobile-width browser fixtures verify original text display and success/fallback notices. Live provider summarization quality and a physical phone remain unverified.

Final release validation: all 1,504 Node tests passed, plus browser fixtures at 320/390/1000 pixels, JavaScript syntax checks, build and whitespace checks.

### Partial recent-event provenance and search overlap (0.5.34)

Each independent AI event bookmark is validated separately. Missing source messages, invalid paragraph indices or uncovered paragraphs no longer invalidate other complete verified events in the same entry. Conflicting overlapping paragraph ranges are excluded together; exact duplicate descriptors are considered once. No source text is rewritten or inferred. A bad atomic cause/outcome bundle is still excluded whole. Same-date append retains verified fragments and exact undo provenance.

Older invalid metadata with a retained verified prefix can now contribute that prefix after normal body/source checks. Empty or absent old mappings cannot be reconstructed without evidence. Edited bodies, ambiguous source locations and branch cutoffs retain their guards; ordinary search remains available independently. This read-time compatibility does not rewrite old lorebooks, embeddings or undo receipts.

Recent/search overlap checks normalize whitespace and recognize shared complete sentences within the same entry. A search group is dropped only if every member, including transitive required context, is covered by kept recent bundles. For partial overlap, a fitted selected search group wins over the conflicting whole recent bundle. Groups that cannot fit cannot evict recent events. The existing total token cap, wrappers, guidance and state fitting remain in force, with no additional AI request. Similar meaning, different wording or separate entry identities are not automatically treated as duplicates.

The ordinary injection viewer hides budget-excluded counts and item lists, including old saved display snapshots. The debug report retains them. Other provenance notices remain visible. Tests passed: all 1,511 Node cases, plus injection-view browser fixtures at widths 320/390/1000. New cases cover invalid middle paragraphs, retained legacy prefixes, overlapping maps, exact source preservation, append/undo, whitespace and partial overlap, required context and hard budgets. Actual provider output and a physical phone were not exercised. Server plugin version is 0.3.42; running server processes need a restart to load updated server-side modules.

### Story-level English overall core (0.5.35)

The default core prompt now explicitly requires English regardless of source language. It groups related scenes into durable developments, prioritizes premise, evidenced causes, consequential choices, changed conditions and current direction, and omits routine detail unless it materially explains continuity. Dates do not dictate paragraphs; there is no event-count or token-filling quota. Attribution, uncertainty, relationship direction, completed outcomes and important older threads remain protected. The core must stand alone rather than assuming a separately retrieved memory will supply missing causal context.

The resolver recognizes the two previous exact built-in prompt texts (ignoring surrounding whitespace). Unedited defaults use the new prompt for display and requests; custom prompt strings remain unchanged, including small edits to a previous default. Previous strings remain as migration signatures. Loading the update neither rewrites saved core prose nor triggers AI; subsequent core generation/refresh uses the resolved prompt. Existing core placement, source records and embeddings are unchanged. No new cross-core semantic deduplication or automatic suppression of detailed recalled memories is introduced.

Target 1,000 and maximum 1,500 estimated output tokens remain unchanged. The expanded prompt counts against the existing request threshold; an insufficient threshold fails before any AI call and preserves the existing core. The 6,000-token fixture no longer accommodates the new default plus reserved input/output, so multi-batch budget tests use 8,000 and explicitly test safe rejection at 6,000. Ordinary 30,000/default and 100,000/simple thresholds are unchanged.

Validation: 1,514 Node tests passed, build, JavaScript syntax and whitespace checks passed. Tests use a frozen 0.5.34 prompt fixture, serialized/reloaded customized settings, mixed-language source fixtures, retries, multi-batch limits and existing source/core protection. Actual provider English compliance and narrative compression quality were not tested; these are prompt instructions, not a language detector or proof of summarization quality.

### Overall core prompt button layout (0.5.36)

The summary manager's overall-core prompt button explicitly joins the existing horizontal action-button CSS rule, including when the popup has no Archive surface wrapper. This prevents host/theme min-content widths from wrapping the Korean label character by character. Browser checks with production button markup and stylesheet at 320/390/1000 pixels, both with and without the wrapper, confirmed one text line and no horizontal overflow under a forced min-content host rule. This is a CSS-only behavior fix; prompt text, saved data and generation are unchanged. The user's exact theme and physical phone were not exercised.

In 0.5.37, the Summary Prompt Manager and Consolidation Prompt Manager headings omit their decorative puzzle/brick emoji in markup, built-in English fallback strings and non-English locale titles. Action controls and prompt content are unchanged. Locale JSON parsing, the two rendered Korean headings, build and syntax checks were verified.


### Evidence scope in overall core relationships and commitments (0.5.39)

The default overall-core prompt requires explicit source confirmation for relationship labels. Care, flirtation, intimacy, overnight stays and planned visits alone cannot establish a couple, exclusivity or mutual love. This applies equally to friendship, alliances, reconciliation and enmity; confirmed relationships remain intact and unilateral claims retain attribution. One invitation or promise remains one occasion. Recorded repetition or an explicit recurring agreement supports only its stated scope, not guaranteed future contact or completed plans.

During updates, supplied evidence describing only specific conduct or one commitment must not inherit an exaggerated relationship/routine label from the previous core. Partial-batch absence alone still cannot erase established earlier threads. The prompt keeps English-only output, story-level causes and changes, and the existing 1,000-token target / 1,500-token estimated cap.

The resolver also recognizes the exact 0.5.35–0.5.38 built-in text, with surrounding whitespace ignored. User-edited prompts remain unchanged, even for small edits. Existing core prose is not rewritten on update: the next generation uses the resolved prompt, and manual rebuild rereads eligible saved memories from the connected book. No source memory or embedding changes. Incorrect statements already present in those source memories can still propagate; prompt guidance does not verify truth against unseen chat text.

Validation covers serialized default migration/custom preservation, actual request and retry instructions, multi-batch budgets, existing-core protection and collection/injection regressions with mocked model replies. Live provider interpretation and physical-phone behavior are not tested.


### Preserve distinct outcomes during recent/search deduplication (0.5.40)

This supersedes the partial-overlap preference introduced in 0.5.34. A shared sentence no longer removes an entire recent event: both complete bundles remain eligible, so a cancellation, completion, cause or other unique fact is not discarded as a duplicate. Fully covered search groups can still be omitted only with all required context covered by retained recent events. A recent bundle can be replaced only by actually fitted search prose containing its entire normalized text from the same entry. No semantic guessing, sentence clipping or additional AI call is used.

The replacement is tentative: after rebudgeting, every originally reserved recent event must still be fully covered by the proposed final units. If newly promoted search results evict the covering group, the original fitted result is retained. The existing total cap, recent-event reservation, guidance accounting, source text, native placements and State Index fitting remain in effect. Ordinary budget exclusion is still possible; partial overlap itself is no longer an exclusion reason.

Regression cases cover distinct cancellation/completion outcomes, exact containment, context dependencies, a covering group lost during rebudgeting, and final native injection before/after character definitions and at depth. Existing sources remain unchanged. Update/reload the extension; server-execution users also update the server plugin to 0.3.44 and restart SillyTavern. No re-embedding or recollection is required.


### Constant entries survive State Index budget pressure (0.5.41)

All eligible enabled constant entry bodies, including Overall Core and ordinary always-active entries, remain outside the Archive recall cap. Neither preliminary State Index fitting nor final native placement can remove a constant body because its linked states do not fit. Existing source validity, disabled-entry and branch checks remain unchanged. Constant entries continue to bypass embedding and AI search selection; this update does not introduce or change embedding behavior.

When the existing recall budget is insufficient, omit optional state links from constant entries, preserving the full constant prose and its configured placement. Required state links from searched/recent memories remain atomic with those memories. A state shared by a constant and a recalled memory remains required for the recalled memory; per-placement deduplication and repeated-placement accounting still apply. Omitted constant-state annotations are reported separately from dropped memories. Source lorebooks and State Index storage are not modified.

Regression checks cover oversized states, oversized constant bodies, mixed constant/search sources, State Index on/off, all three search modes over repeated turns with no embedding/model requests, disabled entries, and native activation before/after character definitions, at depth and in outlets. Update/reload the extension; server-execution users also update the server plugin to 0.3.45 and restart SillyTavern. No recollection or re-embedding is needed.


### Collection request diagnostics (0.5.42)

The existing debug switch now also captures the last three memory-generation attempts in a separate session-only ring, appended to debug display/copy/TXT export. Enable debug before reproducing and copy before refreshing. A pending request shows elapsed time; completed records include the message range, profile, actual extension-side prepared output limits/model/transport, provider finish reason, and numeric usage where supplied (OpenAI, Anthropic and Gemini conventions). Missing usage is reported as unavailable, never inferred from character counts. ST presets, server adapters and provider-side caps may still alter limits after the extension boundary.

Streaming metadata is collected as it arrives so a final usage-only chunk does not erase the finish reason. Failed output excerpts are capped at 8,000 characters and sanitized; successful response bodies, request prompts, headers and provider reasoning fields are not retained. These diagnostics add no AI calls and do not change collection validation, retry policy or user settings. Search diagnostics cannot evict the separate collection ring. A browser refresh clears it; past errors cannot be recovered retroactively.


### Preserve collection after a core refresh failure (0.5.43)

Automatic overall-core refresh receives the collection settings snapshot on both direct and queued save paths. Previously its error handler referenced an undefined settings variable; a core failure could therefore replace the original cause with a ReferenceError and interrupt remaining post-save work after memories were already committed. The handler now warns using the correct mode, retains the original error, and lets side updates, auto-hide and completion processing continue under their existing rules. It does not retry or rewrite the saved memory.

Debug copy additionally includes a bounded ring of three collection/save/post-save failures with stage, lorebook/range and sanitized original error stack. Core aborts are excluded. Generation usage records remain separate, so a successful AI response no longer obscures a later core-refresh failure. Existing core data protection and next-collection catch-up behavior are unchanged.


### Overall-core generation follows collection response limits (0.5.44)

The whole-core request no longer uses a fixed 2,000-token output allowance. Manual rebuild and automatic refresh snapshot the effective collection maximum response length before analysis: general mode uses moduleSettings.maxTokens, zero inherits SillyTavern openai_max_tokens, and simple mode retains its existing 30,000-token overlay. Invalid/missing limits fall back to the 4,000-token collection default when no host value is available. Retries and all source batches use the same captured limit even if settings change while the request runs.

The outline target remains 1,000 tokens and the saved-body ceiling remains 1,500 estimated tokens. More generation room does not authorize longer stored cores. Input batching reserves the configured output allowance within the existing warning threshold. If that threshold cannot fit the requested allowance and minimum input, the operation reports the conflict without issuing a request, reducing the chosen maximum, or overwriting the saved core. Custom prompts and saved user settings are unchanged.
