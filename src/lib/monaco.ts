// Réglage partagé de Monaco : worker servi par Vite, thèmes dérivés des
// palettes de Motu, options de l'éditeur. Aucun service de langage n'est
// chargé (ni TypeScript, ni JSON, ni HTML) : pas de diagnostic, pas de
// complétion, pas de survol. Seules les grammaires Monarch « basic-languages »
// sont actives — c'est ce qui donne une coloration instantanée, sans serveur.

import * as monaco from "monaco-editor";
import editorWorker from "monaco-editor/editor/editor.worker?worker";
import { monacoThemeId, THEME_LIST, type ThemePalette } from "./themes";

self.MonacoEnvironment = { getWorker: () => new editorWorker() };

/** Pile monospace : Monaco mesure la police, une variable CSS ne suffirait pas. */
export const EDITOR_FONT =
  '"Cascadia Mono", "Cascadia Code", "JetBrains Mono", Consolas, "Courier New", monospace';

/** Identifiant du thème Monaco de la palette (défini ci-dessous). */
export function themeFor(palette: ThemePalette): string {
  return monacoThemeId(palette.id);
}

function rules(palette: ThemePalette): monaco.editor.ITokenThemeRule[] {
  const s = palette.syntax;
  return [
    { token: "comment", foreground: s.comment, fontStyle: "italic" },
    { token: "string", foreground: s.string },
    { token: "string.key.json", foreground: s.function },
    { token: "string.value.json", foreground: s.string },
    { token: "number", foreground: s.number },
    { token: "keyword", foreground: s.keyword },
    { token: "type", foreground: s.type },
    { token: "type.identifier", foreground: s.type },
    { token: "identifier", foreground: s.variable },
    { token: "function", foreground: s.function },
    { token: "delimiter", foreground: s.punctuation },
    { token: "operator", foreground: s.operator },
    { token: "tag", foreground: s.tag },
    { token: "attribute.name", foreground: s.attribute },
    { token: "attribute.value", foreground: s.string },
    { token: "annotation", foreground: s.attribute },
    { token: "regexp", foreground: s.string },
    { token: "constant", foreground: s.constant },
    { token: "variable", foreground: s.variable },
    { token: "metatag", foreground: s.keyword },
    { token: "invalid", foreground: s.invalid },
  ];
}

function colors(palette: ThemePalette): Record<string, string> {
  const { ui, editor, syntax } = palette;
  const alpha = (hex: string, suffix: string) => `${hex}${suffix}`;
  return {
    "editor.background": editor.bg,
    "editor.foreground": editor.fg,
    "editorLineNumber.foreground": editor.lineNumber,
    "editorLineNumber.activeForeground": editor.lineNumberActive,
    "editor.lineHighlightBackground": editor.lineHighlight,
    "editor.selectionBackground": editor.selection,
    "editor.inactiveSelectionBackground": alpha(ui.selection, "66"),
    "editor.selectionHighlightBackground": alpha(ui.selection, "55"),
    "editorCursor.foreground": editor.cursor,
    "editorIndentGuide.background1": editor.indentGuide,
    "editorIndentGuide.activeBackground1": alpha(ui.muted, "99"),
    "editorWhitespace.foreground": alpha(ui.border, "cc"),
    "editorGutter.background": editor.bg,
    "editorWidget.background": editor.widget,
    "editorWidget.border": ui.border,
    "editorWidget.foreground": ui.fg,
    "editorSuggestWidget.background": editor.widget,
    "editorSuggestWidget.border": ui.border,
    "editorHoverWidget.background": editor.widget,
    "editorHoverWidget.border": ui.border,
    "editorBracketMatch.background": alpha(ui.selection, "88"),
    "editorBracketMatch.border": ui.accent,
    "editorBracketHighlight.foreground1": syntax.keyword,
    "editorBracketHighlight.foreground2": syntax.string,
    "editorBracketHighlight.foreground3": syntax.function,
    "editorBracketHighlight.foreground4": syntax.type,
    "editorBracketHighlight.foreground5": syntax.number,
    "editorBracketHighlight.foreground6": syntax.constant,
    "editorOverviewRuler.border": "#00000000",
    "editorOverviewRuler.findMatchForeground": alpha(ui.accent, "cc"),
    "editor.findMatchBackground": alpha(ui.accent, "55"),
    "editor.findMatchBorder": ui.accent,
    "editor.findMatchHighlightBackground": alpha(ui.accent, "2e"),
    "editor.findRangeHighlightBackground": alpha(ui.selection, "44"),
    "editorError.foreground": syntax.invalid,
    "editorWarning.foreground": syntax.number,
    "editorLink.activeForeground": ui.accent,
    "scrollbarSlider.background": alpha(ui.border, "aa"),
    "scrollbarSlider.hoverBackground": alpha(ui.muted, "80"),
    "scrollbarSlider.activeBackground": ui.muted,
    "minimap.background": editor.bg,
    "editorStickyScroll.background": editor.bg,
  };
}

