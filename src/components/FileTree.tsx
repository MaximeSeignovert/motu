import { ChevronRight } from "lucide-react";
import { FileIcon, FolderIcon } from "@/components/FileIcon";
import type { DirEntryInfo } from "@/lib/ipc";
import { samePath } from "@/lib/paths";
import { useWorkspace } from "@/store/workspace";
import { cn } from "@/lib/utils";

/**
 * Une ligne de l'arborescence, et ses enfants quand le dossier est ouvert.
 * L'état du dossier (ouvert / chargé) vit dans le store : replier puis
 * redéplier un dossier ne relit donc pas le disque.
 */
export function FileTree({ entry, depth }: { entry: DirEntryInfo; depth: number }) {
  const expanded = useWorkspace((state) => Boolean(state.expanded[entry.path]));
  const loading = useWorkspace((state) => Boolean(state.loadingDirs[entry.path]));
  const children = useWorkspace((state) => state.children[entry.path]);
  const active = useWorkspace(
    (state) => state.activePath !== null && samePath(state.activePath, entry.path),
  );
  const dirty = useWorkspace((state) =>
    state.tabs.some((tab) => samePath(tab.path, entry.path) && tab.dirty),
  );
  const toggleDir = useWorkspace((state) => state.toggleDir);
  const openFile = useWorkspace((state) => state.openFile);

  const indent = 8 + depth * 12;
  const isDir = entry.isDir;

  const activate = () => {
    if (isDir) void toggleDir(entry.path);
    else void openFile(entry.path);
  };

  return (
    <>
      <div
        role="treeitem"
        aria-expanded={isDir ? expanded : undefined}
        aria-selected={active}
        tabIndex={-1}
        title={entry.path}
        onClick={activate}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            activate();
          }
          if (isDir && event.key === "ArrowRight" && !expanded) void toggleDir(entry.path);
          if (isDir && event.key === "ArrowLeft" && expanded) void toggleDir(entry.path);
        }}
        style={{ paddingLeft: indent }}
        className={cn(
          "group flex h-[23px] cursor-pointer items-center gap-1.5 pr-2 text-[12.5px] whitespace-nowrap transition-colors select-none",
          active ? "bg-accent/12 text-foreground" : "text-foreground/85 hover:bg-hover",
        )}
      >
        {isDir ? (
          <ChevronRight
            className={cn(
              "size-3 shrink-0 text-muted-foreground transition-transform duration-100",
              expanded && "rotate-90",
            )}
          />
        ) : (
          <span className="size-3 shrink-0" />
        )}

        {isDir ? (
          <FolderIcon open={expanded} size={14} />
        ) : (
          <FileIcon path={entry.name} size={14} />
        )}

        <span className="min-w-0 truncate">{entry.name}</span>
        {loading && <span className="motu-spinner ml-1" />}
        {dirty && !isDir && (
          <span
            className="ml-auto size-1.5 shrink-0 rounded-full bg-amber-400"
            title="Modifications non enregistrées"
          />
        )}
      </div>

      {isDir && expanded && (
        <>
          {children ? (
            children.map((child) => (
              <FileTree key={child.path} entry={child} depth={depth + 1} />
            ))
          ) : (
            <div
              style={{ paddingLeft: indent + 22 }}
              className="flex h-[23px] items-center text-[11px] text-muted-foreground"
            >
              {loading ? "Lecture…" : "Vide"}
            </div>
          )}
        </>
      )}
    </>
  );
}
