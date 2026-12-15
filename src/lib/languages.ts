// Correspondance extension → langage Monaco et libellé lisible (barre d'état,
// recherche). Monaco embarque les grammaires « basic-languages » (Monarch) : la
// coloration est locale, sans serveur de langage ni worker d'analyse — c'est ce
// qui la rend instantanée. Les icônes, elles, viennent de `lib/seti.ts`.

interface LanguageInfo {
  id: string;
  label: string;
}

const BY_EXTENSION: Record<string, LanguageInfo> = {
  rs: { id: "rust", label: "Rust" },
  ts: { id: "typescript", label: "TypeScript" },
  tsx: { id: "typescript", label: "TypeScript React" },
  mts: { id: "typescript", label: "TypeScript" },
  cts: { id: "typescript", label: "TypeScript" },
  js: { id: "javascript", label: "JavaScript" },
  jsx: { id: "javascript", label: "JavaScript React" },
  mjs: { id: "javascript", label: "JavaScript" },
  cjs: { id: "javascript", label: "JavaScript" },
  json: { id: "json", label: "JSON" },
  jsonc: { id: "json", label: "JSON" },
  md: { id: "markdown", label: "Markdown" },
  mdx: { id: "markdown", label: "MDX" },
  css: { id: "css", label: "CSS" },
  scss: { id: "scss", label: "SCSS" },
  less: { id: "less", label: "Less" },
  html: { id: "html", label: "HTML" },
  htm: { id: "html", label: "HTML" },
  vue: { id: "html", label: "Vue" },
  svelte: { id: "html", label: "Svelte" },
  xml: { id: "xml", label: "XML" },
  svg: { id: "xml", label: "SVG" },
  xaml: { id: "xml", label: "XAML" },
  plist: { id: "xml", label: "Property List" },
  go: { id: "go", label: "Go" },
  py: { id: "python", label: "Python" },
  pyi: { id: "python", label: "Python" },
  java: { id: "java", label: "Java" },
  kt: { id: "kotlin", label: "Kotlin" },
  kts: { id: "kotlin", label: "Kotlin" },
  cs: { id: "csharp", label: "C#" },
  php: { id: "php", label: "PHP" },
  rb: { id: "ruby", label: "Ruby" },
  swift: { id: "swift", label: "Swift" },
  c: { id: "cpp", label: "C" },
  h: { id: "cpp", label: "C" },
  cpp: { id: "cpp", label: "C++" },
  cc: { id: "cpp", label: "C++" },
  cxx: { id: "cpp", label: "C++" },
  hpp: { id: "cpp", label: "C++" },
  hh: { id: "cpp", label: "C++" },
  m: { id: "cpp", label: "Objective-C" },
  mm: { id: "cpp", label: "Objective-C++" },
  sql: { id: "sql", label: "SQL" },
  sh: { id: "shell", label: "Shell" },
  bash: { id: "shell", label: "Bash" },
  zsh: { id: "shell", label: "Zsh" },
  ps1: { id: "powershell", label: "PowerShell" },
  psm1: { id: "powershell", label: "PowerShell" },
  bat: { id: "bat", label: "Batch" },
  cmd: { id: "bat", label: "Batch" },
  yml: { id: "yaml", label: "YAML" },
  yaml: { id: "yaml", label: "YAML" },
  toml: { id: "ini", label: "TOML" },
  ini: { id: "ini", label: "INI" },
  env: { id: "ini", label: "Variables" },
  cfg: { id: "ini", label: "Configuration" },
  conf: { id: "ini", label: "Configuration" },
  lua: { id: "lua", label: "Lua" },
  r: { id: "r", label: "R" },
  dart: { id: "dart", label: "Dart" },
  graphql: { id: "graphql", label: "GraphQL" },
  gql: { id: "graphql", label: "GraphQL" },
  proto: { id: "protobuf", label: "Protobuf" },
  scala: { id: "scala", label: "Scala" },
  clj: { id: "clojure", label: "Clojure" },
  cljs: { id: "clojure", label: "Clojure" },
  ex: { id: "elixir", label: "Elixir" },
  exs: { id: "elixir", label: "Elixir" },
  hs: { id: "plaintext", label: "Haskell" },
  zig: { id: "plaintext", label: "Zig" },
  txt: { id: "plaintext", label: "Texte" },

  // Fichiers non textuels : Monaco affiche « aperçu indisponible », mais
  // l'icône doit dire d'un coup d'œil de quoi il s'agit dans l'arborescence.
  png: { id: "plaintext", label: "Image" },
  jpg: { id: "plaintext", label: "Image" },
  jpeg: { id: "plaintext", label: "Image" },
  gif: { id: "plaintext", label: "Image" },
  webp: { id: "plaintext", label: "Image" },
  avif: { id: "plaintext", label: "Image" },
  ico: { id: "plaintext", label: "Icône" },
  bmp: { id: "plaintext", label: "Image" },
  zip: { id: "plaintext", label: "Archive" },
  tar: { id: "plaintext", label: "Archive" },
  gz: { id: "plaintext", label: "Archive" },
  tgz: { id: "plaintext", label: "Archive" },
  xz: { id: "plaintext", label: "Archive" },
  bz2: { id: "plaintext", label: "Archive" },
  "7z": { id: "plaintext", label: "Archive" },
  rar: { id: "plaintext", label: "Archive" },
  pdf: { id: "plaintext", label: "PDF" },
  woff: { id: "plaintext", label: "Police" },
  woff2: { id: "plaintext", label: "Police" },
  ttf: { id: "plaintext", label: "Police" },
  otf: { id: "plaintext", label: "Police" },
  eot: { id: "plaintext", label: "Police" },
  lock: { id: "plaintext", label: "Verrou" },
};