for (const palette of THEME_LIST) {
  monaco.editor.defineTheme(monacoThemeId(palette.id), {
    base: palette.kind === "dark" ? "vs-dark" : "vs",
    inherit: true,
    rules: rules(palette),
    colors: colors(palette),
  });
}

export interface EditorPreferences {
  fontSize: number;
  wordWrap: boolean;
}

/**
 * Options de l'éditeur. Volontairement dépouillé : pas de minimap, pas de
 * lumière d'action, pas de sticky scroll, pas de suggestions — tout ce qui
 * coûte du rendu ou de l'attention sans servir à lire et écrire du code.
 */
export function editorOptions(
  preferences: EditorPreferences,
): monaco.editor.IStandaloneEditorConstructionOptions {
  return {
    automaticLayout: true,
    fontFamily: EDITOR_FONT,
    fontSize: preferences.fontSize,
    lineHeight: Math.round(preferences.fontSize * 1.6),
    fontLigatures: false,
    minimap: { enabled: false },
    glyphMargin: false,
    folding: true,
    foldingHighlight: false,
    lineNumbersMinChars: 3,
    lineDecorationsWidth: 10,
    renderLineHighlight: "line",
    renderWhitespace: "selection",
    selectionHighlight: false,
    occurrencesHighlight: "off",
    scrollBeyondLastLine: false,
    scrollBeyondLastColumn: 4,
    smoothScrolling: false,
    cursorBlinking: "smooth",
    cursorSmoothCaretAnimation: "off",
    mouseWheelZoom: false,
    scrollbar: {
      verticalScrollbarSize: 10,
      horizontalScrollbarSize: 10,
      useShadows: false,
      alwaysConsumeMouseWheel: false,
    },
    wordWrap: preferences.wordWrap ? "on" : "off",
    wrappingIndent: "indent",
    tabSize: 2,
    insertSpaces: true,
    detectIndentation: true,
    autoIndent: "full",
    formatOnPaste: false,
    formatOnType: false,
    quickSuggestions: false,
    suggestOnTriggerCharacters: false,
    wordBasedSuggestions: "off",
    snippetSuggestions: "none",
    parameterHints: { enabled: false },
    inlineSuggest: { enabled: false },
    hover: { enabled: "off" },
    codeLens: false,
    colorDecorators: false,
    contextmenu: true,
    links: true,
    unicodeHighlight: {
      ambiguousCharacters: false,
      invisibleCharacters: false,
      nonBasicASCII: false,
    },
    stickyScroll: { enabled: false },
    bracketPairColorization: { enabled: true },
    guides: { bracketPairs: true, indentation: true, highlightActiveIndentation: false },
    padding: { top: 10, bottom: 28 },
    largeFileOptimizations: true,
    maxTokenizationLineLength: 20_000,
  };
}
