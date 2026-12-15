import { Command, Files, GitBranch, Search } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TipLabel } from "@/components/MotuMark";
import { labelOf } from "@/lib/keys";
import { useWorkspace, type SidebarPanel } from "@/store/workspace";
import { useSettings } from "@/store/settings";
import { cn } from "@/lib/utils";

/**
 * Rail d'activité, à gauche : explorateur, recherche dans le projet, puis la
 * palette de commandes en bas. Cliquer sur l'onglet déjà actif referme la barre
 * latérale (comme dans VS Code), ce qui rend tout l'écran à l'éditeur.
 */
export function ActivityRail({ onOpenPalette }: { onOpenPalette: () => void }) {
  const sidebar = useWorkspace((state) => state.sidebar);
  const setSidebar = useWorkspace((state) => state.setSidebar);
  const focusSearch = useWorkspace((state) => state.focusSearch);
  const sidebarOpen = useSettings((state) => state.sidebarOpen);
  const setSidebarOpen = useSettings((state) => state.setSidebarOpen);

  const toggle = (panel: SidebarPanel) => {
    if (sidebarOpen && sidebar === panel) {
      setSidebarOpen(false);
      return;
    }
    setSidebar(panel);
    setSidebarOpen(true);
  };

  return (
    <nav
      aria-label="Activité"
      className="flex w-11 shrink-0 flex-col items-center gap-1 border-r border-border bg-surface py-2"
    >
      <RailButton
        icon={Files}
        label="Explorateur"
        shortcut={labelOf("toggleSidebar")}
        active={sidebarOpen && sidebar === "explorer"}
        onClick={() => toggle("explorer")}
      />
      <RailButton
        icon={Search}
        label="Rechercher dans le projet"
        shortcut={labelOf("searchInProject")}
        active={sidebarOpen && sidebar === "search"}
        onClick={() => {
          focusSearch();
          setSidebarOpen(true);
        }}
      />
      <RailButton
        icon={GitBranch}
        label="Contrôle de version (Git)"
        shortcut={labelOf("gitPanel")}
        active={sidebarOpen && sidebar === "git"}
        onClick={() => toggle("git")}
      />
      <div className="mt-auto">
        <RailButton
          icon={Command}
          label="Palette de commandes"
          shortcut={labelOf("commandPalette")}
          active={false}
          onClick={onOpenPalette}
        />
      </div>
    </nav>
  );
}

function RailButton({
  icon: Icon,
  label,
  shortcut,
  active,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  shortcut?: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          onClick={onClick}
          aria-label={label}
          aria-pressed={active}
          className={cn(
            "relative flex size-8 items-center justify-center rounded-md transition-colors",
            active
              ? "bg-hover text-foreground"
              : "text-muted-foreground hover:bg-hover/60 hover:text-foreground",
          )}
        >
          {active && (
            <span className="absolute top-1.5 -left-2 h-5 w-0.5 rounded-r bg-accent" />
          )}
          <Icon className="size-4" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="right">
        <TipLabel label={label} shortcut={shortcut} />
      </TooltipContent>
    </Tooltip>
  );
}
