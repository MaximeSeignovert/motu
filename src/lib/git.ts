// Correspondances d'affichage pour Git : libellé et couleur d'un statut de
// fichier, lecture des décorations de commit (`%D` de `git log`).

/** Libellé français d'une lettre de statut renvoyée par Rust. */
export function statusLabel(status: string): string {
  switch (status) {
    case "M":
      return "Modifié";
    case "A":
      return "Ajouté";
    case "D":
      return "Supprimé";
    case "R":
      return "Renommé";
    case "C":
      return "Copié";
    case "T":
      return "Type modifié";
    case "U":
      return "Non suivi";
    case "!":
      return "Conflit";
    default:
      return status;
  }
}

/** Classe de couleur de la lettre de statut (les teintes suivent la DA). */
export function statusTone(status: string): string {
  switch (status) {
    case "A":
    case "U":
      return "text-emerald-400";
    case "D":
    case "!":
      return "text-red-400";
    case "R":
    case "C":
      return "text-sky-400";
    case "T":
      return "text-violet-400";
    default:
      return "text-amber-400";
  }
}

export interface CommitRef {
  label: string;
  kind: "head" | "branch" | "tag" | "remote";
}

/**
 * Décorations d'un commit : `HEAD -> main, origin/main, tag: v1.2`. Ce que git
 * désigne par `HEAD ->` est la branche courante ; le reste se range selon la
 * forme du nom (étiquette, distante ou locale).
 */
export function parseRefs(raw: string): CommitRef[] {
  const refs: CommitRef[] = [];
  for (const part of raw.split(",")) {
    let value = part.trim();
    if (!value) continue;
    let head = false;
    if (value.includes(" -> ")) {
      value = value.slice(value.indexOf(" -> ") + 4).trim();
      head = !value.includes("/");
    }
    if (value.startsWith("tag: ")) {
      refs.push({ label: value.slice(5), kind: "tag" });
    } else if (head) {
      refs.push({ label: value, kind: "head" });
    } else if (value.includes("/")) {
      refs.push({ label: value, kind: "remote" });
    } else if (value === "HEAD") {
      refs.push({ label: value, kind: "head" });
    } else {
      refs.push({ label: value, kind: "branch" });
    }
  }
  return refs;
}
