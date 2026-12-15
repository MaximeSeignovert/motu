// Palettes de Motu — une seule source de vérité pour l'interface **et** pour
// Monaco : `lib/monaco.ts` en dérive les thèmes de l'éditeur, `applyTheme` pose
// les variables CSS. Une couleur choisie ici se retrouve donc partout, sans
// risque qu'un panneau reste sur l'ancienne palette.
//
// La famille reprend la DA d'Atoll (lagon, palme, soleil, sable) : le lagon est
// le thème par défaut, les autres sont ses variations.

export type ThemeKind = "dark" | "light";
export type ThemeId = "lagon" | "nuit" | "palme" | "sable" | "aube";

export interface ThemePalette {
  id: ThemeId;
  label: string;
  /** Une ligne dans le sélecteur : ce que le thème évoque. */
  hint: string;
  kind: ThemeKind;
  ui: {
    /** Fond de la fenêtre (et de l'éditeur). */
    bg: string;
    /** Barre latérale, rail d'activité, barre d'état. */
    surface: string;
    /** Barre de titre, onglets inactifs, surfaces posées. */
    raised: string;
    fg: string;
    muted: string;
    border: string;
    /** Survol d'une ligne de liste, d'un bouton d'icône. */
    hover: string;
    accent: string;
    accentFg: string;
    selection: string;
    ring: string;
  };
  editor: {
    bg: string;
    fg: string;
    lineHighlight: string;
    lineNumber: string;
    lineNumberActive: string;
    cursor: string;
    selection: string;
    widget: string;
    indentGuide: string;
  };
  syntax: {
    comment: string;
    keyword: string;
    string: string;
    number: string;
    function: string;
    type: string;
    variable: string;
    constant: string;
    operator: string;
    punctuation: string;
    tag: string;
    attribute: string;
    invalid: string;
  };
}

export const THEMES: Record<ThemeId, ThemePalette> = {
  lagon: {
    id: "lagon",
    label: "Lagon",
    hint: "Turquoise sur encre — le thème d'Atoll",
    kind: "dark",
    ui: {
      bg: "#0b1416",
      surface: "#0e1a1d",
      raised: "#122024",
      fg: "#e4f1f1",
      muted: "#7c9598",
      border: "#1b2e32",
      hover: "#16282c",
      accent: "#57d6c8",
      accentFg: "#04211f",
      selection: "#1e4a47",
      ring: "#57d6c880",
    },
    editor: {
      bg: "#0b1416",
      fg: "#d6e7e8",
      lineHighlight: "#0f1c1f",
      lineNumber: "#3f5b5e",
      lineNumberActive: "#9cc0c1",
      cursor: "#57d6c8",
      selection: "#1e4a4799",
      widget: "#122024",
      indentGuide: "#1b2e32",
    },
    syntax: {
      comment: "#557e7c",
      keyword: "#ffa48c",
      string: "#d9c88a",
      number: "#f2c879",
      function: "#7fe3d4",
      type: "#9ad5b4",
      variable: "#d6e7e8",
      constant: "#f2c879",
      operator: "#8fb3b5",
      punctuation: "#8fb3b5",
      tag: "#ffa48c",
      attribute: "#d9c88a",
      invalid: "#ff6b6b",
    },
  },
  nuit: {
    id: "nuit",
    label: "Nuit",
    hint: "Graphite et bleu — neutre, pour les longues sessions",
    kind: "dark",
    ui: {
      bg: "#0e1014",
      surface: "#12151a",
      raised: "#171b21",
      fg: "#e6e8ec",
      muted: "#8a93a0",
      border: "#20262e",
      hover: "#1b2129",
      accent: "#7aa2f7",
      accentFg: "#08101f",
      selection: "#253352",
      ring: "#7aa2f780",
    },
    editor: {
      bg: "#0e1014",
      fg: "#c0caf5",
      lineHighlight: "#131720",
      lineNumber: "#4b5668",
      lineNumberActive: "#a9b5c9",
      cursor: "#7aa2f7",
      selection: "#25335299",
      widget: "#171b21",
      indentGuide: "#20262e",
    },
    syntax: {
      comment: "#5f6b7a",
      keyword: "#bb9af7",
      string: "#9ece6a",
      number: "#ff9e64",
      function: "#7aa2f7",
      type: "#2ac3de",
      variable: "#c0caf5",
      constant: "#ff9e64",
      operator: "#89ddff",
      punctuation: "#7b8494",
      tag: "#f7768e",
      attribute: "#e0af68",
      invalid: "#ff5370",
    },
  },
  palme: {
    id: "palme",
    label: "Palme",
    hint: "Vert profond et soleil — l'île à l'ombre",
    kind: "dark",
    ui: {
      bg: "#0c1310",
      surface: "#101a15",
      raised: "#14211b",
      fg: "#e3ede4",
      muted: "#83998b",
      border: "#1e2f27",
      hover: "#182a21",
      accent: "#8fd694",
      accentFg: "#082010",
      selection: "#234030",
      ring: "#8fd69480",
    },
    editor: {
      bg: "#0c1310",
      fg: "#dce9dd",
      lineHighlight: "#101b15",
      lineNumber: "#3d5748",
      lineNumberActive: "#a5c4ad",
      cursor: "#8fd694",
      selection: "#23403099",
      widget: "#14211b",
      indentGuide: "#1e2f27",
    },
    syntax: {
      comment: "#5e7d6a",
      keyword: "#e1c46a",
      string: "#a5d6a7",
      number: "#f2b36b",
      function: "#8fd694",
      type: "#7fd3c4",
      variable: "#dce9dd",
      constant: "#f2b36b",
      operator: "#9fbfaa",
      punctuation: "#9fbfaa",
      tag: "#e1c46a",
      attribute: "#d9c88a",
      invalid: "#ff7b72",
    },
  },
  sable: {
    id: "sable",
    label: "Sable",
    hint: "Clair et chaud — pour travailler au soleil",
    kind: "light",
    ui: {
      bg: "#f7f2e8",
      surface: "#f1eadc",
      raised: "#ede4d3",
      fg: "#2a241b",
      muted: "#786b58",
      border: "#ded3bf",
      hover: "#eae0cf",
      accent: "#0e7c74",
      accentFg: "#f7f2e8",
      selection: "#cde6e1",
      ring: "#0e7c7480",
    },
    editor: {
      bg: "#faf6ee",
      fg: "#2a241b",
      lineHighlight: "#f1e9da",
      lineNumber: "#a8977c",
      lineNumberActive: "#6b5c46",
      cursor: "#0e7c74",
      selection: "#cde6e199",
      widget: "#f7f2e8",
      indentGuide: "#e2d8c6",
    },
    syntax: {
      comment: "#8a7c66",
      keyword: "#9b3d2e",
      string: "#5a6b2c",
      number: "#8a5a18",
      function: "#0e6f68",
      type: "#3d5a80",
      variable: "#2a241b",
      constant: "#8a5a18",
      operator: "#6a5c48",
      punctuation: "#8a7c66",
      tag: "#9b3d2e",
      attribute: "#6b5a2a",
      invalid: "#b3261e",
    },
  },
  aube: {
    id: "aube",
    label: "Aube",
    hint: "Clair et froid — net, sans reflet jaune",
    kind: "light",
    ui: {
      bg: "#f6f7fb",
      surface: "#f0f2f8",
      raised: "#e9ecf5",
      fg: "#1b2230",
      muted: "#687386",
      border: "#dde2ed",
      hover: "#e7ebf5",
      accent: "#3d5cff",
      accentFg: "#ffffff",
      selection: "#d8e2ff",
      ring: "#3d5cff80",
    },
    editor: {
      bg: "#fbfbfe",
      fg: "#1b2230",
      lineHighlight: "#f2f4fa",
      lineNumber: "#a3adbd",
      lineNumberActive: "#5f6b7d",
      cursor: "#3d5cff",
      selection: "#d8e2ff99",
      widget: "#f6f7fb",
      indentGuide: "#e3e8f1",
    },
    syntax: {
      comment: "#8a94a6",
      keyword: "#7a3db8",
      string: "#2e7d4f",
      number: "#b25e09",
      function: "#2458d6",
      type: "#0e7490",
      variable: "#1b2230",
      constant: "#b25e09",
      operator: "#556072",
      punctuation: "#8892a2",
      tag: "#b03a5b",
      attribute: "#8a5a00",
      invalid: "#c62828",
    },
  },
};

