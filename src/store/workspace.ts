import { create } from "zustand";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import * as ipc from "@/lib/ipc";
import { basename, relativeTo, samePath } from "@/lib/paths";
import { languageFor } from "@/lib/languages";
import { disposeAllModels, disposeModel, ensureModel, getModel } from "@/lib/models";
import { confirmAction } from "@/lib/dialog";
import { useSettings } from "./settings";

// État de l'espace de travail : projet ouvert, onglets, arborescence dépliable,
// position du curseur. Le **texte** des fichiers n'est pas ici : il vit dans les
// modèles Monaco (`lib/models.ts`), sinon chaque frappe traverserait React.

export type TabStatus = "loading" | "ready" | "unsupported" | "error";

export interface Tab {
  path: string;
  /** Chemin relatif à la racine du projet, en `/`. */
  rel: string;
  name: string;
  language: string;
  eol: "LF" | "CRLF";
  encoding: string;
  size: number;
  mtime: number;
  status: TabStatus;
  dirty: boolean;
  /** Explication affichée quand le fichier ne s'ouvre pas dans l'éditeur. */
  message?: string;
  /** `getAlternativeVersionId()` au dernier enregistrement. */
  savedVersion: number;
}

/** Demande de révélation (résultat de recherche, lien…) avec un jeton unique. */
export interface RevealTarget {
  path: string;
  line?: number;
  column?: number;
  endColumn?: number;
  nonce: number;
}

export interface Notice {
  kind: "info" | "error";
  text: string;
}

export type SidebarPanel = "explorer" | "search" | "git";

export interface WorkspaceState {
  project: ipc.ProjectSummary | null;
  opening: boolean;
  tabs: Tab[];
  activePath: string | null;
  expanded: Record<string, boolean>;
  children: Record<string, ipc.DirEntryInfo[]>;
  loadingDirs: Record<string, boolean>;
  reveal: RevealTarget | null;
  cursor: { line: number; column: number };
  saving: string | null;
  notice: Notice | null;
  /** Incrémenté à chaque enregistrement réussi (l'état Git s'y abonne). */
  saveTick: number;
  sidebar: SidebarPanel;
  /** Incrémenté à chaque demande de focus du champ de recherche. */
  searchTick: number;

  openFolder: () => Promise<void>;
  openProjectPath: (path: string, options?: { silent?: boolean }) => Promise<void>;
  restoreLastProject: () => Promise<void>;
  closeProject: () => Promise<void>;
  openFile: (path: string, target?: { line?: number; column?: number }) => Promise<void>;
  activateTab: (path: string) => void;
  closeTab: (path: string) => Promise<void>;
  closeOtherTabs: (path: string) => Promise<void>;
  toggleDir: (path: string) => Promise<void>;
  refreshTree: () => Promise<void>;
  save: (path: string) => Promise<boolean>;
  saveActive: () => Promise<void>;
  saveAll: () => Promise<void>;
  markDirty: (path: string, dirty: boolean) => void;
  setCursor: (line: number, column: number) => void;
  revealAt: (path: string, line?: number, column?: number, endColumn?: number) => void;
  notify: (kind: Notice["kind"], text: string) => void;
  dismissNotice: () => void;
  setSidebar: (panel: SidebarPanel) => void;
  focusSearch: () => void;
  reloadTab: (path: string) => Promise<void>;
  /** Recharge depuis le disque les onglets propres modifiés à l'extérieur. */
  syncFromDisk: () => Promise<void>;
}

let noticeTimer: ReturnType<typeof setTimeout> | undefined;

function nextNonce(): number {
  return Date.now() + Math.random();
}

function tabIndex(tabs: Tab[], path: string): number {
  return tabs.findIndex((tab) => samePath(tab.path, path));
}

