import * as React from "react";
import { cn } from "@/lib/utils";

// Bouton de Motu : une seule primitive, cinq variantes, aucune dépendance de
// variantes (une simple table de classes suffit et reste lisible).

type Variant = "default" | "accent" | "ghost" | "outline" | "danger";
type Size = "sm" | "md" | "lg" | "icon" | "icon-sm";

const VARIANTS: Record<Variant, string> = {
  default: "border border-border bg-raised text-foreground hover:bg-hover",
  accent: "bg-accent text-accent-foreground hover:bg-accent/90",
  ghost: "text-muted-foreground hover:bg-hover hover:text-foreground",
  outline: "border border-border text-foreground hover:bg-hover",
  danger: "border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20",
};

const SIZES: Record<Size, string> = {
  sm: "h-7 gap-1.5 rounded-md px-2.5 text-xs",
  md: "h-8 gap-1.5 rounded-md px-3 text-sm",
  lg: "h-9 gap-2 rounded-lg px-4 text-sm",
  icon: "size-8 rounded-md",
  "icon-sm": "size-7 rounded-md",
};

export interface ButtonProps extends React.ComponentProps<"button"> {
  variant?: Variant;
  size?: Size;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "ghost", size = "md", type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      data-slot="button"
      className={cn(
        "inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-colors outline-none select-none",
        "focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-1 focus-visible:ring-offset-background",
        "disabled:pointer-events-none disabled:opacity-45",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
});
