import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { TooltipProvider } from "@/components/ui/tooltip";
import { applyTheme, themeById } from "@/lib/themes";
import { useSettings } from "@/store/settings";
import "./index.css";

// Le thème est posé **avant** le premier rendu : pas de flash de la palette par
// défaut quand l'utilisateur a choisi Sable ou Aube.
applyTheme(themeById(useSettings.getState().theme));

// Le provider d'infobulles est unique et vit ici : c'est lui qui porte le délai
// d'ouverture, partagé par tous les boutons de la fenêtre.
ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <TooltipProvider>
      <App />
    </TooltipProvider>
  </React.StrictMode>,
);
