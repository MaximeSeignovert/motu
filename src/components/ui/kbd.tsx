import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Touche affichée dans les infobulles et l'écran d'accueil (« Ctrl P »). */
export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 items-center rounded border border-border bg-background/60 px-1.5 font-sans text-[10px] leading-none font-medium tracking-wide text-muted-foreground",
        className,
      )}
    >
      {children}
    </kbd>
  );
}
