#!/usr/bin/env node
/**
 * Build de production de Motu : front (Vite) puis binaire release (Cargo).
 *
 * Le piège que ce script évite : `cargo build --release` seul reste "Fresh"
 * après une modification du front. Cargo ne suit pas le contenu de `dist/`,
 * donc le binaire conserve l'ancien front embarqué par `generate_context!` et
 * l'application affiche une version périmée. On invalide donc explicitement le
 * fingerprint de la crate (mtime de `src/lib.rs`) avant de compiler : seules
 * `motu_lib` et le binaire sont reconstruits, les dépendances restent en cache.
 *
 * L'exécutable doit être libre : sous Windows, un binaire en cours d'exécution
 * ne peut pas être remplacé, et l'éditeur de liens échoue.
 *
 * Second piège : le feature Cargo `custom-protocol`. `tauri` (build.rs) pose
 * `dev = !custom_protocol`, et en mode dev `generate_context!` embarque `devUrl`
 * au lieu du front. Sans ce feature, un binaire « release » a donc l'air
 * parfait et affiche pourtant la page d'erreur de WebView2. On le passe
 * explicitement, et on vérifie après coup que le front est bien dans l'exe.
 */
import { spawnSync } from "node:child_process";
import { closeSync, openSync, readdirSync, readFileSync, statSync, utimesSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const crate = join(root, "src-tauri");
const exe = join(crate, "target", "release", process.platform === "win32" ? "motu.exe" : "motu");

const isWindows = process.platform === "win32";

/** Échappe un argument pour `cmd.exe` : ne cite que ce qui doit l'être. */
function quoteForCmd(arg) {
  return /[\s"&|<>^()%!]/.test(arg) ? `"${arg.replace(/"/g, '""')}"` : arg;
}

function run(command, args, cwd) {
  // Sous Windows, npm est un shim `npm.cmd` : il faut passer par cmd.exe (Node
  // refuse de lancer un .cmd sans interpréteur depuis la correctif de
  // CVE-2024-27980). On invoque donc cmd.exe directement plutôt que
  // `shell: true` : passer des arguments à un shell est déprécié (DEP0190) et
  // n'échappe rien.
  const [file, argv] = isWindows
    ? [
        process.env.ComSpec ?? "cmd.exe",
        ["/d", "/s", "/c", [command, ...args.map(quoteForCmd)].join(" ")],
      ]
    : [command, args];
  const result = spawnSync(file, argv, { cwd, stdio: "inherit" });
  if (result.error) {
    console.error(String(result.error));
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

/** Un binaire en cours d'exécution est verrouillé : autant le dire clairement
 *  avant de lancer une compilation de plusieurs minutes. */
function assertExecutableFree() {
  try {
    closeSync(openSync(exe, "r+"));
  } catch (error) {
    if (error.code === "ENOENT") return; // premier build : rien à remplacer
    if (["EBUSY", "EPERM", "EACCES"].includes(error.code)) {
      console.error(
        "\nMotu est en cours d'exécution : ferme l'application, puis relance le build.\n" +
          `L'exécutable est verrouillé (${exe}).`,
      );
      process.exit(1);
    }
    throw error;
  }
}

/** Un binaire de production doit contenir le front embarqué. Le test porte sur
 *  la clé des assets du bundle : `EmbeddedAssets` indexe ses fichiers par leur
 *  chemin (`assets/index-XXXX.js`), donc cette chaîne est présente dans l'exe
 *  si et seulement si l'asset y est. Sont vérifiés tous les fichiers de
 *  `dist/assets` — police Seti et polices Geist comprises : un binaire sans
 *  elles démarre mais affiche des icônes cassées, ce qui est plus difficile à
 *  diagnostiquer qu'une page d'erreur. En revanche `devUrl` figure toujours
 *  dans le binaire (elle fait partie de la config sérialisée) : la chercher
 *  donnerait un faux positif. */
function assertAssetsEmbedded() {
  const dir = join(root, "dist", "assets");
  let assets;
  try {
    assets = readdirSync(dir);
  } catch {
    return; // dist/ inattendu : le build front a déjà échoué avant
  }
  if (assets.length === 0) return;

  // Une seule lecture du binaire : il fait ~7 Mo, et on y cherche N noms.
  const binary = readFileSync(exe).toString("latin1");
  const missing = assets.filter((asset) => !binary.includes(`assets/${asset}`));
  if (missing.length > 0) {
    console.error(
      `\nLe binaire ne contient pas tout le front (${missing.length}/${assets.length} assets manquants) :\n` +
        missing.map((asset) => `  · assets/${asset}`).join("\n") +
        "\n" +
        (missing.some((asset) => asset.endsWith(".js"))
          ? "Un bundle JS manquant signifie que l'app chargerait le serveur Vite\n" +
            "(page « localhost a refusé de se connecter ») : vérifie le feature\n" +
            "`custom-protocol` dans src-tauri/Cargo.toml.\n"
          : ""),
    );
    process.exit(1);
  }
}

console.log("1/3 · Front (vite build)");
run("npm", ["run", "build"], root);

console.log("\n2/3 · Invalidation du fingerprint Rust (dist/ non suivi par cargo)");
const lib = join(crate, "src", "lib.rs");
const now = new Date();
utimesSync(lib, statSync(lib).atime, now);

assertExecutableFree();

console.log("\n3/3 · Binaire release (cargo build --release --features custom-protocol)");
// `custom-protocol` est indispensable : sans lui, `tauri` considère le build
// comme un build de dev et `generate_context!` embarque `devUrl`
// (http://localhost:1420) au lieu du front. Le binaire « release » affiche
// alors la page d'erreur de WebView2 dès que Vite ne tourne pas.
run("cargo", ["build", "--release", "--features", "custom-protocol"], crate);

assertAssetsEmbedded();

const built = statSync(exe);
console.log(`\nBinaire prêt : ${exe}`);
console.log(`  modifié le ${built.mtime.toLocaleString()} — ${(built.size / 1024 / 1024).toFixed(1)} Mo`);
console.log("  npm run install:windows — commande motu, menu Démarrer, Explorateur.");
