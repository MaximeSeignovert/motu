import { cn } from "@/lib/utils";

/**
 * Marque de Motu : un atoll vu de dessus — l'anneau de récif, et l'îlot posé
 * dans le lagon. Elle sert de logo dans la barre de titre, de l'écran d'accueil
 * et de l'état vide de l'éditeur, avec la teinte d'accent du thème.
 */
export function MotuMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("size-5", className)}
    >
      <circle cx="12" cy="12" r="8.75" stroke="currentColor" strokeWidth="1.35" opacity="0.5" />
      <path
        d="M12 3.25a8.75 8.75 0 0 1 7.6 4.4"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <path
        d="M4.4 16.9A8.75 8.75 0 0 0 12 20.75"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        opacity="0.75"
      />
      <circle cx="13.4" cy="10.3" r="2.6" fill="currentColor" opacity="0.9" />
      <circle cx="7.7" cy="14.6" r="1.1" fill="currentColor" opacity="0.65" />
    </svg>
  );
}

/** Infobulle standard d'un contrôle : libellé + raccourci, sur deux niveaux. */
export function TipLabel({ label, shortcut }: { label: string; shortcut?: string }) {
  return (
    <span className="flex items-center gap-2">
      <span>{label}</span>
      {shortcut && (
        <span className="rounded border border-border/80 bg-background/40 px-1 py-0.5 text-[10px] tracking-wide text-muted-foreground">
          {shortcut}
        </span>
      )}
    </span>
  );
}
