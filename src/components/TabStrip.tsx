import { useEffect, useRef } from "react";
import { FolderSearch, Terminal, X } from "lucide-react";
import { FileIcon } from "@/components/FileIcon";
import * as ipc from "@/lib/ipc";
import { useWorkspace, type Tab } from "@/store/workspace";
import { cn } from "@/lib/utils";

/**
 * Bandeau des fichiers ouverts : un onglet par fichier, avec son icône, son
 * état « modifié » et sa croix. Le défilement horizontal suit l'onglet actif,
 * et les actions de droite restent collées au bord.
 */
export function TabStrip() {
  const tabs = useWorkspace((state) => state.tabs);
  const activePath = useWorkspace((state) => state.activePath);
  const project = useWorkspace((state) => state.project);
  const activeTab = tabs.find((tab) => tab.path === activePath) ?? null;
  const containerRef = useRef<HTMLDivElement>(null);

  // L'onglet actif doit rester visible, même après Ctrl+Tab sur une longue
  // liste : `scrollIntoView` en mode `nearest` ne déplace que si nécessaire.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !activePath) return;
    const element = container.querySelector<HTMLElement>(
      `[data-tab-path="${CSS.escape(activePath)}"]`,
    );
    element?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activePath, tabs.length]);

  const reveal = async () => {
    if (!activeTab) return;
    try {
      await ipc.revealPath(activeTab.path);
    } catch (error) {
      useWorkspace.getState().notify("error", String(error));
    }
  };

  const terminal = async () => {
    if (!project) return;
    try {
      await ipc.openTerminal(project.root);
    } catch (error) {
      useWorkspace.getState().notify("error", String(error));
    }
  };

  return (
    <div className="flex h-9 shrink-0 items-stretch border-b border-border bg-raised/30">
      <div
        ref={containerRef}
        className="flex min-w-0 flex-1 items-stretch overflow-x-auto no-scrollbar"
        role="tablist"
        aria-label="Fichiers ouverts"
      >
        {tabs.map((tab) => (
          <TabItem key={tab.path} tab={tab} active={tab.path === activePath} />
        ))}
      </div>

      <div className="flex shrink-0 items-center gap-0.5 border-l border-border px-1">
        <button
          onClick={() => void reveal()}
          disabled={!activeTab}
          title="Révéler dans l'explorateur"
          aria-label="Révéler dans l'explorateur"
          className="flex size-7 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-hover hover:text-foreground disabled:opacity-35"
        >
          <FolderSearch className="size-3.5" />
        </button>
        <button
          onClick={() => void terminal()}
          disabled={!project}
          title="Ouvrir un terminal dans le projet"
          aria-label="Ouvrir un terminal dans le projet"
          className="flex size-7 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-hover hover:text-foreground disabled:opacity-35"
        >
          <Terminal className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

function TabItem({ tab, active }: { tab: Tab; active: boolean }) {
  const activateTab = useWorkspace((state) => state.activateTab);
  const closeTab = useWorkspace((state) => state.closeTab);

  return (
    <div
      data-tab-path={tab.path}
      role="tab"
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      title={tab.rel}
      // Toute la surface de l'onglet active le fichier, pas seulement le nom.
      onClick={() => activateTab(tab.path)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          activateTab(tab.path);
        }
      }}
      onMouseDown={(event) => {
        // Clic milieu : fermeture, comme dans un navigateur.
        if (event.button === 1) {
          event.preventDefault();
          void closeTab(tab.path);
        }
      }}
      className={cn(
        "group relative flex h-full max-w-56 min-w-0 shrink-0 cursor-pointer items-center gap-1.5 border-r border-border pr-1 pl-2.5 text-[12px] transition-colors",
        active
          ? "bg-editor text-foreground"
          : "text-muted-foreground hover:bg-hover/50 hover:text-foreground",
        tab.status === "error" && "text-red-400",
      )}
    >
      {active && <span className="absolute inset-x-0 top-0 h-px bg-accent" />}
      <FileIcon path={tab.name} size={14} />
      <span className="min-w-0 flex-1 truncate text-left">{tab.name}</span>

      {tab.dirty && (
        <span className="size-1.5 shrink-0 rounded-full bg-amber-400 transition-opacity group-hover:opacity-0" />
      )}

      <button
        onClick={(event) => {
          // La croix ne doit pas activer l'onglet au passage.
          event.stopPropagation();
          void closeTab(tab.path);
        }}
        aria-label={`Fermer ${tab.name}`}
        title="Fermer (Ctrl W)"
        className={cn(
          "flex size-5 shrink-0 items-center justify-center rounded transition-opacity hover:bg-hover",
          tab.dirty ? "opacity-100" : "opacity-0 group-hover:opacity-100",
        )}
      >
        <X className="size-3" />
      </button>
    </div>
  );
}
