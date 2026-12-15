// Façade typée entre la webview et le backend Rust. Toutes les commandes
// fichier/index/recherche passent par ici : les composants ne voient que des
// fonctions et des types, jamais `invoke` directement.

import { invoke } from "@tauri-apps/api/core";

export interface ProjectSummary {
  root: string;
  name: string;
  files: number;
  truncated: boolean;
  indexedMs: number;
}

export interface DirEntryInfo {
  name: string;
  path: string;
  isDir: boolean;
  isSymlink: boolean;
}

export interface FileHit {
  /** Chemin absolu, tel que l'ouvrira l'éditeur. */
  path: string;
  /** Chemin relatif à la racine, en `/`, seul affiché. */
  rel: string;
  score: number;
}

export interface FileContent {
  content: string;
  size: number;
  mtime: number;
  eol: "LF" | "CRLF";
  binary: boolean;
  tooLarge: boolean;
  encoding: string;
}

export interface FileStat {
  size: number;
  mtime: number;
}

export interface SearchOptions {
  caseSensitive: boolean;
  wholeWord: boolean;
  regex: boolean;
}

export interface SearchMatch {
  /** Ligne (1-based), colonne en unités UTF-16 (0-based). */
  line: number;
  column: number;
  length: number;
  /** Ligne affichée, éventuellement tronquée autour de l'occurrence. */
  text: string;
  /** Bornes de l'occurrence **dans `text`** (unités UTF-16). */
  start: number;
  end: number;
}

export interface FileMatches {
  path: string;
  rel: string;
  matches: SearchMatch[];
}

export interface SearchResponse {
  files: FileMatches[];
  totalMatches: number;
  truncated: boolean;
  scannedFiles: number;
  durationMs: number;
}

export interface GitChangedFile {
  /** Chemin absolu, tel que l'ouvrira l'éditeur. */
  path: string;
  /** Chemin relatif à la racine du projet, en `/`. */
  rel: string;
  /** Lettre affichée : `M` `A` `D` `R` `C` `T`, `U` (non suivi) ou `!` (conflit). */
  status: string;
  staged: boolean;
  deleted: boolean;
  origRel: string | null;
}

export interface GitStatus {
  isRepo: boolean;
  root: string | null;
  branch: string | null;
  detached: boolean;
  initial: boolean;
  upstream: string | null;
  ahead: number;
  behind: number;
  files: GitChangedFile[];
  truncated: boolean;
}

export interface GitCommit {
  hash: string;
  short: string;
  author: string;
  /** Horodatage Unix (secondes). */
  time: number;
  /** Décorations brutes de `%D` (« HEAD -> main, origin/main »). */
  refs: string;
  subject: string;
}

export interface GitBranch {
  name: string;
  current: boolean;
  upstream: string | null;
  time: number;
  subject: string;
}

export interface GitCommitFile {
  rel: string;
  status: string;
}

/** Vrai dans l'app Tauri ; faux dans un simple `npm run dev` au navigateur. */
export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function guard(): void {
  if (!isTauri()) {
    throw new Error(
      "Les fichiers passent par Rust : lancez l'application avec « npm run tauri dev ».",
    );
  }
}

export async function openProject(path: string): Promise<ProjectSummary> {
  guard();
  return invoke<ProjectSummary>("open_project", { path });
}

export async function closeProject(): Promise<void> {
  if (!isTauri()) return;
  return invoke<void>("close_project");
}

export async function listDir(path: string): Promise<DirEntryInfo[]> {
  guard();
  return invoke<DirEntryInfo[]>("list_dir", { path });
}

export async function findFiles(query: string, limit = 60): Promise<FileHit[]> {
  guard();
  return invoke<FileHit[]>("find_files", { query, limit });
}

export async function readFile(path: string): Promise<FileContent> {
  guard();
  return invoke<FileContent>("read_file", { path });
}

export async function writeFile(
  path: string,
  content: string,
  eol: "LF" | "CRLF",
): Promise<FileStat> {
  guard();
  return invoke<FileStat>("write_file", { path, content, eol });
}

export async function statFile(path: string): Promise<FileStat> {
  guard();
  return invoke<FileStat>("stat_file", { path });
}

export async function searchProject(
  query: string,
  options: SearchOptions,
): Promise<SearchResponse> {
  guard();
  return invoke<SearchResponse>("search_project", { query, options });
}

export async function revealPath(path: string): Promise<void> {
  guard();
  return invoke<void>("reveal_path", { path });
}

export async function openTerminal(path: string): Promise<void> {
  guard();
  return invoke<void>("open_terminal", { path });
}

export async function gitStatus(): Promise<GitStatus> {
  guard();
  return invoke<GitStatus>("git_status");
}

export async function gitLog(limit = 40): Promise<GitCommit[]> {
  guard();
  return invoke<GitCommit[]>("git_log", { limit });
}

export async function gitBranches(): Promise<GitBranch[]> {
  guard();
  return invoke<GitBranch[]>("git_branches");
}

export async function gitCommitFiles(hash: string): Promise<GitCommitFile[]> {
  guard();
  return invoke<GitCommitFile[]>("git_commit_files", { hash });
}

/** Bascule sur une branche ; renvoie l'état du dépôt juste après. */
export async function gitCheckout(branch: string): Promise<GitStatus> {
  guard();
  return invoke<GitStatus>("git_checkout", { branch });
}

/** Indexe des fichiers (chemins relatifs au projet) ; liste vide = tout le projet. */
export async function gitStage(paths: string[]): Promise<GitStatus> {
  guard();
  return invoke<GitStatus>("git_stage", { paths });
}

/** Retire des fichiers de l'index ; liste vide = tout le projet. */
export async function gitUnstage(paths: string[]): Promise<GitStatus> {
  guard();
  return invoke<GitStatus>("git_unstage", { paths });
}

/** Crée un commit ; `stageAll` indexe tout le projet avant de valider. */
export async function gitCommit(message: string, stageAll: boolean): Promise<GitStatus> {
  guard();
  return invoke<GitStatus>("git_commit", { message, stageAll });
}

/** Envoie la branche courante sur son upstream (origin à la première fois). */
export async function gitPush(): Promise<GitStatus> {
  guard();
  return invoke<GitStatus>("git_push");
}

/** Chemin passé au lancement (`motu .`) ; consommé une seule fois. */
export async function takeLaunchPath(): Promise<string | null> {
  if (!isTauri()) return null;
  return invoke<string | null>("take_launch_path");
}
