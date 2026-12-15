import { AlertTriangle, Check } from "lucide-react";
import { BranchMenu } from "@/components/BranchMenu";
import { FileIcon } from "@/components/FileIcon";
import { languageLabel } from "@/lib/languages";
import { formatSize, useWorkspace } from "@/store/workspace";
import { cn } from "@/lib/utils";

/**
 * Barre d'état : à gauche l'état du projet et les messages (enregistrement,
 * erreur d'un dossier, rechargement externe), à droite la position du curseur
 * et les caractéristiques du fichier actif. Elle ne prend jamais le focus.
 */
export function StatusBar() {
  const project = useWorkspace((state) => state.project);
  const notice = useWorkspace((state) => state.notice);
  const saving = useWorkspace((state) => state.saving);
  const cursor = useWorkspace((state) => state.cursor);
  const tabs = useWorkspace((state) => state.tabs);
  const activePath = useWorkspace((state) => state.activePath);

  const tab = tabs.find((item) => item.path === activePath) ?? null;
  const dirtyCount = tabs.filter((item) => item.dirty).length;

  return (
    <footer className="flex h-6 shrink-0 items-center gap-2 border-t border-border bg-surface px-2 text-[10.5px] text-muted-foreground select-none">
      <div className="flex min-w-0 items-center gap-2">
        {saving ? (
          <span className="flex items-center gap-1.5 text-accent">
            <span className="motu-spinner" />
            Enregistrement…
          </span>
        ) : notice ? (
          <span
            className={cn(
              "flex min-w-0 items-center gap-1.5",
              notice.kind === "error" ? "text-red-400" : "text-accent",
            )}
            title={notice.text}
          >
            {notice.kind === "error" ? (
              <AlertTriangle className="size-3 shrink-0" />
            ) : (
              <Check className="size-3 shrink-0" />
            )}
            <span className="truncate">{notice.text}</span>
          </span>
        ) : project ? (
          <>
            <span className="truncate font-medium text-foreground/70">{project.name}</span>
            <span className="text-muted-foreground/50">·</span>
            <span className="shrink-0 tabular-nums">
              {project.files.toLocaleString("fr-FR")} fichiers
              {project.truncated ? " (index partiel)" : ""}
            </span>
            <span className="shrink-0 text-muted-foreground/50">·</span>
            <span className="shrink-0 tabular-nums">{project.indexedMs} ms</span>
          </>
        ) : (
          <span>Aucun dossier ouvert</span>
        )}
        {dirtyCount > 0 && (
          <span className="flex shrink-0 items-center gap-1 text-amber-400">
            <span className="size-1.5 rounded-full bg-amber-400" />
            {dirtyCount} non enregistré{dirtyCount > 1 ? "s" : ""}
          </span>
        )}
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-2 tabular-nums">
        <BranchMenu />
        {tab?.status === "ready" && (
          <>
            <span className="text-muted-foreground/50">·</span>
            <span>
              Ln {cursor.line}, Col {cursor.column}
            </span>
            <span className="text-muted-foreground/50">·</span>
            <span>{tab.eol === "CRLF" ? "CRLF" : "LF"}</span>
            <span className="text-muted-foreground/50">·</span>
            <span>{tab.encoding}</span>
            <span className="text-muted-foreground/50">·</span>
            <span>{formatSize(tab.size)}</span>
            <span className="text-muted-foreground/50">·</span>
            <span className="flex items-center gap-1 text-foreground/70">
              <FileIcon path={tab.name} size={11} />
              {languageLabel(tab.name)}
            </span>
          </>
        )}
        {tab?.status === "unsupported" && <span>Aperçu indisponible</span>}
        {!tab && project && <span>{project.root}</span>}
      </div>
    </footer>
  );
}
