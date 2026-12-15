import { useCallback, useEffect, useRef, useState } from "react";
import * as monaco from "monaco-editor";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { getActiveEditor } from "@/lib/editor-bridge";
import { useSettings } from "@/store/settings";
import { useWorkspace } from "@/store/workspace";
import { cn } from "@/lib/utils";

const MAX_MATCHES = 5000;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Recherche dans le fichier ouvert (Ctrl+F). Volontairement écrite au-dessus de
 * l'API de Monaco plutôt que du widget intégré : elle s'habille avec le thème de
 * Motu, ne prend pas le focus de l'éditeur et partage ses bascules (casse, mot
 * entier, expression régulière) avec la recherche de projet.
 */
export function FindBar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const activePath = useWorkspace((state) => state.activePath);
  const theme = useSettings((state) => state.theme);
  const [query, setQuery] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [regexp, setRegexp] = useState(false);
  const [count, setCount] = useState(0);
  const [index, setIndex] = useState(0);
  const [badPattern, setBadPattern] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const matchesRef = useRef<monaco.editor.FindMatch[]>([]);
  const hitsRef = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
  const currentRef = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);

  const clearDecorations = useCallback(() => {
    hitsRef.current?.clear();
    currentRef.current?.clear();
  }, []);

  const paintCurrent = useCallback((match: monaco.editor.FindMatch | undefined) => {
    const editor = getActiveEditor();
    if (!editor) return;
    currentRef.current ??= editor.createDecorationsCollection();
    currentRef.current.set(
      match
        ? [
            {
              range: match.range,
              options: { inlineClassName: "motu-find-hit-current" },
            },
          ]
        : [],
    );
  }, []);

  const selectMatch = useCallback(
    (target: number) => {
      const found = matchesRef.current;
      if (found.length === 0) return;
      const next = ((target % found.length) + found.length) % found.length;
      setIndex(next);
      paintCurrent(found[next]);
      const editor = getActiveEditor();
      if (!editor) return;
      editor.setSelection(found[next].range);
      editor.revealRangeInCenterIfOutsideViewport(
        found[next].range,
        monaco.editor.ScrollType.Smooth,
      );
    },
    [paintCurrent],
  );

  // Ouverture : le champ prend le focus et la recherche précédente est
  // sélectionnée (on la remplace d'un geste).
  useEffect(() => {
    if (!open) return;
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    input.select();
  }, [open]);

  // Nouvelle recherche à chaque frappe (Monaco analyse le modèle en local).
  useEffect(() => {
    const editor = getActiveEditor();
    const model = editor?.getModel();
    clearDecorations();

    if (!open || !model || query.length === 0) {
      matchesRef.current = [];
      setCount(0);
      setBadPattern(false);
      return;
    }

    const pattern = regexp ? query : escapeRegExp(query);
    const finalPattern = wholeWord ? `\\b(?:${pattern})\\b` : pattern;

    try {
      const found = model.findMatches(
        finalPattern,
        false,
        regexp || wholeWord,
        caseSensitive,
        null,
        false,
        MAX_MATCHES,
      );
      matchesRef.current = found;
      setCount(found.length);
      setBadPattern(false);
      setIndex(0);
      if (found.length > 0) {
        hitsRef.current ??= editor!.createDecorationsCollection();
        const accent =
          getComputedStyle(document.documentElement).getPropertyValue("--motu-accent").trim() ||
          "#57d6c8";
        hitsRef.current.set(
          found.map((match) => ({
            range: match.range,
            options: {
              className: "motu-find-hit",
              overviewRuler: {
                color: accent,
                position: monaco.editor.OverviewRulerLane.Center,
              },
            },
          })),
        );
        paintCurrent(found[0]);
        editor!.setSelection(found[0].range);
        editor!.revealRangeInCenterIfOutsideViewport(
          found[0].range,
          monaco.editor.ScrollType.Smooth,
        );
      } else {
        paintCurrent(undefined);
      }
    } catch {
      matchesRef.current = [];
      setCount(0);
      setBadPattern(true);
    }
    // `theme` est dans les dépendances pour recalculer la couleur du ruler
    // quand la palette change.
  }, [
    open,
    query,
    caseSensitive,
    wholeWord,
    regexp,
    activePath,
    theme,
    clearDecorations,
    paintCurrent,
  ]);

  useEffect(() => {
    if (open) return;
    clearDecorations();
    matchesRef.current = [];
    setCount(0);
  }, [open, clearDecorations]);

  // Changer d'onglet retire les décorations de l'ancien modèle.
  useEffect(() => {
    return () => {
      clearDecorations();
    };
  }, [activePath, clearDecorations]);

  const close = () => {
    clearDecorations();
    matchesRef.current = [];
    setCount(0);
    onClose();
    getActiveEditor()?.focus();
  };

  if (!open) return null;

  return (
    <div className="absolute top-2 right-3 z-20 flex items-center gap-1 rounded-lg border border-border bg-raised/95 px-1.5 py-1 shadow-lg shadow-black/20 backdrop-blur-sm">
      <input
        ref={inputRef}
        value={query}
        onChange={(event) => setQuery(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {            event.preventDefault();
            selectMatch(index + (event.shiftKey ? -1 : 1));
          }
          if (event.key === "Escape") {
            event.preventDefault();
            close();
          }
        }}
            placeholder="Rechercher dans le fichier"
            spellCheck={false}
            autoComplete="off"
            data-motu-find-input=""
            aria-label="Rechercher dans le fichier"
        className={cn(
          "h-6 w-52 bg-transparent px-1 font-mono text-[12px] outline-none placeholder:font-sans placeholder:text-muted-foreground/80",
          badPattern && "text-red-400",
        )}
      />

      <button
        onClick={() => setCaseSensitive((value) => !value)}
        aria-pressed={caseSensitive}
        title="Respecter la casse"
        className={cn(
          "h-5 rounded px-1 text-[10px] transition-colors",
          caseSensitive ? "bg-accent/20 text-accent ring-1 ring-accent/40" : "text-muted-foreground hover:bg-hover",
        )}
      >
        Aa
      </button>
      <button
        onClick={() => setWholeWord((value) => !value)}
        aria-pressed={wholeWord}
        title="Mot entier"
        className={cn(
          "h-5 rounded px-1 text-[10px] transition-colors",
          wholeWord ? "bg-accent/20 text-accent ring-1 ring-accent/40" : "text-muted-foreground hover:bg-hover",
        )}
      >
        ab
      </button>
      <button
        onClick={() => setRegexp((value) => !value)}
        aria-pressed={regexp}
        title="Expression régulière"
        className={cn(
          "h-5 rounded px-1 font-mono text-[10px] transition-colors",
          regexp ? "bg-accent/20 text-accent ring-1 ring-accent/40" : "text-muted-foreground hover:bg-hover",
        )}
      >
        .*
      </button>

      <span className="w-16 text-right font-mono text-[10px] text-muted-foreground tabular-nums">
        {badPattern ? "motif invalide" : count === 0 ? "aucun" : `${index + 1} / ${count}`}
      </span>

      <button
        onClick={() => selectMatch(index - 1)}
        disabled={count === 0}
        aria-label="Occurrence précédente"
        title="Occurrence précédente (Maj+Entrée)"
        className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-hover hover:text-foreground disabled:opacity-40"
      >
        <ArrowUp className="size-3.5" />
      </button>
      <button
        onClick={() => selectMatch(index + 1)}
        disabled={count === 0}
        aria-label="Occurrence suivante"
        title="Occurrence suivante (Entrée)"
        className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-hover hover:text-foreground disabled:opacity-40"
      >
        <ArrowDown className="size-3.5" />
      </button>
      <button
        onClick={close}
        aria-label="Fermer la recherche"
        title="Fermer (Échap)"
        className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-hover hover:text-foreground"
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}
