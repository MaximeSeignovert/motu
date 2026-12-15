import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_THEME, type ThemeId } from "@/lib/themes";

// Réglages d'affichage et projets récents, persistés dans le localStorage de la
// webview. Rien ici ne dépend de Rust : la fenêtre est utilisable même si un
// dossier ne s'ouvre pas.

export interface RecentProject {
  path: string;
  name: string;
  openedAt: number;
}

export const MIN_FONT_SIZE = 10;
export const MAX_FONT_SIZE = 24;
const MIN_SIDEBAR = 180;
const MAX_SIDEBAR = 520;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

interface SettingsState {
  theme: ThemeId;
  fontSize: number;
  wordWrap: boolean;
  sidebarOpen: boolean;
  sidebarWidth: number;
  recentProjects: RecentProject[];
  setTheme: (theme: ThemeId) => void;
  setFontSize: (size: number) => void;
  increaseFontSize: () => void;
  decreaseFontSize: () => void;
  setWordWrap: (value: boolean) => void;
  setSidebarOpen: (value: boolean) => void;
  setSidebarWidth: (width: number) => void;
  rememberProject: (project: { path: string; name: string }) => void;
  forgetProject: (path: string) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      theme: DEFAULT_THEME,
      fontSize: 13,
      wordWrap: false,
      sidebarOpen: true,
      sidebarWidth: 264,
      recentProjects: [],

      setTheme: (theme) => set({ theme }),
      setFontSize: (size) => set({ fontSize: clamp(Math.round(size), MIN_FONT_SIZE, MAX_FONT_SIZE) }),
      increaseFontSize: () =>
        set({ fontSize: Math.min(MAX_FONT_SIZE, get().fontSize + 1) }),
      decreaseFontSize: () =>
        set({ fontSize: Math.max(MIN_FONT_SIZE, get().fontSize - 1) }),
      setWordWrap: (wordWrap) => set({ wordWrap }),
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      setSidebarWidth: (width) =>
        set({ sidebarWidth: clamp(Math.round(width), MIN_SIDEBAR, MAX_SIDEBAR) }),

      // Un projet rouvert remonte en tête au lieu de s'empiler.
      rememberProject: (project) =>
        set((state) => ({
          recentProjects: [
            { ...project, openedAt: Date.now() },
            ...state.recentProjects.filter(
              (recent) => recent.path.toLowerCase() !== project.path.toLowerCase(),
            ),
          ].slice(0, 8),
        })),
      forgetProject: (path) =>
        set((state) => ({
          recentProjects: state.recentProjects.filter(
            (recent) => recent.path.toLowerCase() !== path.toLowerCase(),
          ),
        })),
    }),
    { name: "motu-settings", version: 1 },
  ),
);
