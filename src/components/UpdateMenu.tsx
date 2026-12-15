import { useEffect, useState } from "react";
import { Check, Download, RefreshCw } from "lucide-react";
import { TipLabel } from "@/components/MotuMark";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useUpdate } from "@/store/update";

/** Date RFC 3339 du manifeste → « 15 décembre 2026 », ou `null` si illisible. */
function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

/**
 * Bouton de mise à jour de la barre de titre. La vérification part au
 * démarrage (`App.tsx`) ; quand une version est trouvée, un point accentué
 * l'annonce et le menu la télécharge, l'installe et relance Motu en un clic.
 */
export function UpdateMenu() {
  const version = useUpdate((state) => state.version);
  const phase = useUpdate((state) => state.phase);
  const available = useUpdate((state) => state.available);
  const notes = useUpdate((state) => state.notes);
  const date = useUpdate((state) => state.date);
  const progress = useUpdate((state) => state.progress);
  const error = useUpdate((state) => state.error);
  const loadVersion = useUpdate((state) => state.loadVersion);
  const check = useUpdate((state) => state.check);
  const install = useUpdate((state) => state.install);

  const [open, setOpen] = useState(false);

  useEffect(() => {
    void loadVersion();
  }, [loadVersion]);

  const busy = phase === "checking" || phase === "downloading" || phase === "installing";
  const ready = phase === "available";
  const percent = progress === null ? null : Math.round(progress * 100);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    // Ouvrir le menu relit le manifeste : une release publiée pendant que
    // Motu tourne apparaît sans relancer l'application.
    if (next && (phase === "idle" || phase === "uptodate" || phase === "error")) {
      void check();
    }
  };

  const label = ready
    ? `Mise à jour ${available} disponible`
    : phase === "downloading"
      ? "Téléchargement de la mise à jour…"
      : phase === "installing"
        ? "Installation de la mise à jour…"
        : "Mises à jour";

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              aria-label={label}
              className={cn(
                "relative flex size-7 items-center justify-center rounded-md transition-colors hover:bg-hover hover:text-foreground",
                ready ? "text-accent" : "text-muted-foreground",
              )}
            >
              {busy ? (
                <RefreshCw className="size-4 animate-spin" />
              ) : (
                <Download className="size-4" />
              )}
              {ready && (
                <span className="absolute top-1 right-1 size-1.5 rounded-full bg-accent" />
              )}
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>
          <TipLabel label={label} />
        </TooltipContent>
      </Tooltip>

      <PopoverContent className="w-72 gap-2.5">
        <div className="flex items-baseline justify-between px-1">
          <span className="text-[12px] font-medium">
            Motu{version ? ` v${version}` : ""}
          </span>
          {phase === "uptodate" && (
            <span className="flex items-center gap-1 text-[10px] text-emerald-400">
              <Check className="size-3" />
              à jour
            </span>
          )}
        </div>

        {phase === "idle" && (
          <p className="px-1 text-[11px] text-muted-foreground">
            Aucune vérification pour l'instant.
          </p>
        )}

        {phase === "checking" && (
          <p className="flex items-center gap-2 px-1 text-[11px] text-muted-foreground">
            <span className="motu-spinner" />
            Recherche d'une mise à jour…
          </p>
        )}

        {ready && (
          <>
            <p className="px-1 text-[11px] leading-relaxed text-foreground/85">
              La version <span className="font-medium text-accent">{available}</span> est
              disponible.
              {formatDate(date) && (
                <span className="block text-[10px] text-muted-foreground">
                  Publiée le {formatDate(date)}
                </span>
              )}
            </p>
            {notes && (
              <p className="max-h-36 overflow-auto rounded-md bg-editor px-2 py-1.5 text-[10.5px] leading-relaxed whitespace-pre-wrap text-muted-foreground scrollbar-thin">
                {notes}
              </p>
            )}
            <Button
              variant="accent"
              size="sm"
              className="w-full"
              onClick={() => void install()}
            >
              <Download className="size-3.5" />
              Installer et redémarrer
            </Button>
          </>
        )}

        {(phase === "downloading" || phase === "installing") && (
          <div className="space-y-1.5 px-1">
            <p className="text-[11px] text-muted-foreground">
              {phase === "downloading"
                ? `Téléchargement${percent !== null ? ` — ${percent} %` : ""}…`
                : "Installation… Motu va redémarrer."}
            </p>
            <div className="h-1 w-full overflow-hidden rounded-full bg-hover">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-200"
                style={{ width: `${phase === "installing" ? 100 : (percent ?? 0)}%` }}
              />
            </div>
          </div>
        )}

        {phase === "error" && (
          <p className="max-h-28 overflow-auto rounded-md bg-red-500/10 px-2 py-1.5 text-[10.5px] leading-snug whitespace-pre-wrap text-red-400 scrollbar-thin">
            {error ?? "La vérification a échoué."}
          </p>
        )}

        {!busy && (
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => void check()}
          >
            <RefreshCw className="size-3.5" />
            Vérifier les mises à jour
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
