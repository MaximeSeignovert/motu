import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  GitBranch,
  Minus,
  Plus,
  Upload,
} from "lucide-react";
import { FileIcon } from "@/components/FileIcon";
import { parseRefs, statusLabel, statusTone } from "@/lib/git";
import * as ipc from "@/lib/ipc";
import { basename, relativeDir, toSlashes } from "@/lib/paths";
import { absoluteTime, relativeTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { useGit } from "@/store/git";
import { useWorkspace } from "@/store/workspace";

/** Fichiers d'un commit, chargés à la première ouverture du commit. */
type CommitFiles =
  | { state: "loading" }
  | { state: "ready"; files: ipc.GitCommitFile[] }
  | { state: "error"; message: string };

/**
 * Panneau « Git » de la barre latérale : fichiers modifiés de l'arbre de
 * travail (index et hors index confondus) et derniers commits. Un commit
 * déplié montre les fichiers qu'il touche. Tout vient de `git status` et
 * `git log` via Rust ; le panneau ne calcule rien lui-même.
 */
export function GitPanel() {
  const project = useWorkspace((state) => state.project);
  const openFile = useWorkspace((state) => state.openFile);
  const status = useGit((state) => state.status);
  const commits = useGit((state) => state.commits);
  const loading = useGit((state) => state.loading);
  const error = useGit((state) => state.error);
  const staging = useGit((state) => state.staging);
  const committing = useGit((state) => state.committing);
  const pushing = useGit((state) => state.pushing);
  const toggleStage = useGit((state) => state.toggleStage);

  const [openCommit, setOpenCommit] = useState<string | null>(null);
  const [commitFiles, setCommitFiles] = useState<Record<string, CommitFiles>>({});
  // Commits déjà demandés : évite de relancer la requête à chaque rendu.
  const [requested, setRequested] = useState<Set<string>>(() => new Set());

  // Un autre projet = un autre dépôt : rien de l'ancien ne doit rester.
  useEffect(() => {
    setOpenCommit(null);
    setCommitFiles({});
    setRequested(new Set());
  }, [project?.root]);

  // Le panneau n'est monté que lorsqu'il est affiché : chaque ouverture relit
  // le dépôt, pour voir sans attendre un commit fait dans un terminal.
  useEffect(() => {
    void useGit.getState().refresh({ quiet: true });
  }, []);

  const loadCommitFiles = (hash: string, force = false) => {
    if (!force && requested.has(hash)) return;
    if (!requested.has(hash)) setRequested((current) => new Set(current).add(hash));
    setCommitFiles((current) => ({ ...current, [hash]: { state: "loading" } }));
    ipc
      .gitCommitFiles(hash)
      .then((files) =>
        setCommitFiles((current) => ({ ...current, [hash]: { state: "ready", files } })),
      )
      .catch((reason) =>
        setCommitFiles((current) => ({
          ...current,
          [hash]: { state: "error", message: String(reason) },
        })),
      );
  };

  useEffect(() => {
    if (openCommit) loadCommitFiles(openCommit);
    // `loadCommitFiles` ne lit que des références stables du rendu courant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCommit]);

  if (!project) {
    return (
      <p className="px-3 py-4 text-[11px] text-muted-foreground">
        Ouvrez un dossier pour voir son état Git.
      </p>
    );
  }

  if (error && !status) {
    return (
      <p className="m-2 rounded bg-red-500/10 px-2 py-1.5 text-[11px] leading-snug text-red-400">
        {error}
      </p>
    );
  }

  if (!status) {
    return (
      <div className="flex items-center gap-2 px-3 py-4 text-[11px] text-muted-foreground">
        {loading ? <span className="motu-spinner" /> : null}
        Lecture de l'état Git…
      </div>
    );
  }

  if (!status.isRepo) {
    return (
      <div className="space-y-2 px-3 py-4 text-[11px] leading-relaxed text-muted-foreground">
        <p>Ce dossier n'est pas dans un dépôt Git.</p>
        <p className="text-[10px] text-muted-foreground/70">
          Initialisez un dépôt avec <span className="font-mono">git init</span> puis actualisez.
        </p>
      </div>
    );
  }

  const branchLabel = status.detached ? "HEAD détaché" : (status.branch ?? "—");

  return (
    <div className="flex h-full flex-col">
      {/* Branche courante et écart avec l'upstream : le changement de branche
          se fait depuis la barre d'état (clic sur le nom de la branche). */}
      <div className="flex h-8 shrink-0 items-center gap-1.5 border-b border-border px-2.5 text-[11px]">
        <GitBranch className="size-3.5 shrink-0 text-muted-foreground" />
        <span
          className={cn(
            "truncate font-medium",
            status.detached ? "text-amber-400" : "text-foreground/85",
          )}
        >
          {branchLabel}
        </span>
        {status.upstream && (
          <span className="min-w-0 truncate text-[10px] text-muted-foreground">
            → {status.upstream}
          </span>
        )}
        {(status.ahead > 0 || status.behind > 0) && (
          <span className="ml-auto flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground tabular-nums">
            {status.ahead > 0 && (
              <span className="flex items-center">
                <ArrowUp className="size-2.5" />
                {status.ahead}
              </span>
            )}
            {status.behind > 0 && (
              <span className="flex items-center">
                <ArrowDown className="size-2.5" />
                {status.behind}
              </span>
            )}
          </span>
        )}
      </div>

      <CommitBox status={status} />
      {error && (
        <p className="mx-2 mt-1 max-h-24 overflow-auto rounded bg-red-500/10 px-2 py-1.5 text-[11px] leading-snug whitespace-pre-wrap text-red-400 scrollbar-thin">
          {error}
        </p>
      )}

      <div className="min-h-0 flex-1 overflow-auto scrollbar-thin">
        <SectionHeader
          label="Modifications"
          count={status.files.length}
          hint={status.truncated ? "liste tronquée" : undefined}
        />

        {status.files.length === 0 ? (
          <p className="px-3 pb-2 text-[11px] text-muted-foreground">
            {status.initial
              ? "Aucun fichier suivi pour l'instant."
              : "Rien à signaler : l'arbre de travail est propre."}
          </p>
        ) : (
          <div className="pb-1">
            {status.files.map((file) => {
              const busyFile = staging === file.rel;
              const busyAll = staging === "*";
              return (
                <div
                  key={`${file.status}:${file.rel}`}
                  className="group flex w-full items-center gap-1 pr-1.5 transition-colors hover:bg-hover/60"
                >
                  <button
                    onClick={() => {
                      if (!file.deleted) void openFile(file.path);
                    }}
                    disabled={file.deleted}
                    title={[
                      `${statusLabel(file.status)}${file.staged ? " · indexé" : ""}`,
                      file.origRel ? `depuis ${file.origRel}` : "",
                      file.rel,
                      file.deleted ? "Fichier supprimé du disque" : "",
                    ]
                      .filter(Boolean)
                      .join("\n")}
                    className={cn(
                      "flex min-w-0 flex-1 items-center gap-1.5 py-[3px] pl-2 text-left text-[11.5px]",
                      file.deleted ? "cursor-default opacity-70" : "",
                    )}
                  >
                    <span
                      className={cn(
                        "w-3 shrink-0 text-center font-mono text-[10px] font-semibold",
                        statusTone(file.status),
                      )}
                    >
                      {file.status}
                    </span>
                    <FileIcon path={file.rel} size={13} />
                    <span className="max-w-[45%] shrink-0 truncate">{basename(file.rel)}</span>
                    <span className="min-w-0 flex-1 truncate text-[10px] text-muted-foreground">
                      {relativeDir(file.rel)}
                    </span>
                    {file.staged && (
                      <span
                        className="size-1.5 shrink-0 rounded-full bg-accent/70"
                        title="Modification indexée (prête à être validée)"
                      />
                    )}
                  </button>
                  <button
                    onClick={() => void toggleStage(file)}
                    disabled={Boolean(busyFile || busyAll || committing || pushing)}
                    title={file.staged ? "Retirer de l'index" : "Indexer (git add)"}
                    aria-label={file.staged ? `Désindexer ${file.rel}` : `Indexer ${file.rel}`}
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-hover hover:text-foreground disabled:pointer-events-none",
                      file.staged
                        ? "opacity-70 group-hover:opacity-100"
                        : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
                    )}
                  >
                    {busyFile ? (
                      <span className="motu-spinner" />
                    ) : file.staged ? (
                      <Minus className="size-3" />
                    ) : (
                      <Plus className="size-3" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <SectionHeader label="Commits" count={commits.length} />
        {commits.length === 0 ? (
          <p className="px-3 pb-3 text-[11px] text-muted-foreground">
            {status.initial
              ? "Aucun commit : la branche attend sa première validation."
              : "Aucun commit à afficher."}
          </p>
        ) : (
          <div className="pb-2">
            {commits.map((commit) => {
              const expanded = openCommit === commit.hash;
              const refs = parseRefs(commit.refs);
              const detail = commitFiles[commit.hash];
              return (
                <div key={commit.hash}>
                  <button
                    onClick={() => setOpenCommit(expanded ? null : commit.hash)}
                    aria-expanded={expanded}
                    title={`${commit.hash}\n${commit.author}\n${absoluteTime(commit.time)}`}
                    className="flex w-full items-start gap-1.5 px-2 py-1 text-left transition-colors hover:bg-hover/60"
                  >
                    <ChevronRight
                      className={cn(
                        "mt-[3px] size-3 shrink-0 text-muted-foreground transition-transform",
                        expanded && "rotate-90",
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11.5px] text-foreground/90">
                        {commit.subject}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                        <span className="shrink-0 font-mono text-accent/90">{commit.short}</span>
                        <span className="min-w-0 truncate">{commit.author}</span>
                        <span className="shrink-0">· {relativeTime(commit.time)}</span>
                      </span>
                      {refs.length > 0 && (
                        <span className="mt-1 flex flex-wrap gap-1">
                          {refs.slice(0, 4).map((ref) => (
                            <span
                              key={`${ref.kind}:${ref.label}`}
                              className={cn(
                                "max-w-full truncate rounded px-1 py-px font-mono text-[9.5px] leading-tight",
                                ref.kind === "head"
                                  ? "bg-accent/20 text-accent"
                                  : ref.kind === "tag"
                                    ? "bg-amber-500/15 text-amber-300"
                                    : ref.kind === "remote"
                                      ? "bg-hover text-muted-foreground"
                                      : "bg-sky-500/15 text-sky-300",
                              )}
                            >
                              {ref.label}
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
                  </button>

                  {expanded && (
                    <div className="pb-1">
                      {!detail || detail.state === "loading" ? (
                        <p className="flex items-center gap-2 py-1 pr-2 pl-[26px] text-[10.5px] text-muted-foreground">
                          <span className="motu-spinner" />
                          Lecture des fichiers…
                        </p>
                      ) : detail.state === "error" ? (
                        <p className="px-2.5 py-1 pl-[26px] text-[10.5px] leading-snug text-red-400">
                          {detail.message}
                          <button
                            onClick={() => loadCommitFiles(commit.hash, true)}
                            className="ml-1.5 rounded border border-border px-1.5 py-px text-[10px] text-foreground hover:bg-hover"
                          >
                            Réessayer
                          </button>
                        </p>
                      ) : detail.files.length === 0 ? (
                        <p className="py-1 pr-2 pl-[26px] text-[10.5px] text-muted-foreground">
                          Aucun fichier dans ce dossier.
                        </p>
                      ) : (
                        detail.files.map((file) => (
                          <button
                            key={`${file.status}:${file.rel}`}
                            onClick={() => {
                              if (file.status !== "D") {
                                // Chemin absolu reconstruit depuis la racine du
                                // projet : ouvrir la version actuelle du fichier.
                                void openFile(`${toSlashes(project.root)}/${file.rel}`);
                              }
                            }}
                            disabled={file.status === "D"}
                            title={`${statusLabel(file.status)} · ${file.rel}`}
                            className={cn(
                              "flex w-full items-center gap-1.5 py-[2px] pr-2 pl-[26px] text-left text-[11px] transition-colors",
                              file.status === "D"
                                ? "cursor-default opacity-70"
                                : "hover:bg-hover/60",
                            )}
                          >
                            <span
                              className={cn(
                                "w-3 shrink-0 text-center font-mono text-[9.5px] font-semibold",
                                statusTone(file.status),
                              )}
                            >
                              {file.status}
                            </span>
                            <FileIcon path={file.rel} size={12} />
                            <span className="shrink-0 truncate">{basename(file.rel)}</span>
                            <span className="min-w-0 flex-1 truncate text-[10px] text-muted-foreground">
                              {relativeDir(file.rel)}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function SectionHeader({
  label,
  count,
  hint,
}: {
  label: string;
  count?: number;
  hint?: string;
}) {
  return (
    <div className="flex items-center gap-1.5 px-2.5 pt-2.5 pb-1 text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
      <span>{label}</span>
      {typeof count === "number" && (
        <span className="rounded bg-hover px-1 font-mono text-[9.5px] tracking-normal tabular-nums">
          {count}
        </span>
      )}
      {hint && (
        <span className="ml-auto text-[10px] font-normal tracking-normal text-muted-foreground/70 normal-case">
          {hint}
        </span>
      )}
    </div>
  );
}

/**
 * Zone de validation : message, bouton de commit et d'envoi. Même logique que
 * VS Code — s'il y a des fichiers indexés, on valide l'index ; sinon on indexe
 * tout le projet avant de valider. L'envoi n'apparaît que lorsqu'il y a
 * quelque chose à pousser (commits en avance, ou branche sans upstream).
 */
function CommitBox({ status }: { status: ipc.GitStatus }) {
  const committing = useGit((state) => state.committing);
  const pushing = useGit((state) => state.pushing);
  const staging = useGit((state) => state.staging);
  const [message, setMessage] = useState("");

  const total = status.files.length;
  const stagedCount = status.files.filter((file) => file.staged).length;
  const stageAll = stagedCount === 0;
  const idle = !committing && !pushing && staging === null;
  const canCommit = total > 0 && message.trim().length > 0 && idle;
  const canPush =
    !status.detached &&
    (status.ahead > 0 || (status.upstream === null && !status.initial));

  const submit = async () => {
    if (!canCommit) return;
    const result = await useGit.getState().commit(message, stageAll);
    if (!result) setMessage("");
  };

  return (
    <div className="shrink-0 space-y-1.5 border-b border-border px-2.5 py-2">
      <textarea
        value={message}
        onChange={(event) => setMessage(event.currentTarget.value)}
        onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
            event.preventDefault();
            void submit();
          }
        }}
        rows={2}
        placeholder="Message du commit — Ctrl+Entrée pour valider"
        spellCheck={false}
        className="block w-full resize-none rounded-md border border-border bg-editor px-2 py-1.5 text-[11.5px] leading-snug text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-accent/60"
      />
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => void submit()}
          disabled={!canCommit}
          title={
            stageAll
              ? "Indexer tous les fichiers puis valider"
              : "Valider les fichiers indexés"
          }
          className="flex h-7 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md bg-accent px-2 text-[11.5px] font-medium text-accent-foreground transition-colors hover:bg-accent/90 disabled:pointer-events-none disabled:opacity-45"
        >
          {committing ? (
            <>
              <span className="motu-spinner" />
              Validation…
            </>
          ) : stageAll ? (
            `Tout indexer et valider (${total})`
          ) : (
            `Valider (${stagedCount})`
          )}
        </button>
        {canPush && (
          <button
            onClick={() => void useGit.getState().push()}
            disabled={!idle}
            title={`Envoyer ${status.branch ?? "la branche"} vers ${status.upstream ?? "origin"}`}
            className="flex h-7 shrink-0 items-center gap-1 rounded-md border border-border px-2 text-[11px] text-foreground transition-colors hover:bg-hover disabled:pointer-events-none disabled:opacity-45"
          >
            {pushing ? <span className="motu-spinner" /> : <Upload className="size-3" />}
            {pushing ? "Envoi…" : status.ahead > 0 ? `Envoyer (${status.ahead})` : "Envoyer"}
          </button>
        )}
      </div>
      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
        <span>
          {total === 0
            ? "Aucun changement à valider."
            : stagedCount > 0
              ? `${stagedCount} indexé${stagedCount > 1 ? "s" : ""} sur ${total}`
              : `${total} fichier${total > 1 ? "s" : ""} à indexer`}
        </span>
        {total > 0 && (
          <button
            onClick={() =>
              void (stagedCount > 0
                ? useGit.getState().unstageAll()
                : useGit.getState().stageAll())
            }
            disabled={!idle}
            className="rounded px-1 py-px transition-colors hover:bg-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-45"
          >
            {stagedCount > 0 ? "Tout désindexer" : "Tout indexer"}
          </button>
        )}
      </div>
    </div>
  );
}
