import { useEffect, useRef, useState, type ReactNode } from "react";
import { CornerDownLeft, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PaletteItem {
  id: string;
  label: ReactNode;
  hint?: string;
  icon?: ReactNode;
  shortcut?: string;
  run: () => void;
}

interface PaletteProps {
  open: boolean;
  onClose: () => void;
  placeholder: string;
  query: string;
  onQueryChange: (value: string) => void;
  items: PaletteItem[];
  loading?: boolean;
  /** Texte affiché quand la liste est vide. */
  empty: string;
  /** Bandeau d'information à droite du champ (nombre de fichiers, etc.). */
  status?: ReactNode;
  footer?: ReactNode;
  /** Icône du champ (loupe par défaut). */
  leading?: ReactNode;
}

/**
 * Coquille commune au Ctrl+P (fichiers) et au Ctrl+Maj+P (commandes) : voile,
 * champ, liste clavier (↑ ↓ Entrée Échap), pied d'aide. Une seule
 * implémentation, donc les deux palettes se comportent exactement pareil.
 */
export function Palette({
  open,
  onClose,
  placeholder,
  query,
  onQueryChange,
  items,
  loading = false,
  empty,
  status,
  footer,
  leading,
}: PaletteProps) {
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setSelected(0);
    // Le champ est monté par ce rendu : on l'attend d'une frame.
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    setSelected(0);
  }, [query]);

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    const element = container.querySelector<HTMLElement>(`[data-index="${selected}"]`);
    element?.scrollIntoView({ block: "nearest" });
  }, [selected, items.length]);

  if (!open) return null;

  const run = (item: PaletteItem | undefined) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <div
      className="absolute inset-0 z-40 flex justify-center bg-black/35 pt-[8vh] backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={placeholder}
        className="flex max-h-[70vh] w-[min(40rem,calc(100%-2rem))] flex-col overflow-hidden rounded-xl border border-border bg-raised shadow-2xl shadow-black/40"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3">
          <span className="shrink-0 text-muted-foreground">{leading ?? <Search className="size-4" />}</span>
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => onQueryChange(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setSelected((current) => (items.length ? (current + 1) % items.length : 0));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setSelected((current) =>
                  items.length ? (current - 1 + items.length) % items.length : 0,
                );
              } else if (event.key === "Enter") {
                event.preventDefault();
                run(items[selected]);
              } else if (event.key === "Escape") {
                event.preventDefault();
                onClose();
              }
            }}
            placeholder={placeholder}
            spellCheck={false}
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground/80"
          />
          {status && (
            <span className="shrink-0 font-mono text-[10px] text-muted-foreground">{status}</span>
          )}
        </div>

        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-1 scrollbar-thin">
          {loading && items.length === 0 ? (
            <div className="flex items-center gap-2 px-3 py-6 text-[11px] text-muted-foreground">
              <span className="motu-spinner" />
              Recherche…
            </div>
          ) : items.length === 0 ? (
            <p className="px-3 py-6 text-center text-[11px] text-muted-foreground">{empty}</p>
          ) : (
            items.map((item, index) => (
              <button
                key={item.id}
                data-index={index}
                onMouseMove={() => setSelected(index)}
                onClick={() => run(item)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors",
                  index === selected ? "bg-hover" : "hover:bg-hover/60",
                )}
              >
                {item.icon && <span className="shrink-0 text-muted-foreground">{item.icon}</span>}
                <span className="min-w-0 flex-1 truncate text-[12.5px]">{item.label}</span>
                {item.hint && (
                  <span className="max-w-[45%] shrink-0 truncate text-[10.5px] text-muted-foreground">
                    {item.hint}
                  </span>
                )}
                {item.shortcut && (
                  <span className="shrink-0 rounded border border-border bg-background/50 px-1 py-0.5 font-sans text-[10px] text-muted-foreground">
                    {item.shortcut}
                  </span>
                )}
              </button>
            ))
          )}
        </div>

        <div className="flex h-8 shrink-0 items-center gap-3 border-t border-border px-3 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <CornerDownLeft className="size-3" /> ouvrir
          </span>
          <span>↑↓ naviguer</span>
          <span>Échap fermer</span>
          <span className="ml-auto truncate">{footer}</span>
        </div>
      </div>
    </div>
  );
}
