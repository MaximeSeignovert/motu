import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, GitBranch, Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { absoluteTime, relativeTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { useGit } from "@/store/git";

/**
 * Indicateur de branche de la barre d'état. Un clic ouvre la liste des
 * branches locales ; cliquer sur l'une d'elles bascule le dépôt dessus
 * (`git checkout`). La liste est relue à chaque ouverture : une branche créée
 * dans un terminal apparaît sans rien recharger.
 */
export function BranchMenu() {
  const status = useGit((state) => state.status);
  const branches = useGit((state) => state.branches);
  const switching = useGit((state) => state.switching);
  const error = useGit((state) => state.error);
  const refresh = useGit((state) => state.refresh);
  const checkout = useGit((state) => state.checkout);

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Hors dépôt (ou avant le premier état) : la barre d'état n'en parle pas.
  if (!status?.isRepo) return null;

  const label = status.detached ? "HEAD détaché" : (status.branch ?? "—");

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    setFailure(null);
    if (next) {
      setFilter("");
      void refresh({ quiet: true });
    }
  };

  const switchTo = async (name: string) => {
    if (switching) return;
    setFailure(null);
    const message = await checkout(name);
    if (message) setFailure(message);
    else setOpen(false);
  };

  const needle = filter.trim().toLowerCase();
  const visible = needle
    ? branches.filter((branch) => branch.name.toLowerCase().includes(needle))
    : branches;
  const message = failure ?? error;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          title={`${label}${status.upstream ? ` → ${status.upstream}` : ""}\nCliquer pour changer de branche`}
          aria-label={`Branche active : ${label}. Changer de branche`}
          className={cn(
            "flex h-5 shrink-0 items-center gap-1 rounded px-1 transition-colors hover:bg-hover hover:text-foreground",
            status.detached ? "text-amber-400" : "text-muted-foreground",
          )}
        >
          <GitBranch className="size-3 shrink-0" />
          <span className="max-w-44 truncate font-medium text-foreground/80">{label}</span>
          {(status.ahead > 0 || status.behind > 0) && (
            <span className="flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground tabular-nums">
              {status.ahead > 0 && (
                <span
                  className="flex items-center"
                  title={`${status.ahead} commit(s) d'avance sur ${status.upstream ?? "l'upstream"}`}
                >
                  <ArrowUp className="size-2.5" />
                  {status.ahead}
                </span>
              )}
              {status.behind > 0 && (
                <span
                  className="flex items-center"
                  title={`${status.behind} commit(s) de retard sur ${status.upstream ?? "l'upstream"}`}
                >
                  <ArrowDown className="size-2.5" />
                  {status.behind}
                </span>
              )}
            </span>
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent side="top" align="start" className="w-80 gap-0 p-0">
        <div className="flex items-center gap-1.5 border-b border-border px-2.5 py-2">
          <Search className="size-3.5 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            value={filter}
            onChange={(event) => setFilter(event.currentTarget.value)}
            placeholder="Filtrer les branches…"
            spellCheck={false}
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-[12px] outline-none placeholder:text-muted-foreground/80"
          />
        </div>

        <div className="max-h-72 overflow-auto p-1 scrollbar-thin">
          {visible.length === 0 ? (
            <p className="px-2 py-3 text-[11px] text-muted-foreground">
              {branches.length === 0
                ? "Aucune branche : ce dépôt n'a pas encore de commit."
                : "Aucune branche ne correspond."}
            </p>
          ) : (
            visible.map((branch) => {
              const active = branch.current;
              const busy = switching === branch.name;
              return (
                <button
                  key={branch.name}
                  onClick={() => void switchTo(branch.name)}
                  disabled={Boolean(switching)}
                  title={active ? "Branche active" : `Basculer sur ${branch.name}`}
                  className={cn(
                    "flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left transition-colors",
                    active ? "bg-hover/70" : "hover:bg-hover/70 disabled:opacity-60",
                  )}
                >
                  <span className="mt-0.5 flex size-3.5 shrink-0 items-center justify-center">
                    {busy ? (
                      <span className="motu-spinner" />
                    ) : active ? (
                      <Check className="size-3.5 text-accent" />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-1.5">
                      <span className="truncate text-[12px] font-medium">{branch.name}</span>
                      {branch.upstream && (
                        <span className="truncate text-[10px] text-muted-foreground">
                          {branch.upstream}
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-[10.5px] text-muted-foreground">
                      {branch.subject || "Aucun commit"}
                      {branch.time > 0 && (
                        <span title={absoluteTime(branch.time)}>
                          {" · "}
                          {relativeTime(branch.time)}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>

        {message && (
          <p className="max-h-28 overflow-auto border-t border-border px-2.5 py-2 text-[11px] leading-snug whitespace-pre-wrap text-red-400 scrollbar-thin">
            {message}
          </p>
        )}

        <div className="border-t border-border px-2.5 py-1.5 text-[10px] text-muted-foreground">
          {branches.length} branche{branches.length > 1 ? "s" : ""} locale
          {branches.length > 1 ? "s" : ""} · cliquer pour basculer
        </div>
      </PopoverContent>
    </Popover>
  );
}
