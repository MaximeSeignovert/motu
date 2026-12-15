import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ActivityRail } from "@/components/ActivityRail";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CommandPalette } from "@/components/CommandPalette";
import { EditorPane } from "@/components/EditorPane";
import { FindBar } from "@/components/FindBar";
import { QuickOpen } from "@/components/QuickOpen";
import { Sidebar } from "@/components/Sidebar";
import { StatusBar } from "@/components/StatusBar";
import { TabStrip } from "@/components/TabStrip";
import { TitleBar } from "@/components/TitleBar";
import { EmptyEditor, Welcome } from "@/components/Welcome";
import { confirmAction } from "@/lib/dialog";
import { focusEditor } from "@/lib/editor-bridge";
import * as ipc from "@/lib/ipc";
import { SHORTCUTS, matchesShortcut, type Shortcut } from "@/lib/keys";
import { applyTheme, themeById } from "@/lib/themes";
import { useGit } from "@/store/git";
import { useSettings } from "@/store/settings";
import { useUpdate } from "@/store/update";
import { useWorkspace } from "@/store/workspace";

type Overlay = "files" | "commands" | null;

// `take_launch_path` ne se consomme qu'une fois côté Rust : la promesse est
// mémorisée au niveau du module pour survivre au double montage de StrictMode.
let launchPromise: Promise<string | null> | null = null;
function launchPath(): Promise<string | null> {
  launchPromise ??= ipc.takeLaunchPath();
  return launchPromise;
}

