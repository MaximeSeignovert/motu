// Pont entre le composant qui possède l'éditeur Monaco (`EditorPane`) et les
// surfaces qui doivent agir dessus sans le re-rendre : barre de recherche,
// palette, barre d'état. Une seule instance d'éditeur existe dans la fenêtre.

import type * as monaco from "monaco-editor";

let instance: monaco.editor.IStandaloneCodeEditor | null = null;

export function setActiveEditor(editor: monaco.editor.IStandaloneCodeEditor | null): void {
  instance = editor;
}

export function getActiveEditor(): monaco.editor.IStandaloneCodeEditor | null {
  return instance;
}

export function focusEditor(): void {
  instance?.focus();
}

/** Révèle et sélectionne une plage, en laissant le focus où il est. */
export function revealRange(range: monaco.IRange, focus = false): void {
  if (!instance) return;
  const selection = {
    startLineNumber: range.startLineNumber,
    startColumn: range.startColumn,
    endLineNumber: range.endLineNumber,
    endColumn: range.endColumn,
  };
  instance.setSelection(selection);
  instance.revealRangeInCenterIfOutsideViewport(selection, 0);
  if (focus) instance.focus();
}
