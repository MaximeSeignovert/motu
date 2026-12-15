#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// Point d'entrée : `motu` sans argument ouvre la fenêtre (dernier projet
// restauré par le front), `motu <dossier>` ouvre ce dossier, et une seconde
// invocation transmet le chemin à l'instance déjà lancée au lieu d'ouvrir une
// deuxième fenêtre — le comportement de `code`.
fn main() {
    let initial = motu_lib::cli::project_argument();
    if motu_lib::cli::forward(initial.as_deref()) {
        return;
    }
    motu_lib::run(initial);
}
