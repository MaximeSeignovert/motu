import { create } from "zustand";
import { confirmAction } from "@/lib/dialog";
import * as ipc from "@/lib/ipc";
import { useWorkspace } from "./workspace";

// État Git de l'espace de travail : instantané du dépôt, derniers commits,
// branches. Rien n'est mis en cache côté Rust ; ici, l'instantané sert à
// l'affichage (barre d'état, panneau Git) et chaque rafraîchissement remplace
// le précédent — un résultat tardif n'écrase jamais un plus récent.

/** Fichier sur lequel agit l'indexation (rel et ancien chemin pour un renommage). */
export interface StageTarget {
  rel: string;
  origRel: string | null;
  staged: boolean;
}

export interface GitState {
  status: ipc.GitStatus | null;
  commits: ipc.GitCommit[];
  branches: ipc.GitBranch[];
  loading: boolean;
  /** Dernière erreur de lecture ou d'action (git absent, commit refusé…). */
  error: string | null;
  /** Branche en cours de bascule, pour l'attente dans le sélecteur. */
  switching: string | null;
  /** Fichier en cours d'indexation (`*` quand c'est tout le projet). */
  staging: string | null;
  committing: boolean;
  pushing: boolean;

  refresh: (options?: { quiet?: boolean }) => Promise<void>;
  /** Bascule sur une branche. `null` si elle a réussi, sinon le message d'erreur. */
  checkout: (branch: string) => Promise<string | null>;
  /** Indexe ou désindexe un fichier selon son état. */
  toggleStage: (file: StageTarget) => Promise<string | null>;
  stageAll: () => Promise<string | null>;
  unstageAll: () => Promise<string | null>;
  /** Crée un commit. `null` si réussi, sinon le message d'erreur. */
  commit: (message: string, stageAll: boolean) => Promise<string | null>;
  /** Envoie la branche courante sur son upstream. */
  push: () => Promise<string | null>;
  reset: () => void;
}

let sequence = 0;

type Idle = Pick<
  GitState,
  | "status"
  | "commits"
  | "branches"
  | "loading"
  | "error"
  | "switching"
  | "staging"
  | "committing"
  | "pushing"
>;

const IDLE: Idle = {
  status: null,
  commits: [],
  branches: [],
  loading: false,
  error: null,
  switching: null,
  staging: null,
  committing: false,
  pushing: false,
};

/** Vrai quand une opération Git est déjà en cours : une seule à la fois. */
function busy(state: GitState): boolean {
  return Boolean(state.switching || state.staging || state.committing || state.pushing);
}

