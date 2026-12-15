// Ligne de commande et instance unique : c'est ce qui permet d'ouvrir Motu avec
// `motu .` depuis un terminal, comme `code .`.
//
// Une seconde invocation ne crée pas une deuxième fenêtre : elle écrit le
// chemin sur une petite socket locale (127.0.0.1, port éphémère consigné dans
// `%APPDATA%\com.mseignovert.motu\instance.json`) et l'instance vivante l'ouvre.
// Tout échec est bénin : on démarre simplement une nouvelle fenêtre.

use std::io::{BufRead, BufReader, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::PathBuf;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

const IDENTIFIER: &str = "com.mseignovert.motu";
const EVENT: &str = "motu:open-project";

#[derive(Serialize, Deserialize)]
struct InstanceMessage {
    path: Option<String>,
}

#[derive(Serialize, Deserialize)]
struct InstanceFile {
    port: u16,
    pid: u32,
}

/// Dossier de données de l'application, identique à celui que calcule Tauri
/// (`app_data_dir`) — mais accessible avant l'initialisation de Tauri, puisque
/// la redirection vers l'instance existante se décide dans `main`.
pub fn data_dir() -> Option<PathBuf> {
    if cfg!(windows) {
        std::env::var_os("APPDATA").map(|base| PathBuf::from(base).join(IDENTIFIER))
    } else if cfg!(target_os = "macos") {
        std::env::var_os("HOME")
            .map(|home| PathBuf::from(home).join("Library/Application Support").join(IDENTIFIER))
    } else {
        std::env::var_os("XDG_DATA_HOME")
            .map(PathBuf::from)
            .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".local/share")))
            .map(|base| base.join(IDENTIFIER))
    }
}

fn instance_file() -> Option<PathBuf> {
    data_dir().map(|dir| dir.join("instance.json"))
}

/// Premier argument qui n'est pas une option : `motu .`, `motu C:\projet`.
pub fn project_argument() -> Option<String> {
    for argument in std::env::args().skip(1) {
        if argument == "--" {
            continue;
        }
        if argument.starts_with('-') {
            continue;
        }
        return Some(argument);
    }
    None
}

/// Transmet le chemin à l'instance déjà lancée. `true` = elle a pris la main,
/// ce processus doit se terminer sans ouvrir de fenêtre.
pub fn forward(path: Option<&str>) -> bool {
    let Some(file) = instance_file() else {
        return false;
    };
    let Ok(raw) = std::fs::read_to_string(&file) else {
        return false;
    };
    let Ok(instance) = serde_json::from_str::<InstanceFile>(&raw) else {
        // Fichier d'une version précédente ou corrompu : il ne sert plus à rien.
        let _ = std::fs::remove_file(&file);
        return false;
    };
    let Ok(address) = format!("127.0.0.1:{}", instance.port).parse::<SocketAddr>() else {
        return false;
    };

    match TcpStream::connect_timeout(&address, Duration::from_millis(400)) {
        Ok(mut stream) => {
            let message = InstanceMessage {
                // Un chemin relatif (`motu .` tapé dans un terminal ou dans la
                // barre d'adresse de l'explorateur) est résolu **ici**, dans le
                // dossier de l'appelant : l'instance déjà lancée a son propre
                // répertoire courant, où « . » désignerait autre chose.
                path: path.map(absolute_path),
            };
            let Ok(payload) = serde_json::to_string(&message) else {
                return false;
            };
            let _ = stream.set_write_timeout(Some(Duration::from_millis(400)));
            stream.write_all(format!("{payload}\n").as_bytes()).is_ok()
        }
        // Instance morte (plantage, arrêt brutal) : son fichier est périmé, on
        // l'efface pour que la prochaine ouverture n'attende pas 400 ms pour
        // rien.
        Err(_) => {
            let _ = std::fs::remove_file(&file);
            false
        }
    }
}

/// Chemin absolu sans toucher au disque (`GetFullPathNameW` côté Windows) :
/// l'existence du dossier est vérifiée plus tard, à l'ouverture du projet.
fn absolute_path(path: &str) -> String {
    std::path::absolute(path)
        .map(|absolute| absolute.to_string_lossy().to_string())
        .unwrap_or_else(|_| path.to_string())
}

/// Écoute les ouvertures demandées par une autre invocation. Appelé une fois,
/// au démarrage, après la création de la fenêtre.
pub fn listen(app: AppHandle) {
    let Ok(listener) = TcpListener::bind("127.0.0.1:0") else {
        return;
    };
    let Ok(port) = listener.local_addr().map(|address| address.port()) else {
        return;
    };
    write_instance_file(port);

    std::thread::spawn(move || {
        for stream in listener.incoming() {
            let Ok(stream) = stream else { continue };
            let Ok(message) = read_message(stream) else {
                continue;
            };
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
            // Un chemin vide (simple `motu`) ramène seulement la fenêtre au
            // premier plan.
            let _ = app.emit(EVENT, message.path.unwrap_or_default());
        }
    });
}

fn read_message(stream: TcpStream) -> Result<InstanceMessage, ()> {
    let _ = stream.set_read_timeout(Some(Duration::from_millis(1000)));
    let mut reader = BufReader::new(stream);
    let mut line = String::new();
    reader.read_line(&mut line).map_err(|_| ())?;
    serde_json::from_str(line.trim()).map_err(|_| ())
}

fn write_instance_file(port: u16) {
    let Some(file) = instance_file() else {
        return;
    };
    if let Some(parent) = file.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let payload = InstanceFile {
        port,
        pid: std::process::id(),
    };
    if let Ok(json) = serde_json::to_string(&payload) {
        let _ = std::fs::write(file, json);
    }
}

/// Retire le fichier d'instance à la fermeture : une prochaine invocation ne
/// tentera pas de joindre un port mort.
pub fn remove_instance_file() {
    if let Some(file) = instance_file() {
        let _ = std::fs::remove_file(file);
    }
}
