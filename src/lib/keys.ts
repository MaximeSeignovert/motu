// Raccourcis clavier : une seule table, utilisée par l'écouteur global
// (`App.tsx`), les infobulles et l'écran d'accueil. Un raccourci se reconnaît à
// la touche principale + les modificateurs : la touche de commande est Ctrl
// (Windows/Linux) ou ⌘ (macOS), jamais les deux.

export const IS_MAC =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export interface Shortcut {
  key: string;
  shift?: boolean;
  alt?: boolean;
}

export const SHORTCUTS = {
  quickOpen: { key: "p" },
  commandPalette: { key: "p", shift: true },
  findInFile: { key: "f" },
  searchInProject: { key: "f", shift: true },
  save: { key: "s" },
  saveAll: { key: "s", shift: true },
  closeTab: { key: "w" },
  toggleSidebar: { key: "b" },
  gitPanel: { key: "g", shift: true },
  openFolder: { key: "o" },
  nextTab: { key: "Tab" },
  previousTab: { key: "Tab", shift: true },
} satisfies Record<string, Shortcut>;

export type ShortcutName = keyof typeof SHORTCUTS;

/** Vrai si l'événement correspond exactement au raccourci (modificateurs compris). */
export function matchesShortcut(event: KeyboardEvent, shortcut: Shortcut): boolean {
  if (!event.ctrlKey && !event.metaKey) return false;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (key.toLowerCase() !== shortcut.key.toLowerCase()) return false;
  if (Boolean(shortcut.shift) !== event.shiftKey) return false;
  if (Boolean(shortcut.alt) !== event.altKey) return false;
  return true;
}

/** Libellé affiché dans les infobulles (« Ctrl Maj P », « ⌘⇧P »). */
export function shortcutLabel(shortcut: Shortcut): string {
  const parts: string[] = [];
  if (IS_MAC) {
    parts.push("⌘");
    if (shortcut.shift) parts.push("⇧");
    if (shortcut.alt) parts.push("⌥");
    parts.push(shortcut.key.length === 1 ? shortcut.key.toUpperCase() : shortcut.key);
    return parts.join("");
  }
  parts.push("Ctrl");
  if (shortcut.shift) parts.push("Maj");
  if (shortcut.alt) parts.push("Alt");
  parts.push(shortcut.key.length === 1 ? shortcut.key.toUpperCase() : shortcut.key);
  return parts.join(" ");
}

export function labelOf(name: ShortcutName): string {
  return shortcutLabel(SHORTCUTS[name]);
}
