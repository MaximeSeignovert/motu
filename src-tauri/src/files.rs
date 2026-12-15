// Lecture et écriture d'un fichier de projet. Tout est plafonné : au-delà de
// 8 Mo, un fichier n'est pas ouvert dans l'éditeur (Monaco le supporterait mal),
// et un binaire n'a rien à y faire. Les fins de ligne sont lues puis
// restituées : enregistrer un fichier CRLF ne doit pas le convertir en LF.

use std::fs;
use std::path::Path;
use std::time::UNIX_EPOCH;

use serde::Serialize;

/// Limite de lecture/écriture de l'éditeur.
const MAX_FILE_BYTES: u64 = 8 * 1024 * 1024;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileContent {
    pub content: String,
    pub size: u64,
    pub mtime: i64,
    /// `LF` ou `CRLF`, tel que trouvé dans le fichier.
    pub eol: String,
    pub binary: bool,
    pub too_large: bool,
    pub encoding: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileStat {
    pub size: u64,
    pub mtime: i64,
}

fn modified_at(metadata: &fs::Metadata) -> i64 {
    metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_millis() as i64)
        .unwrap_or(0)
}

/// Fin de ligne dominante : un fichier mixte (cas rare, souvent un accident)
/// est enregistré dans le style majoritaire.
fn detect_eol(bytes: &[u8]) -> &'static str {
    let mut crlf = 0usize;
    let mut lf = 0usize;
    let mut index = 0usize;
    while index < bytes.len() {
        if bytes[index] == b'\r' && bytes.get(index + 1) == Some(&b'\n') {
            crlf += 1;
            index += 2;
            continue;
        }
        if bytes[index] == b'\n' {
            lf += 1;
        }
        index += 1;
    }
    if crlf > lf {
        "CRLF"
    } else {
        "LF"
    }
}

pub fn read(path: &Path) -> Result<FileContent, String> {
    let metadata =
        fs::metadata(path).map_err(|error| format!("Fichier illisible : {error}"))?;
    if metadata.is_dir() {
        return Err(String::from("Ce chemin est un dossier."));
    }

    let size = metadata.len();
    let mtime = modified_at(&metadata);

    if size > MAX_FILE_BYTES {
        return Ok(FileContent {
            content: String::new(),
            size,
            mtime,
            eol: String::from("LF"),
            binary: false,
            too_large: true,
            encoding: String::from("UTF-8"),
        });
    }

    let bytes = fs::read(path).map_err(|error| format!("Fichier illisible : {error}"))?;

    // Un octet nul dans les premiers kilo-octets : c'est un binaire. Même règle
    // que git, suffisante pour ne pas afficher un PNG en caractères de contrôle.
    if bytes.iter().take(8192).any(|byte| *byte == 0) {
        return Ok(FileContent {
            content: String::new(),
            size,
            mtime,
            eol: String::from("LF"),
            binary: true,
            too_large: false,
            encoding: String::from("—"),
        });
    }

    let eol = detect_eol(&bytes);
    let (content, encoding) = match String::from_utf8(bytes) {
        Ok(text) => (text, "UTF-8".to_string()),
        // Un fichier ANSI/Windows-1252 reste lisible, avec des caractères
        // remplacés : mieux qu'un refus, et la barre d'état le signale.
        Err(error) => (
            String::from_utf8_lossy(error.as_bytes()).to_string(),
            "UTF-8 (perte)".to_string(),
        ),
    };

    Ok(FileContent {
        content,
        size,
        mtime,
        eol: eol.to_string(),
        binary: false,
        too_large: false,
        encoding,
    })
}

pub fn write(path: &Path, content: &str, eol: &str) -> Result<FileStat, String> {
    // Le modèle Monaco travaille avec les fins de ligne du fichier ; cette
    // normalisation garantit le résultat même si une ligne collée est arrivée
    // en LF dans un fichier CRLF.
    let payload = if eol.eq_ignore_ascii_case("CRLF") {
        content.replace("\r\n", "\n").replace('\n', "\r\n")
    } else {
        content.replace("\r\n", "\n")
    };

    fs::write(path, payload.as_bytes())
        .map_err(|error| format!("Écriture impossible : {error}"))?;
    let metadata =
        fs::metadata(path).map_err(|error| format!("Écriture impossible : {error}"))?;
    Ok(FileStat {
        size: metadata.len(),
        mtime: modified_at(&metadata),
    })
}

pub fn stat(path: &Path) -> Result<FileStat, String> {
    let metadata =
        fs::metadata(path).map_err(|error| format!("Fichier illisible : {error}"))?;
    Ok(FileStat {
        size: metadata.len(),
        mtime: modified_at(&metadata),
    })
}
