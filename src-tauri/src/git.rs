// Git : état du dépôt et changement de branche. Motu interroge le binaire
// `git` du système (comme il ouvre `explorer` ou `wt`) plutôt que d'embarquer
// libgit2 : aucune dépendance C à compiler, et les formats « porcelain »
// ci-dessous sont stables par contrat — rien de la sortie humaine n'est
// analysé. Toutes les commandes tournent sans console ni interaction, et ne
// prennent jamais le verrou d'index (`GIT_OPTIONAL_LOCKS=0`) : un
// `git commit` lancé dans un terminal ne doit pas être gêné par la lecture de
// l'état du dépôt.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use serde::Serialize;

use crate::project::display_path;

/// Plafond de fichiers modifiés renvoyés : au-delà, la liste est tronquée
/// (signalé à l'interface) plutôt que de noyer la webview.
pub const MAX_CHANGED_FILES: usize = 400;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChangedFile {
    /// Chemin absolu, tel que l'ouvrira l'éditeur.
    pub path: String,
    /// Chemin relatif à la racine du projet, en `/`.
    pub rel: String,
    /// Lettre affichée : `M` `A` `D` `R` `C` `T`, `U` (non suivi) ou `!` (conflit).
    pub status: String,
    /// Modifié dans l'index (les changements indexés sont prêts à être validés).
    pub staged: bool,
    /// Vrai quand le fichier n'existe plus sur le disque.
    pub deleted: bool,
    /// Ancien chemin, pour un renommage.
    pub orig_rel: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitStatus {
    pub is_repo: bool,
    /// Racine du dépôt, affichée dans l'infobulle de la barre d'état.
    pub root: Option<String>,
    /// Nom de la branche ; `None` si HEAD est détaché.
    pub branch: Option<String>,
    pub detached: bool,
    /// Aucun commit sur la branche (dépôt fraîchement initialisé).
    pub initial: bool,
    pub upstream: Option<String>,
    pub ahead: u32,
    pub behind: u32,
    pub files: Vec<ChangedFile>,
    pub truncated: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitCommit {
    pub hash: String,
    pub short: String,
    pub author: String,
    /// Horodatage Unix (secondes) : l'interface le rend en français, la date
    /// relative de git dépendrait de la locale de la machine.
    pub time: u64,
    /// Décorations brutes de `%D` (« HEAD -> main, origin/main »).
    pub refs: String,
    pub subject: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitBranch {
    pub name: String,
    pub current: bool,
    pub upstream: Option<String>,
    pub time: u64,
    pub subject: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommitFile {
    /// Chemin relatif à la racine du projet, en `/`.
    pub rel: String,
    /// `M` `A` `D` `R` `C` ou `T`.
    pub status: String,
}

struct GitOutput {
    code: i32,
    stdout: String,
    stderr: String,
}

/// Lance `git` dans `dir`, sans fenêtre de console, sans pager et sans couleur.
fn git(dir: &Path, args: &[&str]) -> Result<GitOutput, String> {
    let mut command = Command::new("git");
    command
        // `-C` reçoit la forme affichable : le préfixe étendu `\\?\` de
        // `canonicalize` n'est pas garanti accepté par git sous Windows.
        .arg("-C")
        .arg(display_path(dir))
        .args(args)
        .env("GIT_PAGER", "cat")
        .env("GIT_OPTIONAL_LOCKS", "0")
        // Messages de git toujours en anglais : les tests sur la sortie
        // (« nothing to commit »…) ne dépendent pas de la locale de la machine.
        .env("LC_ALL", "C")
        // Aucune invite interactive : sans console, un git qui attend un mot
        // de passe resterait bloqué indéfiniment. Le gestionnaire
        // d'identifiants (fenêtre ou service) continue de fonctionner.
        .env("GIT_TERMINAL_PROMPT", "0");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    let output = command
        .output()
        .map_err(|error| format!("git est introuvable : {error}"))?;
    Ok(GitOutput {
        code: output.status.code().unwrap_or(-1),
        stdout: String::from_utf8_lossy(&output.stdout).into_owned(),
        stderr: String::from_utf8_lossy(&output.stderr).into_owned(),
    })
}

/// Message d'erreur lisible d'une commande git ratée. Git écrit ses refus sur
/// `stderr` (« error: … ») ; le préfixe est retiré, l'interface ajoute le sien.
fn failure(output: &GitOutput) -> String {
    let text = if output.stderr.trim().is_empty() {
        &output.stdout
    } else {
        &output.stderr
    };
    let mut cleaned = text.trim();
    for prefix in ["fatal: ", "error: "] {
        if let Some(rest) = cleaned.strip_prefix(prefix) {
            cleaned = rest.trim();
        }
    }
    if cleaned.is_empty() {
        return format!("git a échoué (code {})", output.code);
    }
    // Un refus de checkout peut lister des dizaines de fichiers : la webview
    // n'a pas besoin de tout, juste de comprendre pourquoi.
    const LIMIT: usize = 600;
    if cleaned.chars().count() > LIMIT {
        let cut: String = cleaned.chars().take(LIMIT).collect();
        format!("{cut}…")
    } else {
        cleaned.to_string()
    }
}

/// Racine du dépôt contenant `dir`, `None` si le dossier est hors dépôt (ce
/// n'est pas une erreur : l'interface l'affiche simplement comme tel).
fn toplevel(dir: &Path) -> Result<Option<PathBuf>, String> {
    let output = git(dir, &["rev-parse", "--show-toplevel"])?;
    if output.code != 0 {
        return Ok(None);
    }
    let raw = output.stdout.trim_end_matches(['\r', '\n']);
    if raw.is_empty() {
        return Ok(None);
    }
    // `rev-parse` rend un chemin en `/` et, sous Windows, parfois avec une
    // autre casse que le disque : on canonicalise pour que `strip_prefix`
    // (racine du projet, déjà canonique) tombe juste à chaque fois.
    let canonical = fs::canonicalize(raw).unwrap_or_else(|_| PathBuf::from(raw));
    Ok(Some(canonical))
}

/// Chemin rendu par git (relatif à la racine du dépôt, séparateurs `/`) →
/// (chemin absolu ouvrable par l'éditeur, chemin relatif au projet en `/`).
/// `None` quand le fichier est hors du dossier ouvert : l'éditeur ne saurait
/// pas l'ouvrir, et la liste doit rester celle du projet.
fn locate(top: &Path, project_root: &Path, raw: &str) -> Option<(String, String)> {
    let native = if cfg!(windows) {
        raw.replace('/', "\\")
    } else {
        raw.to_string()
    };
    let absolute = top.join(native);
    let relative = absolute.strip_prefix(project_root).ok()?.to_path_buf();
    Some((
        display_path(&absolute),
        relative.to_string_lossy().replace('\\', "/"),
    ))
}

/// Champ d'une entrée porcelain v2 : les champs fixes sont séparés par une
/// espace, le **dernier** (le chemin) peut lui-même contenir des espaces.
fn field_at(token: &str, index: usize) -> Option<&str> {
    token.splitn(index + 1, ' ').nth(index)
}

/// Lettre unique affichée pour un fichier modifié, à partir des deux colonnes
/// `XY` de `git status` (X = index, Y = arbre de travail).
fn letter(index: char, worktree: char) -> &'static str {
    if index == '?' {
        return "U"; // non suivi (untracked)
    }
    if index == 'U' || worktree == 'U' {
        return "!"; // conflit de fusion
    }
    if index == 'R' || worktree == 'R' {
        return "R";
    }
    if index == 'C' || worktree == 'C' {
        return "C";
    }
    if worktree == 'D' {
        return "D";
    }
    if index == 'A' {
        return "A";
    }
    if index == 'D' {
        return "D";
    }
    if index == 'T' || worktree == 'T' {
        return "T";
    }
    "M"
}

/// Entrée présente dans l'index (elle diffère donc de HEAD).
fn is_staged(index: char) -> bool {
    !matches!(index, '.' | '?' | ' ' | 'U')
}

struct Head {
    branch: Option<String>,
    detached: bool,
    initial: bool,
    upstream: Option<String>,
    ahead: u32,
    behind: u32,
}

impl GitStatus {
    fn outside() -> Self {
        GitStatus {
            is_repo: false,
            root: None,
            branch: None,
            detached: false,
            initial: false,
            upstream: None,
            ahead: 0,
            behind: 0,
            files: Vec::new(),
            truncated: false,
        }
    }
}

/// État complet du dépôt : branche, avance/retard sur l'upstream et fichiers
/// modifiés (index et arbre de travail confondus).
pub fn status(project_root: &Path) -> Result<GitStatus, String> {
    let Some(top) = toplevel(project_root)? else {
        return Ok(GitStatus::outside());
    };
    let output = git(
        project_root,
        &[
            "status",
            "--porcelain=v2",
            "--branch",
            "-z",
            // Un fichier par entrée, même dans un dossier non suivi : c'est
            // une liste de fichiers, pas d'arborescence.
            "--untracked-files=all",
        ],
    )?;
    if output.code != 0 {
        return Err(failure(&output));
    }

    let mut head = Head {
        branch: None,
        detached: false,
        initial: false,
        upstream: None,
        ahead: 0,
        behind: 0,
    };
    let mut files: Vec<ChangedFile> = Vec::new();
    let mut truncated = false;

    // Les en-têtes (`# branch.*`) précèdent toujours les entrées.
    let mut tokens = output.stdout.split('\0');
    while let Some(token) = tokens.next() {
        if token.is_empty() {
            continue;
        }
        if let Some(header) = token.strip_prefix("# ") {
            if let Some(value) = header.strip_prefix("branch.head ") {
                if value == "(detached)" {
                    head.detached = true;
                } else {
                    head.branch = Some(value.to_string());
                }
            } else if let Some(value) = header.strip_prefix("branch.oid ") {
                head.initial = value == "(initial)";
            } else if let Some(value) = header.strip_prefix("branch.upstream ") {
                head.upstream = Some(value.to_string());
            } else if let Some(value) = header.strip_prefix("branch.ab ") {
                for part in value.split_whitespace() {
                    if let Some(count) = part.strip_prefix('+') {
                        head.ahead = count.parse().unwrap_or(0);
                    } else if let Some(count) = part.strip_prefix('-') {
                        head.behind = count.parse().unwrap_or(0);
                    }
                }
            }
            continue;
        }

        // Entrée ordinaire : `1 XY …`, `2 XY …` (renommage), `u XY …` (conflit)
        // ou `? chemin` (non suivi). Avec `-z`, le renommage porte son ancien
        // chemin dans le jeton **suivant**.
        let kind = token.chars().next().unwrap_or(' ');
        let (index, worktree, raw_path, orig_raw) = match kind {
            '1' => {
                let code = field_at(token, 1).unwrap_or("..");
                let mut chars = code.chars();
                (
                    chars.next().unwrap_or('.'),
                    chars.next().unwrap_or('.'),
                    field_at(token, 8).unwrap_or(""),
                    None,
                )
            }
            '2' => {
                let code = field_at(token, 1).unwrap_or("..");
                let mut chars = code.chars();
                // Le 9e champ commence par `R100 ` (score) avant le chemin.
                let tail = field_at(token, 8).unwrap_or("");
                let path = tail.split_once(' ').map(|(_, path)| path).unwrap_or(tail);
                let orig = tokens.next().filter(|value| !value.is_empty());
                (
                    chars.next().unwrap_or('.'),
                    chars.next().unwrap_or('.'),
                    path,
                    orig,
                )
            }
            'u' => ('U', 'U', field_at(token, 10).unwrap_or(""), None),
            '?' => ('?', '?', token.strip_prefix("? ").unwrap_or(""), None),
            _ => continue,
        };

        let Some((path, rel)) = locate(&top, project_root, raw_path) else {
            continue;
        };
        if files.len() >= MAX_CHANGED_FILES {
            truncated = true;
            continue;
        }
        let orig_rel = orig_raw.and_then(|orig| locate(&top, project_root, orig).map(|(_, rel)| rel));
        files.push(ChangedFile {
            path,
            rel,
            status: letter(index, worktree).to_string(),
            staged: is_staged(index),
            deleted: worktree == 'D' || index == 'D',
            orig_rel,
        });
    }

    Ok(GitStatus {
        is_repo: true,
        root: Some(display_path(&top)),
        branch: head.branch,
        detached: head.detached,
        initial: head.initial,
        upstream: head.upstream,
        ahead: head.ahead,
        behind: head.behind,
        files,
        truncated,
    })
}

/// Derniers commits, du plus récent au plus ancien. Un dépôt sans commit
/// renvoie une liste vide plutôt qu'une erreur : c'est un état normal.
pub fn log(project_root: &Path, limit: usize) -> Result<Vec<GitCommit>, String> {
    let limit = limit.clamp(1, 200);
    if toplevel(project_root)?.is_none() {
        return Ok(Vec::new());
    }
    let count = format!("--max-count={limit}");
    let output = git(
        project_root,
        &[
            "log",
            &count,
            "--no-color",
            // `%x1f` sépare les champs, `%x1e` les commits : sujets, auteurs
            // ou décorations peuvent contenir n'importe quoi d'autre.
            "--format=%H%x1f%h%x1f%an%x1f%at%x1f%D%x1f%s%x1e",
        ],
    )?;
    if output.code != 0 {
        // Dépôt fraîchement initialisé : `git log` échoue faute de commit, et
        // le message dépend de la locale — on retient le cas « rien à lire ».
        if output.stdout.trim().is_empty() {
            return Ok(Vec::new());
        }
        return Err(failure(&output));
    }

    let mut commits = Vec::new();
    for record in output.stdout.split('\x1e') {
        let record = record.trim_matches(['\r', '\n']);
        if record.is_empty() {
            continue;
        }
        let mut fields = record.split('\x1f');
        let hash = fields.next().unwrap_or_default();
        if hash.is_empty() {
            continue;
        }
        commits.push(GitCommit {
            hash: hash.to_string(),
            short: fields.next().unwrap_or_default().to_string(),
            author: fields.next().unwrap_or_default().to_string(),
            time: fields.next().and_then(|value| value.parse().ok()).unwrap_or(0),
            refs: fields.next().unwrap_or_default().to_string(),
            subject: fields.next().unwrap_or_default().to_string(),
        });
    }
    Ok(commits)
}

/// Branches locales, la branche courante en tête puis les plus récentes.
pub fn branches(project_root: &Path) -> Result<Vec<GitBranch>, String> {
    if toplevel(project_root)?.is_none() {
        return Ok(Vec::new());
    }
    let output = git(
        project_root,
        &[
            "for-each-ref",
            "--sort=-committerdate",
            // `for-each-ref` ne connaît pas `%x1f` : une tabulation littérale
            // fait le même office.
            "--format=%(refname:short)\t%(HEAD)\t%(upstream:short)\t%(committerdate:unix)\t%(subject)",
            "refs/heads",
        ],
    )?;
    if output.code != 0 {
        return Err(failure(&output));
    }

    let mut list: Vec<GitBranch> = Vec::new();
    for line in output.stdout.lines() {
        if line.trim().is_empty() {
            continue;
        }
        let mut fields = line.splitn(5, '\t');
        let name = fields.next().unwrap_or_default().trim();
        if name.is_empty() {
            continue;
        }
        let current = fields.next().unwrap_or_default().trim() == "*";
        let upstream = fields.next().unwrap_or_default().trim();
        list.push(GitBranch {
            name: name.to_string(),
            current,
            upstream: if upstream.is_empty() {
                None
            } else {
                Some(upstream.to_string())
            },
            time: fields.next().and_then(|value| value.trim().parse().ok()).unwrap_or(0),
            subject: fields.next().unwrap_or_default().to_string(),
        });
    }
    // Tri stable : la branche courante passe devant, le reste garde l'ordre
    // par date décroissante de `for-each-ref`.
    list.sort_by(|a, b| b.current.cmp(&a.current));
    Ok(list)
}

/// Bascule sur une branche existante, puis renvoie l'état frais du dépôt pour
/// que l'interface se mette à jour en un seul aller-retour.
pub fn checkout(project_root: &Path, branch: &str) -> Result<GitStatus, String> {
    let branch = branch.trim();
    if branch.is_empty() {
        return Err(String::from("Nom de branche vide."));
    }
    // Une branche ne commence jamais par `-` : refuser un tel nom évite qu'un
    // argument forgé soit pris pour une option de `git checkout`.
    if branch.starts_with('-') {
        return Err(format!("Nom de branche invalide : {branch}"));
    }
    let output = git(project_root, &["checkout", branch])?;
    if output.code != 0 {
        return Err(failure(&output));
    }
    status(project_root)
}

/// Fichiers touchés par un commit. Sans détection de renommage (`-M`), git
/// rend une suppression et un ajout : la liste reste une simple alternance
/// `statut\0chemin`.
pub fn commit_files(project_root: &Path, hash: &str) -> Result<Vec<CommitFile>, String> {
    let Some(top) = toplevel(project_root)? else {
        return Ok(Vec::new());
    };
    let hash = hash.trim();
    if hash.is_empty() || !hash.chars().all(|value| value.is_ascii_hexdigit()) {
        return Err(String::from("Identifiant de commit invalide."));
    }
    let output = git(
        project_root,
        &[
            "diff-tree",
            "--no-commit-id",
            "--name-status",
            "-r",
            "-z",
            "--root",
            hash,
        ],
    )?;
    if output.code != 0 {
        return Err(failure(&output));
    }

    let mut files = Vec::new();
    let mut tokens = output.stdout.split('\0');
    while let Some(code) = tokens.next() {
        if code.is_empty() {
            continue;
        }
        let Some(first) = tokens.next().filter(|value| !value.is_empty()) else {
            break;
        };
        // Si une config active la détection de renommage, l'entrée porte deux
        // chemins (`R100`, ancien, nouveau) : seul le nouveau fiche le fichier.
        let raw_path = if code.starts_with('R') || code.starts_with('C') {
            match tokens.next().filter(|value| !value.is_empty()) {
                Some(path) => path,
                None => break,
            }
        } else {
            first
        };
        let Some((_, rel)) = locate(&top, project_root, raw_path) else {
            continue;
        };
        let status = match code.chars().next().unwrap_or('M') {
            'A' => "A",
            'D' => "D",
            'R' => "R",
            'C' => "C",
            'T' => "T",
            _ => "M",
        };
        files.push(CommitFile {
            rel,
            status: status.to_string(),
        });
    }
    Ok(files)
}

/// Borne du message de commit : un copier-coller accidentel ne doit pas
/// faire échouer l'appel IPC.
const MAX_COMMIT_MESSAGE: usize = 20_000;

/// Valide un chemin relatif venu de l'interface. Les commandes qui suivent
/// placent leurs chemins après `--`, donc un nom commençant par `-` ne peut
/// pas être pris pour une option ; on refuse seulement le vide et le NUL.
fn check_rel(raw: &str) -> Result<String, String> {
    let value = raw.trim();
    if value.is_empty() || value.contains('\0') {
        return Err(String::from("Chemin invalide."));
    }
    Ok(value.to_string())
}

/// Indexe les fichiers donnés (chemins relatifs au projet). Liste vide = tout
/// le projet. `git add -A` prend aussi les suppressions.
pub fn stage(project_root: &Path, paths: &[String]) -> Result<GitStatus, String> {
    if toplevel(project_root)?.is_none() {
        return Err(String::from("Ce dossier n'est pas dans un dépôt Git."));
    }
    let mut args: Vec<String> = vec!["add".into(), "-A".into(), "--".into()];
    if paths.is_empty() {
        args.push(String::from("."));
    } else {
        for raw in paths {
            args.push(check_rel(raw)?);
        }
    }
    let refs: Vec<&str> = args.iter().map(String::as_str).collect();
    let output = git(project_root, &refs)?;
    if output.code != 0 {
        return Err(failure(&output));
    }
    status(project_root)
}

/// Retire des fichiers de l'index (sans toucher au disque). Liste vide =
/// tout le projet.
pub fn unstage(project_root: &Path, paths: &[String]) -> Result<GitStatus, String> {
    if toplevel(project_root)?.is_none() {
        return Err(String::from("Ce dossier n'est pas dans un dépôt Git."));
    }
    // Un dépôt sans commit n'a pas de HEAD : `git restore --staged` échoue
    // (« could not resolve 'HEAD' »). On retire alors les entrées de l'index
    // avec `git rm --cached`, qui marche dans les deux cas.
    let has_head = git(project_root, &["rev-parse", "--verify", "--quiet", "HEAD"])?.code == 0;
    let mut args: Vec<String> = if has_head {
        vec!["restore".into(), "--staged".into(), "--".into()]
    } else {
        vec![
            "rm".into(),
            "--cached".into(),
            "-r".into(),
            "-q".into(),
            "--ignore-unmatch".into(),
            "--".into(),
        ]
    };
    if paths.is_empty() {
        args.push(String::from("."));
    } else {
        for raw in paths {
            args.push(check_rel(raw)?);
        }
    }
    let refs: Vec<&str> = args.iter().map(String::as_str).collect();
    let output = git(project_root, &refs)?;
    if output.code != 0 {
        return Err(failure(&output));
    }
    status(project_root)
}

/// Crée un commit. `stage_all` indexe d'abord tout le projet : c'est le cas
/// courant quand rien n'est indexé (l'utilisateur a modifié des fichiers et
/// valide directement). Renvoie l'état du dépôt après le commit.
pub fn commit(project_root: &Path, message: &str, stage_all: bool) -> Result<GitStatus, String> {
    if toplevel(project_root)?.is_none() {
        return Err(String::from("Ce dossier n'est pas dans un dépôt Git."));
    }
    let message = message.trim();
    if message.is_empty() {
        return Err(String::from("Écrivez un message de commit."));
    }
    if message.chars().count() > MAX_COMMIT_MESSAGE {
        return Err(String::from("Message de commit trop long."));
    }
    if stage_all {
        let added = git(project_root, &["add", "-A", "--", "."])?;
        if added.code != 0 {
            return Err(failure(&added));
        }
    }
    let output = git(project_root, &["commit", "-m", message])?;
    if output.code != 0 {
        let blob = format!("{}{}", output.stdout, output.stderr);
        if blob.contains("nothing to commit")
            || blob.contains("no changes added to commit")
            || blob.contains("nothing added to commit")
        {
            return Err(String::from("Rien à valider : aucun changement indexé."));
        }
        if blob.contains("Author identity unknown")
            || blob.contains("unable to auto-detect email address")
            || blob.contains("Please tell me who you are")
        {
            return Err(String::from(
                "Git n'a pas d'identité : configurez user.name et user.email (git config --global).",
            ));
        }
        return Err(failure(&output));
    }
    status(project_root)
}

/// Envoie la branche courante sur son upstream (`origin` à la première
/// fois, avec `-u` pour lier la branche). Renvoie l'état après l'envoi.
pub fn push(project_root: &Path) -> Result<GitStatus, String> {
    if toplevel(project_root)?.is_none() {
        return Err(String::from("Ce dossier n'est pas dans un dépôt Git."));
    }
    let before = status(project_root)?;
    if before.detached {
        return Err(String::from("HEAD est détaché : aucune branche à envoyer."));
    }
    let Some(branch) = before.branch.clone() else {
        return Err(String::from("Aucune branche active à envoyer."));
    };
    if branch.starts_with('-') {
        return Err(format!("Nom de branche invalide : {branch}"));
    }
    let output = if before.upstream.is_some() {
        git(project_root, &["push"])?
    } else {
        git(project_root, &["push", "-u", "origin", &branch])?
    };
    if output.code != 0 {
        return Err(failure(&output));
    }
    status(project_root)
}
