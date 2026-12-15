#!/usr/bin/env node
/**
 * Générateur des icônes Seti de Motu.
 *
 * Le thème d'icônes « Seti » est celui que VS Code embarque par défaut dans
 * l'extension `theme-seti` (icons de seti-ui, Jesse Weed, MIT). Plutôt que de
 * recopier à la main ses 383 définitions, ce script les télécharge depuis un
 * commit épinglé de microsoft/vscode et en tire :
 *
 *   - src/assets/fonts/seti.woff  la police (une icône = un glyphe de la zone
 *                                privée Unicode, rendue comme du texte) ;
 *   - src/lib/seti-data.ts        glyphes, couleurs et tables de
 *                                correspondance, en TypeScript.
 *
 * Le thème ne sert qu'en lecture : rien ici ne part dans le bundle à part les
 * deux fichiers ci-dessus. Relancer le script régénère à l'identique (la
 * source est un commit, pas une branche) ; pour suivre le Seti de VS Code, il
 * suffit de changer VSCODE_COMMIT.
 *
 * Usage : node scripts/gen-seti.mjs
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { inflateSync } from "node:zlib";

/** Commit de microsoft/vscode d'où sortent la police et le thème. */
const VSCODE_COMMIT = "d27811d4dd8ae1d3feaedf61a55dc062b43ff3f5";
const RAW = `https://raw.githubusercontent.com/microsoft/vscode/${VSCODE_COMMIT}`;
const FONT_URL = `${RAW}/extensions/theme-seti/icons/seti.woff`;
const THEME_URL = `${RAW}/extensions/theme-seti/icons/vs-seti-icon-theme.json`;

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outFont = join(root, "src", "assets", "fonts", "seti.woff");
const outData = join(root, "src", "lib", "seti-data.ts");