function App() {
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [findOpen, setFindOpen] = useState(false);

  const project = useWorkspace((state) => state.project);
  const activeTab = useWorkspace(
    (state) => state.tabs.find((tab) => tab.path === state.activePath) ?? null,
  );
  const sidebarOpen = useSettings((state) => state.sidebarOpen);
  const setSidebarOpen = useSettings((state) => state.setSidebarOpen);
  const theme = useSettings((state) => state.theme);
  const projectRoot = project?.root ?? null;
  const saveTick = useWorkspace((state) => state.saveTick);

  const openFolder = () => void useWorkspace.getState().openFolder();
  const openFiles = () => setOverlay("files");
  const openCommands = () => setOverlay("commands");
  const openProjectSearch = () => {
    useWorkspace.getState().focusSearch();
    setSidebarOpen(true);
  };
  const openFind = () => setFindOpen(true);

  // Thème : `main.tsx` l'applique avant le premier rendu, cet effet le suit
  // quand le réglage change (sélecteur, palette, futur bouton d'Atoll).
  useEffect(() => {
    applyTheme(themeById(theme));
  }, [theme]);

  // Mises à jour : vérifiées au démarrage, sans bloquer l'ouverture. Le
  // résultat s'affiche dans le menu de la barre de titre (point accentué).
  useEffect(() => {
    if (!ipc.isTauri()) return;
    void useUpdate.getState().check();
  }, []);

  // Ouverture demandée au lancement : `motu <dossier>`, sinon le dernier projet.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const path = await launchPath();
      if (cancelled) return;
      if (path) await useWorkspace.getState().openProjectPath(path, { silent: true });
      else await useWorkspace.getState().restoreLastProject();
    })().catch((error) => {
      useWorkspace.getState().notify("error", String(error));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // `motu .` lancé alors que Motu tourne déjà : l'instance unique transmet le
  // chemin, la fenêtre existante l'ouvre (voir `cli.rs`).
  useEffect(() => {
    if (!ipc.isTauri()) return;
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    void listen<string>("motu:open-project", (event) => {
      if (!event.payload) return;
      void useWorkspace
        .getState()
        .openProjectPath(event.payload, { silent: true });
    })
      .then((fn) => {
        if (cancelled) fn();
        else unlisten = fn;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  // Titre de la fenêtre : le fichier actif, à la manière d'un onglet.
  useEffect(() => {
    const suffix = project?.name ?? "Motu";
    const label = activeTab
      ? `${activeTab.dirty ? "● " : ""}${activeTab.name} — ${suffix}`
      : project
        ? `${project.name} — Motu`
        : "Motu";
    document.title = label;
    if (ipc.isTauri()) void getCurrentWindow().setTitle(label).catch(() => undefined);
  }, [project, activeTab]);

  // Fermer la fenêtre avec des modifications non enregistrées demande
  // confirmation (dialogue natif).
  useEffect(() => {
    if (!ipc.isTauri()) return;
    let unlisten: (() => void) | undefined;
    const window = getCurrentWindow();
    void window
      .onCloseRequested(async (event) => {
        const dirty = useWorkspace.getState().tabs.filter((tab) => tab.dirty);
        if (dirty.length === 0) return;
        event.preventDefault();
        const confirmed = await confirmAction(
          `${dirty.length} fichier(s) ont des modifications non enregistrées. Quitter Motu quand même ?`,
          "Quitter Motu",
        );
        if (confirmed) await window.destroy();
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => undefined);
    return () => unlisten?.();
  }, []);

  // État Git : relu à chaque changement de projet — rien de l'ancien dépôt ne
  // doit rester affiché.
  useEffect(() => {
    useGit.getState().reset();
    if (projectRoot) void useGit.getState().refresh();
  }, [projectRoot]);

  // Un enregistrement change l'arbre de travail : le panneau Git suit sans
  // attendre le prochain retour sur la fenêtre.
  useEffect(() => {
    if (saveTick === 0) return;
    void useGit.getState().refresh({ quiet: true });
  }, [saveTick]);

  // Retour sur la fenêtre : un fichier a pu changer sur le disque (git, agent,
  // formateur). Les onglets propres se rechargent, les autres sont laissés tels
  // quels ; l'état Git est relu de la même façon.
  useEffect(() => {
    const sync = () => {
      void useWorkspace.getState().syncFromDisk();
      void useGit.getState().refresh({ quiet: true });
    };
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  // Raccourcis globaux, en phase de **capture** : ils passent avant Monaco, qui
  // consommerait Ctrl+F ou Ctrl+W sur son propre DOM.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.closest("input, textarea, [contenteditable='true']") !== null;

      if (overlay) {
        if (event.key === "Escape") {
          event.preventDefault();
          setOverlay(null);
        }
        return;
      }

      const handle = (shortcut: Shortcut, run: () => void) => {
        if (!matchesShortcut(event, shortcut)) return false;
        event.preventDefault();
        event.stopPropagation();
        run();
        return true;
      };

      if (handle(SHORTCUTS.quickOpen, openFiles)) return;
      if (handle(SHORTCUTS.commandPalette, openCommands)) return;
      if (handle(SHORTCUTS.searchInProject, openProjectSearch)) return;
      if (handle(SHORTCUTS.openFolder, openFolder)) return;

      if (matchesShortcut(event, SHORTCUTS.findInFile)) {
        if (typing && !findOpen) return; // laisse le champ gérer son propre Ctrl+F
        event.preventDefault();
        event.stopPropagation();
        if (findOpen) {
          const input = document.querySelector<HTMLInputElement>("[data-motu-find-input]");
          input?.focus();
          input?.select();
        } else {
          openFind();
        }
        return;
      }

      if (handle(SHORTCUTS.saveAll, () => void useWorkspace.getState().saveAll())) return;
      if (handle(SHORTCUTS.save, () => void useWorkspace.getState().saveActive())) return;

      if (handle(SHORTCUTS.closeTab, () => {
        const path = useWorkspace.getState().activePath;
        if (path) void useWorkspace.getState().closeTab(path);
      })) return;

      if (handle(SHORTCUTS.toggleSidebar, () => setSidebarOpen(!useSettings.getState().sidebarOpen))) {
        return;
      }

      if (handle(SHORTCUTS.gitPanel, () => {
        const workspace = useWorkspace.getState();
        const settingsState = useSettings.getState();
        // Même geste que le rail d'activité : recliquer referme la barre.
        if (settingsState.sidebarOpen && workspace.sidebar === "git") {
          settingsState.setSidebarOpen(false);
          return;
        }
        workspace.setSidebar("git");
        settingsState.setSidebarOpen(true);
      })) return;

      if (matchesShortcut(event, SHORTCUTS.nextTab) || matchesShortcut(event, SHORTCUTS.previousTab)) {
        const state = useWorkspace.getState();
        if (state.tabs.length < 2) return;
        event.preventDefault();
        event.stopPropagation();
        const current = state.tabs.findIndex((tab) => tab.path === state.activePath);
        const step = event.shiftKey ? -1 : 1;
        const next = (current + step + state.tabs.length) % state.tabs.length;
        state.activateTab(state.tabs[next].path);
        return;
      }

      if (event.key === "Escape" && findOpen) {
        event.preventDefault();
        setFindOpen(false);
        focusEditor();
      }
    };

    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [overlay, findOpen, setSidebarOpen]);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background">
      <TitleBar onOpenFolder={openFolder} onOpenPalette={openCommands} />

      <div className="flex min-h-0 flex-1">
        <ActivityRail onOpenPalette={openCommands} />
        {sidebarOpen && <Sidebar />}

        <main className="relative flex min-w-0 flex-1 flex-col">
          {project ? (
            <>
              <TabStrip />
              {activeTab && activeTab.status === "ready" ? <Breadcrumbs /> : null}
              <div className="relative min-h-0 flex-1 bg-editor">
                <EditorPane />
                {!activeTab && (
                  <EmptyEditor onQuickOpen={openFiles} onSearchProject={openProjectSearch} />
                )}
                {activeTab && activeTab.status !== "ready" && (
                  <EditorNotice tab={activeTab} onReload={() => void useWorkspace.getState().reloadTab(activeTab.path)} />
                )}
                <FindBar open={findOpen} onClose={() => setFindOpen(false)} />
              </div>
            </>
          ) : (
            <Welcome
              onOpenFolder={openFolder}
              onQuickOpen={openFiles}
              onSearchProject={openProjectSearch}
            />
          )}
        </main>
      </div>

      <StatusBar />

      <QuickOpen open={overlay === "files"} onClose={() => setOverlay(null)} />
      <CommandPalette
        open={overlay === "commands"}
        onClose={() => setOverlay(null)}
        onOpenFolder={openFolder}
        onQuickOpen={openFiles}
        onSearchProject={openProjectSearch}
        onFindInFile={openFind}
      />
    </div>
  );
}

/** Message au centre de l'éditeur quand un fichier ne peut pas s'afficher. */
function EditorNotice({
  tab,
  onReload,
}: {
  tab: { status: string; message?: string; name: string };
  onReload: () => void;
}) {
  if (tab.status === "loading") {
    return (
      <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-editor text-[12px] text-muted-foreground">
        <span className="motu-spinner" />
        Ouverture de {tab.name}…
      </div>
    );
  }
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-editor">
      <div className="max-w-sm px-6 text-center">
        <p className="text-[12.5px] leading-relaxed text-muted-foreground">
          {tab.message ?? "Ce fichier ne peut pas s'afficher."}
        </p>
        <button
          onClick={onReload}
          className="mt-3 rounded-md border border-border px-2.5 py-1 text-[11px] text-foreground transition-colors hover:bg-hover"
        >
          Réessayer
        </button>
      </div>
    </div>
  );
}

export default App;
