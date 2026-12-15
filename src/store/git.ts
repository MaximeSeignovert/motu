import { create } from "zustand";
import { confirmAction } from "@/lib/dialog";
import * as ipc from "@/lib/ipc";
import { useWorkspace } from "./workspace";

// État Git de l'espace de travail : instantané du dépôt, derniers commits et
// branches. Rien n'est mis en cache côté Rust ; ici, l'instantané sert à
// l'affichage (barre d'état, panneau Git) et chaque rafraîchissement remplace
// le précédent — un résultat tardif n'écrase jamais un plus récent.

export interface GitState {
  status: ipc.GitStatus | null;
  commits: ipc.GitCommit[];
  branches: ipc.GitBranch[];
  loading: boolean;
  /** Dernière erreur de lecture (git absent, dépôt illisible…). */
  error: string | null;
  /** Branche en cours de bascule, pour l'attente dans le sélecteur. */
  switching: string | null;

  refresh: (options?: { quiet?: boolean }) => Promise<void>;
  /** Bascule sur une branche. `null` si elle a réussi, sinon le message d'erreur. */
  checkout: (branch: string) => Promise<string | null>;
  reset: () => void;
}

let sequence = 0;

type Idle = Pick<GitState, "status" | "commits" | "branches" | "loading" | "error" | "switching">;

const IDLE: Idle = {
  status: null,
  commits: [],
  branches: [],
  loading: false,
  error: null,
  switching: null,
};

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
}));
