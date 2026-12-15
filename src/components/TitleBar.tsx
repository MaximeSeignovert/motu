import { Command, FolderOpen } from "lucide-react";
import { MotuMark, TipLabel } from "@/components/MotuMark";
import { ThemeMenu } from "@/components/ThemeMenu";
import { UpdateMenu } from "@/components/UpdateMenu";
import { WindowControls } from "@/components/WindowControls";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { labelOf } from "@/lib/keys";
import { useWorkspace } from "@/store/workspace";

interface TitleBarProps {
  onOpenFolder: () => void;
  onOpenPalette: () => void;
}

/**
 * Barre de titre de la fenêtre (sans décoration système) : la marque, le projet
 * ouvert, puis les commandes d'affichage et les contrôles de fenêtre. Toute la
 * zone vide est une région de glissement Tauri.
 */
export function TitleBar({ onOpenFolder, onOpenPalette }: TitleBarProps) {
  const project = useWorkspace((state) => state.project);

  return (
    <header className="flex h-10 shrink-0 items-stretch border-b border-border bg-raised/50 select-none">
      <div
        data-tauri-drag-region
        className="flex min-w-0 flex-1 items-center gap-2 pl-3"
      >
        <MotuMark className="size-4 shrink-0 text-accent" />
        <span data-tauri-drag-region className="text-[13px] font-semibold tracking-tight">
          Motu
        </span>
        {project && (
          <>
            <span data-tauri-drag-region className="text-muted-foreground/40">
              /
            </span>
            <button
              onClick={onOpenFolder}
              title={`${project.root}\nCliquer pour ouvrir un autre dossier`}
              className="max-w-72 truncate rounded px-1 text-[12px] text-muted-foreground transition-colors hover:bg-hover hover:text-foreground"
            >
              {project.name}
            </button>
          </>
        )}
      </div>

      <div className="flex items-center gap-0.5 px-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={onOpenFolder}
              aria-label="Ouvrir un dossier"
              className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-hover hover:text-foreground"
            >
              <FolderOpen className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>
            <TipLabel label="Ouvrir un dossier" shortcut={labelOf("openFolder")} />
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={onOpenPalette}
              aria-label="Palette de commandes"
              className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-hover hover:text-foreground"
            >
              <Command className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>
            <TipLabel label="Commandes" shortcut={labelOf("commandPalette")} />
          </TooltipContent>
        </Tooltip>

        <ThemeMenu />

        <UpdateMenu />
      </div>

      <WindowControls />
    </header>
  );
}
