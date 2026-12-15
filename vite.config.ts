import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import process from "node:process";

const host = process.env.TAURI_DEV_HOST;

/**
 * Motu ne fait que de la **coloration** : aucun service de langage. Or Monaco
 * embarque par défaut les services TypeScript, CSS, HTML et JSON — leurs
 * workers pèsent ~9 Mo et, surtout, le service TypeScript démarre une analyse
 * (diagnostics, complétions) dès qu'un fichier `.ts` est ouvert. C'est
 * exactement ce que ce projet ne veut pas.
 *
 * Ce plugin remplace les quatre modules d'enregistrement par un module vide :
 * les grammaires Monarch (`languages/definitions/`) restent, les analyseurs
 * disparaissent. Vérifié au build : plus aucun `ts.worker` dans `dist/assets`.
 */
function withoutMonacoLanguageServices(): Plugin {
  const pattern = /\/languages\/features\/(?:css|html|json|typescript)\/register\.js$/;
  const EMPTY = "\0motu:empty-monaco-service";

  return {
    name: "motu:without-monaco-language-services",
    enforce: "pre",
    resolveId(source, importer) {
      if (!importer?.includes("monaco-editor")) return null;
      return pattern.test(source) ? EMPTY : null;
    },
    load(id) {
      return id === EMPTY ? "export {};" : null;
    },
  };
}

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [react(), tailwindcss(), withoutMonacoLanguageServices()],

  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },

  // Monaco pèse plusieurs mégaoctets : le découper en son propre chunk évite de
  // invalider tout le bundle à chaque retouche d'un composant. Vite 8 (rolldown)
  // attend une fonction, pas un objet.
  build: {
    target: "es2021",
    chunkSizeWarningLimit: 4096,
    rollupOptions: {
      output: {
        manualChunks(id) {
          return id.includes("monaco-editor") ? "monaco" : undefined;
        },
      },
    },
  },

  // Options Vite propres à Tauri (dev et build).
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
}));
