import { ask } from "@tauri-apps/plugin-dialog";
import { isTauri } from "./ipc";

/**
 * Confirmation native (plugin dialog) avec repli sur `window.confirm` hors Tauri
 * (dev au navigateur). Renvoie `true` si l'utilisateur accepte.
 */
export async function confirmAction(message: string, title = "Motu"): Promise<boolean> {
  if (!isTauri()) return window.confirm(message);
  try {
    return await ask(message, { title, kind: "warning" });
  } catch {
    return window.confirm(message);
  }
}
