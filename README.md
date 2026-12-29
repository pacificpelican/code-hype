<p align="center">
  <img src="./assets/codehype-feather.svg" width="440" alt="CodeHype feather logo: a blue feather with tan bars and a speckled tip">
</p>

<h1 align="center">CodeHype</h1>

<p align="center"><em>A local-first code editor with a project tree, saved browser files, and an optional Ollama coding assistant.</em></p>

CodeHype is a static web app. The prebuilt CodeMirror bundle is checked in, so running the app needs no build step, no accounts, and no cloud services. The editor works fully offline; the AI assistant is an optional extra that runs against a local [Ollama](https://ollama.com) server.

- [Installation guide](./docs/installation.md)
- [Run locally](#run-locally)
- [OpenClaw](#openclaw)
- [Local AI](#local-ai)
- [The interface](#the-interface)
- [Internal APIs](#internal-apis)
- [Feature checklist](#feature-checklist)
- [Testing](#testing)

## Run locally

If PHP, Git, or the other required tooling is not installed, follow the step-by-step [installation guide for macOS, Windows, and Ubuntu/Debian](./docs/installation.md).

1. Install PHP 8+ to use the included development server.
2. Run `php -S localhost:8000 router.php` from this directory, or use `npm run serve`.
3. Open `http://localhost:8000`.

### OpenClaw

OpenClaw support is optional. CodeHype itself needs no OpenClaw installation, does not connect to OpenClaw, and behaves as a normal local editor without it. The repository includes a separate OpenClaw skill for users who want to launch the editor and edit a selected project directly on disk. It does not grant OpenClaw control of CodeMirror or bypass the browser's folder permission prompt.

#### Install and verify

Install the repository copy into the current OpenClaw workspace:

```powershell
npm run openclaw:install
openclaw skills check --agent main
```

The skill requires `php` and `powershell`, and OpenClaw should list `codehype` as ready. Re-run the install command after changing `openclaw/skills/codehype/`.

#### Launch a project

Run the managed launcher with an absolute project path:

```powershell
powershell -NoProfile -File "$HOME\.openclaw\workspace\skills\codehype\start-codehype.ps1" `
  -ProjectPath "C:\path\to\project" `
  -OpenBrowser
```

Add `-FilePath "C:\path\to\project\src\main.js"` to request that file after the folder opens. Add `-Port 8766` to choose another port; the default is `8000`.

In the browser:

1. Confirm the requested path in the purple **Folder launch requested** notice.
2. Select **Open folder** and choose that exact directory.
3. Grant Chromium's File System Access permission when prompted.
4. If a file was requested, CodeHype opens it after the folder is accepted.

The request travels only in the localhost URL. It is a convenience hint, not filesystem authorization; CodeHype can open only a folder the user selects.

#### Edit from OpenClaw

OpenClaw edits source files directly on disk. While CodeHype is visible:

- a clean active buffer reloads when its contents or modification time changes;
- a dirty buffer stays untouched and displays a conflict warning;
- saving that dirty buffer still performs the existing `expectedMtimeMs` conflict check, preventing an accidental overwrite.

For a deterministic OpenClaw launch that does not depend on local-model tool usage, use the user-invocable slash command with the launcher command as its raw argument:

```text
/codehype powershell -NoProfile -File "C:\Users\you\.openclaw\workspace\skills\codehype\start-codehype.ps1" -ProjectPath "C:\path\to\project" -OpenBrowser
```

The `/codehype` command bypasses the model and dispatches directly to OpenClaw's `exec` tool. This is recommended for smaller local models that lose track of tool schemas or claim success without a tool result.

#### Boundaries and troubleshooting

- The core launch-request and external-refresh behavior is generic and useful with any local tool; `openclaw/` is the only OpenClaw-specific integration package.
- The OpenClaw skill and launcher are not loaded, referenced, or required by a normal CodeHype browser session.
- The server binds only to `127.0.0.1`; the launcher reuses an existing CodeHype server on the selected port.
- Project and file arguments must exist, and a requested file must be inside the requested project.
- Do not expose the PHP server to a LAN or public interface.
- OpenClaw must have workspace access and `exec` permission in its OpenClaw configuration.
- If natural-language invocation fails, prefer `/codehype` and then run `openclaw skills check --agent main`.
- If a skill was changed in an existing OpenClaw session, start a fresh session so it receives the refreshed snapshot.

See [the complete OpenClaw runbook](./openclaw/skills/codehype/SKILL.md) for agent-facing commands and guardrails.

The app also works from another static web server. Browser folder read/write access requires a secure context (localhost or HTTPS) and a supporting Chromium browser. Other browsers can open a folder read-only and download saved changes. Scratch and saved-in-CodeHype files are stored in the browser's IndexedDB.

To rebuild the vendored CodeMirror bundle after changing its adapter or dependencies:

```sh
npm install
npm run build:editor
```

The browser app itself does not load packages from a CDN. CodeMirror dependency notices are in [vendor/LICENSES.txt](./vendor/LICENSES.txt).

## Local AI

[Install](https://github.com/pacificpelican/sf3am#local-ollama-setup) and start [Ollama](https://ollama.com/), pull a model, and refresh the model list in CodeHype. The browser connects directly to Ollama; configure Ollama's `OLLAMA_ORIGINS` to include the origin shown in the AI panel if the browser blocks cross-origin requests. No provider keys are stored in the browser. Cloud-provider proxying and the optional PHP persistence API are not implemented yet; without Ollama, the editor, file handling, settings, and sharing continue to work.

AI edits are displayed as proposals. They are never applied until you select **Apply**. Project files are included only when **Include project files** is enabled; project reads requested by the model are limited to three follow-up rounds and a bounded context budget.

### Ask the AI to edit a file

Name the file, describe the change, and ask for a **Proposed change** rather than a code snippet. Open the target file first, and select the relevant lines if that helps identify the right occurrence. To edit a different project file without opening it, enable **Include project files** and give its project-relative path.

Try these prompts, replacing the sample paths and text with yours:

- **Replace a value:** "In `src/settings.js`, change `const pageSize = 20;` to `const pageSize = 50;`. Propose a CodeHype EDIT and leave everything else unchanged."
- **Insert next to an anchor:** "In the active file, add `aria-label="Search"` to the button with `id="search-button"`. Propose an EDIT using the existing button markup as the anchor."
- **Remove one occurrence:** "Read `src/app.js` first if its contents aren't in context. Remove the `console.debug('ready');` call inside `startApp`, not the one inside `resetApp`. Propose an EDIT with enough unchanged context to identify the right call."

You don't need to type the [action markers](#edit-protocol) yourself. If the assistant replies with prose or a snippet but no card, try: "Return a raw CodeHype `<<<EDIT` block, not a Markdown diff. Copy the SEARCH text exactly from the current file, including indentation." If **Apply** reports that the text wasn't found or matches more than once, ask for a fresh proposal using the current text and enough surrounding lines to make the match unique. Review the diff before applying.

## The interface

CodeHype uses a desktop-first, three-column workspace: **files** on the left, the **editor** in the middle, and the **AI assistant** on the right. The look is mostly monochrome with purple and orange accents, thin 1px lines, and mostly square corners, in light and dark themes.

```
+---------------------------------------------------------------------------+
| [feather] CodeHype   • project name          [▤] [↗] [⚙ Settings] [☷]      |
+----------------+-----------------------------------+----------------------+
| WORKSPACE      | [tab] [tab •]       Unsaved  Save | PAIR PROGRAMMER   AI |
| Files       ＋ |                                   | OLLAMA MODEL [▾] [↻] |
| [Open folder]  |                                   | • Ollama connected   |
| PROJECT     12 |            CodeMirror 6           |----------------------|
|  ⌄ src         |                                   | transcript           |
|    · main.js   |                                   |  CodeHype [AI] ...   |
| SAVED IN       |                                   |  Proposed change     |
| CODEHYPE     2 |                                   |  [Apply] [Reject]    |
|  ≡ scratch.md  |                                   |----------------------|
| Local folder   | main.js · JavaScript   Ln 4, Col 2 | ☐ Include project    |
|                |                                   | [prompt]          ↑  |
+----------------+-----------------------------------+----------------------+
```

### Top bar

| Control | What it does |
|---|---|
| CodeHype mark | Brand/home button. |
| Project name | Shows the open folder name, or *Untitled workspace*. Hidden on narrow screens. |
| ▤ Toggle files panel | Collapses or expands the left panel. The state is saved in settings. |
| ↗ Share | Shares the active file through the Web Share API. Falls back to the clipboard, then to a download. |
| ⚙ Settings | Opens the settings dialog. |
| ☷ Toggle assistant panel | Collapses or expands the right panel. The state is saved in settings. |

### Files panel (left)

- **Open folder** uses `showDirectoryPicker()` for read/write access in Chromium. Other browsers fall back to a `webkitdirectory` file input, which opens the folder **read-only**; saving then downloads the edited file instead of writing it.
- **Reopen recent folder** appears when a folder handle from an earlier session is stored. Reopening asks for permission again.
- **PROJECT** shows the folder tree with a file count. Folders expand and collapse; clicking a file opens it in a tab. `.git`, `node_modules`, `vendor`, `dist`, `build`, and `storage` are hidden, files over 1 MiB are skipped, and projects with more than 10,000 visible files are refused.
- **SAVED IN CODEHYPE** lists files stored in this browser (IndexedDB), including the always-present `scratch.md`. The **＋** button in the panel header creates a new saved file.
- The footer reports the file-access mode: *Local workspace*, *Local folder*, or *Read-only folder*.

### Editor (center)

- CodeMirror 6 with syntax highlighting for JavaScript/TypeScript (including JSX/TSX), HTML/XML/SVG, CSS/SCSS, JSON, Markdown, and Python. Other files open as plain text.
- **Tabs** show open files; a dot marks unsaved changes. The toolbar shows *All changes saved* or *Unsaved changes* next to the **Save** button.
- **Ctrl/Cmd + S** saves. Saved-in-CodeHype files autosave 1.5 s after you stop typing; project files autosave only when **Autosave project files** is turned on.
- Before writing a project file, CodeHype checks its last-modified time. If the file changed on disk (for example through git or another editor), the save is refused instead of overwriting that work.
- Binary and non-UTF-8 files are refused rather than opened and corrupted.
- **Inline completion** shows grey ghost text after a short pause in typing. **Tab** accepts it and **Esc** dismisses it.
- The status bar shows the file name, language, cursor line and column, and encoding.

### Assistant (right)

- **OLLAMA MODEL** lists installed models; **↻** re-runs discovery. The status line reports *Ollama connected*, *browser access is blocked* (with a CORS hint), or *unavailable*.
- The transcript shows your messages and AI replies. Every AI reply carries an **AI** badge. The welcome card offers two starter prompts: *Explain this file* and *Review for issues*.
- The current file and any selected text are sent with each message. Turning on **Include project files** also sends the project file list and lets the model ask to read up to 16 more files over three rounds, within about 180 KB of context.
- Suggested changes appear as **Proposed change** cards with a short diff and **Apply** / **Reject** buttons. Applying a change to the active file updates the editor buffer and leaves it unsaved. Applying a change to another project file (with **Include project files** on) writes it to disk.
- **Enter** sends a message and **Shift + Enter** adds a new line. While a reply is streaming, the send button turns into **■** to cancel it.
- Chat history (up to 60 messages) is kept in IndexedDB, and the last 12 messages are shown again when the page reloads.

### Settings dialog

| Section | Options |
|---|---|
| Appearance | Dark theme, editor font (from [data/fonts.json](./data/fonts.json)), interface font (sans or mono), editor size (12–20 px) |
| Editor | Autosave project files (off by default) |
| Local AI | Current model (mirrors the assistant's model list), Ollama address (blank means auto-detect) |
| Capabilities | Runtime, PHP API, storage, file-access mode, AI provider, and selected model |

Toasts in the bottom corner report saves, errors, and fallbacks. On screens narrower than 760 px, the side panels become overlays above the editor.

## Internal APIs

The source is native ES modules served as-is. Feature modules never import one another; they talk through a shared global object and an event bus.

### Boot and the global object

[src/main.js](./src/main.js) builds a global object `G`, exposes it as `window.CODEHYPE` for console debugging, and loads the modules in this order: `layout`, `files`, `editor`, `ai`, `dialogue`, `settings`, `share`, `completion`, `debug`. Each module exports `name` and `init(G)`. If a module fails to load, a warning is logged, a toast is shown, and boot continues without it.

```js
G = {
  state: {
    settings,          // persisted user settings (see below)
    project,           // open folder or null
    activeFile,        // file descriptor of the active buffer
    launchRequest,     // parsed { projectPath, filePath } hint or null
    ai: { available, blockedByCors, endpoint, models, streaming },
  },
  mods: { /* public API of each module, keyed by module name */ },
  bus:  { on(name, listener) -> unsubscribe, emit(name, detail) },
  toast(message, durationMs = 3600),   // installed by the layout module
}
```

### Event bus

[src/core/bus.js](./src/core/bus.js) provides a minimal synchronous `on`/`emit` bus. These events are emitted today:

| Event | Emitted by | Detail |
|---|---|---|
| `project:opened` | files | `{ project }` |
| `file:selected` | editor | `{ file }` |
| `buffer:changed` | editor | `{ file, text, dirty }` |
| `file:saved` | editor | `{ file }` |
| `file:reloaded` | editor | `{ file, reason: 'external-change' }` |
| `ai:status` | AI client | `G.state.ai` |
| `ai:model-changed` | dialogue, settings | `{ model, provider: 'ollama' }` |
| `settings:changed` | settings | a copy of `G.state.settings` |

### Module APIs (`G.mods.*`)

| Module | Public API |
|---|---|
| `files` | `project`, `scratch`, `savedFiles` getters; `readProjectFile(path, project?)` → `{ text, mtimeMs }`; `writeProjectFile(path, text, expectedMtimeMs, project?)` → `{ mtimeMs, downloaded? }`; `createProjectFile(path, text, project?)`; `readSavedFile(id)`; `writeSavedFile(file, text)`; `refreshSaved()`; `refreshTree(project?)`; `getRecentProject()` |
| `editor` | `active` (current buffer) and `buffers` (a `Map`) getters; `getText()`; `getSelection()` → `{ from, to, head, text }`; `openProjectFile(path)`; `openSavedFile(id)`; `save()`; `reloadFromDisk()`; `applyProposal(edit, expectedBuffer?)`; `applyProjectProposal(edit, scope)`; `focus()`; `getEditorAdapter()` |
| `ai` | `discover()`; `listModels()`; `refreshModels()`; `chat({ system, messages, model, signal })` → async iterable of text chunks, or `null` when AI is unavailable; `complete({ prefix, suffix, model, signal })` → `string` or `null`; `getEndpoint()` |
| `dialogue` | `send()`; `refreshModels(models)` (re-renders the model list) |
| `settings` | `persist()`; `syncModel()`; `applyAppearance()` |
| `debug` | `render()` (refreshes the capability list) |
| `layout`, `share`, `completion` | No public API. They wire up DOM and bus listeners, and `layout` installs `G.toast`. |

A buffer is `{ key, file, text, savedText, dirty }`. A file descriptor has a `kind` of `'virtual'` (saved in the browser), `'project'` (read/write folder), or `'readonly'`, plus a `path` and `mtimeMs`; project files also reference their `project`.

### OpenClaw launch and external-change flow

[src/core/launch-request.js](./src/core/launch-request.js) parses `project` and optional `file` URL parameters. The files module displays the requested absolute directory, then accepts only a selected folder whose final path segment matches that request; the requested file must pass the existing safe-relative-path rules and exist in the folder entry map. The browser permission grant is never inferred from the URL.

[src/core/external-change.js](./src/core/external-change.js) decides whether the active project buffer is unchanged, should reload, or must preserve dirty local text. The editor polls visible project files every 2.5 seconds, also checks when the window regains focus, and compares both `mtimeMs` and content. A reload is allowed only for a clean buffer; dirty buffers keep their current text and rely on the filesystem adapter's last-modified conflict check at save time.

The launcher and skill source live in [openclaw/skills/codehype/](./openclaw/skills/codehype/). [scripts/install-openclaw-skill.ps1](./scripts/install-openclaw-skill.ps1) copies the runbook and launcher into the configured OpenClaw workspace and writes `codehype-root.txt`, which points the managed launcher back to this repository.

### Adapters (platform boundary)

| Adapter | File | Interface |
|---|---|---|
| Folder access | [src/adapters/fs/fsa.js](./src/adapters/fs/fsa.js) | `pickDirectory(input)`, `restoreRecentProject()`, `listTree(project)`, `listInputTree(project)`, `readFile(project, path)`, `writeFile(project, path, text, expectedMtimeMs?)`, `createFile(project, path, text)`. A project is `{ id, kind: 'fsa' \| 'readonly', name, handle?, entries, tree }`. |
| Saved files | [src/adapters/fs/virtual.js](./src/adapters/fs/virtual.js) | `ensureScratch()`, `listFiles()`, `readFile(id)`, `writeFile(file, text)`, `createFile(path, text?)`, `deleteFile(id)` |
| Storage | [src/adapters/storage/local.js](./src/adapters/storage/local.js) | `getRecord`, `putRecord`, `deleteRecord`, `listRecords` on the IndexedDB database `codehype-local` (stores: `kv`, `files`, `handles`) |
| Editor | [src/adapters/editor/codemirror-entry.js](./src/adapters/editor/codemirror-entry.js), bundled to `vendor/codemirror.js` | `createEditor(parent, { onChange, onCursor, onSave })` → `setDocument(text, name)`, `replaceText(text)`, `getText()`, `getSelection()`, `focus()`, `setGhostText(text)`, `clearGhost()`, `destroy()` |

Only the editor adapter imports CodeMirror. After changing `codemirror-entry.js`, rebuild with `npm run build:editor`.

### AI client and Ollama

[src/ai/client.js](./src/ai/client.js) finds Ollama by trying the user-set address, then `http://localhost:11434`, then `http://127.0.0.1:11434`, calling `GET /api/tags` with a 1.8 s timeout on each. If the request fails, it retries with a `no-cors` request; an opaque response means Ollama is running but blocked by CORS. Chat uses streaming `POST /api/chat` (NDJSON). Inline completion uses `POST /api/generate` with `prefix`/`suffix`, `num_predict: 64`, and `temperature: 0.15`. Completions are debounced by 400 ms, sent at most once every 1.4 s, cancelled when you keep typing, and skipped while a chat reply is streaming, while the tab is hidden, or when the editor doesn't have focus.

### Edit protocol

[src/ai/edits.js](./src/ai/edits.js) exports `parseActions(response)` → `{ text, edits, reads, errors }`, `applyEditToText(text, edit)`, and `isSafeProjectPath(path)`. The [chat prompt](./src/modules/dialogue/index.js) teaches the model to emit raw action blocks alongside normal prose, without Markdown fences. The fences below are only for display:

```text
<<<READ
src/utils.js
>>>

<<<EDIT src/settings.js
<<<<<<< SEARCH
const pageSize = 20;
=======
const pageSize = 50;
>>>>>>> REPLACE
>>>

<<<WRITE src/b.js
export const created = true;
>>>
```

- `EDIT` becomes `{ path, op: 'replace', find, replace }`. It is applied only when `find` matches **exactly once**; otherwise it fails instead of guessing.
- `WRITE` becomes `{ path, op: 'write', content }`. It replaces a whole file, or creates a new one when project files are included.
- `READ` requests more files. It is honoured only when **Include project files** is on.
- Paths must be relative. Absolute paths, `..`, backslashes, NUL bytes, and ignored directories are rejected. Malformed blocks are reported without hiding the surrounding prose.

An insertion keeps an existing anchor in both sections:

  ```text
  <<<EDIT index.html
  <<<<<<< SEARCH
    <button id="search-button">Search</button>
  =======
    <button id="search-button" aria-label="Search">Search</button>
  >>>>>>> REPLACE
  >>>
  ```

For a deletion, include unchanged neighboring lines in both sections if the line repeats. To remove a whole line without leaving a blank one, keep a neighboring line in the replacement:

  ```text
  <<<EDIT src/app.js
  <<<<<<< SEARCH
  function startApp() {
    console.debug('ready');
    mountApp();
  }
  =======
  function startApp() {
    mountApp();
  }
  >>>>>>> REPLACE
  >>>
  ```

### Persistence

| Data | Location |
|---|---|
| Settings (`theme`, `editorFont`, `uiFont`, `fontSize`, `autosave`, `leftCollapsed`, `rightCollapsed`, `ollamaUrl`, `model`) | `localStorage['codehype.settings']`, validated on load by [src/core/state.js](./src/core/state.js) |
| Scratch and saved files | IndexedDB `files` store, keyed `app:scratch.md` or `app:<id>` |
| Chat history | IndexedDB `kv` store, key `chat-history`, as a `{ schema_version: 1, updated_at, data }` envelope |
| Most recent folder handle | IndexedDB `handles` store, key `recent-project` |

### Development server

[router.php](./router.php) serves static files for `php -S`. It returns 404 for `..` path segments, `.git`, `node_modules`, `/storage/`, `config.local.php`, `router.php`, and any `.php` file.

## Feature checklist

This checklist tracks progress against [docs/architecture.md](./docs/architecture.md) (v0.2).

### Shell and layout
- [x] Fault-tolerant module loader with an ordered list, `G.mods` registry, event bus, and `window.CODEHYPE` debug handle
- [x] Three-column layout with collapsible left and right panels; collapse state is saved
- [x] Light and dark themes using shared CSS tokens; purple and orange accents
- [x] Settings dialog: theme, editor font, interface font, font size, autosave, model, Ollama address
- [x] Capability readout in Settings
- [x] Narrow screens use overlay side panels
- [ ] Resizable panel widths that are saved
- [ ] `core/config.js` merge of defaults, server config, and user settings (`data/defaults.json` and `data/providers.json` exist but are not loaded yet)

### Files and editing
- [x] File System Access API folders with read/write access (Chromium)
- [x] Read-only `webkitdirectory` fallback that saves by downloading
- [x] Saved-in-browser files and a scratch buffer, so the editor is never blank
- [x] Ignore list, 1 MiB per-file cap, 10,000-file cap, and binary/UTF-8 checks
- [x] Last-modified conflict checks before writing to disk
- [x] Opt-in autosave for project files; saved-in-browser files always autosave
- [x] Reopen the most recent folder
- [x] OpenClaw project/file launch requests with explicit folder permission
- [x] External-change reload for clean active buffers, with dirty-buffer conflict preservation
- [x] CodeMirror 6 vendored behind an editor adapter, with tabs, unsaved markers, and Ctrl/Cmd + S
- [ ] List of several recent projects (only the most recent is kept)
- [ ] Rename and delete for project files, and delete in the UI for saved-in-browser files (the adapter has `deleteFile`)
- [ ] Closing editor tabs
- [ ] Side-by-side diff view for proposals (`renderDiff` with `@codemirror/merge`)

### AI assistant
- [x] Ollama connection directly from the browser, with endpoint discovery and CORS detection
- [x] Model picker in the assistant panel, mirrored in Settings
- [x] Streaming chat with cancel, an *AI unavailable* state, and setup hints
- [x] **AI** badge on every assistant reply
- [x] Active file and selection as context; opt-in project context with a bounded read loop (3 rounds, 16 files, about 180 KB)
- [x] `READ` / `EDIT` / `WRITE` edit protocol with path safety and exact, unique matching
- [x] Edits are proposals with Apply / Reject; nothing reaches disk without a deliberate action
- [x] Creating new project files from `WRITE` proposals
- [x] Inline ghost-text completion (debounced, rate-limited, cancelled on typing, paused while hidden or streaming)
- [x] Chat history saved in IndexedDB with a schema envelope
- [ ] Cloud providers (OpenAI, Anthropic) through a PHP proxy, and an `ai/providers/` plugin layout
- [ ] Separate completion model and fill-in-the-middle (FIM) detection
- [ ] Shared tone clause in system prompts (`ai/prompts/`)
- [ ] Explicit file attachments in the dialogue
- [ ] "Undo last AI edit" snapshots for files other than the active one
- [ ] Showing the last known model list, marked stale, when Ollama is offline
- [ ] Chat history per project (history is currently shared across projects)
- [ ] `edits:proposed`, `edits:applied`, and `project:closed` bus events
- [ ] Optional auto-apply of AI edits to the active buffer (deliberately not in v1)

### OpenClaw integration
- [x] Workspace skill with dependency gating and direct `/codehype` tool dispatch
- [x] Loopback-only, idempotent PowerShell launcher with project/file validation
- [x] Managed installation command and UTF-8-safe skill generation
- [x] README runbook, guardrails, and troubleshooting
- [ ] Automatic background file reload for inactive tabs
- [ ] Authenticated live-buffer control API (deliberately deferred)

### Share
- [x] Web Share API with clipboard and download fallbacks
- [ ] Sharing the last AI response when the dialogue panel has focus

### Optional PHP layer
- [x] `router.php` development server that blocks sensitive paths
- [ ] `config.php` / `config.local.php`
- [ ] `api/health.php` capability probe
- [ ] `api/llm.php` model list, streaming chat, and completion proxy
- [ ] `api/store.php` with SQLite (default) or MySQL/MariaDB, plus the `adapters/storage/remote.js` sync adapter

### Testing and documentation
- [x] `node:test` suite for edit parsing, unique matching, path safety, malformed blocks, launch requests, and external-change decisions
- [ ] Tests for truncation, context trimming, config merge, provider normalization, and storage envelopes
- [ ] Playwright flows with a mocked file system and mocked AI
- [ ] Dated audits under `docs/`
- [ ] `docs/API.md`, `docs/AI_CONTENT.md`, `docs/MODDING.md`

### Platforms
- [ ] Electron wrapper (`adapters/fs/node.js`) and mobile shell

## Testing

```sh
npm test
```

This runs the `node:test` suites in [src/ai/edits.test.mjs](./src/ai/edits.test.mjs), [src/core/launch-request.test.mjs](./src/core/launch-request.test.mjs), and [src/core/external-change.test.mjs](./src/core/external-change.test.mjs). Folder access through the real browser file picker cannot be automated headlessly, so it is checked by hand. OpenClaw launch behavior can be smoke-tested with `npm run openclaw:install`, `openclaw skills check --agent main`, and the deterministic `/codehype` command documented above.

## Credits

Made for thoughtful code by [Alta Redwood](https://altaredwood.work). The feather logo is an original SVG based on the sketch in [docs/logo_design_for_Code_Hype.avif](./docs/logo_design_for_Code_Hype.avif).

CodeHype is licensed under the [ISC License](./LICENSE).