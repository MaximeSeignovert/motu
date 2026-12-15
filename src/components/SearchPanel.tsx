import { useEffect, useRef, useState } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { FileIcon } from "@/components/FileIcon";
import * as ipc from "@/lib/ipc";
import { basename, relativeDir } from "@/lib/paths";
import { useWorkspace } from "@/store/workspace";
import { cn } from "@/lib/utils";

interface Options {
  caseSensitive: boolean;
  wholeWord: boolean;
  regex: boolean;
}

const DEFAULT_OPTIONS: Options = { caseSensitive: false, wholeWord: false, regex: false };
const MIN_QUERY = 2;
const DEBOUNCE_MS = 220;

/**
 * Recherche dans tout le projet (Ctrl+Maj+F). L'analyse est faite par Rust
 * (`search.rs`, mêmes règles d'exclusion que l'index) : le thread de la webview
 * ne fait que recevoir les résultats. Chaque frappe annule la précédente par un
 * compteur de séquence — un résultat tardif ne remplace jamais un plus récent.
 */
export function SearchPanel() {
  const project = useWorkspace((state) => state.project);
  const openFile = useWorkspace((state) => state.openFile);
  const searchTick = useWorkspace((state) => state.searchTick);

  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<Options>(DEFAULT_OPTIONS);
  const [results, setResults] = useState<ipc.SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const inputRef = useRef<HTMLInputElement>(null);
  const sequence = useRef(0);

  // Le rail ou la palette demandent le champ : on y va, texte sélectionné pour
  // remplacer la recherche précédente d'un seul geste.
  useEffect(() => {
    if (searchTick === 0) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [searchTick]);

  // Un autre projet = une autre recherche : rien de l'ancien ne doit rester.
  useEffect(() => {
    setResults(null);
    setError(null);
    setOverrides({});
  }, [project?.root]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!project || trimmed.length < MIN_QUERY) {
      setResults(null);
      setLoading(false);
      setError(null);
      return;
    }
    const ticket = ++sequence.current;
    setLoading(true);
    const timer = setTimeout(() => {
      ipc
        .searchProject(trimmed, options)
        .then((response) => {
          if (sequence.current !== ticket) return;
          setResults(response);
          setError(null);
          setLoading(false);
        })
        .catch((reason) => {
          if (sequence.current !== ticket) return;
          setResults(null);
          setError(String(reason));
          setLoading(false);
        });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, options, project]);

  const toggle = (key: keyof Options) =>
    setOptions((current) => ({ ...current, [key]: !current[key] }));

  const isExpanded = (path: string, index: number) => overrides[path] ?? index < 12;

  const summary = (() => {
    if (!project) return "Aucun projet";
    if (query.trim().length < MIN_QUERY) return `Au moins ${MIN_QUERY} caractères`;
    if (loading) return "Recherche…";
    if (error) return "Erreur";
    if (!results) return "";
    if (results.totalMatches === 0) return "Aucun résultat";
    const files = results.files.length;
    const suffix = results.truncated ? " (partiel)" : "";
    return `${results.totalMatches} résultat${results.totalMatches > 1 ? "s" : ""} · ${files} fichier${files > 1 ? "s" : ""} · ${results.durationMs} ms${suffix}`;
  })();

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b border-border p-2">
        <div className="flex h-7 items-center gap-1.5 rounded-md border border-border bg-background/60 px-2 transition-shadow focus-within:ring-1 focus-within:ring-ring">
          <Search className="size-3.5 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            placeholder="Rechercher dans le projet…"
            spellCheck={false}
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-[12px] outline-none placeholder:text-muted-foreground/80"
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              aria-label="Effacer la recherche"
              className="rounded p-0.5 text-muted-foreground hover:bg-hover hover:text-foreground"
            >
              <X className="size-3" />
            </button>
          )}
        </div>
        <div className="mt-1.5 flex items-center gap-1">
          <OptionButton active={options.caseSensitive} onClick={() => toggle("caseSensitive")} label="Aa" title="Respecter la casse" />
          <OptionButton active={options.wholeWord} onClick={() => toggle("wholeWord")} label="ab" title="Mot entier" />
          <OptionButton active={options.regex} onClick={() => toggle("regex")} label=".*" title="Expression régulière" />
          <span className="ml-auto truncate pl-2 text-[10px] text-muted-foreground">{summary}</span>
        </div>
        {error && (
          <p className="mt-1.5 rounded bg-red-500/10 px-2 py-1 text-[11px] leading-snug text-red-400">
            {error}
          </p>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-auto scrollbar-thin">
        {!project ? (
          <p className="px-3 py-4 text-[11px] text-muted-foreground">
            Ouvrez un dossier pour chercher dans son contenu.
          </p>
        ) : loading && !results ? (
          <div className="flex items-center gap-2 px-3 py-4 text-[11px] text-muted-foreground">
            <span className="motu-spinner" />
            Analyse des fichiers…
          </div>
        ) : results && results.files.length > 0 ? (
          <div className="py-1">
            {results.files.slice(0, 120).map((file, index) => {
              const expanded = isExpanded(file.path, index);
              return (
                <div key={file.path}>
                  <button
                    onClick={() =>
                      setOverrides((current) => ({ ...current, [file.path]: !expanded }))
                    }
                    className="flex w-full items-center gap-1.5 px-1.5 py-1 text-left transition-colors hover:bg-hover/60"
                  >
                    <ChevronRight
                      className={cn(
                        "size-3 shrink-0 text-muted-foreground transition-transform",
                        expanded && "rotate-90",
                      )}
                    />
                    <FileIcon path={file.rel} size={13} />
                    <span className="shrink-0 text-[11.5px] font-medium">{basename(file.rel)}</span>
                    <span className="min-w-0 flex-1 truncate text-[10px] text-muted-foreground">
                      {relativeDir(file.rel)}
                    </span>
                    <span className="shrink-0 rounded bg-hover px-1 font-mono text-[10px] text-muted-foreground tabular-nums">
                      {file.matches.length}
                    </span>
                  </button>

                  {expanded &&
                    file.matches.map((match, matchIndex) => (
                      <button
                        key={`${match.line}:${match.column}:${matchIndex}`}
                        onClick={() =>
                          void openFile(file.path, {
                            line: match.line,
                            column: match.column + 1,
                          })
                        }
                        className="flex w-full items-start gap-2 pr-2 pl-[26px] text-left transition-colors hover:bg-hover"
                        title={`${file.rel}:${match.line}:${match.column + 1}`}
                      >
                        <span className="w-7 shrink-0 pt-[3px] text-right font-mono text-[10px] leading-4 text-muted-foreground/70 tabular-nums">
                          {match.line}
                        </span>
                        <span className="min-w-0 flex-1 truncate py-[3px] font-mono text-[11px] leading-4 text-foreground/75">
                          <Highlighted text={match.text} start={match.start} end={match.end} />
                        </span>
                      </button>
                    ))}
                </div>
              );
            })}
            {results.files.length > 120 && (
              <p className="px-3 py-2 text-[10px] text-muted-foreground">
                {results.files.length - 120} fichier(s) supplémentaire(s) — affinez la recherche.
              </p>
            )}
          </div>
        ) : results && results.totalMatches === 0 ? (
          <p className="px-3 py-4 text-[11px] text-muted-foreground">
            Aucune occurrence de « {query.trim()} ».
          </p>
        ) : (
          <div className="space-y-2 px-3 py-4 text-[11px] leading-relaxed text-muted-foreground">
            <p>Tapez au moins {MIN_QUERY} caractères pour chercher dans les fichiers du projet.</p>
            <p className="text-[10px] text-muted-foreground/70">
              Le contenu de l'éditeur n'est pas envoyé ailleurs : l'analyse tourne en local.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function OptionButton({
  active,
  onClick,
  label,
  title,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  title: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      aria-label={title}
      aria-pressed={active}
      className={cn(
        "h-5 min-w-6 rounded px-1 font-mono text-[10px] transition-colors",
        active
          ? "bg-accent/20 text-accent ring-1 ring-accent/40"
          : "text-muted-foreground hover:bg-hover hover:text-foreground",
      )}
    >
      {label}
    </button>
  );
}

/** Occurrence surlignée dans la ligne d'aperçu (`start`/`end` en UTF-16). */
function Highlighted({ text, start, end }: { text: string; start: number; end: number }) {
  if (end <= start || start < 0 || end > text.length) return <>{text}</>;
  return (
    <>
      {text.slice(0, start)}
      <span className="rounded-[2px] bg-accent/25 text-foreground">
        {text.slice(start, end)}
      </span>
      {text.slice(end)}
    </>
  );
}
