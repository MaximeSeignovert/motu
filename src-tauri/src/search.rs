// Recherche plein texte dans le projet (Ctrl+Maj+F). Même parcours que l'index
// (donc mêmes exclusions), lecture plafonnée, analyse par expression régulière
// compilée une fois. Le résultat est groupé par fichier et porte, pour chaque
// occurrence, la ligne, la colonne et un aperçu tronqué autour du match.

use std::path::Path;
use std::time::Instant;

use regex::RegexBuilder;
use serde::{Deserialize, Serialize};

use crate::project::{self, display_path};

/// Un fichier plus gros est ignoré : la recherche est interactive, elle ne doit
/// pas lire 50 Mo de minified à chaque frappe.
const MAX_FILE_BYTES: u64 = 2 * 1024 * 1024;
/// Plafonds : au-delà, la liste n'est plus lisible et le rendu coûte plus que
/// la recherche elle-même.
const MAX_PER_FILE: usize = 100;
const MAX_TOTAL: usize = 4000;
/// Fenêtre d'aperçu autour de l'occurrence, en caractères.
const BEFORE: usize = 70;
const AFTER: usize = 130;

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct SearchOptions {
    pub case_sensitive: bool,
    pub whole_word: bool,
    pub regex: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchMatch {
    /// Ligne (1-based).
    pub line: u32,
    /// Colonne en unités UTF-16 (0-based), celle qu'attend Monaco.
    pub column: u32,
    /// Longueur de l'occurrence en unités UTF-16.
    pub length: u32,
    /// Ligne d'aperçu, éventuellement tronquée.
    pub text: String,
    /// Bornes de l'occurrence **dans `text`**, en unités UTF-16.
    pub start: u32,
    pub end: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileMatches {
    pub path: String,
    pub rel: String,
    pub matches: Vec<SearchMatch>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResponse {
    pub files: Vec<FileMatches>,
    pub total_matches: usize,
    pub truncated: bool,
    pub scanned_files: usize,
    pub duration_ms: u64,
}

pub fn run(root: &Path, query: &str, options: &SearchOptions) -> Result<SearchResponse, String> {
    let started = Instant::now();
    let needle = query.trim();
    if needle.is_empty() {
        return Err(String::from("La recherche est vide."));
    }

    // Le motif est échappé si ce n'est pas une expression régulière ; le mot
    // entier s'ajoute autour, dans les deux cas.
    let escaped = if options.regex {
        needle.to_string()
    } else {
        regex::escape(needle)
    };
    let pattern = if options.whole_word {
        format!(r"\b(?:{escaped})\b")
    } else {
        escaped
    };
    let re = RegexBuilder::new(&pattern)
        .case_insensitive(!options.case_sensitive)
        .build()
        .map_err(|error| format!("Expression invalide : {error}"))?;

    let mut files: Vec<FileMatches> = Vec::new();
    let mut total = 0usize;
    let mut scanned = 0usize;
    let mut truncated = false;

    for result in project::walker(root).build() {
        let Ok(entry) = result else { continue };
        if !entry.file_type().map(|kind| kind.is_file()).unwrap_or(false) {
            continue;
        }
        let path = entry.path();
        let Ok(metadata) = entry.metadata() else { continue };
        if metadata.len() > MAX_FILE_BYTES {
            continue;
        }
        // Un fichier lu ne garantit pas un fichier analysé (binaire), mais le
        // compteur dit l'effort réel.
        scanned += 1;
        let Ok(bytes) = std::fs::read(path) else { continue };
        if bytes.iter().take(8192).any(|byte| *byte == 0) {
            continue;
        }
        let text = String::from_utf8_lossy(&bytes);

        let mut matches: Vec<SearchMatch> = Vec::new();
        let mut line_number = 1u32;
        let mut line_start = 0usize;

        for found in re.find_iter(&text) {
            // Avance jusqu'à la ligne de l'occurrence (les matchs sont ordonnés).
            while let Some(offset) = text[line_start..].find('\n') {
                let next = line_start + offset + 1;
                if next > found.start() {
                    break;
                }
                line_start = next;
                line_number += 1;
            }

            let line_end = text[line_start..]
                .find('\n')
                .map(|offset| line_start + offset)
                .unwrap_or(text.len());
            let raw_line = &text[line_start..line_end];
            let line = raw_line.strip_suffix('\r').unwrap_or(raw_line);

            // Monaco compte en UTF-16 : la colonne doit l'être aussi, sinon un
            // accent ou un emoji décale la sélection.
            let column = text[line_start..found.start()].encode_utf16().count() as u32;
            let length = found.as_str().encode_utf16().count() as u32;

            let before = &text[line_start..found.start()];
            let match_start = before.chars().count();
            let match_len = found.as_str().chars().count();
            let total_chars = line.chars().count();
            let window_start = match_start.saturating_sub(BEFORE);
            let window_end = (match_start + match_len + AFTER).min(total_chars);

            let mut preview: String = line
                .chars()
                .skip(window_start)
                .take(window_end - window_start)
                .collect();
            let mut start = match_start - window_start;
            let mut end = start + match_len;
            if window_start > 0 {
                preview.insert(0, '…');
                start += 1;
                end += 1;
            }
            if window_end < total_chars {
                preview.push('…');
            }

            matches.push(SearchMatch {
                line: line_number,
                column,
                length,
                text: preview,
                start: start as u32,
                end: end as u32,
            });
            total += 1;

            if matches.len() >= MAX_PER_FILE || total >= MAX_TOTAL {
                break;
            }
        }

        if !matches.is_empty() {
            let rel = path
                .strip_prefix(root)
                .map(|value| value.to_string_lossy().replace('\\', "/"))
                .unwrap_or_else(|_| display_path(path));
            files.push(FileMatches {
                path: display_path(path),
                rel,
                matches,
            });
        }

        if total >= MAX_TOTAL {
            truncated = true;
            break;
        }
    }

    files.sort_by(|a, b| a.rel.cmp(&b.rel));

    Ok(SearchResponse {
        files,
        total_matches: total,
        truncated,
        scanned_files: scanned,
        duration_ms: started.elapsed().as_millis() as u64,
    })
}