const BY_NAME: Record<string, LanguageInfo> = {
  dockerfile: { id: "dockerfile", label: "Dockerfile" },
  "docker-compose.yml": { id: "yaml", label: "Docker Compose" },
  makefile: { id: "plaintext", label: "Makefile" },
  ".gitignore": { id: "plaintext", label: "Git ignore" },
  ".gitattributes": { id: "plaintext", label: "Git attributes" },
  ".gitmodules": { id: "ini", label: "Git modules" },
  ".editorconfig": { id: "ini", label: "EditorConfig" },
  "cargo.lock": { id: "ini", label: "Cargo lock" },
  "package-lock.json": { id: "json", label: "JSON" },
  "pnpm-lock.yaml": { id: "yaml", label: "YAML" },
  "yarn.lock": { id: "yaml", label: "Yarn lock" },
  "tauri.conf.json": { id: "json", label: "JSON" },
  license: { id: "plaintext", label: "Licence" },
  licence: { id: "plaintext", label: "Licence" },
  copying: { id: "plaintext", label: "Licence" },
};

const FALLBACK: LanguageInfo = { id: "plaintext", label: "Texte brut" };

function infoFor(path: string): LanguageInfo {
  const name = (path.split(/[\\/]/).pop() ?? "").toLowerCase();
  const byName = BY_NAME[name];
  if (byName) return byName;
  if (name.startsWith("dockerfile")) return BY_NAME.dockerfile;
  if (name.startsWith("makefile")) return BY_NAME.makefile;
  if (name.startsWith("readme")) return BY_EXTENSION.md;
  const dot = name.lastIndexOf(".");
  const ext = dot >= 0 ? name.slice(dot + 1) : "";
  return BY_EXTENSION[ext] ?? FALLBACK;
}

/** Identifiant de langage Monaco (`plaintext` si l'extension est inconnue). */
export function languageFor(path: string): string {
  return infoFor(path).id;
}

/** Libellé affiché dans la barre d'état (`Rust`, `TypeScript`…). */
export function languageLabel(path: string): string {
  return infoFor(path).label;
}
