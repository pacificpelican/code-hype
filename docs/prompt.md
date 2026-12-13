# Code Hype

Last edited time: December 6, 2026 6:41 PM
Status: Planning
Created time: December 6, 2026 6:41 PM
Last edited by: Daniel McKeown

## About this project

# CodeHype

*a local text editor for programming with AI auto-complete and coding agent*

- 3 column text editor
what I want is a text editing web app, which could possibly later be deployed as an Electron or other type of desktop/mobile app; but for now it will be a local web app
    - L: current working directory, list files down vertically in tree style to reflect directory depth--desktop-first app so why not target desktop APIs to be able to load directories; if none is loaded, a button should be available that should let the user select a directory from the current desktop environment; in that case there should also be a list of files saved to this web app which can be toggled down to a full (or many at least) list with a small arrow button; this left window should be collapsible to where it basically disappears with a button maybe at the top;
    - C: editing window: the main window for editing the currently selected file from the list on the left; if nothing is on the left or nothing there is selected, a text editing window should
    - R: dialogue window; should also be collapsible with button; should be set up to receive prompts from a text box in the bottom; above that should be a section which shows the response from the LLM; the LLM can ask follow up questions or if the instructions are clear enough, make edits of the C column or even of any files in the working project directory is such a thing is open
    - buttons at top should also include one for Settings which brings up the Settings page where user can tweak the UI (dark mode, pick from a few mostly mono fonts, and a dropdown to pick from currently available LLMs) and a button that calls up the share sheet (or browser/JS equivalent) for that platform

---

Please consult [./standards.md](the standards document) for the sections about code architecture and configuration conventions; this isn't a video game so much of that document is irrelevant but when looking for standards for how to design and build the app, please consult the info about an Alta Redwood web app's technical stack.

---

for appearance I want the app to be mostly monochrome with minor accents of purple and orange, for buttons or other UI; the editor should use monospace/duospace type fonts by default and the UI should be readable sans-serif or monospace; the lines should be clean and thin with a few rounded corners but mostly sharp 90 degree angles; fonts should be a readable size by default; dialogue window should have UI showing which LLM system (e.g. Ollama, OpenAI, Anthropic) and which LLM (e.g. llama3.2, ChatGPT, Sonnet 5.5) is running, with the ability to swap in other available LLMs
