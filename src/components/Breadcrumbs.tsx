import { ChevronRight } from "lucide-react";
import { pathSegments } from "@/lib/paths";
import { useWorkspace } from "@/store/workspace";

/**
 * Fil d'Ariane du fichier actif : le chemin relatif au projet, segment par
 * segment. Il ne se clique pas — il sert à savoir où l'on est sans remonter à
 * l'onglet — et reste sur une seule ligne, tronqué par la gauche quand le
 * chemin est long (le nom du fichier, lui, reste toujours visible).
 */
export function Breadcrumbs() {
  const activePath = useWorkspace((state) => state.activePath);
  const tabs = useWorkspace((state) => state.tabs);
  const project = useWorkspace((state) => state.project);
  const tab = tabs.find((item) => item.path === activePath);
  if (!tab || !project) return null;

  const segments = pathSegments(tab.rel);

  return (
    <div className="flex h-7 shrink-0 items-center gap-0.5 overflow-hidden border-b border-border/60 bg-surface/40 px-3 text-[11px] text-muted-foreground">
      <span className="shrink-0 truncate font-medium text-muted-foreground/80">
        {project.name}
      </span>
      {segments.map((segment, index) => {
        const last = index === segments.length - 1;
        return (
          <span key={`${segment}:${index}`} className="flex min-w-0 items-center gap-0.5">
            <ChevronRight className="size-2.5 shrink-0 opacity-50" />
            <span
              className={last ? "truncate text-foreground/90" : "truncate"}
              title={last ? tab.rel : undefined}
            >
              {segment}
            </span>
          </span>
        );
      })}
    </div>
  );
}