async function download(url) {
  const response = await fetch(url, { headers: { "User-Agent": "motu-gen-seti" } });
  if (!response.ok) throw new Error(`${response.status} sur ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

// ---------------------------------------------------------------------------
// Métriques de la police
//
// Le CSS cale le glyphe dans le carré que la mise en page lui réserve en
// décalant son encre : il faut donc savoir où Seti dessine. On lit la table
// `glyf` (WOFF 1 = tables sfnt, éventuellement compressées en zlib) pour
// mesurer le centre moyen de l'encre, en em. C'est aussi une vérification : si
// la police change de géométrie, le script le dit au lieu de laisser le CSS
// dériver silencieusement.
// ---------------------------------------------------------------------------
function measureFont(buffer) {
  if (buffer.toString("ascii", 0, 4) !== "wOFF") throw new Error("seti.woff : signature WOFF absente");

  const tableCount = buffer.readUInt16BE(12);
  const tables = {};
  for (let i = 0; i < tableCount; i++) {
    const entry = 44 + i * 20;
    const tag = buffer.toString("ascii", entry, entry + 4);
    const offset = buffer.readUInt32BE(entry + 4);
    const compressed = buffer.readUInt32BE(entry + 8);
    const original = buffer.readUInt32BE(entry + 12);
    const raw = buffer.subarray(offset, offset + compressed);
    tables[tag] = compressed < original ? inflateSync(raw) : raw;
  }

  const unitsPerEm = tables.head.readUInt16BE(18);
  const locaFormat = tables.head.readInt16BE(50);
  const glyphCount = tables.maxp.readUInt16BE(4);
  const metricsCount = tables.hhea.readUInt16BE(34);

  // cmap format 4 (plateforme 3, encodage 1) : de quoi associer un caractère
  // de la zone privée à un glyphe.
  const cmap = tables.cmap;
  const records = cmap.readUInt16BE(2);
  const glyphOf = new Map();
  for (let i = 0; i < records; i++) {
    const record = 4 + i * 8;
    if (cmap.readUInt16BE(record) !== 3 || cmap.readUInt16BE(record + 2) !== 1) continue;
    const offset = cmap.readUInt32BE(record + 4);
    if (cmap.readUInt16BE(offset) !== 4) continue;
    const segments = cmap.readUInt16BE(offset + 6) / 2;
    const endCodes = offset + 14;
    const startCodes = endCodes + segments * 2 + 2;
    const deltas = startCodes + segments * 2;
    const ranges = deltas + segments * 2;
    for (let s = 0; s < segments; s++) {
      const end = cmap.readUInt16BE(endCodes + s * 2);
      const start = cmap.readUInt16BE(startCodes + s * 2);
      const delta = cmap.readInt16BE(deltas + s * 2);
      const rangeOffset = cmap.readUInt16BE(ranges + s * 2);
      for (let char = start; char <= end && char !== 0xffff; char++) {
        let glyph;
        if (rangeOffset === 0) glyph = (char + delta) & 0xffff;
        else {
          const at = ranges + s * 2 + rangeOffset + (char - start) * 2;
          const value = cmap.readUInt16BE(at);
          glyph = value === 0 ? 0 : (value + delta) & 0xffff;
        }
        if (glyph !== 0) glyphOf.set(char, glyph);
      }
    }
    break;
  }

  const glyphOffset = (glyph) =>
    locaFormat === 0 ? tables.loca.readUInt16BE(glyph * 2) * 2 : tables.loca.readUInt32BE(glyph * 4);

  const boxes = [];
  for (const glyph of glyphOf.values()) {
    const start = glyphOffset(glyph);
    const end = glyphOffset(glyph + 1);
    if (end <= start || start === end) continue;
    boxes.push({
      xMin: tables.glyf.readInt16BE(start + 2),
      yMin: tables.glyf.readInt16BE(start + 4),
      xMax: tables.glyf.readInt16BE(start + 6),
      yMax: tables.glyf.readInt16BE(start + 8),
    });
  }
  if (boxes.length === 0) throw new Error("seti.woff : aucun glyphe mesurable");

  const mean = (pick) => boxes.reduce((sum, box) => sum + pick(box), 0) / boxes.length / unitsPerEm;

  return {
    unitsPerEm,
    glyphCount,
    metricsCount,
    mapped: glyphOf.size,
    characters: new Set(glyphOf.keys()),
    inkHeight: mean((b) => b.yMax - b.yMin),
    inkCenterX: mean((b) => (b.xMin + b.xMax) / 2),
    inkCenterY: mean((b) => (b.yMin + b.yMax) / 2),
  };
}

// ---------------------------------------------------------------------------
// Lecture du thème
// ---------------------------------------------------------------------------
const [font, theme] = await Promise.all([
  download(FONT_URL),
  download(THEME_URL).then((buffer) => JSON.parse(buffer.toString("utf8"))),
]);

const metrics = measureFont(font);

if (!theme.iconDefinitions || !theme.fileExtensions) {
  throw new Error("vs-seti-icon-theme.json : structure inattendue");
}

/** Repli du thème : `theme.file` (c'est `_default` dans le JSON de VS Code). */
const fallbackId = theme.file ?? "_default";

/**
 * `fontCharacter` est écrit comme une séquence CSS (« \E001 »), pas comme un
 * caractère : on la décode en point de code. C'est ce caractère, écrit
 * `\ue001` dans le TypeScript généré, que la police Seti dessine.
 */
function parseCharacter(value) {
  const match = /^\\([0-9a-fA-F]{1,6})$/.exec(value);
  if (!match) throw new Error(`fontCharacter inattendu : ${JSON.stringify(value)}`);
  return parseInt(match[1], 16);
}

// Définitions : une par identifiant, avec le glyphe et les deux couleurs.
// Le thème donne la variante sombre (`_rust`) et, pour les thèmes clairs, une
// jumelle suffixée `_light` — même glyphe, couleur réécrite pour un fond clair.
const definitions = new Map();
for (const [id, definition] of Object.entries(theme.iconDefinitions)) {
  if (id.endsWith("_light")) continue;
  if (!definition.fontCharacter) continue; // icône image : Seti n'en a pas ici
  const light = theme.iconDefinitions[`${id}_light`];
  definitions.set(id, {
    glyph: parseCharacter(definition.fontCharacter),
    dark: definition.fontColor,
    light: light?.fontColor ?? definition.fontColor,
  });
}

// Deux ou trois définitions du thème n'ont pas de `fontColor` : VS Code laisse
// alors la couleur du texte s'appliquer. On reprend celle de l'icône par
// défaut, ce qui garde un type homogène et un rendu stable sur les deux
// familles de thèmes.
const fallback = definitions.get(fallbackId);
if (!fallback) throw new Error("définition de repli absente");

// Couleurs : le CSS de Motu les pose telles quelles, donc hexadécimal strict.
for (const [id, definition] of definitions) {
  definition.dark ||= fallback.dark;
  definition.light ||= fallback.light;
  for (const color of [definition.dark, definition.light]) {
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
      throw new Error(`couleur inattendue pour ${id} : ${color}`);
    }
  }
}

// Chaque définition doit désigner un glyphe que la police contient vraiment :
// un caractère absent s'afficherait en carré vide, sans autre signal.
const missingGlyphs = [...definitions].filter(([, d]) => !metrics.characters.has(d.glyph));
if (missingGlyphs.length > 0) {
  throw new Error(
    `glyphes absents de seti.woff : ${missingGlyphs.map(([id]) => id).join(", ")}`,
  );
}

/** Les tables du thème, ramenées aux identifiants de base (sans `_light`). */
function associations(source) {
  const tables = {
    names: source.fileNames ?? {},
    extensions: source.fileExtensions ?? {},
    languages: source.languageIds ?? {},
  };
  const normalized = {};
  for (const [key, table] of Object.entries(tables)) {
    normalized[key] = new Map();
    for (const [name, id] of Object.entries(table)) {
      const base = id.replace(/_light$/, "");
      if (!definitions.has(base)) {
        throw new Error(`${key} « ${name} » pointe vers ${id}, absent des définitions`);
      }
      normalized[key].set(name.toLowerCase(), base);
    }
  }
  return normalized;
}

const dark = associations(theme);
const light = associations(theme.light ?? {});

// VS Code applique la table claire par-dessus la sombre, clé par clé : les
// deux doivent désigner la même définition (seule la couleur change). Si un
// jour Seti divergeait, mieux vaut le savoir ici que d'afficher le mauvais
// glyphe sur un thème clair.
for (const table of Object.keys(dark)) {
  for (const [key, id] of light[table]) {
    const reference = dark[table].get(key);
    if (reference && reference !== id) {
      throw new Error(`divergence sombre/clair sur ${table}.${key} : ${reference} ≠ ${id}`);
    }
  }
}

// On ne garde que les définitions réellement atteignables.
const referenced = new Set([fallbackId]);
for (const table of Object.values(dark)) {
  for (const id of table.values()) referenced.add(id);
}
for (const id of [...definitions.keys()]) {
  if (!referenced.has(id)) definitions.delete(id);
}

if (!definitions.has(fallbackId)) throw new Error("définition de repli absente");

// ---------------------------------------------------------------------------
// Écriture
// ---------------------------------------------------------------------------
const sortKeys = (map) =>
  [...map.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

const glyphLiteral = (glyph) => `"\\u${glyph.toString(16).padStart(4, "0")}"`;
const colorLiteral = (color) => (color ? JSON.stringify(color) : "undefined");

/** Une ligne par entrée : la clé est toujours une chaîne, la valeur un
 *  littéral déjà écrit (tableau de définition ou identifiant cité). */
function emitEntries(entries) {
  return entries.map(([key, literal]) => `  ${JSON.stringify(key)}: ${literal},`).join("\n");
}

/** Variante pour les tables de correspondance : la valeur est un identifiant. */
function emitTable(entries) {
  return emitEntries(sortKeys(entries).map(([key, id]) => [key, JSON.stringify(id)]));
}

const definitionLines = sortKeys(
  new Map(
    [...definitions.entries()]
      .filter(([id]) => id !== fallbackId)
      .map(([id, definition]) => [
        id,
        `[${glyphLiteral(definition.glyph)}, ${colorLiteral(definition.dark)}, ${colorLiteral(
          definition.light,
        )}]`,
      ]),
  ),
);

const defaultDefinition = definitions.get(fallbackId);

const source = `/**
 * Icônes du thème Seti — table GÉNÉRÉE par \`node scripts/gen-seti.mjs\`.
 * Ne pas modifier à la main : relancer le script.
 *
 * Source : microsoft/vscode @ ${VSCODE_COMMIT.slice(0, 12)}
 * (extension \`theme-seti\`, elle-même issue de seti-ui — Jesse Weed, MIT ;
 * voir NOTICE.md). La police \`seti.woff\` accompagne ce fichier.
 *
 * Police mesurée : ${metrics.glyphCount} glyphes, cadratin ${metrics.unitsPerEm}, encre de
 * ${(metrics.inkHeight * 100).toFixed(1)} % du cadratin, centrée sur (${metrics.inkCenterX.toFixed(3)} ; ${metrics.inkCenterY.toFixed(3)}) em —
 * c'est ce que compense le décalage de \`.motu-file-icon\` dans \`index.css\`.
 */

/**
 * Un glyphe Seti et ses deux couleurs : \`[glyphe, sombre, clair]\`. Le thème
 * de VS Code décline en effet chaque icône pour fond sombre et pour fond clair.
 */
export type SetiDefinition = [glyph: string, dark: string, light: string];

/** Icône de repli, quand ni le nom, ni l'extension, ni le langage ne disent
 *  quoi que ce soit (Seti dessine une simple feuille). */
export const SETI_DEFAULT: SetiDefinition = [${glyphLiteral(defaultDefinition.glyph)}, ${colorLiteral(
  defaultDefinition.dark,
)}, ${colorLiteral(defaultDefinition.light)}];

/** Définitions du thème, indexées par leur identifiant (\`_rust\`, \`_css\`…). */
export const SETI_DEFINITIONS: Record<string, SetiDefinition> = {
${emitEntries(definitionLines)}
};

/** Noms de fichiers exacts : « readme.md », « tsconfig.json », « yarn.lock »… */
export const SETI_BY_NAME: Record<string, string> = {
${emitTable(dark.names)}
};

/** Extensions, sans le point. Une clé peut contenir un point (« spec.ts ») :
 *  les suffixes sont essayés du plus long au plus court. */
export const SETI_BY_EXTENSION: Record<string, string> = {
${emitTable(dark.extensions)}
};

/** Langages, avec les identifiants de VS Code (\`shellscript\`, \`properties\`…) ;
 *  \`lib/seti.ts\` traduit ceux de Motu qui en diffèrent. */
export const SETI_BY_LANGUAGE: Record<string, string> = {
${emitTable(dark.languages)}
};
`;

await mkdir(dirname(outFont), { recursive: true });
await mkdir(dirname(outData), { recursive: true });
await writeFile(outFont, font);
await writeFile(outData, source);

const digest = createHash("sha256").update(font).digest("hex");
console.log(`Police    ${(font.length / 1024).toFixed(1)} Ko — sha256 ${digest.slice(0, 16)}…`);
console.log(
  `Métriques ${metrics.glyphCount} glyphes, encre ${(metrics.inkHeight * 100).toFixed(1)} % du cadratin, ` +
    `centre (${metrics.inkCenterX.toFixed(3)} ; ${metrics.inkCenterY.toFixed(3)}) em`,
);
console.log(
  `Tables    ${definitions.size} définitions, ${dark.names.size} noms, ` +
    `${dark.extensions.size} extensions, ${dark.languages.size} langages`,
);
console.log(`\nÉcrit :\n  ${outFont}\n  ${outData}`);
