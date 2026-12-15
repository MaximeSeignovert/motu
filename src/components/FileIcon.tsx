import { memo, type CSSProperties, type ReactNode } from "react";
import { setiIcon } from "@/lib/seti";
import { cn } from "@/lib/utils";

// Icônes de fichiers : les glyphes du thème Seti — celui que VS Code utilise
// par défaut — rendus comme du texte avec la police `seti` (voir `lib/seti.ts`
// pour la résolution). Un glyphe est un caractère : rien à charger par fichier,
// aucun décalage d'affichage quand on déplie un gros dossier ou qu'on tape dans
// Ctrl+P. C'est du rendu pur, comme la coloration Monaco.
//
// Les dossiers, eux, ne viennent pas de Seti : le thème de VS Code n'en fournit
// pas et laisse l'éditeur dessiner les siens. On garde donc le dossier maison,
// tracé sur la même grille que la marque Motu (16 × 16, trait 1.35, jointures
// arrondies) pour voisiner les icônes Lucide de l'interface.

interface FileIconProps {
  /** Chemin ou nom de fichier : l'extension décide du dessin et de la couleur. */
  path: string;
  size?: number;
  className?: string;
}

/**
 * Icône d'un fichier, résolue depuis son nom. Mémorisée : taper dans l'éditeur
 * ou replier un dossier ne redessine pas les icônes des lignes inchangées.
 *
 * Les deux couleurs que Seti donne à chaque icône (fond sombre, fond clair)
 * passent par des variables CSS, pas par `color` : `index.css` choisit selon
 * `data-kind`, donc changer de thème ne redessine aucune icône.
 */
export const FileIcon = memo(function FileIcon({ path, size = 15, className }: FileIconProps) {
  const [glyph, dark, light] = setiIcon(path);

  return (
    <span
      aria-hidden="true"
      className={cn("motu-file-icon", className)}
      style={
        {
          // La police dessine à 78 % du cadratin : un cadratin de `size` donne
          // une encre de la taille des anciens tracés (voir `index.css`).
          fontSize: size,
          width: size,
          height: size,
          "--file-ink": dark,
          "--file-ink-light": light,
        } as CSSProperties
      }
    >
      {glyph}
    </span>
  );
});

/**
 * Dossier de l'arborescence : fermé, il reste discret ; ouvert, il prend la
 * teinte d'accent du thème pour répondre au chevron.
 */
export function FolderIcon({
  open = false,
  size = 14,
  className,
}: {
  open?: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <Glyph
      size={size}
      className={className}
      style={{ color: open ? "var(--motu-accent)" : "var(--motu-muted)" }}
    >
      {open ? (
        <>
          <path d="M2.6 11.8V5.6a1.4 1.4 0 0 1 1.4-1.4h2.4l1.3 1.5h4.8" opacity="0.45" />
          <path d="M2.6 11.8 4.5 7.3a1.4 1.4 0 0 1 1.3-.9h6.5a1 1 0 0 1 1 1.3l-1.4 4a1.4 1.4 0 0 1-1.3.9H3.5a.9.9 0 0 1-.9-.8z" />
        </>
      ) : (
        <path d="M2.6 11.8V5.6a1.4 1.4 0 0 1 1.4-1.4h2.4l1.3 1.5h5.3a1.4 1.4 0 0 1 1.4 1.4v4.7a1.4 1.4 0 0 1-1.4 1.4H4a1.4 1.4 0 0 1-1.4-1.4z" />
      )}
    </Glyph>
  );
}

/** Enveloppe commune des dossiers : grille 16, trait fin, couleur posée par la
 *  teinte. */
function Glyph({
  size,
  className,
  style,
  children,
}: {
  size: number;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={style}
      className={cn("shrink-0", className)}
    >
      {children}
    </svg>
  );
}