export const DEFAULT_THEME: ThemeId = "lagon";

/** Ordre d'affichage du sélecteur (les sombres d'abord, le défaut en tête). */
export const THEME_LIST: ThemePalette[] = [
  THEMES.lagon,
  THEMES.nuit,
  THEMES.palme,
  THEMES.sable,
  THEMES.aube,
];

export function themeById(id: string | undefined): ThemePalette {
  return (id && THEMES[id as ThemeId]) || THEMES[DEFAULT_THEME];
}

/**
 * Identifiant du thème Monaco d'une palette. `defineTheme` est appelé une fois
 * par palette au chargement de `lib/monaco.ts`.
 */
export function monacoThemeId(id: ThemeId): string {
  return `motu-${id}`;
}

/**
 * Applique une palette à la fenêtre : variables CSS lues par Tailwind (voir
 * `@theme inline` dans `index.css`), `color-scheme` pour les contrôles natifs
 * (barres de défilement, champs) et attribut `data-kind` pour les rares règles
 * qui dépendent du clair/sombre.
 */
export function applyTheme(theme: ThemePalette): void {
  const root = document.documentElement;
  const vars: Record<string, string> = {
    "--motu-bg": theme.ui.bg,
    "--motu-surface": theme.ui.surface,
    "--motu-raised": theme.ui.raised,
    "--motu-fg": theme.ui.fg,
    "--motu-muted": theme.ui.muted,
    "--motu-border": theme.ui.border,
    "--motu-hover": theme.ui.hover,
    "--motu-accent": theme.ui.accent,
    "--motu-accent-fg": theme.ui.accentFg,
    "--motu-selection": theme.ui.selection,
    "--motu-ring": theme.ui.ring,
    "--motu-editor-bg": theme.editor.bg,
    "--motu-editor-fg": theme.editor.fg,
  };
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  root.dataset.kind = theme.kind;
  root.style.colorScheme = theme.kind;
}
