import { create } from "zustand";
import { getVersion } from "@tauri-apps/api/app";
import { check as checkForUpdate, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import * as ipc from "@/lib/ipc";
import { useWorkspace } from "./workspace";

// Mises à jour : l'endpoint est le `latest.json` publié avec chaque release
// GitHub (voir tauri.conf.json). La vérification compare la version de
// l'application à celle du manifeste ; l'installation télécharge l'installeur
// signé et le lance. Rien n'est vérifié hors de l'application (navigateur).

export type UpdatePhase =
  | "idle"
  | "checking"
  | "uptodate"
  | "available"
  | "downloading"
  | "installing"
  | "error";

export interface UpdateState {
  /** Version de l'application en cours d'exécution (« 0.1.0 »). */
  version: string | null;
  phase: UpdatePhase;
  /** Version annoncée par la dernière vérification, si elle est plus récente. */
  available: string | null;
  /** Notes de version du manifeste (Markdown de la release GitHub). */
  notes: string | null;
  date: string | null;
  /** Progression du téléchargement, de 0 à 1 (`null` si taille inconnue). */
  progress: number | null;
  error: string | null;

  loadVersion: () => Promise<void>;
  /** Interroge GitHub. Sans effet si une installation est déjà en cours. */
  check: () => Promise<void>;
  /** Télécharge, installe et relance l'application (un seul clic). */
  install: () => Promise<void>;
}

// L'objet `Update` est une ressource côté Rust : on le garde hors du store
// (il n'est pas sérialisable) et on ferme l'ancien quand un nouveau le remplace.
let pending: Update | null = null;
// Une seule notification par version : la vérification de démarrage et une
// vérification manuelle ne doivent pas annoncer deux fois la même chose.
let notified: string | null = null;

const INITIAL = {
  version: null,
  phase: "idle" as UpdatePhase,
  available: null,
  notes: null,
  date: null,
  progress: null,
  error: null,
};

export const useUpdate = create<UpdateState>()((set, get) => ({
  ...INITIAL,

  loadVersion: async () => {
    if (!ipc.isTauri()) {
      set({ version: "dev" });
      return;
    }
    try {
      set({ version: await getVersion() });
    } catch {
      // Version illisible : le menu affiche « Motu » sans numéro, rien de plus.
    }
  },

  check: async () => {
    if (!ipc.isTauri()) {
      set({ phase: "error", error: "Les mises à jour demandent l'application installée." });
      return;
    }
    const phase = get().phase;
    if (phase === "checking" || phase === "downloading" || phase === "installing") return;

    set({ phase: "checking", error: null });
    try {
      // Délai borné : sans réseau, la vérification ne doit pas rester en attente.
      const update = await checkForUpdate({ timeout: 20_000 });
      if (!update) {
        if (pending) {
          void pending.close().catch(() => undefined);
          pending = null;
        }
        set({
          phase: "uptodate",
          available: null,
          notes: null,
          date: null,
          progress: null,
          error: null,
        });
        return;
      }
      if (pending && pending.rid !== update.rid) {
        void pending.close().catch(() => undefined);
      }
      pending = update;
      set({
        phase: "available",
        available: update.version,
        notes: update.body ?? null,
        date: update.date ?? null,
        progress: null,
        error: null,
      });
      if (notified !== update.version) {
        notified = update.version;
        useWorkspace.getState().notify("info", `Mise à jour ${update.version} disponible`);
      }
    } catch (error) {
      set({ phase: "error", error: String(error) });
    }
  },

  install: async () => {
    const update = pending;
    if (!update) return;
    const phase = get().phase;
    if (phase === "downloading" || phase === "installing") return;

    set({ phase: "downloading", progress: 0, error: null });
    let total = 0;
    let downloaded = 0;
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          total = event.data.contentLength ?? 0;
          set({ progress: total > 0 ? 0 : null });
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          if (total > 0) set({ progress: Math.min(1, downloaded / total) });
        } else if (event.event === "Finished") {
          set({ phase: "installing", progress: 1 });
        }
      });
      // Windows : l'installateur a déjà quitté et relancé Motu. Ailleurs
      // (macOS, Linux), c'est à nous de relancer sur la nouvelle version.
      await relaunch();
    } catch (error) {
      set({ phase: "error", error: String(error) });
    }
  },
}));
