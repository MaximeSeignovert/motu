# Motu

Éditeur de code rapide et léger, compagnon d'Atoll : arborescence, recherche,
éditeur Monaco, contrôle de version Git avec commits, publication de versions
et mises à jour automatiques en un clic.

## Développement

```bat
npm install
npm run tauri dev
```

Build de production et installation Windows :

```bat
npm run build:app
npm run install:windows
```

`build:app` compile le front dans `dist/`, reconstruit le binaire release avec
le feature `custom-protocol` (sans lui, le binaire embarque l'URL de dev), puis
`install:windows` copie `Motu.exe` dans `%LOCALAPPDATA%\Motu`, crée la commande
`motu`, le raccourci du menu Démarrer et l'entrée « Ouvrir avec Motu ».

## Git dans Motu

- Panneau **Contrôle de version** (`Ctrl+Maj+G` ou le rail d'activité) :
  fichiers modifiés, derniers commits, fichiers d'un commit au dépliage.
- Zone de commit : message puis **Valider**. S'il y a des fichiers indexés, ils
  sont seuls validés ; sinon tout le projet est indexé avant la validation.
  Chaque fichier a son bouton d'indexation/désindexation (`+` / `−`), et
  « Tout indexer / Tout désindexer » agit sur le lot.
- **Envoyer** pousse la branche courante vers son upstream (`origin` à la
  première fois).
- Le nom de la branche, en bas à droite, ouvre la liste des branches : un clic
  bascule le dépôt (`git checkout`).

## Publier une version

Le dépôt est branché sur
[MaximeSeignovert/motu](https://github.com/MaximeSeignovert/motu).

```bat
npm run release -- patch
npm run release -- minor
npm run release -- 0.3.0
```

Le script `scripts/release.mjs` met à jour la version dans `package.json`,
`package-lock.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` et
`src-tauri/Cargo.lock`, commite `chore(release): vX.Y.Z`, pose le tag `vX.Y.Z`
et pousse `main` + le tag. Le workflow GitHub Actions
`.github/workflows/release.yml` compile alors l'installeur NSIS, le signe et
publie la release GitHub avec `latest.json`. Compter environ 16 minutes de CI
pour la première release, moins ensuite grâce au cache Rust.

## Mises à jour automatiques

Au démarrage, Motu interroge le manifeste `latest.json` de la dernière release
GitHub. Si une version plus récente existe, un point accentué apparaît sur le
bouton de mise à jour de la barre de titre (et une notification s'affiche).
Le menu affiche la version disponible et ses notes ; **Installer et
redémarrer** télécharge l'installeur signé, l'installe et relance Motu.
Vérification manuelle depuis le même menu ou la palette de commandes.

La signature est obligatoire : la clé publique est dans `tauri.conf.json`
(`plugins.updater.pubkey`), la clé privée vit hors du dépôt dans
`%USERPROFILE%\.tauri\motu.key` (mot de passe dans `motu.key.password` à côté)
et a été enregistrée comme secrets GitHub Actions
`TAURI_SIGNING_PRIVATE_KEY` et `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Conserver
cette clé : sans elle, plus aucune mise à jour ne peut être signée pour les
versions déjà installées.

Le dépôt doit rester **public** : GitHub ne sert pas les assets de release
d'un dépôt privé sans authentification, et l'updater ne peut pas en embarquer.
Pour repasser le dépôt en privé :

```bat
gh repo edit MaximeSeignovert/motu --visibility private --accept-visibility-change-consequences
```
