import { useEffect, useRef } from "react";
import * as monaco from "monaco-editor";
import { editorOptions, themeFor } from "@/lib/monaco";
import { themeById } from "@/lib/themes";
import { getModel, getViewState, saveViewState } from "@/lib/models";
import { setActiveEditor } from "@/lib/editor-bridge";
import { samePath } from "@/lib/paths";
import { useSettings } from "@/store/settings";
import { useWorkspace } from "@/store/workspace";

/**
 * L'éditeur. Une seule instance Monaco pour toute la fenêtre : changer d'onglet
 * échange le **modèle** (donc historique d'annulation, EOL, langue et position
 * de défilement conservés), sans jamais recréer l'éditeur.
 *
 * Le composant est monté en permanence, même sans fichier ouvert : l'écran
 * d'accueil se pose par-dessus, et ouvrir un fichier ne paie pas la création de
 * Monaco.
 */
export function EditorPane() {
  const hostRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const currentPath = useRef<string | null>(null);
  const appliedReveal = useRef(0);

  const activePath = useWorkspace((state) => state.activePath);
  const activeStatus = useWorkspace((state) => {
    if (!state.activePath) return null;
    const tab = state.tabs.find((item) => samePath(item.path, state.activePath ?? ""));
    return tab?.status ?? null;
  });
  const reveal = useWorkspace((state) => state.reveal);

  const theme = useSettings((state) => state.theme);
  const fontSize = useSettings((state) => state.fontSize);
  const wordWrap = useSettings((state) => state.wordWrap);

  // Création unique. Les valeurs initiales de police et de retour à la ligne
  // sont posées ici ; les effets suivants les mettent à jour sans recréer
  // l'éditeur.
  useEffect(() => {
    if (!hostRef.current) return;
    const instance = monaco.editor.create(hostRef.current, {
      ...editorOptions({
        fontSize: useSettings.getState().fontSize,
        wordWrap: useSettings.getState().wordWrap,
      }),
      theme: themeFor(themeById(useSettings.getState().theme)),
    });
    editorRef.current = instance;
    setActiveEditor(instance);

    const disposables = [
      instance.onDidChangeCursorPosition((event) => {
        useWorkspace
          .getState()
          .setCursor(event.position.lineNumber, event.position.column);
      }),
      instance.onDidChangeModelContent(() => {
        const path = currentPath.current;
        const model = instance.getModel();
        if (!path || !model) return;
        const state = useWorkspace.getState();
        const tab = state.tabs.find((item) => samePath(item.path, path));
        if (!tab || tab.status !== "ready") return;
        state.markDirty(path, model.getAlternativeVersionId() !== tab.savedVersion);
      }),
    ];

    return () => {
      for (const disposable of disposables) disposable.dispose();
      setActiveEditor(null);
      instance.dispose();
      editorRef.current = null;
      currentPath.current = null;
    };
  }, []);

  // Changement d'onglet : on mémorise la vue du précédent, on pose le modèle du
  // nouveau, on restaure sa vue.
  useEffect(() => {
    const instance = editorRef.current;
    if (!instance) return;

    const previous = currentPath.current;
    if (previous) saveViewState(previous, instance.saveViewState());

    const model = activeStatus === "ready" ? getModel(activePath) : null;
    if (!model || !activePath) {
      instance.setModel(null);
      currentPath.current = null;
      return;
    }

    instance.setModel(model);
    currentPath.current = activePath;
    const view = getViewState(activePath);
    if (view) instance.restoreViewState(view);
    instance.focus();
    instance.layout();
  }, [activePath, activeStatus]);

  // Révélation demandée par une recherche ou un lien (`file:42`). Le jeton évite
  // de rejouer la même demande à chaque rendu.
  useEffect(() => {
    if (!reveal || !activePath) return;
    if (!samePath(reveal.path, activePath)) return;
    if (reveal.nonce === appliedReveal.current) return;
    const instance = editorRef.current;
    const model = instance?.getModel();
    if (!instance || !model) return;

    appliedReveal.current = reveal.nonce;
    const line = Math.min(Math.max(1, reveal.line ?? 1), model.getLineCount());
    const column = Math.min(Math.max(1, reveal.column ?? 1), model.getLineMaxColumn(line));
    const endColumn = Math.min(
      Math.max(column, reveal.endColumn ?? column),
      model.getLineMaxColumn(line),
    );
    instance.setPosition({ lineNumber: line, column });
    instance.revealLineInCenterIfOutsideViewport(line, monaco.editor.ScrollType.Immediate);
    if (endColumn > column) {
      instance.setSelection({
        startLineNumber: line,
        startColumn: column,
        endLineNumber: line,
        endColumn,
      });
    }
    instance.focus();
  }, [reveal, activePath, activeStatus]);

  // Thème : les palettes sont déjà enregistrées au chargement (voir
  // `lib/monaco.ts`), il suffit de basculer l'identifiant.
  useEffect(() => {
    monaco.editor.setTheme(themeFor(themeById(theme)));
  }, [theme]);

  useEffect(() => {
    editorRef.current?.updateOptions({
      fontSize,
      lineHeight: Math.round(fontSize * 1.6),
    });
  }, [fontSize]);

  useEffect(() => {
    editorRef.current?.updateOptions({ wordWrap: wordWrap ? "on" : "off" });
  }, [wordWrap]);

  return <div ref={hostRef} className="absolute inset-0" />;
}
