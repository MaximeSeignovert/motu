// Correspondance approximative côté webview, uniquement pour **surligner** les
// caractères trouvés dans une ligne de résultat. Le classement, lui, est fait
// par Rust (`fuzzy.rs`) : deux implémentations, deux rôles, pas de divergence
// possible sur l'ordre des résultats.

/**
 * Indices des caractères de `text` qui composent `query` en sous-séquence
 * (insensible à la casse), ou `null` si elle n'y figure pas.
 */
export function fuzzyIndices(query: string, text: string): number[] | null {
  const needle = query.toLowerCase();
  if (!needle) return [];
  const haystack = text.toLowerCase();
  const indices: number[] = [];
  let cursor = 0;
  for (const char of needle) {
    const found = haystack.indexOf(char, cursor);
    if (found < 0) return null;
    indices.push(found);
    cursor = found + 1;
  }
  return indices;
}

/** Vrai si `query` est une sous-séquence de `text` (sans calculer les indices). */
export function fuzzyMatch(query: string, text: string): boolean {
  return fuzzyIndices(query, text) !== null;
}
