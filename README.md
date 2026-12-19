# CodeHype

CodeHype is a local-first code editor with a project tree, saved browser files, and an optional Ollama coding assistant. It is a static web app: the prebuilt CodeMirror bundle is checked in, so running the app does not require a build step.

## Run locally

1. Install PHP 8+ to use the included development server.
2. Run `php -S localhost:8000 router.php` from this directory, or use `npm run serve`.
3. Open `http://localhost:8000`.

The app also works from another static web server. Browser folder read/write access requires a secure context (localhost or HTTPS) and a supporting Chromium browser. Other browsers can open a folder read-only and download saved changes. Scratch and saved-in-CodeHype files are stored in the browser's IndexedDB.

To rebuild the vendored CodeMirror bundle after changing its adapter or dependencies:

```sh
npm install
npm run build:editor
```

The browser app itself does not load packages from a CDN. CodeMirror dependency notices are in [vendor/LICENSES.txt](./vendor/LICENSES.txt). Run the focused logic tests with `npm test`.

## Local AI

Install and start [Ollama](https://ollama.com), pull a model, and refresh the model list in CodeHype. The browser connects directly to Ollama; configure Ollama's `OLLAMA_ORIGINS` to include the origin shown in the AI panel if the browser blocks cross-origin requests. No provider keys are stored in the browser. Cloud-provider proxying and the optional PHP persistence API are not implemented yet; without Ollama, the editor, file handling, settings, and sharing continue to work.

AI edits are displayed as proposals. They are never applied until you select **Apply**. Project files are included only when **Include project files** is enabled; project reads requested by the model are limited to three follow-up rounds and a bounded context budget.

## Current scope

- Three-pane workspace, collapsible panels, light/dark themes, editor and UI fonts, and capability reporting.
- CodeMirror 6 editing with scratch files, IndexedDB-saved files, folder browsing, explicit save, external-change checks, optional project autosave, and read-only download fallback.
- Local Ollama model discovery, streaming chat, bounded project context reads, reviewed edit proposals, and debounced inline completion.
- Browser share sheet with clipboard/download fallbacks.

Language servers, terminal/debugger, cloud AI providers, PHP API/storage, undo for edits to other files, and Electron/mobile wrappers remain future work.

## Credits

Made for thoughtful code by [Alta Redwood](https://altaredwood.work).