export const useGit = create<GitState>()((set, get) => ({
  ...IDLE,

  reset: () => {
    sequence += 1;
    set({ ...IDLE });
  },

  refresh: async (options) => {
    const project = useWorkspace.getState().project;
    if (!project || !ipc.isTauri() || get().switching) {
      // Pas de projet : plus rien à montrer. Pendant une bascule, l'état
      // revient avec la réponse de `git checkout` — inutile de lire deux fois.
      if (!project && get().status) set({ ...IDLE });
      return;
    }
    const ticket = ++sequence;
    if (!options?.quiet) set({ loading: true });
    try {
      const status = await ipc.gitStatus();
      if (ticket !== sequence) return;
      if (!status.isRepo) {
        set({ status, commits: [], branches: [], loading: false, error: null });
        return;
      }
      const [commits, branches] = await Promise.all([ipc.gitLog(40), ipc.gitBranches()]);
      if (ticket !== sequence) return;
      set({ status, commits, branches, loading: false, error: null });
    } catch (error) {
      if (ticket !== sequence) return;
      set({ loading: false, error: String(error) });
    }
  },

  checkout: async (branch) => {
    const state = get();
    if (state.switching) return "Une bascule est déjà en cours.";
    if (state.status?.branch === branch) return null;

    const workspace = useWorkspace.getState();
    const dirty = workspace.tabs.filter((tab) => tab.dirty);
    if (dirty.length > 0) {
      const confirmed = await confirmAction(
        `${dirty.length} fichier(s) ont des modifications non enregistrées. Changer de branche peut rendre leur contenu obsolète. Continuer ?`,
        `Basculer sur ${branch}`,
      );
      if (!confirmed) return null;
    }

    set({ switching: branch, error: null });
    try {
      const status = await ipc.gitCheckout(branch);
      // Une requête de rafraîchissement partie juste avant ne doit pas
      // écraser l'état frais : on invalide les billets en cours.
      sequence += 1;
      set({ switching: null, status, error: null });
      workspace.notify("info", `Branche « ${branch} » active`);
      // Le disque vient de changer : arborescence et onglets propres suivent.
      await workspace.refreshTree();
      await workspace.syncFromDisk();
      await get().refresh({ quiet: true });
      return null;
    } catch (error) {
      const message = String(error);
      set({ switching: null, error: message });
      workspace.notify("error", message);
      return message;
    }
  },

  toggleStage: async (file) => {
    const state = get();
    if (busy(state)) return "Une opération Git est déjà en cours.";
    set({ staging: file.rel, error: null });
    try {
      // Un renommage indexé porte deux chemins : indexer ou désindexer le
      // nouveau sans l'ancien laisserait une suppression orpheline.
      const paths = file.origRel ? [file.rel, file.origRel] : [file.rel];
      const status = file.staged ? await ipc.gitUnstage(paths) : await ipc.gitStage(paths);
      sequence += 1;
      set({ staging: null, status, error: null });
      return null;
    } catch (error) {
      const message = String(error);
      set({ staging: null, error: message });
      return message;
    }
  },

  stageAll: async () => {
    const state = get();
    if (busy(state)) return "Une opération Git est déjà en cours.";
    set({ staging: "*", error: null });
    try {
      const status = await ipc.gitStage([]);
      sequence += 1;
      set({ staging: null, status, error: null });
      return null;
    } catch (error) {
      const message = String(error);
      set({ staging: null, error: message });
      return message;
    }
  },

  unstageAll: async () => {
    const state = get();
    if (busy(state)) return "Une opération Git est déjà en cours.";
    set({ staging: "*", error: null });
    try {
      const status = await ipc.gitUnstage([]);
      sequence += 1;
      set({ staging: null, status, error: null });
      return null;
    } catch (error) {
      const message = String(error);
      set({ staging: null, error: message });
      return message;
    }
  },

  commit: async (message, stageAll) => {
    const state = get();
    if (busy(state)) return "Une opération Git est déjà en cours.";
    const text = message.trim();
    if (!text) return "Écrivez un message de commit.";

    const workspace = useWorkspace.getState();
    set({ committing: true, error: null });
    try {
      const status = await ipc.gitCommit(text, stageAll);
      sequence += 1;
      set({ committing: false, status, error: null });
      // Les derniers commits et les branches (date du dernier commit) ont
      // changé : on relit tout, l'état du statut étant déjà frais.
      await get().refresh({ quiet: true });
      const head = get().commits[0];
      workspace.notify("info", head ? `Commit ${head.short} créé` : "Commit créé");
      return null;
    } catch (error) {
      const failure = String(error);
      set({ committing: false, error: failure });
      workspace.notify("error", failure);
      return failure;
    }
  },

  push: async () => {
    const state = get();
    if (busy(state)) return "Une opération Git est déjà en cours.";
    const workspace = useWorkspace.getState();
    set({ pushing: true, error: null });
    try {
      const status = await ipc.gitPush();
      sequence += 1;
      set({ pushing: false, status, error: null });
      workspace.notify(
        "info",
        status.upstream
          ? `Branche « ${status.branch ?? ""} » envoyée vers ${status.upstream}`
          : "Branche envoyée",
      );
      return null;
    } catch (error) {
      const failure = String(error);
      set({ pushing: false, error: failure });
      workspace.notify("error", failure);
      return failure;
    }
  },
}));