export const useWorkspace = create<WorkspaceState>()((set, get) => ({
  project: null,
  opening: false,
  tabs: [],
  activePath: null,
  expanded: {},
  children: {},
  loadingDirs: {},
  reveal: null,
  cursor: { line: 1, column: 1 },
  saving: null,
  notice: null,
  saveTick: 0,
  sidebar: "explorer",
  searchTick: 0,

  setSidebar: (sidebar) => set({ sidebar }),
  focusSearch: () =>
    set((state) => ({ sidebar: "search", searchTick: state.searchTick + 1 })),

  notify: (kind, text) => {
    if (noticeTimer) clearTimeout(noticeTimer);
    set({ notice: { kind, text } });
    noticeTimer = setTimeout(() => set({ notice: null }), 5000);
  },
  dismissNotice: () => set({ notice: null }),

  openFolder: async () => {
    if (!ipc.isTauri()) {
      get().notify("error", "Ouvrir un dossier demande l'application : lancez « npm run tauri dev ».");
      return;
    }
    try {
      const selected = await openDialog({
        directory: true,
        multiple: false,
        title: "Ouvrir un dossier",
      });
      if (typeof selected === "string") await get().openProjectPath(selected);
    } catch (error) {
      get().notify("error", String(error));
    }
  },

  openProjectPath: async (path, options) => {
    if (get().tabs.some((tab) => tab.dirty)) {
      const confirmed = await confirmAction(
        "Des fichiers ont des modifications non enregistrées. Ouvrir un autre dossier les perdra.",
        "Ouvrir un dossier",
      );
      if (!confirmed) return;
    }
    set({ opening: true });
    try {
      const project = await ipc.openProject(path);
      disposeAllModels();
      set({
        project,
        opening: false,
        tabs: [],
        activePath: null,
        expanded: {},
        children: {},
        loadingDirs: {},
        reveal: null,
        cursor: { line: 1, column: 1 },
      });
      useSettings.getState().rememberProject({ path: project.root, name: project.name });
      const entries = await ipc.listDir(project.root);
      set((state) => ({
        children: { ...state.children, [project.root]: entries },
        expanded: { ...state.expanded, [project.root]: true },
      }));
    } catch (error) {
      set({ opening: false });
      if (options?.silent) {
        useSettings.getState().forgetProject(path);
      }
      get().notify("error", String(error));
    }
  },

  restoreLastProject: async () => {
    if (get().project) return;
    const recent = useSettings.getState().recentProjects[0];
    if (!recent || !ipc.isTauri()) return;
    await get().openProjectPath(recent.path, { silent: true });
  },

  closeProject: async () => {
    if (get().tabs.some((tab) => tab.dirty)) {
      const confirmed = await confirmAction(
        "Des fichiers ont des modifications non enregistrées. Fermer le projet les perdra.",
        "Fermer le projet",
      );
      if (!confirmed) return;
    }
    disposeAllModels();
    void ipc.closeProject().catch(() => undefined);
    set({
      project: null,
      tabs: [],
      activePath: null,
      expanded: {},
      children: {},
      loadingDirs: {},
      reveal: null,
      cursor: { line: 1, column: 1 },
    });
  },

  openFile: async (path, target) => {
    const existing = get().tabs.find((tab) => samePath(tab.path, path));
    if (existing) {
      set({ activePath: existing.path });
      if (target?.line) get().revealAt(existing.path, target.line, target.column);
      return;
    }

    const project = get().project;
    const rel = project ? relativeTo(project.root, path) : basename(path);
    const loading: Tab = {
      path,
      rel,
      name: basename(path),
      language: languageFor(path),
      eol: "LF",
      encoding: "UTF-8",
      size: 0,
      mtime: 0,
      status: "loading",
      dirty: false,
      savedVersion: 0,
    };
    set((state) => ({ tabs: [...state.tabs, loading], activePath: path }));
    if (target?.line) get().revealAt(path, target.line, target.column);

    try {
      const payload = await ipc.readFile(path);
      if (payload.binary) {
        set((state) => ({
          tabs: state.tabs.map((tab) =>
            samePath(tab.path, path)
              ? {
                  ...tab,
                  status: "unsupported",
                  message: "Fichier binaire : aucun aperçu texte.",
                  size: payload.size,
                  mtime: payload.mtime,
                }
              : tab,
          ),
        }));
        return;
      }
      if (payload.tooLarge) {
        set((state) => ({
          tabs: state.tabs.map((tab) =>
            samePath(tab.path, path)
              ? {
                  ...tab,
                  status: "unsupported",
                  message: `Fichier trop volumineux (${formatSize(payload.size)}) : Motu lit jusqu'à 8 Mo.`,
                  size: payload.size,
                  mtime: payload.mtime,
                }
              : tab,
          ),
        }));
        return;
      }
      const model = ensureModel(path, payload.content);
      set((state) => ({
        tabs: state.tabs.map((tab) =>
          samePath(tab.path, path)
            ? {
                ...tab,
                status: "ready",
                eol: payload.eol,
                encoding: payload.encoding,
                size: payload.size,
                mtime: payload.mtime,
                savedVersion: model.getAlternativeVersionId(),
                dirty: false,
              }
            : tab,
        ),
      }));
    } catch (error) {
      set((state) => ({
        tabs: state.tabs.map((tab) =>
          samePath(tab.path, path)
            ? { ...tab, status: "error", message: String(error) }
            : tab,
        ),
      }));
    }
  },

  activateTab: (path) => set({ activePath: path }),

  closeTab: async (path) => {
    const state = get();
    const index = tabIndex(state.tabs, path);
    const tab = state.tabs[index];
    if (!tab) return;
    if (tab.dirty) {
      const confirmed = await confirmAction(
        `« ${tab.name} » a des modifications non enregistrées. Fermer sans enregistrer ?`,
        "Fermer le fichier",
      );
      if (!confirmed) return;
    }
    disposeModel(tab.path);
    set((current) => {
      const tabs = current.tabs.filter((item) => !samePath(item.path, tab.path));
      let activePath = current.activePath;
      if (activePath && samePath(activePath, tab.path)) {
        activePath = tabs[Math.min(index, tabs.length - 1)]?.path ?? null;
      }
      return { tabs, activePath };
    });
  },

  closeOtherTabs: async (path) => {
    const { tabs } = get();
    const dirtyOthers = tabs.filter((tab) => !samePath(tab.path, path) && tab.dirty);
    if (dirtyOthers.length > 0) {
      const confirmed = await confirmAction(
        `${dirtyOthers.length} fichier(s) modifié(s) seront perdus. Continuer ?`,
        "Fermer les autres fichiers",
      );
      if (!confirmed) return;
    }
    for (const tab of tabs) {
      if (!samePath(tab.path, path)) disposeModel(tab.path);
    }
    set((current) => ({
      tabs: current.tabs.filter((tab) => samePath(tab.path, path)),
      activePath: path,
    }));
  },

  toggleDir: async (path) => {
    const state = get();
    if (state.expanded[path]) {
      set({ expanded: { ...state.expanded, [path]: false } });
      return;
    }
    set({ expanded: { ...state.expanded, [path]: true } });
    if (state.children[path]) return;
    set({ loadingDirs: { ...state.loadingDirs, [path]: true } });
    try {
      const entries = await ipc.listDir(path);
      set((current) => ({
        children: { ...current.children, [path]: entries },
        loadingDirs: { ...current.loadingDirs, [path]: false },
      }));
    } catch (error) {
      set((current) => ({ loadingDirs: { ...current.loadingDirs, [path]: false } }));
      get().notify("error", String(error));
    }
  },

  refreshTree: async () => {
    const { project, expanded } = get();
    if (!project) return;
    const dirs = Object.keys(expanded).filter((dir) => expanded[dir]);
    if (!dirs.includes(project.root)) dirs.unshift(project.root);
    try {
      const results = await Promise.all(
        dirs.map(async (dir) => [dir, await ipc.listDir(dir)] as const),
      );
      set((state) => {
        const children = { ...state.children };
        for (const [dir, entries] of results) children[dir] = entries;
        return { children };
      });
    } catch (error) {
      get().notify("error", String(error));
    }
  },

  save: async (path) => {
    const tab = get().tabs.find((item) => samePath(item.path, path));
    if (!tab || tab.status !== "ready") return false;
    const model = getModel(tab.path);
    if (!model) return false;
    if (!tab.dirty) return true;

    const version = model.getAlternativeVersionId();
    set({ saving: tab.path });
    try {
      const stat = await ipc.writeFile(tab.path, model.getValue(), tab.eol);
      // Une frappe pendant l'écriture ne doit pas effacer l'état « modifié » :
      // on compare la version du modèle à celle capturée avant l'enregistrement.
      const stillSaved = model.getAlternativeVersionId() === version;
      set((state) => ({
        saving: null,
        saveTick: state.saveTick + 1,
        tabs: state.tabs.map((item) =>
          samePath(item.path, tab.path)
            ? {
                ...item,
                mtime: stat.mtime,
                size: stat.size,
                dirty: !stillSaved,
                savedVersion: version,
              }
            : item,
        ),
      }));
      get().notify("info", `${tab.name} enregistré`);
      return true;
    } catch (error) {
      set({ saving: null });
      get().notify("error", String(error));
      return false;
    }
  },

  saveActive: async () => {
    const path = get().activePath;
    if (path) await get().save(path);
  },

  saveAll: async () => {
    const dirty = get().tabs.filter((tab) => tab.dirty && tab.status === "ready");
    for (const tab of dirty) await get().save(tab.path);
  },

  markDirty: (path, dirty) => {
    const tab = get().tabs.find((item) => samePath(item.path, path));
    if (!tab || tab.dirty === dirty) return;
    set((state) => ({
      tabs: state.tabs.map((item) =>
        samePath(item.path, path) ? { ...item, dirty } : item,
      ),
    }));
  },

  setCursor: (line, column) => {
    const current = get().cursor;
    if (current.line === line && current.column === column) return;
    set({ cursor: { line, column } });
  },

  revealAt: (path, line, column, endColumn) =>
    set({ reveal: { path, line, column, endColumn, nonce: nextNonce() } }),

  reloadTab: async (path) => {
    const tab = get().tabs.find((item) => samePath(item.path, path));
    if (!tab || tab.status === "loading") return;
    try {
      const payload = await ipc.readFile(path);
      const model = getModel(path);
      if (model && !payload.binary && !payload.tooLarge) {
        model.setValue(payload.content);
        set((state) => ({
          tabs: state.tabs.map((item) =>
            samePath(item.path, path)
              ? {
                  ...item,
                  status: "ready",
                  dirty: false,
                  eol: payload.eol,
                  encoding: payload.encoding,
                  size: payload.size,
                  mtime: payload.mtime,
                  savedVersion: model.getAlternativeVersionId(),
                  message: undefined,
                }
              : item,
          ),
        }));
      } else {
        disposeModel(path);
        set((state) => ({
          tabs: state.tabs.map((item) =>
            samePath(item.path, path)
              ? {
                  ...item,
                  status: "unsupported",
                  message: payload.binary
                    ? "Fichier binaire : aucun aperçu texte."
                    : `Fichier trop volumineux (${formatSize(payload.size)}).`,
                  size: payload.size,
                  mtime: payload.mtime,
                  dirty: false,
                }
              : item,
          ),
        }));
      }
    } catch (error) {
      get().notify("error", String(error));
    }
  },

  syncFromDisk: async () => {
    const tabs = get().tabs.filter((tab) => tab.status === "ready" && !tab.dirty);
    if (tabs.length === 0) return;
    for (const tab of tabs) {
      try {
        const stat = await ipc.statFile(tab.path);
        if (stat.mtime === tab.mtime) continue;
        if (get().saving && samePath(get().saving ?? "", tab.path)) continue;
        const payload = await ipc.readFile(tab.path);
        const model = getModel(tab.path);
        if (!model || payload.binary || payload.tooLarge) continue;
        if (model.getValue() === payload.content) {
          // Même texte, horodatage différent (outil de formatage à blanc) :
          // on met à jour la référence sans toucher à l'historique.
          set((state) => ({
            tabs: state.tabs.map((item) =>
              samePath(item.path, tab.path) ? { ...item, mtime: stat.mtime } : item,
            ),
          }));
          continue;
        }
        model.setValue(payload.content);
        set((state) => ({
          tabs: state.tabs.map((item) =>
            samePath(item.path, tab.path)
              ? {
                  ...item,
                  mtime: payload.mtime,
                  size: payload.size,
                  savedVersion: model.getAlternativeVersionId(),
                  dirty: false,
                }
              : item,
          ),
          notice: { kind: "info", text: `${tab.name} rechargé depuis le disque` },
        }));
      } catch {
        // Fichier supprimé ou illisible : on laisse l'onglet tel quel, la
        // prochaine sauvegarde dira ce qui ne va pas.
      }
    }
  },
}));

/** Taille lisible : « 1,4 Mo », « 812 ko ». */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}

/** Fichier ouvert dans l'éditeur, pour les commandes qui n'ont pas de chemin. */
export function activeTab(state: WorkspaceState): Tab | null {
  return state.tabs.find((tab) => tab.path === state.activePath) ?? null;
}
