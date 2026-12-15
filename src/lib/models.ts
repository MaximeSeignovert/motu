// Registre des modèles Monaco, un par fichier ouvert. Le texte vit dans Monaco
// (et non dans React) : taper une ligne ne re-rend donc aucun composant, et
// l'historique d'annulation survit à un changement d'onglet. Le store ne garde
// que des métadonnées (nom, langue, état « modifié », EOL).

import * as monaco from "monaco-editor";
import { languageFor } from "./languages";
import { toSlashes } from "./paths";

const models = new Map<string, monaco.editor.ITextModel>();
const viewStates = new Map<string, monaco.editor.ICodeEditorViewState | null>();

function keyOf(path: string): string {
  return toSlashes(path).toLowerCase();
}

/** Modèle du fichier, créé à la première ouverture puis conservé. */
export function ensureModel(path: string, content: string): monaco.editor.ITextModel {
  const key = keyOf(path);
  const existing = models.get(key);
  if (existing) return existing;
  // `Uri.file` donne au modèle une identité stable : Monaco peut ainsi retenir
  // sa langue, son EOL et son historique entre deux montages.
  const model = monaco.editor.createModel(content, languageFor(path), monaco.Uri.file(path));
  models.set(key, model);
  return model;
}

export function getModel(path: string | null | undefined): monaco.editor.ITextModel | null {
  if (!path) return null;
  return models.get(keyOf(path)) ?? null;
}

export function disposeModel(path: string): void {
  const key = keyOf(path);
  const model = models.get(key);
  model?.dispose();
  models.delete(key);
  viewStates.delete(key);
}

export function disposeAllModels(): void {
  for (const model of models.values()) model.dispose();
  models.clear();
  viewStates.clear();
}

export function saveViewState(
  path: string,
  state: monaco.editor.ICodeEditorViewState | null,
): void {
  viewStates.set(keyOf(path), state);
}

export function getViewState(path: string): monaco.editor.ICodeEditorViewState | null {
  return viewStates.get(keyOf(path)) ?? null;
}
