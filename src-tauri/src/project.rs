// Projet ouvert : racine canonique, index des fichiers, lecture d'un dossier.
// L'index est construit une fois à l'ouverture (parcours `ignore`, donc
// .gitignore respecté) et gardé en mémoire : le Ctrl+P et la recherche de
// fichiers ne touchent plus le disque.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::RwLock;

use ignore::WalkBuilder;
use serde::Serialize;

use crate::fuzzy;

/// Plafond de l'index : au-delà, l'ouverture rapide resterait utilisable mais
/// coûterait plus de mémoire que de service. Signalé à l'interface.
pub const MAX_INDEXED_FILES: usize = 200_000;

/// Dossiers jamais parcourus : sorties de build et métadonnées d'outils. Ils
/// restent visibles dans l'arborescence (qui lit le disque à la demande), mais
/// n'encombrent pas l'index ni la recherche plein texte.
const SKIPPED_DIRS: &[&str] = &[
    ".git",
    ".hg",
    ".svn",
    "node_modules",
    "target",
    ".next",
    ".nuxt",
    ".turbo",
    ".cache",
    ".venv",
    "__pycache__",
    ".gradle",
    ".idea",
];

pub struct IndexedFile {
    /// Chemin absolu, séparateurs du système : c'est lui qu'ouvre l'éditeur.
    pub path: String,
    /// Chemin relatif à la racine, en `/` : c'est lui qui s'affiche.
    pub rel: String,
    /// `rel` en minuscules, précalculé pour le classement.
    pub lower: String,
    pub name_lower: String,
    pub depth: usize,
}

