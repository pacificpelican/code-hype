# CodeHype Architecture

*Planning document, v0.2. Source requirements: [prompt.md](./prompt.md). Stack conventions: [standards.md](./standards.md) (Alta Redwood technical stack, sections 1, 8, and 9; game-specific sections are intentionally ignored).*

CodeHype is a local-first, desktop-first text editor with a three-column layout (files / editor / AI dialogue). It ships as a local web app now and must stay portable to Electron or a mobile shell later. Per the Alta Redwood stack, it must **run with zero configuration**, **work on a plain static host with no PHP**, and **degrade gracefully** when no AI is available.

---

## 1. Goals and non-goals

**Goals**
- Edit local files in a real directory through desktop browser APIs.
- AI assistant that can answer, ask follow-ups, and propose edits to the open file or any file in the open project.
- Inline AI auto-complete in the editor.
- Swap LLM provider and model at any time from the dialogue panel.
- Runs from `index.html` on any static server; PHP adds optional server features.
- UI code never touches platform APIs directly, so Electron/mobile can be added by swapping adapters.

**Non-goals (v1)**
- Multi-user accounts, cloud sync, collaboration.
- Language servers, debugger, terminal, git UI.
- Mobile-first layout (it must not break on small screens, but desktop is the target).

---

## 2. Technical stack

```
+-----------------------------------------------------------------------+
|                         CODEHYPE TECHNICAL STACK                      |
+-----------------------------------------------------------------------+
|  Frontend: HTML5 / CSS / vanilla ES modules (no build step to run)    |
|  Editor core: CodeMirror 6 (vendored), behind an Editor adapter       |
|  Backend (optional): PHP proxy for cloud LLM keys; static-host OK     |
+-----------------------------------------------------------------------+
|  Filesystem (via FS adapter):                                         |
|    - Primary:  File System Access API (read/write real directories)   |
|    - Fallback: <input webkitdirectory> read-only + download to save   |
|    - Virtual:  IndexedDB "app files" (scratch/saved inside the app)   |
|    - Later:    Electron/Node fs adapter                               |
+-----------------------------------------------------------------------+
|  Persistence (settings, recent projects, chat history):               |
|    - Default: browser localStorage / IndexedDB                        |
|    - If PHP present: SQLite (default) or MySQL/MariaDB via config.php |
+-----------------------------------------------------------------------+
|  AI engine (configurable):                                            |
|    - Tier 1: Local Ollama (browser-direct or via PHP proxy)           |
|    - Tier 2: Cloud providers (OpenAI, Anthropic) via PHP proxy        |
|    - Tier 3: Deterministic fallback (no AI; editor remains fully      |
|              usable, dialogue shows an "AI unavailable" state)        |
+-----------------------------------------------------------------------+
```

**Why no framework/build step:** the standards favor zero-config local play and static hosting. Source is native ES modules served as-is. The only vendored artifact is a single prebuilt CodeMirror 6 bundle (`vendor/`), produced once by a documented script from one dependency tree (`@codemirror/state`, `@codemirror/view`, `@codemirror/merge`, and curated language modes) so duplicate `@codemirror/state` instances can never occur and day-to-day development needs no bundler. If the module count grows enough to hurt, revisit with Vite; the module boundaries below do not change.

**Run mode (v1):** a local CLI server plus a local web page, with no desktop wrapper yet. `php -S localhost:8000 router.php` (enables the proxy) or any static server (`npx serve`); both must work. Because `php -S` is single-threaded by default (and `PHP_CLI_SERVER_WORKERS` is unavailable on standard Windows PHP builds), all runtime ES modules load eagerly at boot and non-essential background requests (`complete`, `store.php` sync) pause while a `chat` stream is open. Electron is deferred; the adapter boundaries keep it a later swap.

---

## 3. Repository layout

