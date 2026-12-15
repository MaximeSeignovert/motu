// Résolution des icônes Seti pour un fichier.
//
// Les tables viennent du thème `theme-seti` de VS Code (voir `seti-data.ts`,
// généré). VS Code les applique par des sélecteurs CSS dont la spécificité
// décide du gagnant ; ici, la même priorité est écrite en clair : nom exact,
// puis suffixe d'extension du plus long au plus court, puis langage, puis
// l'icône de repli. C'est cette même règle que `FileIcon` applique à chaque
// ligne de l'arborescence, à chaque onglet, à chaque résultat de Ctrl+P.

import { languageFor } from "@/lib/languages";
import {
  SETI_BY_EXTENSION,
  SETI_BY_LANGUAGE,
  SETI_BY_NAME,
  SETI_DEFAULT,
  SETI_DEFINITIONS,
  type SetiDefinition,
} from "@/lib/seti-data";

/**
 * Langages que Motu nomme autrement que VS Code : la table `languageIds` de
 * Seti emploie les identifiants de VS Code, pas ceux de Monaco.
 */
const LANGUAGE_ALIAS: Record<string, string> = {
  shell: "shellscript",
  ini: "properties",
};

/**
 * Extensions où Motu et VS Code ne donnent pas le même langage, et où le thème
 * n'a pas d'entrée d'extension pour trancher :
 *  - `tsx`, `jsx` : VS Code les classe parmi les langages React
 *    (`typescriptreact`, `javascriptreact`) et Seti leur réserve l'icône React ;
 *    Monaco, lui, n'a que `typescript` et `javascript` ;
 *  - `c`, `m`, `mm` : Monaco n'a qu'une grammaire C/C++, là où VS Code
 *    distingue le C (`c`) et l'Objective-C (`objective-c`, `objective-cpp`),
 *    que Seti dessine chacun à sa façon.
 */
const EXTENSION_LANGUAGE: Record<string, string> = {
  tsx: "typescriptreact",
  jsx: "javascriptreact",
  c: "c",
  m: "objective-c",
  mm: "objective-cpp",
};

/**
 * Fichiers que Motu traite en texte brut — Monaco n'a pas leur grammaire — et
 * que VS Code reconnaît comme un langage à part entière. Sans cette table, ils
 * tomberaient sur l'icône de repli au lieu de celle que Seti leur réserve.
 */
const NAME_LANGUAGE: Record<string, string> = {
  ".gitignore": "ignore",
  makefile: "makefile",
  "docker-compose.yml": "dockercompose",
  "docker-compose.yaml": "dockercompose",
};

function definition(id: string | undefined): SetiDefinition {
  return (id && SETI_DEFINITIONS[id]) || SETI_DEFAULT;
}

/**
 * Icône Seti d'un fichier : `[glyphe, couleur sombre, couleur claire]`.
 *
 * Accepte un nom (« App.tsx ») ou un chemin complet.
 */
export function setiIcon(path: string): SetiDefinition {
  const name = (path.split(/[\\/]/).pop() ?? "").toLowerCase();

  // 1. Nom exact — « package.json », « readme.md », « vite.config.ts »…
  const byName = SETI_BY_NAME[name];
  if (byName) return definition(byName);

  // 2. Extensions : chaque suffixe à partir du premier point, du plus long au
  //    plus court. Une clé du thème peut contenir un point (« spec.ts ») et
  //    l'emporte alors sur la simple extension — comme dans VS Code, où elle
  //    cumule plus de classes CSS.
  const parts = name.split(".");
  for (let i = 1; i < parts.length; i++) {
    const byExtension = SETI_BY_EXTENSION[parts.slice(i).join(".")];
    if (byExtension) return definition(byExtension);
  }

  // 3. Langage — celui de Motu, traduit si VS Code le nomme autrement, ou
  //    désigné par l'extension quand seul le langage de VS Code le connaît.
  const extension = parts.length > 1 ? parts[parts.length - 1] : "";
  const language = NAME_LANGUAGE[name] ?? languageFor(path);
  const setiLanguage = EXTENSION_LANGUAGE[extension] ?? LANGUAGE_ALIAS[language] ?? language;
  return definition(SETI_BY_LANGUAGE[setiLanguage]);
}
