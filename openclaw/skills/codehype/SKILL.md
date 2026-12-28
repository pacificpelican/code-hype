---
name: codehype
description: Launch CodeHype and edit a project through its local filesystem workspace.
metadata:
  openclaw:
    emoji: "🪶"
    requires:
      bins: ["php", "powershell"]
---

# CodeHype

Use this skill when the user asks to open or edit a project with CodeHype.

## Start CodeHype

Run the bundled launcher:

```powershell
powershell -NoProfile -File "<skill-directory>\start-codehype.ps1" -ProjectPath "<project-directory>"
```

The launcher validates the project directory, starts the CodeHype PHP server only when the configured URL is not already serving CodeHype, waits for readiness, and prints the local URL and project path.

Pass `-OpenBrowser` when the user asks to launch a browser window. Pass `-AppRoot "<CodeHype repository>"` if the installed skill has not been configured by the repository installer.

After launch, provide the URL and tell the user to choose the displayed project path with **Open folder**. The skill does not bypass CodeHype's browser permission prompt.

## Edit a project

Edit the requested files directly on disk inside the project directory. Use the agent's normal file-editing tools; do not modify files in the CodeHype repository unless that repository is the requested project.

Before editing:

- Confirm the project path is an existing directory.
- Inspect the current contents and repository status.
- Preserve unrelated user changes.
- Do not write outside the requested project.

After editing:

- Run the project's relevant tests or build command when available.
- Tell the user to reload or reopen the affected CodeHype buffer. A live CodeHype buffer is not automatically synchronized by this skill.
- Never claim an edit is already reflected in CodeMirror.

## Guardrails

- Do not expose the PHP server beyond `127.0.0.1`.
- Do not start a second server when the CodeHype readiness check succeeds.
- Do not save or edit a browser buffer through JavaScript, browser automation, or an undocumented API.
- If a CodeHype buffer has unsaved work, do not overwrite the same file from disk without asking the user or confirming the editor state first.
- Treat this skill as a launcher and documented filesystem workflow, not as browser-buffer control.