```
codehype/
  index.html              # app shell (static-host entry point)
  router.php              # dev router for `php -S` (denies /storage/, serves static + /api/)
  config.php              # defaults (committed): providers, storage driver
  config.local.php        # overrides + API keys (git-ignored)
  api/                    # optional PHP endpoints (see section 9)
    llm.php               # LLM proxy: chat/stream, model list
    health.php            # capability probe: { php, sqlite, providers }
    store.php             # settings/history persistence (SQLite/MySQL)
  src/
    main.js               # boots modules eagerly in order, exposes window.CODEHYPE
    core/
      registry.js         # G.mods.<name> module registry
      bus.js              # tiny event bus
      state.js            # app state + persistence-backed settings
      config.js           # runtime config merge (defaults < probe < user)
    modules/              # fault-tolerant feature modules (section 4)
      layout/ files/ editor/ dialogue/ completion/ settings/ share/ debug/
    adapters/             # platform boundary (section 5)
      fs/                 # fsa.js, input.js (webkitdirectory), virtual.js
      storage/            # local.js (localStorage/IndexedDB), remote.js (PHP)
      share/              # web-share.js, clipboard.js
      editor/             # codemirror.js
    ai/                   # AI client + providers (section 7)
      client.js           # ai.chat() / ai.complete(); null means fallback
      providers/          # ollama.js, openai.js, anthropic.js
      prompts/            # system prompts, edit-protocol, tone clause
      edits.js            # parse/validate/apply edit proposals
    styles/
      tokens.css          # color/typography variables
      app.css
  vendor/                 # prebuilt CodeMirror bundle (+ build script)
  data/                   # public static JSON: fonts, provider catalog, defaults, fallback copy
  storage/                # writable runtime data (SQLite DB; git-ignored, HTTP-denied)
  tests/                  # node:test suites + Playwright flows
  docs/
    prompt.md  standards.md  architecture.md
    API.md                # endpoints, storage, configuration (to write)
    AI_CONTENT.md         # call-site inventory, prompt tuning (to write)
    MODDING.md            # schemas, recipes for adding modules/providers
  README.md
```

`docs/API.md`, `docs/AI_CONTENT.md`, and `MODDING.md` follow the standards' "Developer references" guidance and are updated with every schema change.

---

## 4. Module system

Following the standards' fault-tolerant module pattern:

- `main.js` loads modules from **one ordered list**. Each module exports `init(G)` and optionally `update()`/`destroy()`.
- A module that throws during load logs a warning and is skipped; the app continues (for example, no `completion` module still leaves a working editor).
- Modules talk through `G.mods.<name>` and the event bus, never direct imports of one another.
- `window.CODEHYPE` exposes state, registry, and bus for console inspection and Playwright.

| Module | Responsibility |
|---|---|
| `layout` | Three-column shell, collapse/expand of left and right panels, top toolbar, persisted widths |
| `files` | Project tree, open-directory flow, saved ("app") files list, recent projects |
| `editor` | Open buffers, active file, dirty state, save, empty-state scratch buffer |
| `dialogue` | Chat transcript, prompt box, provider/model indicator and swapper, edit-proposal review |
| `completion` | Inline AI ghost-text auto-complete in the editor |
| `settings` | Settings page: dark mode, mono font choice, LLM dropdown |
| `share` | Share-sheet button (Web Share API, clipboard fallback) |
| `debug` | Honest capability report: PHP present?, storage driver, FS mode, active AI tier |

**Events (initial set):** `project:opened`, `project:closed`, `file:selected`, `file:saved`, `file:reloaded`, `buffer:changed`, `ai:status`, `ai:model-changed`, `edits:proposed`, `edits:applied`, `settings:changed`.

### 4.1 Autosave and AI auto-apply, clarified

- **Autosave:** the `editor` module writes the active buffer to disk after a short idle debounce (default 1500 ms) when enabled. It only applies to `fsa`/`virtual` files; app (virtual) files always autosave. Off by default for real project files so the AI and the user never silently overwrite work; toggled in Settings.
- **AI auto-apply (not in v1):** whether an AI-proposed change goes into the file only after you click Apply (v1) or immediately. If added later it would be limited to the active buffer, go through the undo stack, and stay off by default. Independent of autosave: with both off, nothing the AI suggests reaches disk without two deliberate user actions (Apply, then Save).

---

## 5. Platform adapters

All environment-specific code lives behind small interfaces so the UI is portable.

