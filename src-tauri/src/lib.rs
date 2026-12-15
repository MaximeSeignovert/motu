// Backend de Motu : toutes les commandes Tauri. Le fil conducteur est la
// latence — un index construit une fois, des parcours sur un thread de travail
// (`spawn_blocking`), et des réponses prêtes à afficher (chemins relatifs,
// colonnes en UTF-16) pour que la webview n'ait rien à recalculer.

pub mod cli;
mod files;
mod fuzzy;
mod git;
mod project;
mod search;

use std::path::Path;
use std::process::Command;
use std::sync::Mutex;

use tauri::State;

use project::{FileHit, ProjectStore};

/// Chemin reçu au lancement, consommé une seule fois par le front.
struct LaunchPath(Mutex<Option<String>>);

#[tauri::command]
fn take_launch_path(launch: State<'_, LaunchPath>) -> Option<String> {
    launch
        .0
        .lock()
        .ok()
        .and_then(|mut slot| slot.take())
}

#[tauri::command]
async fn open_project(
    store: State<'_, ProjectStore>,
    path: String,
) -> Result<project::ProjectSummary, String> {
    let root = project::canonical_root(&path)?;
    let started = std::time::Instant::now();
    let built = tauri::async_runtime::spawn_blocking(move || project::build(&root))
        .await
        .map_err(|error| format!("Indexation interrompue : {error}"))??;
    let summary = built.summary(started.elapsed().as_millis() as u64);
    store.set(built);
    Ok(summary)
}

#[tauri::command]
fn close_project(store: State<'_, ProjectStore>) {
    store.clear();
}

#[tauri::command]
async fn list_dir(
    store: State<'_, ProjectStore>,
    path: String,
) -> Result<Vec<project::DirEntryInfo>, String> {
    let root = store.root()?;
    let dir = project::resolve(&root, &path)?;
    tauri::async_runtime::spawn_blocking(move || project::list_dir(&dir))
        .await
        .map_err(|error| format!("Lecture interrompue : {error}"))?
}

#[tauri::command]
fn find_files(store: State<'_, ProjectStore>, query: String, limit: usize) -> Vec<FileHit> {
    let limit = limit.clamp(1, 500);
    store.rank(&query, limit)
}

#[tauri::command]
async fn read_file(
    store: State<'_, ProjectStore>,
    path: String,
) -> Result<files::FileContent, String> {
    let root = store.root()?;
    let resolved = project::resolve(&root, &path)?;
    tauri::async_runtime::spawn_blocking(move || files::read(&resolved))
        .await
        .map_err(|error| format!("Lecture interrompue : {error}"))?
}

#[tauri::command]
async fn write_file(
    store: State<'_, ProjectStore>,
    path: String,
    content: String,
    eol: String,
) -> Result<files::FileStat, String> {
    let root = store.root()?;
    let resolved = project::resolve(&root, &path)?;
    tauri::async_runtime::spawn_blocking(move || files::write(&resolved, &content, &eol))
        .await
        .map_err(|error| format!("Écriture interrompue : {error}"))?
}

#[tauri::command]
async fn stat_file(
    store: State<'_, ProjectStore>,
    path: String,
) -> Result<files::FileStat, String> {
    let root = store.root()?;
    let resolved = project::resolve(&root, &path)?;
    tauri::async_runtime::spawn_blocking(move || files::stat(&resolved))
        .await
        .map_err(|error| format!("Lecture interrompue : {error}"))?
}

#[tauri::command]
async fn search_project(
    store: State<'_, ProjectStore>,
    query: String,
    options: search::SearchOptions,
) -> Result<search::SearchResponse, String> {
    let root = store.root()?;
    tauri::async_runtime::spawn_blocking(move || search::run(&root, &query, &options))
        .await
        .map_err(|error| format!("Recherche interrompue : {error}"))?
}

#[tauri::command]
async fn reveal_path(store: State<'_, ProjectStore>, path: String) -> Result<(), String> {
    let root = store.root()?;
    let resolved = project::resolve(&root, &path)?;
    reveal(&resolved).map_err(|error| format!("Impossible de révéler le fichier : {error}"))
}

#[tauri::command]
async fn open_terminal(store: State<'_, ProjectStore>, path: String) -> Result<(), String> {
    let root = store.root()?;
    let dir = project::resolve(&root, &path)?;
    let target = if dir.is_dir() {
        dir
    } else {
        dir.parent().map(Path::to_path_buf).unwrap_or(dir)
    };
    open_terminal_at(&target)
        .map_err(|error| format!("Impossible d'ouvrir un terminal : {error}"))
}

// --- Git -------------------------------------------------------------------
// Chaque commande relit le dépôt à la demande : rien n'est mis en cache côté
// Rust, l'état peut changer à tout moment (terminal, autre outil…). Le travail
// est délégué à un thread de blocage, comme pour les fichiers.

#[tauri::command]
async fn git_status(store: State<'_, ProjectStore>) -> Result<git::GitStatus, String> {
    let root = store.root()?;
    tauri::async_runtime::spawn_blocking(move || git::status(&root))
        .await
        .map_err(|error| format!("Git interrompu : {error}"))?
}

#[tauri::command]
async fn git_log(
    store: State<'_, ProjectStore>,
    limit: usize,
) -> Result<Vec<git::GitCommit>, String> {
    let root = store.root()?;
    tauri::async_runtime::spawn_blocking(move || git::log(&root, limit))
        .await
        .map_err(|error| format!("Git interrompu : {error}"))?
}

