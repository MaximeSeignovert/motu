import { ArrowRight, FolderOpen, Search, Terminal } from "lucide-react";
import { IslandBackdrop } from "@/components/IslandBackdrop";
import { MotuMark } from "@/components/MotuMark";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { isTauri } from "@/lib/ipc";
import { labelOf, type ShortcutName } from "@/lib/keys";
import { useSettings } from "@/store/settings";
import { useWorkspace } from "@/store/workspace";

interface WelcomeProps {
  onOpenFolder: () => void;
  onQuickOpen: () => void;
  onSearchProject: () => void;
}

const SHORTCUTS: Array<{ label: string; keys: ShortcutName }> = [
  { label: "Aller au fichier", keys: "quickOpen" },
  { label: "Chercher dans le projet", keys: "searchInProject" },
  { label: "Chercher dans le fichier", keys: "findInFile" },
  { label: "Palette de commandes", keys: "commandPalette" },
  { label: "Enregistrer le fichier", keys: "save" },
  { label: "Basculer l'explorateur", keys: "toggleSidebar" },
];

/**
 * Écran d'accueil, affiché tant qu'aucun dossier n'est ouvert : le décor tramé
 * de l'atoll, puis une carte de verre — la même composition que l'état vide de
 * la console d'Atoll — avec le bouton d'ouverture, les projets récents et les
 * raccourcis. C'est aussi là que la commande terminal est rappelée.
 */
export function Welcome({ onOpenFolder, onQuickOpen, onSearchProject }: WelcomeProps) {
  const recents = useSettings((state) => state.recentProjects);
  const opening = useWorkspace((state) => state.opening);
  const openProjectPath = useWorkspace((state) => state.openProjectPath);
  const desktop = isTauri();

  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden bg-background">
      <IslandBackdrop />

      <div className="relative z-10 max-h-full w-[min(34rem,calc(100%-2rem))] overflow-auto rounded-2xl border border-border/80 bg-background/72 p-7 shadow-2xl shadow-black/25 backdrop-blur-xl scrollbar-thin">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent ring-1 ring-accent/25">
            <MotuMark className="size-6" />
          </span>
          <div className="min-w-0">
            <h1 className="text-[17px] leading-tight font-semibold tracking-tight">Motu</h1>
            <p className="truncate text-[11px] text-muted-foreground">
              L'îlot d'Atoll pour lire et écrire du code, vite.
            </p>
          </div>
        </div>

        <Button
          variant="accent"
          size="lg"
          className="mt-6 w-full"
          onClick={onOpenFolder}
          disabled={opening}
        >
          <FolderOpen className="size-4" />
          {opening ? "Ouverture…" : "Ouvrir un dossier…"}
        </Button>

        {!desktop && (
          <p className="mt-2 text-[11px] leading-relaxed text-amber-400">
            Mode navigateur : lancez <code className="font-mono">npm run tauri dev</code> pour
            accéder aux fichiers.
          </p>
        )}

        {recents.length > 0 && (
          <div className="mt-5">
            <div className="mb-1 text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
              Récents
            </div>
            <div className="flex flex-col">
              {recents.slice(0, 4).map((recent) => (
                <button
                  key={recent.path}
                  onClick={() => void openProjectPath(recent.path)}
                  className="group flex items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-hover"
                >
                  <FolderOpen className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] leading-tight">{recent.name}</span>
                    <span className="block truncate text-[10px] leading-tight text-muted-foreground">
                      {recent.path}
                    </span>
                  </span>
                  <ArrowRight className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-60" />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-2 border-t border-border/70 pt-5">
          {SHORTCUTS.map((shortcut) => (
            <div key={shortcut.label} className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] text-muted-foreground">{shortcut.label}</span>
              <Kbd className="shrink-0">{labelOf(shortcut.keys)}</Kbd>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border/70 pt-4 text-[10.5px] text-muted-foreground">
          <Terminal className="size-3 shrink-0" />
          <span>Depuis un terminal, ouvrez un dossier avec</span>
          <code className="rounded bg-raised px-1.5 py-0.5 font-mono text-[10px] text-foreground/80">
            motu .
          </code>
        </div>

        {!desktop && (
          <div className="mt-4 flex gap-2">
            <Button size="sm" variant="outline" onClick={onQuickOpen}>
              <Search className="size-3.5" />
              Aller au fichier
            </Button>
            <Button size="sm" variant="ghost" onClick={onSearchProject}>
              Chercher dans le projet
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * État vide d'un projet ouvert : l'éditeur est là, mais aucun fichier. On garde
 * la carte légère (pas de décor) pour ne pas concurrencer l'explorateur.
 */
export function EmptyEditor({
  onQuickOpen,
  onSearchProject,
}: {
  onQuickOpen: () => void;
  onSearchProject: () => void;
}) {
  const project = useWorkspace((state) => state.project);

  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/80 backdrop-blur-[1px]">
      <div className="max-w-sm px-6 text-center">
        <MotuMark className="mx-auto size-8 text-accent/45" />
        <p className="mt-3 text-sm font-medium">Aucun fichier ouvert</p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          Cherchez un fichier ou parcourez l'explorateur.
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <Button size="sm" variant="outline" onClick={onQuickOpen}>
            <Search className="size-3.5" />
            Aller au fichier
          </Button>
          <Button size="sm" variant="ghost" onClick={onSearchProject}>
            Chercher dans le projet
          </Button>
        </div>
        {project && (
          <p className="mt-5 font-mono text-[10px] text-muted-foreground/70">
            {project.files.toLocaleString("fr-FR")} fichiers indexés
            {project.truncated ? " (index partiel)" : ""}
          </p>
        )}
      </div>
    </div>
  );
}