**FS adapter** (`adapters/fs`), chosen at startup by capability detection (detect, don't assume):

```
interface FS {
  kind: 'fsa' | 'readonly' | 'virtual'
  pickDirectory(): Promise<Project>                              // "Open folder" button
  listTree(project): Promise<TreeNode[]>                         // nested, depth-aware
  stat(project, path): Promise<{ size: number, mtimeMs: number }>
  readFile(project, path): Promise<{ text: string, mtimeMs: number }>
  writeFile(project, path, text, expectedMtimeMs?): Promise<{ mtimeMs: number }> // throws if readonly or stale
  createFile / rename / delete                                   // fsa + virtual only
}
```

- **`fsa`** (Chromium desktop, the v1 read/write target): `showDirectoryPicker({ mode: 'readwrite' })`. Directory handles are persisted in IndexedDB so "recent projects" survive reloads; on reopen, re-request permission with a user gesture.
- **`readonly`** (Firefox/Safari): `<input webkitdirectory>` yields files for reading and AI context; saving falls back to download. The UI says so plainly.
- **`virtual`**: files stored in IndexedDB, labelled "saved in app". This backs the left panel's collapsible "Saved files" list and the no-project scratch editor.
- **Ignored by default** in tree and AI context: `.git`, `node_modules`, build output, `storage`, binaries, files over a size cap. Configurable.
- **Encoding and external-edit safety**: `readFile` checks for NUL bytes and decodes with `TextDecoder('utf-8', { fatal: true })`, surfacing binary or non-UTF-8 files as uneditable rather than corrupting them. `writeFile` compares `File.lastModified` against `expectedMtimeMs` when provided so external changes (`git`, formatters, other editors) trigger a conflict prompt instead of being silently overwritten.

### 5.1 OpenClaw integration

OpenClaw uses a workspace skill plus a PowerShell launcher rather than a browser-control API. The launcher:

- validates an absolute project directory and optional file;
- rejects a file outside the project;
- binds PHP only to `127.0.0.1`;
- reuses an existing CodeHype server when the requested port already serves CodeHype;
- places URL-encoded `project` and `file` hints in the launch URL.

Those URL values do not grant filesystem access. The files module displays the requested directory, and the user must still select that folder through `showDirectoryPicker()` and approve read/write permission. After the selected folder name matches the request, an allowed file path is opened automatically.

OpenClaw edits ordinary project files on disk. The editor checks the visible active project buffer every 2.5 seconds and when the document regains focus. It compares both `mtimeMs` and text so changes are detected even when timestamp precision is coarse. Clean buffers reload and emit `file:reloaded`; dirty buffers preserve their text and warn the user. A later save still goes through the FS adapter's `expectedMtimeMs` guard.

The `/codehype` slash command uses OpenClaw's direct `command-dispatch: tool` path. This bypasses model tool-call generation and is the recommended invocation for small or unreliable local models. Browser-buffer read/write and REST/WebSocket editor-control endpoints remain intentionally deferred: direct file editing provides a simpler trust boundary and avoids conflicting with CodeMirror's unsaved state.

This integration is optional and loosely coupled. The browser imports no OpenClaw code and never contacts an OpenClaw process or API. Its small app-facing additions are generic: parse workspace/file URL hints and detect external disk changes. OpenClaw-specific behavior stays under `openclaw/` and in the PowerShell installer. A normal CodeHype user can omit installation entirely without losing editor, filesystem, storage, or AI functionality.

**Editor adapter** (`adapters/editor/codemirror.js`): wraps CodeMirror 6 behind editor-agnostic primitives (`mount`, `openBuffer`, `getSelection`, `applyEdit` with single-step undo grouping, `setGhostText` / `clearGhostText` with Tab/Esc handling, and `renderDiff`). Feature modules (`editor`, `completion`, `dialogue`) call this adapter via `G.mods.editor` and never import `@codemirror/*` directly.

**Storage adapter**: one interface for settings, recent projects, and chat history. `local.js` is always available; `remote.js` is used when `health.php` reports PHP + a working DB. Same data either way.

**Share adapter**: `navigator.share()` when available; otherwise copy to clipboard / download with a toast. Shares the active file's name and contents (or the last AI response when the dialogue panel is focused).

**Electron/mobile path:** add `adapters/fs/node.js` and a native share adapter; nothing in `modules/` changes.

---

## 6. UI design

**Layout (desktop-first, three columns)**

```
+--------------------------------------------------------------------+
| [<] CodeHype      [Open folder]         [Share] [Settings]      [>]|
+---------------+--------------------------------+-------------------+
| LEFT          | CENTER                         | RIGHT             |
| Project tree  | Editor (active file tab bar)   | Provider: Ollama  |
|  v src        |                                | Model: llama3.2 v |
|    main.js    |                                |-------------------|
|  v docs       |                                | Transcript        |
| -------------  |                                |  (AI-tagged)     |
| > Saved files |                                |  edit proposals   |
|   (toggle)    |                                |-------------------|
| (no project:  |                                | [prompt box] Send |
|  Open folder) |                                |                   |
+---------------+--------------------------------+-------------------+
```

- Left and right panels collapse to near-zero width via header buttons; state is persisted. Center always fills the remainder.
- No project open: left panel shows an "Open folder" button and the saved-files list. Center shows an untitled scratch buffer, never a blank screen.
- Right panel header shows **provider and model** with a swapper; the same selection is mirrored in Settings.
- Narrow screens: panels become overlays rather than columns (robustness only; not a design target).

**Appearance** (from the prompt, implemented as CSS custom properties in `tokens.css`)
- Mostly monochrome (neutral grays) with minor **purple** and **orange** accents for buttons and highlights; light and dark themes share the same token names.
- Thin 1px lines, mostly sharp corners, small radius reserved for a few controls.
- Editor defaults to monospace; UI is readable sans-serif or monospace. Default base size ~14-15px.
- Font choices (Settings): a short list in `data/fonts.json` using system/mono stacks first (for example JetBrains Mono, Fira Code, IBM Plex Mono, Source Code Pro, Cascadia Code, system monospace). Prefer locally installed fonts; self-host files only if licensing allows.

**Settings page:** dark mode toggle, editor font select, UI font (sans/mono), font size, LLM dropdown (provider + model, populated from live availability), plus the debug/capability readout.

---

## 7. AI architecture

Implements the standards' tiered framework, with the "one client call, null means fallback" rule.

### 7.1 Client

```
ai.chat({ system, messages, context, stream, signal }) -> AsyncIterable<chunk> | null
ai.complete({ prefix, suffix, language, signal })      -> string | null
ai.listModels()                                         -> [{ provider, model, available }]
```

Resolution order for the **selected** provider:
1. **PHP proxy** (`api/llm.php`), if `health.php` reports it. Required for cloud providers so API keys never reach the browser.
2. **Browser-direct Ollama**, which works on static hosts when Ollama allows the origin via `OLLAMA_ORIGINS`. The endpoint is **inferred**: probe, in order, a user-set URL, the configured URL, `http://localhost:11434`, and `http://127.0.0.1:11434` (`GET /api/tags`, short timeout), then remember the first that answers. Because browsers surface both CORS failures and connection-refused errors as an identical `TypeError`, a failed probe runs a follow-up `fetch(baseUrl, { mode: 'no-cors' })`: an `opaque` response proves Ollama is running and blocked by CORS (so the UI shows the exact `OLLAMA_ORIGINS` value to set for the current origin), whereas a second `TypeError` means Ollama is not reachable (or blocked by HTTPS-to-loopback Private Network Access rules on remote HTTPS hosts, noted in the setup hint).
3. Return `null`. The caller owns the fallback.

Provider interface (`ai/providers/*`): `id`, `listModels()`, `chat()`, `complete()`, normalized to a common chunk format. Adding a provider is a drop-in file plus an entry in `data/providers.json` (documented in `MODDING.md`).

Cloud keys live in `config.local.php` only. In a pure static deployment, cloud providers are simply unavailable (Ollama-direct still works); a "bring your own key in browser" mode is explicitly out of scope for v1 to avoid storing secrets client-side.

### 7.2 Call sites (inventory seed for `AI_CONTENT.md`)

| Call site | Purpose | Fallback when `null` |
|---|---|---|
| Dialogue chat | Answer, ask follow-ups, propose edits | Panel shows "AI unavailable" with setup hint; editor unaffected |
| Inline completion | Ghost-text suggestion | No suggestion (silent) |
| Model list | Populate swapper/dropdown | Show last known list, marked stale |

### 7.3 Context building

Each request is assembled from: the system prompt and the **active file only by default** (with cursor and selection), plus any files the user explicitly attaches. An "include project" toggle in the dialogue panel adds the project tree and lets the model request further files via a bounded client-side read loop (capped at 3 rounds and the context byte/token budget per prompt): the browser reads requested paths through the FS adapter (subject to path-safety, ignore-list, and UTF-8 checks) and supplies them in a follow-up turn. A token-budget trimmer drops lowest-priority context first. Without the toggle, file reads and edit proposals are restricted to the active file.

### 7.4 Edit protocol (agent behaviour)

To keep chat streaming responsive token-by-token and avoid fragile JSON-escaped source code on small local models, responses stream normal Markdown prose directly and express structured actions as tagged fenced blocks (or provider-native tool calls where supported), which `ai/edits.js` normalizes into three internal shapes:

```
{ "type": "message", "text": "..." }                       // streamed prose or follow-up question
{ "type": "read",    "paths": ["src/utils.js"] }           // request project files ("include project" only)
{ "type": "edits",   "summary": "...", "edits": [
    { "path": "src/a.js", "op": "replace", "find": "...", "replace": "..." },
    { "path": "src/b.js", "op": "write",   "content": "..." } ] }
```

Wire format for fenced actions (works uniformly across small Ollama models and cloud models without double-escaping code):

````
<<<READ
src/utils.js
>>>

<<<EDIT src/a.js
<<<<<<< SEARCH
const oldVal = 1;
=======
const oldVal = 2;
>>>>>>> REPLACE
>>>

<<<WRITE src/b.js
export const created = true;
>>>
````

Safety rules (enforced in `ai/edits.js`, not in the prompt):
- Paths are resolved inside the open project root; `..`, absolute paths, and ignored directories are rejected.
- `replace` edits require an exact, unique match of `find`; otherwise the edit is flagged as failed rather than guessed.
- **Edits are proposals first.** The dialogue shows a per-file diff (via `adapters/editor` `renderDiff`) with Apply / Reject; nothing is written without user action in v1. A later setting may allow auto-apply to the active buffer only.
- Applied edits check `expectedMtimeMs` first so external disk edits are never clobbered. Edits to the open buffer go through the editor's undo stack; edits to other files record pre- and post-edit snapshots + `mtimeMs` so "Undo last AI edit" restores them only if the file has not been modified since.
- With a read-only FS adapter, edits can only be applied to buffers or exported, and the UI says so.

Malformed action blocks are flagged cleanly without hiding surrounding prose.

### 7.5 Presentation rules from the standards

- Every AI-written line carries a small, consistent **`AI`** tag.
- One shared tone clause is interpolated into all system prompts (style plus hard limits, not rating labels).
- Spend AI only when watched: completions are debounced, cancelled on further typing (`AbortController`), paused while a `chat` stream is active on single-threaded local PHP, only fire in the focused editor, and are rate-capped; no background generation while the tab is hidden.
- Agent boundary: the assistant refuses out-of-scope requests (outside the project/editor), stops immediately on user cancel, and shows an "unavailable" state when no capable model is configured.

### 7.6 Inline completion

`modules/completion` drives ghost text through the `adapters/editor` interface (Tab accepts, Esc dismisses). Uses `ai.complete()` with `prefix`/`suffix`: native fill-in-the-middle (FIM) is used when the model supports FIM tokens (for example `qwen2.5-coder`, `codellama`, `deepseek-coder`), falling back to prefix-only / prompt-wrapped completion for general chat models such as `llama3.2`. `config.php` allows an optional dedicated `completion.model` alongside latency budget and minimum-idle debounce.

---

## 8. Configuration

Per the standards' pattern: `config.php` (committed defaults) merged with `config.local.php` (git-ignored overrides and secrets). The client sees only a sanitized subset through `api/health.php`; **keys are never serialized to the browser**.

```
return [
  'storage' => ['driver' => 'sqlite', 'sqlite_path' => __DIR__.'/storage/codehype.sqlite'],
  // 'storage' => ['driver' => 'mysql', 'dsn' => '...', 'user' => '...', 'pass' => '...'],
  'security' => ['allow_remote' => false, 'allowed_origins' => []],
  'ai' => [
    'default_provider' => 'ollama',
    'providers' => [
      'ollama'    => ['url' => 'http://localhost:11434', 'default_model' => 'llama3.2'],
      'openai'    => ['api_key' => '', 'default_model' => '...'],
      'anthropic' => ['api_key' => '', 'default_model' => '...'],
    ],
    'completion' => ['enabled' => true, 'model' => null, 'debounce_ms' => 400, 'max_tokens' => 64],
  ],
];
```

Static-host mode has no PHP, so the same defaults come from `data/defaults.json` and user choices from browser storage. Resolution: **defaults < server config (if PHP) < user settings**.

---

## 9. Optional PHP API (contract summary; full detail in `docs/API.md`)

| Endpoint | Purpose |
|---|---|
| `GET api/health.php` | Capability probe: PHP present, storage driver, configured providers (no secrets) |
| `GET api/llm.php?action=models` | Available models per provider |
| `POST api/llm.php?action=chat` | Streamed chat (SSE/NDJSON) to the selected provider |
| `POST api/llm.php?action=complete` | Short completion |
| `GET/PUT api/store.php?key=...` | Settings, recent projects, chat history |

Security and streaming hygiene:
- **Local-only by default:** endpoints require a loopback `REMOTE_ADDR` (`127.0.0.1` / `::1`) unless `security.allow_remote` is explicitly enabled in `config.local.php` alongside an origin allowlist/auth guard (preventing accidental exposure of cloud API keys or shared history on remote PHP hosts).
- **Same-origin verification:** `POST`/`PUT` validate `Origin` (and `Sec-Fetch-Site` when present); `GET` endpoints do not fail when browsers omit `Origin` on same-origin requests.
- **Protected runtime directory:** `storage/` is outside `data/` and blocked from direct HTTP reads via `.htaccess`, an `index.php` guard, and `router.php`.
- **Stream responsiveness:** `api/llm.php` holds no PHP session lock, disables output buffering, sets `ignore_user_abort(false)`, and checks `connection_aborted()` on stream chunks so cancelling from the browser frees `php -S` immediately.
- **Strict isolation:** rejects unknown providers/models, caps request size, truncates safely on UTF-8 boundaries, never echoes keys or raw upstream error bodies containing them, and never touches the user's project files; **all file reads/writes happen in the browser through the FS adapter.**

---

## 10. Persistence model

| Data | Local-only (no PHP) | With PHP |
|---|---|---|
| Settings (theme, fonts, panel state, selected provider/model) | `localStorage` | DB, mirrored to `localStorage` |
| Recent project handles | IndexedDB (handles are not serializable elsewhere) | same; DB stores display names only |
| App ("virtual") files | IndexedDB | IndexedDB (kept local by design) |
| Chat history (per project) | IndexedDB | DB or IndexedDB |

Saved records use a `{ schema_version, updated_at, data }` envelope referencing stable ids/keys; keys are never renamed, schema changes migrate forward by `schema_version`, and when syncing between browser storage and `api/store.php` at startup, the record with the newer `updated_at` wins so a slow or offline server response never overwrites newer local edits.

---

## 11. Share

Toolbar button calls `share` module: `navigator.share({ title, text })` where supported (including mobile/Electron wrappers later); otherwise copy to clipboard with a confirmation toast. Content: active file by default.

---

## 12. Testing and verification

Per standards sections 8 and 9:
- **`npm test`**: dependency-light `node:test` suites for pure logic: fenced edit/read parsing, path-safety, `mtimeMs` conflict checks, UTF-8/Unicode boundary truncation, context trimming, config merge, provider response normalization (mocked), module-load fault tolerance, storage envelope parity (`updated_at` / `schema_version`).
- **Playwright flows** (fresh contexts, local assets, **mocked AI**, no accounts, plus a serial `--workers=1` script for constrained machines): open folder via a mocked FS adapter, edit and save, collapse panels, switch model, review and apply an AI edit proposal, settings persistence.
- **Hidden-tab automation:** init script overriding `requestAnimationFrame` with `setTimeout`.
- **Dated audits** (provenance: date, commit, platform, method) recorded under `docs/`, with limitations tagged *Observed / Not observed / Current limitation / Intentional tradeoff*.
- The real FSA picker cannot be automated headlessly; real-directory behavior is verified manually and recorded as such.

---

## 13. Standards applied or deliberately skipped

- **Applied:** static-host deployability with detect-don't-assume probe; `config.php` / `config.local.php`; SQLite-default, MySQL optional; three-tier AI with null-means-fallback; `AI` labeling; spend AI only when watched; fault-tolerant modules with registry and bus; `window` debug handle; honest debug reporting; dependency-light tests; developer reference docs; link back to [Alta Redwood](https://altaredwood.work) in the README and Settings "About".
- **Skipped as game-specific:** controller/input mappings, pause menu, screenshot/PDF engine, smartphone settings tabs, world layout and seeds, accounts and account-deletion flows (local app, no accounts in v1), genre systems.

---

## 14. Milestones

1. **Shell:** project scaffold, module loader, tokens/theme, three-column layout with collapsible side panels, Settings page (theme, fonts), debug module, CodeMirror 6 spike (bundle, ghost-text, diff).
2. **Files and editing:** FS adapter (fsa + virtual + readonly), tree view, recent projects, saved-files list, CodeMirror adapter, tabs, save, scratch buffer.
3. **Dialogue + AI core:** AI client, Ollama provider, provider/model swapper, streaming chat, fallback states.
4. **Agent edits:** context builder, edit protocol, diff review/apply/undo, path safety, tests.
5. **PHP layer + cloud:** `config.php`, `router.php`, health probe, LLM proxy, OpenAI/Anthropic providers, SQLite store.
6. **Completion and share:** inline ghost-text completion, share adapter.
7. **OpenClaw:** workspace skill, loopback launcher, URL launch requests, direct filesystem editing, and safe external-change reload.
8. **Hardening:** Playwright flows, audits, `API.md`, `AI_CONTENT.md`, `MODDING.md`, README.

---

## 15. Decisions

| # | Topic | Decision |
|---|---|---|
| 1 | Editor core | **CodeMirror 6**, kept behind the `adapters/editor` interface so it can be swapped. The official `/try` playground is a separate sandbox page and is not a dependency; milestone 1 includes a small spike (bundle, render, ghost-text, diff) to confirm it works for us before building on it. Monaco is the fallback. |
| 2 | Static hosts without PHP | **Ollama-only** (browser-direct). Endpoint is inferred by probing candidates (see 7.1). No browser-stored cloud keys in v1. |
| 3 | Edit autonomy vs. autosave | These are separate features. **AI edits** are proposal-only with explicit Apply in v1. **Autosave** (your own typing written to disk) is an opt-in editor setting, off by default (see 4.1). |
| 4 | Browser targets | **Chromium** for read/write. Other browsers get the read-only adapter. |
| 5 | Electron | **Later.** For now it runs as a local CLI server plus local web page (see section 2). |
| 6 | AI project scope | **Active file only by default**; the project is opt-in via an "include project" toggle. |
| 7 | OpenClaw control boundary | **Optional, direct filesystem edits plus browser permission.** A loopback launcher may request a project/file, and clean buffers may reload from disk, but OpenClaw receives no live-buffer or arbitrary HTTP write API, and CodeHype has no runtime dependency on OpenClaw. |

## 16. Initial implementation status

The initial static-web implementation is in place: the three-pane shell and settings, CodeMirror adapter, IndexedDB scratch/saved files, browser folder access with read-only download fallback, guarded explicit saves, optional project autosave, Ollama browser-direct chat/model discovery, bounded opt-in project reads, proposal-only edits, inline completion, sharing, OpenClaw workspace/file launch hints, safe external-change refresh, and focused logic tests.

Still deferred: the optional PHP persistence and cloud-provider proxy, create/rename/delete controls for real project files, undo snapshots for edits to non-active files, Playwright flows, and Electron/mobile adapters. See the repository README for run instructions and the current shipped scope.