#[tauri::command]
async fn git_branches(store: State<'_, ProjectStore>) -> Result<Vec<git::GitBranch>, String> {
    let root = store.root()?;
    tauri::async_runtime::spawn_blocking(move || git::branches(&root))
        .await
        .map_err(|error| format!("Git interrompu : {error}"))?
}

#[tauri::command]
async fn git_commit_files(
    store: State<'_, ProjectStore>,
    hash: String,
) -> Result<Vec<git::CommitFile>, String> {
    let root = store.root()?;
    tauri::async_runtime::spawn_blocking(move || git::commit_files(&root, &hash))
        .await
        .map_err(|error| format!("Git interrompu : {error}"))?
}

#[tauri::command]
async fn git_checkout(
    store: State<'_, ProjectStore>,
    branch: String,
) -> Result<git::GitStatus, String> {
    let root = store.root()?;
    tauri::async_runtime::spawn_blocking(move || git::checkout(&root, &branch))
        .await
        .map_err(|error| format!("Git interrompu : {error}"))?
}

#[tauri::command]
async fn git_stage(
    store: State<'_, ProjectStore>,
    paths: Vec<String>,
) -> Result<git::GitStatus, String> {
    let root = store.root()?;
    tauri::async_runtime::spawn_blocking(move || git::stage(&root, &paths))
        .await
        .map_err(|error| format!("Git interrompu : {error}"))?
}

#[tauri::command]
async fn git_unstage(
    store: State<'_, ProjectStore>,
    paths: Vec<String>,
) -> Result<git::GitStatus, String> {
    let root = store.root()?;
    tauri::async_runtime::spawn_blocking(move || git::unstage(&root, &paths))
        .await
        .map_err(|error| format!("Git interrompu : {error}"))?
}

#[tauri::command]
async fn git_commit(
    store: State<'_, ProjectStore>,
    message: String,
    stage_all: bool,
) -> Result<git::GitStatus, String> {
    let root = store.root()?;
    tauri::async_runtime::spawn_blocking(move || git::commit(&root, &message, stage_all))
        .await
        .map_err(|error| format!("Git interrompu : {error}"))?
}

#[tauri::command]
async fn git_push(store: State<'_, ProjectStore>) -> Result<git::GitStatus, String> {
    let root = store.root()?;
    tauri::async_runtime::spawn_blocking(move || git::push(&root))
        .await
        .map_err(|error| format!("Git interrompu : {error}"))?
}

/// Ouvre l'explorateur du système sur un fichier (le dossier parent sur les
/// systèmes qui ne savent pas sélectionner un fichier).
fn reveal(path: &Path) -> std::io::Result<()> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        Command::new("explorer")
            // `raw_arg` : explorer veut `/select,"C:\chemin avec espaces"` en
            // **un seul** argument, déjà entre guillemets.
            .raw_arg(format!("/select,\"{}\"", path.display()))
            .spawn()
            .map(|_| ())
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open").arg("-R").arg(path).spawn().map(|_| ())
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let target = path.parent().unwrap_or(path);
        Command::new("xdg-open").arg(target).spawn().map(|_| ())
    }
}

/// Ouvre un terminal natif dans un dossier. Windows Terminal s'il est installé
/// (il l'est sur Windows 11), sinon une console `cmd` ouverte au bon endroit.
fn open_terminal_at(dir: &Path) -> std::io::Result<()> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;

        // `wt -d <dossier>` : pas de fenêtre intermédiaire, le terminal prend
        // le dossier comme répertoire de travail.
        let mut terminal = Command::new("wt");
        terminal.arg("-d").arg(dir).creation_flags(CREATE_NO_WINDOW);
        if terminal.spawn().is_ok() {
            return Ok(());
        }

        // Repli : `cmd /C start "" cmd /K cd /d "<dossier>"`. Le `start` ouvre
        // une console neuve, que l'utilisateur garde (le `/K` ne la referme pas).
        let mut shell = Command::new("cmd");
        shell
            .args(["/C", "start", "", "cmd", "/K", "cd", "/d"])
            .raw_arg(format!("\"{}\"", dir.display()))
            .creation_flags(CREATE_NO_WINDOW);
        shell.spawn().map(|_| ())
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open").arg("-a").arg("Terminal").arg(dir).spawn().map(|_| ())
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        Command::new("x-terminal-emulator")
            .arg("--working-directory")
            .arg(dir)
            .spawn()
            .map(|_| ())
    }
}

/// Démarre Motu. `initial` est le dossier de la ligne de commande, s'il y en a un.
pub fn run(initial: Option<String>) {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        // Mises à jour : le plugin télécharge et installe le nouvel
        // installateur signé (clé publique dans tauri.conf.json), et
        // `process` relance l'application après l'installation.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(ProjectStore::default())
        .manage(LaunchPath(Mutex::new(initial)))
        .invoke_handler(tauri::generate_handler![
            take_launch_path,
            open_project,
            close_project,
            list_dir,
            find_files,
            read_file,
            write_file,
            stat_file,
            search_project,
            reveal_path,
            open_terminal,
            git_status,
            git_log,
            git_branches,
            git_commit_files,
            git_checkout,
            git_stage,
            git_unstage,
            git_commit,
            git_push
        ])
        .setup(|app| {
            // Instance unique : à partir d'ici, `motu <dossier>` ouvre le
            // dossier dans cette fenêtre au lieu d'en créer une autre.
            cli::listen(app.handle().clone());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Impossible de démarrer Motu");

    app.run(|_, event| {
        if let tauri::RunEvent::Exit = event {
            cli::remove_instance_file();
        }
    });
}