pub struct Project {
    pub root: PathBuf,
    pub name: String,
    pub files: Vec<IndexedFile>,
    pub truncated: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSummary {
    pub root: String,
    pub name: String,
    pub files: usize,
    pub truncated: bool,
    pub indexed_ms: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirEntryInfo {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub is_symlink: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileHit {
    pub path: String,
    pub rel: String,
    pub score: i32,
}

/// État partagé des commandes Tauri. Un seul projet à la fois : Motu ouvre une
/// fenêtre par dossier (comme VS Code, dont la fenêtre vide est l'équivalent de
/// l'écran d'accueil).
#[derive(Default)]
pub struct ProjectStore(RwLock<Option<Project>>);

impl ProjectStore {
    fn with<R>(&self, read: impl FnOnce(Option<&Project>) -> R) -> R {
        let guard = self.0.read().unwrap_or_else(|error| error.into_inner());
        read(guard.as_ref())
    }

    pub fn set(&self, project: Project) {
        let mut guard = self.0.write().unwrap_or_else(|error| error.into_inner());
        *guard = Some(project);
    }

    pub fn clear(&self) {
        let mut guard = self.0.write().unwrap_or_else(|error| error.into_inner());
        *guard = None;
    }

    pub fn root(&self) -> Result<PathBuf, String> {
        self.with(|project| project.map(|project| project.root.clone()))
            .ok_or_else(|| String::from("Aucun dossier n'est ouvert."))
    }

    pub fn rank(&self, query: &str, limit: usize) -> Vec<FileHit> {
        self.with(|project| match project {
            Some(project) => rank(project, query, limit),
            None => Vec::new(),
        })
    }
}

impl Project {
    pub fn summary(&self, indexed_ms: u64) -> ProjectSummary {
        ProjectSummary {
            root: display_path(&self.root),
            name: self.name.clone(),
            files: self.files.len(),
            truncated: self.truncated,
            indexed_ms,
        }
    }
}

/// Chemin affichable : `canonicalize` renvoie sous Windows un chemin étendu
/// (`\\?\C:\…`) que l'interface ne doit pas montrer.
pub fn display_path(path: &Path) -> String {
    let value = path.to_string_lossy().to_string();
    value.strip_prefix(r"\\?\").map(str::to_string).unwrap_or(value)
}

/// Racine canonique d'un dossier transmis par le front ou la ligne de commande.
pub fn canonical_root(path: &str) -> Result<PathBuf, String> {
    let canonical = fs::canonicalize(path)
        .map_err(|error| format!("Dossier introuvable : {path} ({error})"))?;
    if !canonical.is_dir() {
        return Err(format!("{path} n'est pas un dossier."));
    }
    Ok(canonical)
}

/// Résout un chemin reçu de la webview **à l'intérieur** du projet. Une requête
/// qui sortirait de la racine est refusée : cette garde est le seul point par
/// lequel passent les lectures et écritures.
pub fn resolve(root: &Path, path: &str) -> Result<PathBuf, String> {
    let candidate = if Path::new(path).is_absolute() {
        PathBuf::from(path)
    } else {
        root.join(path)
    };
    let canonical =
        fs::canonicalize(&candidate).map_err(|_| format!("Chemin introuvable : {path}"))?;
    if !canonical.starts_with(root) {
        return Err(String::from("Ce chemin est en dehors du dossier ouvert."));
    }
    Ok(canonical)
}

/// Parcours partagé par l'index et la recherche : mêmes exclusions, même
/// respect des `.gitignore` (même hors dépôt git, `require_git(false)`).
pub fn walker(root: &Path) -> WalkBuilder {
    let mut builder = WalkBuilder::new(root);
    builder
        .hidden(false)
        .parents(false)
        .ignore(true)
        .git_ignore(true)
        .git_global(false)
        .git_exclude(true)
        .require_git(false)
        .follow_links(false)
        .threads(1);
    builder.filter_entry(|entry| {
        if entry.depth() == 0 {
            return true;
        }
        let is_dir = entry.file_type().map(|kind| kind.is_dir()).unwrap_or(false);
        if !is_dir {
            return true;
        }
        !SKIPPED_DIRS.contains(&entry.file_name().to_string_lossy().as_ref())
    });
    builder
}

/// Construit l'index d'un dossier déjà canonisé.
pub fn build(root: &Path) -> Result<Project, String> {
    let mut files: Vec<IndexedFile> = Vec::new();
    let mut truncated = false;
    let walker = walker(root).build();

    for result in walker {
        let entry = match result {
            Ok(entry) => entry,
            // Un dossier illisible (droits, lien cassé) ne doit pas annuler
            // l'ouverture du projet : on l'ignore, comme le ferait un IDE.
            Err(_) => continue,
        };
        if !entry.file_type().map(|kind| kind.is_file()).unwrap_or(false) {
            continue;
        }
        let Ok(relative) = entry.path().strip_prefix(root) else {
            continue;
        };
        let rel = relative.to_string_lossy().replace('\\', "/");
        let name = entry.file_name().to_string_lossy().to_string();
        files.push(IndexedFile {
            path: entry.path().to_string_lossy().to_string(),
            lower: rel.to_lowercase(),
            name_lower: name.to_lowercase(),
            depth: rel.bytes().filter(|byte| *byte == b'/').count(),
            rel,
        });
        if files.len() >= MAX_INDEXED_FILES {
            truncated = true;
            break;
        }
    }

    // Ordre de base : les chemins les plus courts d'abord (c'est la liste du
    // Ctrl+P à vide), puis l'alphabet. Le classement par requête s'appuie sur
    // cet ordre pour départager les scores égaux, sans retrier tout l'index.
    files.sort_by(|a, b| {
        a.depth
            .cmp(&b.depth)
            .then_with(|| a.rel.len().cmp(&b.rel.len()))
            .then_with(|| a.rel.cmp(&b.rel))
    });

    let name = root
        .file_name()
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_else(|| display_path(root));

    Ok(Project {
        root: root.to_path_buf(),
        name,
        files,
        truncated,
    })
}

/// Liste d'un dossier, dossiers d'abord puis ordre alphabétique insensible à la
/// casse. `.git` est masqué : il n'apporte rien à la lecture du code.
pub fn list_dir(dir: &Path) -> Result<Vec<DirEntryInfo>, String> {
    let reader =
        fs::read_dir(dir).map_err(|error| format!("Dossier illisible : {error}"))?;
    let mut entries: Vec<DirEntryInfo> = Vec::new();

    for item in reader {
        let Ok(item) = item else { continue };
        let name = item.file_name().to_string_lossy().to_string();
        let file_type = item.file_type().ok();
        let is_symlink = file_type.map(|kind| kind.is_symlink()).unwrap_or(false);
        let is_dir = file_type.map(|kind| kind.is_dir()).unwrap_or(false)
            || (is_symlink
                && fs::metadata(item.path())
                    .map(|metadata| metadata.is_dir())
                    .unwrap_or(false));
        if is_dir && name == ".git" {
            continue;
        }
        entries.push(DirEntryInfo {
            name,
            path: item.path().to_string_lossy().to_string(),
            is_dir,
            is_symlink,
        });
    }

    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
            .then_with(|| a.name.cmp(&b.name))
    });
    Ok(entries)
}

/// Meilleurs fichiers pour une requête (vide = les chemins les plus courts).
pub fn rank(project: &Project, query: &str, limit: usize) -> Vec<FileHit> {
    let needle = query.trim().to_lowercase();
    if needle.is_empty() {
        return project
            .files
            .iter()
            .take(limit)
            .map(|file| FileHit {
                path: file.path.clone(),
                rel: file.rel.clone(),
                score: 0,
            })
            .collect();
    }

    let mut scored: Vec<(i32, &IndexedFile)> = project
        .files
        .iter()
        .filter_map(|file| {
            fuzzy::score(&needle, &file.lower, &file.name_lower, file.depth)
                .map(|score| (score, file))
        })
        .collect();

    scored.sort_by(|a, b| {
        b.0.cmp(&a.0)
            .then_with(|| a.1.rel.len().cmp(&b.1.rel.len()))
            .then_with(|| a.1.rel.cmp(&b.1.rel))
    });
    scored.truncate(limit);

    scored
        .into_iter()
        .map(|(score, file)| FileHit {
            path: file.path.clone(),
            rel: file.rel.clone(),
            score,
        })
        .collect()
}
