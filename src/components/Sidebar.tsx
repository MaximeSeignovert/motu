import { useCallback } from "react";
import { FolderTree, RefreshCw } from "lucide-react";
import { FileTree } from "@/components/FileTree";
import { GitPanel } from "@/components/GitPanel";
import { SearchPanel } from "@/components/SearchPanel";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TipLabel } from "@/components/MotuMark";
import { useSettings } from "@/store/settings";
import { useWorkspace } from "@/store/workspace";

/**
 * Barre latérale : explorateur ou recherche, avec une poignée de
 * redimensionnement sur le bord droit. La largeur est persistée, donc la même
 * d'une session à l'autre.
 */
export function Sidebar() {
  const panel = useWorkspace((state) => state.sidebar);
  const project = useWorkspace((state) => state.project);
  const refreshTree = useWorkspace((state) => state.refreshTree);
  const width = useSettings((state) => state.sidebarWidth);
  const setWidth = useSettings((state) => state.setSidebarWidth);

  const startResize = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      const startX = event.clientX;
      const startWidth = width;
      const onMove = (move: PointerEvent) => setWidth(startWidth + (move.clientX - startX));
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      };
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [width, setWidth],
  );

  const title =
    panel === "search" ? "Rechercher" : panel === "git" ? "Contrôle de version" : "Explorateur";

  return (
    <aside
      className="relative flex shrink-0 flex-col border-r border-border bg-surface"
      style={{ width }}
    >
      <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border pr-1 pl-2.5">
        <span className="flex-1 truncate text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
          {title}
        </span>
        {panel === "explorer" && project && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => void refreshTree()}
                aria-label="Actualiser l'arborescence"
                className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-hover hover:text-foreground"
              >
                <RefreshCw className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">
              <TipLabel label="Actualiser l'arborescence" />
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        {panel === "search" ? <SearchPanel /> : panel === "git" ? <GitPanel /> : <ExplorerPanel />}
      </div>

      {/* Poignée de redimensionnement : 5 px de large, centrée sur le bord. */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Redimensionner la barre latérale"
        onPointerDown={startResize}
        className="absolute top-0 -right-0.5 z-10 h-full w-1 cursor-col-resize transition-colors hover:bg-accent/40"
      />
    </aside>
  );
}

function ExplorerPanel() {
  const project = useWorkspace((state) => state.project);
  const children = useWorkspace((state) => (state.project ? state.children[state.project.root] : undefined));

  if (!project) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
        <FolderTree className="size-6 text-muted-foreground/60" />
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Aucun dossier ouvert.
        </p>
      </div>
    );
  }

  if (!children) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-[11px] text-muted-foreground">
        <span className="motu-spinner" />
        Lecture du dossier…
      </div>
    );
  }

  if (children.length === 0) {
    return (
      <p className="px-3 py-4 text-[11px] text-muted-foreground">Dossier vide.</p>
    );
  }

  return (
    <div className="h-full overflow-auto py-1 scrollbar-thin" role="tree">
      {children.map((entry) => (
        <FileTree key={entry.path} entry={entry} depth={0} />
      ))}
    </div>
  );
}
