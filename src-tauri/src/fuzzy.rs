// Classement des fichiers pour l'ouverture rapide (Ctrl+P) : une sous-séquence
// façon fzf, avec les bonus qui comptent quand on tape un nom de fichier —
// caractères consécutifs, début de segment, présence dans le nom — et une
// pénalité de profondeur qui laisse remonter les fichiers proches de la racine.
//
// Fonction pure et sans allocation : elle est appelée sur les 200 000 entrées de
// l'index à chaque frappe, en quelques millisecondes.

/// Score de `query` contre un chemin, ou `None` si la requête n'est pas une
/// sous-séquence du chemin. `query` est déjà en minuscules et sans espaces.
pub fn score(query: &str, candidate: &str, name: &str, depth: usize) -> Option<i32> {
    if query.is_empty() {
        return Some(0);
    }

    let haystack = candidate.as_bytes();
    let needle = query.as_bytes();
    let name_start = candidate.rfind('/').map(|index| index + 1).unwrap_or(0);

    let mut points: i32 = 0;
    let mut cursor: usize = 0;
    let mut previous: Option<usize> = None;

    for &byte in needle {
        // Avance jusqu'au prochain caractère de la requête.
        let mut found: Option<usize> = None;
        while cursor < haystack.len() {
            if haystack[cursor] == byte {
                found = Some(cursor);
                break;
            }
            cursor += 1;
        }
        let index = found?;

        points += 6;

        // Début d'un segment (`src/|A|pp.tsx`) : le signe qu'on tape un nom.
        let boundary = index == 0
            || matches!(
                haystack[index - 1],
                b'/' | b'\\' | b'-' | b'_' | b'.' | b' '
            );
        if boundary {
            points += 22;
        }

        match previous {
            // Caractères consécutifs : « app » dans « App.tsx ».
            Some(last) if index == last + 1 => points += 14,
            // Un trou coûte, mais moins qu'un caractère manqué.
            Some(last) => points -= ((index - last - 1) as i32).min(16),
            None => {}
        }

        // Un caractère trouvé dans le nom du fichier vaut mieux que dans un
        // dossier parent.
        if index >= name_start {
            points += 12;
        }

        previous = Some(index);
        cursor = index + 1;
    }

    // Requête littérale : nettement au-dessus d'une sous-séquence dispersée.
    if candidate.contains(query) {
        points += 40;
    }
    if name.starts_with(query) {
        points += 150;
    } else if name.contains(query) {
        points += 70;
    }

    // À pertinence égale, le chemin le plus court et le moins profond gagne.
    points -= depth as i32 * 2;
    points -= (candidate.len() as i32) / 12;

    Some(points)
}
