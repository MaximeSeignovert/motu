import { useMemo, useState } from "react";
import {
  Check,
  Download,
  Files,
  FolderOpen,
  FolderSearch,
  GitBranch,
  Maximize2,
  Minimize2,
  Palette as PaletteIcon,
  RefreshCw,
  Save,
  Search,
  Terminal,
  Type,
  X,
} from "lucide-react";
import { Palette, type PaletteItem } from "@/components/Palette";
import * as ipc from "@/lib/ipc";
import { fuzzyMatch } from "@/lib/highlight";
import { labelOf } from "@/lib/keys";
import { THEME_LIST } from "@/lib/themes";
import { useSettings } from "@/store/settings";
import { useUpdate } from "@/store/update";
import { useWorkspace } from "@/store/workspace";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenFolder: () => void;
  onQuickOpen: () => void;
  onSearchProject: () => void;
  onFindInFile: () => void;
}

/**
 * Ctrl+Maj+P : toutes les actions de Motu, y compris le changement de thème.
 * C'est aussi la documentation vivante des raccourcis — chaque commande affiche
 * le sien quand elle en a un.
 */
export function CommandPalette({
  open,
  onClose,
  onOpenFolder,
  onQuickOpen,
  onSearchProject,
  onFindInFile,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const project = useWorkspace((state) => state.project);
  const activePath = useWorkspace((state) => state.activePath);
  const tabs = useWorkspace((state) => state.tabs);
  const theme = useSettings((state) => state.theme);
  const wordWrap = useSettings((state) => state.wordWrap);
  const updateAvailable = useUpdate((state) => state.available);
  const updateBusy = useUpdate(
    (state) =>
      state.phase === "checking" ||
      state.phase === "downloading" ||
      state.phase === "installing",
  );

  const entries = useMemo(() => {
    const list: Array<{ search: string; item: PaletteItem }> = [];
    const add = (search: string, item: Omit<PaletteItem, "id" | "run"> & { run: () => void }) =>
      list.push({ search, item: { ...item, id: search } });

    const state = () => useWorkspace.getState();
    const settings = () => useSettings.getState();

    add("Ouvrir un dossier", {
      label: "Ouvrir un dossier…",
      icon: <FolderOpen className="size-3.5" />,
      shortcut: labelOf("openFolder"),
      run: onOpenFolder,
    });
    add("Aller au fichier", {
      label: "Aller à un fichier…",
      icon: <Search className="size-3.5" />,
      shortcut: labelOf("quickOpen"),
      run: onQuickOpen,
    });
    add("Chercher dans le projet", {
      label: "Chercher dans le projet…",
      icon: <FolderSearch className="size-3.5" />,
      shortcut: labelOf("searchInProject"),
      run: onSearchProject,
    });
    add("Contrôle de version Git", {
      label: "Ouvrir le contrôle de version",
      icon: <GitBranch className="size-3.5" />,
      shortcut: labelOf("gitPanel"),
      run: () => {
        state().setSidebar("git");
        settings().setSidebarOpen(true);
      },
    });
    if (activePath) {
      add("Chercher dans le fichier", {
        label: "Chercher dans le fichier…",
        icon: <Search className="size-3.5" />,
        shortcut: labelOf("findInFile"),
        run: onFindInFile,
      });
      add("Enregistrer", {
        label: "Enregistrer le fichier",
        icon: <Save className="size-3.5" />,
        shortcut: labelOf("save"),
        run: () => void state().save(activePath),
      });
      add("Fermer le fichier", {
        label: "Fermer le fichier",
        icon: <X className="size-3.5" />,
        shortcut: labelOf("closeTab"),
        run: () => void state().closeTab(activePath),
      });
      add("Recharger depuis le disque", {
        label: "Recharger depuis le disque",
        icon: <RefreshCw className="size-3.5" />,
        run: () => void state().reloadTab(activePath),
      });
      add("Révéler dans l'explorateur", {
        label: "Révéler dans l'explorateur",
        icon: <FolderSearch className="size-3.5" />,
        run: () => {
          void ipc.revealPath(activePath).catch((error) => {
            state().notify("error", String(error));
          });
        },
      });
    }
    if (tabs.some((tab) => tab.dirty)) {
      add("Enregistrer tout", {
        label: "Enregistrer tous les fichiers",
        icon: <Save className="size-3.5" />,
        shortcut: labelOf("saveAll"),
        run: () => void state().saveAll(),
      });
    }
    add("Basculer l'explorateur", {
      label: "Basculer l'explorateur",
      icon: <Files className="size-3.5" />,
      shortcut: labelOf("toggleSidebar"),
      run: () => {
        const settingsState = settings();
        settingsState.setSidebarOpen(!settingsState.sidebarOpen);
      },
    });
    if (project) {
      add("Actualiser l'arborescence", {
        label: "Actualiser l'arborescence",
        icon: <RefreshCw className="size-3.5" />,
        run: () => void state().refreshTree(),
      });
      add("Ouvrir un terminal ici", {
        label: "Ouvrir un terminal dans le projet",
        icon: <Terminal className="size-3.5" />,
        run: () => {
          void ipc.openTerminal(project.root).catch((error) => {
            state().notify("error", String(error));
          });
        },
      });
      add("Fermer le projet", {
        label: "Fermer le projet",
        icon: <X className="size-3.5" />,
        run: () => void state().closeProject(),
      });
    }

    add("Vérifier les mises à jour", {
      label: "Vérifier les mises à jour",
      icon: <RefreshCw className="size-3.5" />,
      hint: updateBusy ? "en cours" : undefined,
      run: () => {
        if (!updateBusy) void useUpdate.getState().check();
      },
    });
    if (updateAvailable) {
      add(`Installer la mise à jour ${updateAvailable}`, {
        label: `Installer la mise à jour ${updateAvailable}`,
        icon: <Download className="size-3.5" />,
        run: () => void useUpdate.getState().install(),
      });
    }

    for (const palette of THEME_LIST) {
      add(`Thème ${palette.label}`, {
        label: `Thème : ${palette.label}`,
        hint: palette.hint,
        icon: (
          <span className="flex items-center gap-1">
            <span
              className="size-3 rounded-[3px] border border-black/20"
              style={{ backgroundColor: palette.ui.bg }}
            />
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: palette.ui.accent }}
            />
          </span>
        ),
        shortcut: palette.id === theme ? "actif" : undefined,
        run: () => settings().setTheme(palette.id),
      });
    }

    add("Taille du texte augmenter", {
      label: "Augmenter la taille du texte",
      icon: <Maximize2 className="size-3.5" />,
      run: () => settings().increaseFontSize(),
    });
    add("Taille du texte réduire", {
      label: "Réduire la taille du texte",
      icon: <Minimize2 className="size-3.5" />,
      run: () => settings().decreaseFontSize(),
    });
    add("Retour à la ligne", {
      label: wordWrap ? "Désactiver le retour à la ligne" : "Activer le retour à la ligne",
      icon: wordWrap ? <X className="size-3.5" /> : <Check className="size-3.5" />,
      run: () => settings().setWordWrap(!wordWrap),
    });
    add("Thème apparence", {
      label: "Thème : choisir dans la barre de titre",
      icon: <PaletteIcon className="size-3.5" />,
      hint: "barre de titre",
      run: () => undefined,
    });
    add("Police taille", {
      label: "Taille du texte : revenir à 13 px",
      icon: <Type className="size-3.5" />,
      run: () => settings().setFontSize(13),
    });

    return list;
  }, [
    activePath,
    onFindInFile,
    onOpenFolder,
    onQuickOpen,
    onSearchProject,
    project,
    tabs,
    theme,
    updateAvailable,
    updateBusy,
    wordWrap,
  ]);

  const trimmed = query.trim().toLowerCase();
  const filtered = trimmed
    ? entries
        .filter((entry) => fuzzyMatch(trimmed, entry.search))
        .sort((a, b) => rank(a.search, trimmed) - rank(b.search, trimmed))
    : entries;

  return (
    <Palette
      open={open}
      onClose={onClose}
      placeholder="Une commande…"
      query={query}
      onQueryChange={setQuery}
      items={filtered.map((entry) => entry.item)}
      empty="Aucune commande ne correspond."
      leading={<PaletteIcon className="size-4" />}
      footer={`${entries.length} commandes`}
    />
  );
}

/** Les libellés qui commencent par la requête passent devant. */
function rank(label: string, query: string): number {
  const lower = label.toLowerCase();
  if (lower.startsWith(query)) return 0;
  if (lower.includes(query)) return 1;
  return 2;
}
