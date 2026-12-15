#!/usr/bin/env node
/**
 * Publie une nouvelle version de Motu.
 *
 *   npm run release -- 0.2.1
 *   npm run release -- patch        (ou minor, major)
 *
 * Le script met à jour la version partout (package.json, package-lock.json,
 * tauri.conf.json, Cargo.toml, Cargo.lock), commite « chore(release): vX.Y.Z »,
 * pose le tag annoté vX.Y.Z et pousse main + tag. Le workflow GitHub Actions
 * `.github/workflows/release.yml` prend alors le relais : il compile
 * l'installeur NSIS, le signe avec la clé de l'updater et publie la release
 * avec `latest.json` — le fichier que Motu installé interroge pour proposer la
 * mise à jour en un clic.
 *
 * Prérequis : arbre de travail propre, branche `main`, accès push à origin.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function fail(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

function git(args, options = {}) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", ...options });
}

function read(relative) {
  return readFileSync(join(root, relative), "utf8");
}

function write(relative, content) {
  writeFileSync(join(root, relative), content, "utf8");
}

function updateJson(relative, mutate) {
  const data = JSON.parse(read(relative));
  mutate(data);
  write(relative, JSON.stringify(data, null, 2) + "\n");
}

function nextVersion(current, spec) {
  const wanted = String(spec ?? "").replace(/^v/, "").trim();
  if (!wanted) fail("Usage : npm run release -- <x.y.z | patch | minor | major>");
  if (["major", "minor", "patch"].includes(wanted)) {
    const [major, minor, patch] = current.split(".").map(Number);
    if (wanted === "major") return `${major + 1}.0.0`;
    if (wanted === "minor") return `${major}.${minor + 1}.0`;
    return `${major}.${minor}.${patch + 1}`;
  }
  if (!/^\d+\.\d+\.\d+$/.test(wanted)) {
    fail(`Version invalide : « ${spec} » (attendu : x.y.z, patch, minor ou major).`);
  }
  return wanted;
}

// --- Vérifications ---------------------------------------------------------

const spec = process.argv[2];
const current = JSON.parse(read("package.json")).version;
const next = nextVersion(current, spec);

if (next === current) fail(`La version ${next} est déjà celle du projet.`);

const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]).trim();
if (branch !== "main") {
  fail(`Les releases partent de « main » (branche active : ${branch}).`);
}

const dirty = git(["status", "--porcelain"]).trim();
if (dirty) {
  fail(
    "L'arbre de travail n'est pas propre : commitez ou remisez vos changements avant de publier.\n\n" +
      dirty,
  );
}

if (git(["tag", "--list", `v${next}`]).trim()) {
  fail(`Le tag v${next} existe déjà.`);
}

if (git(["remote"]).split(/\r?\n/).map((line) => line.trim()).filter(Boolean).length === 0) {
  fail("Aucun remote : ajoutez origin (git remote add origin <url>).");
}

// --- Mise à jour des versions ----------------------------------------------

updateJson("package.json", (data) => {
  data.version = next;
});

updateJson("package-lock.json", (data) => {
  data.version = next;
  if (data.packages?.[""]) data.packages[""].version = next;
});

updateJson("src-tauri/tauri.conf.json", (data) => {
  data.version = next;
});

{
  const toml = read("src-tauri/Cargo.toml");
  const start = toml.indexOf("[package]");
  const stop = toml.indexOf("\n[", start + 1);
  const end = stop === -1 ? toml.length : stop;
  const block = toml.slice(start, end);
  const replaced = block.replace(/^version = "[^"]*"$/m, `version = "${next}"`);
  if (replaced === block) fail("Impossible de trouver la version dans src-tauri/Cargo.toml.");
  write("src-tauri/Cargo.toml", toml.slice(0, start) + replaced + toml.slice(end));
}

{
  const lock = read("src-tauri/Cargo.lock");
  const pattern = /(\[\[package\]\]\r?\nname = "motu"\r?\nversion = ")[^"]+(")/;
  if (!pattern.test(lock)) fail("Impossible de trouver le paquet motu dans src-tauri/Cargo.lock.");
  write("src-tauri/Cargo.lock", lock.replace(pattern, `$1${next}$2`));
}

// --- Commit, tag, push -----------------------------------------------------

const files = [
  "package.json",
  "package-lock.json",
  "src-tauri/tauri.conf.json",
  "src-tauri/Cargo.toml",
  "src-tauri/Cargo.lock",
];

console.log(`\n${current} → ${next}\n`);
git(["add", ...files]);
git(["commit", "-m", `chore(release): v${next}`]);
git(["tag", "-a", `v${next}`, "-m", `Motu v${next}`]);
git(["push", "origin", "main"], { stdio: "inherit" });
git(["push", "origin", `v${next}`], { stdio: "inherit" });

const repository = "https://github.com/MaximeSeignovert/motu";
console.log(`\nTag v${next} poussé.`);
console.log(`  Release : ${repository}/releases/tag/v${next}`);
console.log(`  Actions : ${repository}/actions`);
console.log(
  "\nGitHub Actions compile et publie la release signée ; le bouton de mise à jour de Motu la proposera dès qu'elle sera en ligne.",
);
