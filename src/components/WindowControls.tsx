import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, Minus, Square, X } from "lucide-react";
import { isTauri } from "@/lib/ipc";
import { cn } from "@/lib/utils";

// Contrôles de fenêtre maison : la fenêtre est déclarée `decorations: false`
// dans `tauri.conf.json`, comme celle d'Atoll, pour que la barre de titre porte
// la marque et le thème.

const BUTTON =
  "flex h-10 w-11 items-center justify-center text-muted-foreground transition-colors hover:bg-hover hover:text-foreground";

export function WindowControls() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!isTauri()) return;
    const window = getCurrentWindow();
    let unlisten: (() => void) | undefined;
    void window.isMaximized().then(setMaximized);
    void window
      .onResized(() => {
        void window.isMaximized().then(setMaximized);
      })
      .then((fn) => {
        unlisten = fn;
      });
    return () => unlisten?.();
  }, []);

  if (!isTauri()) return null;

  return (
    <div className="flex shrink-0 items-center">
      <button
        className={BUTTON}
        title="Réduire"
        onClick={() => void getCurrentWindow().minimize()}
      >
        <Minus className="size-3.5" />
      </button>
      <button
        className={BUTTON}
        title={maximized ? "Restaurer" : "Agrandir"}
        onClick={() => void getCurrentWindow().toggleMaximize()}
      >
        {maximized ? <Copy className="size-3" /> : <Square className="size-3" />}
      </button>
      <button
        className={cn(BUTTON, "hover:bg-red-500 hover:text-white")}
        title="Fermer"
        onClick={() => void getCurrentWindow().close()}
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
