---
name: codehype
description: 'Launch CodeHype and edit project files safely. Read this runbook before acting, then use its exact exec command.'
command-dispatch: tool
command-tool: exec
command-arg-mode: raw
metadata:
  openclaw:
    emoji: "🪶"
    requires:
      bins: ["php", "powershell"]
---

# CodeHype

Use this skill when the user asks to open or edit a project with CodeHype.

For a deterministic launch that does not depend on model tool-use quality, use the `/codehype` slash command with the full PowerShell launcher command as its argument. OpenClaw dispatches that command directly to `exec`.

## Required execution rule

For a launch request, call the `exec` tool. Do not use `tool_search`, do not print a command as if it ran, and do not invent a `codehype` executable. A launch is successful only after `exec` returns the launcher output. If `exec` is unavailable, report that blocker.

Pass only the `command` field to `exec`. Do not set `host`, `workdir`, `pty`, `elevated`, or other optional fields. If an `exec` attempt reports `InvalidHost`, retry once with only `command`.

## Start CodeHype

Copy this command and replace only `<project-directory>`. Add `-Port <number>` only when the user explicitly requested a port.

```powershell
powershell -NoProfile -File "<skill-directory>\start-codehype.ps1" -ProjectPath "<project-directory>"
```

The equivalent deterministic chat command is:

```text
/codehype powershell -NoProfile -File "<skill-directory>\start-codehype.ps1" -ProjectPath "<project-directory>"
```

The launcher validates the project directory, starts the CodeHype PHP server only when the configured URL is not already serving CodeHype, waits for readiness, and prints the local URL and project path.

Pass `-FilePath "<absolute-file-path>"` when the user names a file. The resulting URL carries a workspace and file request; the browser still requires the user to select the folder with **Open folder**.

Pass `-OpenBrowser` when the user asks to launch a browser window. Pass `-AppRoot "<CodeHype repository>"` if the installed skill has not been configured by the repository installer.

After launch, provide the URL and tell the user to choose the displayed project path with **Open folder**. The skill does not bypass CodeHype's browser permission prompt.

## Current entry points and API boundary

CodeHype version 0.1.0 is a native-module browser app served by the loopback PHP static router:

- Browser entry: `http://127.0.0.1:<port>/`
- App shell: `index.html`
- JavaScript boot entry: `src/main.js`
- Launch hints: query parameters `project=<absolute-directory>` and optional `file=<project-relative-path>`
- The PHP router serves static files and returns 404 for missing, blocked, or PHP paths. CodeHype has no REST, WebSocket, PHP write, or live-browser-buffer control endpoint.

The browser exposes `window.CODEHYPE` for debugging. It contains `state`, `mods`, `bus`, and the layout-installed `toast` function. `bus.on(name, listener)` and `bus.emit(name, detail)` are synchronous. Current event names are `project:opened`, `file:selected`, `buffer:changed`, `file:saved`, `file:reloaded`, `ai:status`, `ai:model-changed`, and `settings:changed`.

Current module APIs:

- `mods.files`: project/scratch/saved-file getters; `readProjectFile`, `writeProjectFile`, `createProjectFile`, `readSavedFile`, `writeSavedFile`, `refreshSaved`, `refreshTree`, and `getRecentProject`
- `mods.editor`: `active`, `buffers`, `getText`, `getSelection`, `openProjectFile`, `openSavedFile`, `save`, `reloadFromDisk`, `applyProposal`, `applyProjectProposal`, `focus`, and `getEditorAdapter`
- `mods.ai`: `discover`, `listModels`, `refreshModels`, `chat`, `complete`, and `getEndpoint`
- `mods.dialogue`: `send` and `refreshModels`
- `mods.settings`: `persist`, `syncModel`, and `applyAppearance`
- `mods.debug`: `render`

`window.CODEHYPE` is a browser-local debugging surface, not an authenticated control API. Do not call it through browser automation on OpenClaw's behalf. Direct disk editing is the supported integration boundary.

The AI module talks directly to Ollama, not to a CodeHype backend: it discovers models with `GET /api/tags`, streams chat through `POST /api/chat`, and requests completion through `POST /api/generate`. The configured Ollama URL is tried before `http://localhost:11434` and `http://127.0.0.1:11434`.

## Edit a project

Edit the requested files directly on disk inside the project directory. Use the agent's normal file-editing tools; do not modify files in the CodeHype repository unless that repository is the requested project.

Before editing:

- Confirm the project path is an existing directory.
- Inspect the current contents and repository status.
- Preserve unrelated user changes.
- Do not write outside the requested project.

After editing:

- Run the project's relevant tests or build command when available.
- Clean CodeHype buffers refresh after external disk changes. Buffers with unsaved edits are preserved and report the conflict instead.
- Never claim an edit is already reflected in CodeMirror until the browser reports that it reloaded.

## Guardrails

- Do not expose the PHP server beyond `127.0.0.1`.
- Do not start a second server when the CodeHype readiness check succeeds.
- Do not save or edit a browser buffer through JavaScript, browser automation, or an undocumented API.
- If a CodeHype buffer has unsaved work, do not overwrite the same file from disk without asking the user or confirming the editor state first.
- Treat this skill as a launcher and documented filesystem workflow, not as browser-buffer control.
