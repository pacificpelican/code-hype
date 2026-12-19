import { basicSetup, EditorView } from 'codemirror';
import { Compartment, EditorState } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { python } from '@codemirror/lang-python';

const languageCompartment = new Compartment();

function languageFor(name = '') {
  const extension = name.split('.').pop().toLowerCase();
  if (['js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx'].includes(extension)) return javascript({ jsx: ['jsx', 'tsx'].includes(extension), typescript: ['ts', 'tsx'].includes(extension) });
  if (['html', 'htm', 'xml', 'svg'].includes(extension)) return html();
  if (extension === 'css' || extension === 'scss') return css();
  if (extension === 'json' || extension === 'jsonc') return json();
  if (extension === 'md' || extension === 'markdown') return markdown();
  if (extension === 'py') return python();
  return [];
}

function editorTheme() {
  return EditorView.theme({
    '&': { height: '100%', backgroundColor: 'var(--editor)', color: 'var(--text)' },
    '.cm-scroller': { overflow: 'auto', fontFamily: 'var(--mono-font)' },
    '.cm-gutters': { backgroundColor: 'var(--editor)', color: 'var(--soft)' },
    '.cm-activeLineGutter, .cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--purple-soft) 42%, transparent)' },
    '&.cm-focused .cm-cursor': { borderLeftColor: 'var(--purple)' },
    '&.cm-focused .cm-selectionBackground, ::selection': { backgroundColor: 'color-mix(in srgb, var(--purple) 25%, transparent)' },
  });
}

export function createEditor(parent, { onChange, onCursor, onSave }) {
  let ghost = null;
  let ghostElement = null;

  const clearGhost = () => {
    ghost = null;
    ghostElement?.remove();
    ghostElement = null;
  };
  const updateListener = EditorView.updateListener.of(update => {
    if (update.docChanged) clearGhost();
    if (update.docChanged || update.selectionSet) {
      const selection = update.state.selection.main;
      onChange?.({
        text: update.state.doc.toString(),
        selection: {
          from: selection.from,
          to: selection.to,
          head: selection.head,
          empty: selection.empty,
        },
        docChanged: update.docChanged,
      });
    }
    if (update.selectionSet || update.docChanged) {
      const line = update.state.doc.lineAt(update.state.selection.main.head);
      onCursor?.({ line: line.number, column: update.state.selection.main.head - line.from + 1 });
    }
  });
  const editorKeys = keymap.of([{
    key: 'Mod-s',
    run() {
      onSave?.();
      return true;
    },
  }]);

  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: '',
      extensions: [
        basicSetup,
        languageCompartment.of([]),
        editorTheme(),
        EditorView.lineWrapping,
        updateListener,
        editorKeys,
      ],
    }),
  });

  view.dom.addEventListener('keydown', event => {
    if (event.key === 'Escape' && ghost) {
      event.preventDefault();
      clearGhost();
      return;
    }
    if (event.key === 'Tab' && ghost) {
      event.preventDefault();
      const { from, text } = ghost;
      clearGhost();
      view.dispatch({
        changes: { from, to: from, insert: text },
        selection: { anchor: from + text.length },
        userEvent: 'input.complete',
      });
    }
  }, true);

  return {
    setDocument(text, name) {
      clearGhost();
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: text },
        effects: languageCompartment.reconfigure(languageFor(name)),
      });
      view.dispatch({ selection: { anchor: 0 } });
    },
    replaceText(text) {
      clearGhost();
      const position = Math.min(view.state.selection.main.head, text.length);
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: text },
        selection: { anchor: position },
        userEvent: 'input',
      });
    },
    getText() {
      return view.state.doc.toString();
    },
    getSelection() {
      const range = view.state.selection.main;
      return { from: range.from, to: range.to, head: range.head, text: view.state.sliceDoc(range.from, range.to) };
    },
    focus() {
      view.focus();
    },
    setGhostText(text) {
      clearGhost();
      if (!text) return;
      const position = view.state.selection.main.head;
      const coords = view.coordsAtPos(position);
      if (!coords) return;
      const editorRect = view.dom.getBoundingClientRect();
      ghost = { from: position, text };
      ghostElement = document.createElement('span');
      ghostElement.className = 'ghost-text';
      ghostElement.textContent = text;
      ghostElement.setAttribute('aria-hidden', 'true');
      Object.assign(ghostElement.style, {
        position: 'absolute',
        left: `${coords.left - editorRect.left}px`,
        top: `${coords.top - editorRect.top}px`,
        whiteSpace: 'pre',
        zIndex: '5',
      });
      view.dom.append(ghostElement);
    },
    clearGhost,
    destroy() {
      clearGhost();
      view.destroy();
    },
  };
}
