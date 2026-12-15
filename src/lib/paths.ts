// Manipulation de chemins côté webview. Rust renvoie des chemins **Windows**
// (`C:\projet\src\App.tsx`) alors que l'arborescence, elle, raisonne en `/` :
// deux fonctions de conversion suffisent, et une comparaison insensible à la
// casse (Windows et macOS le sont, et deux casses différentes du même chemin ne
// doivent pas ouvrir deux onglets).

export function toSlashes(path: string): string {
  // `fs::canonicalize` rend sous Windows un chemin étendu (`\\?\C:\…`) : ce
  // préfixe ne fait pas partie de l'identité du fichier, on l'efface pour que
  // l'arborescence, le panneau Git et la racine du projet désignent bien le
  // même chemin (sinon le même fichier s'ouvrirait en deux onglets).
  return path.replace(/\\/g, "/").replace(/^\/\/\?\//, "");
}

export function basename(path: string): string {
  const parts = toSlashes(path).split("/").filter(Boolean);
  return parts[parts.length - 1] ?? path;
}

export function dirname(path: string): string {
  const slashed = toSlashes(path).replace(/\/+$/, "");
  const index = slashed.lastIndexOf("/");
  return index <= 0 ? slashed : slashed.slice(0, index);
}

/** Chemin relatif à la racine du projet, en `/` (`src/components/App.tsx`). */
export function relativeTo(root: string, path: string): string {
  const base = toSlashes(root).replace(/\/+$/, "");
  const full = toSlashes(path);
  if (samePath(full, base)) return "";
  const prefix = `${base}/`;
  if (full.toLowerCase().startsWith(prefix.toLowerCase())) return full.slice(prefix.length);
  return full;
}

/** Égalité de chemins, insensible à la casse et au séparateur. */
export function samePath(a: string, b: string): boolean {
  return toSlashes(a).replace(/\/+$/, "").toLowerCase() ===
    toSlashes(b).replace(/\/+$/, "").toLowerCase();
}

/** Segments affichables d'un chemin relatif. */
export function pathSegments(relative: string): string[] {
  return toSlashes(relative).split("/").filter(Boolean);
}

/** Dossier d'un chemin relatif, pour la ligne secondaire du Ctrl+P. */
export function relativeDir(relative: string): string {
  const slashed = toSlashes(relative);
  const index = slashed.lastIndexOf("/");
  return index < 0 ? "" : slashed.slice(0, index);
}
