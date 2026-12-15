import { Check, Minus, Plus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { TipLabel } from "@/components/MotuMark";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { THEME_LIST, themeById } from "@/lib/themes";
import { MAX_FONT_SIZE, MIN_FONT_SIZE, useSettings } from "@/store/settings";
import { cn } from "@/lib/utils";

/**
 * Sélecteur d'apparence de la barre de titre : thèmes (avec un aperçu des
 * couleurs réelles), taille de police de l'éditeur et retour à la ligne. Les
 * réglages sont appliqués immédiatement — la palette de Monaco est déjà
 * enregistrée au démarrage, changer de thème ne fait que basculer l'identifiant.
 */
export function ThemeMenu() {
  const theme = useSettings((state) => state.theme);
  const setTheme = useSettings((state) => state.setTheme);
  const fontSize = useSettings((state) => state.fontSize);
  const setFontSize = useSettings((state) => state.setFontSize);
  const wordWrap = useSettings((state) => state.wordWrap);
  const setWordWrap = useSettings((state) => state.setWordWrap);
  const palette = themeById(theme);

  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              className="flex h-7 items-center gap-1.5 rounded-md px-2 text-muted-foreground transition-colors hover:bg-hover hover:text-foreground"
              aria-label="Apparence"
            >
              <span
                className="size-2.5 rounded-full ring-1 ring-black/20"
                style={{ backgroundColor: palette.ui.accent }}
              />
              <span className="text-[11px] font-medium">{palette.label}</span>
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>
          <TipLabel label="Apparence" />
        </TooltipContent>
      </Tooltip>

      <PopoverContent className="w-64 gap-3">
        <div className="px-1 text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
          Thème
        </div>
        <div className="flex flex-col gap-0.5">
          {THEME_LIST.map((item) => {
            const active = item.id === theme;
            return (
              <button
                key={item.id}
                onClick={() => setTheme(item.id)}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors",
                  active ? "bg-hover" : "hover:bg-hover/70",
                )}
              >
                <span className="flex shrink-0 items-center gap-1">
                  <span
                    className="size-4 rounded-[5px] border border-black/20"
                    style={{ backgroundColor: item.ui.bg }}
                  />
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: item.ui.accent }}
                  />
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: item.syntax.keyword }}
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] leading-tight">{item.label}</span>
                  <span className="block truncate text-[10px] leading-tight text-muted-foreground">
                    {item.hint}
                  </span>
                </span>
                {active && <Check className="size-3.5 shrink-0 text-accent" />}
              </button>
            );
          })}
        </div>

        <div className="h-px bg-border" />

        <div className="flex items-center justify-between px-1">
          <span className="text-[12px]">Taille du texte</span>
          <div className="flex items-center gap-1">
            <Button
              size="icon-sm"
              variant="outline"
              aria-label="Réduire la taille du texte"
              disabled={fontSize <= MIN_FONT_SIZE}
              onClick={() => setFontSize(fontSize - 1)}
            >
              <Minus className="size-3" />
            </Button>
            <span className="w-8 text-center font-mono text-[11px] text-muted-foreground tabular-nums">
              {fontSize} px
            </span>
            <Button
              size="icon-sm"
              variant="outline"
              aria-label="Augmenter la taille du texte"
              disabled={fontSize >= MAX_FONT_SIZE}
              onClick={() => setFontSize(fontSize + 1)}
            >
              <Plus className="size-3" />
            </Button>
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between rounded-md px-1 py-0.5 text-[12px]">
          <span>Retour à la ligne</span>
          <input
            type="checkbox"
            checked={wordWrap}
            onChange={(event) => setWordWrap(event.currentTarget.checked)}
            className="size-3.5 accent-[var(--motu-accent)]"
          />
        </label>
      </PopoverContent>
    </Popover>
  );
}
