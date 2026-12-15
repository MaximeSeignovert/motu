import { useEffect, useRef, useState } from "react";
import { FileIcon } from "@/components/FileIcon";
import { Palette, type PaletteItem } from "@/components/Palette";
import * as ipc from "@/lib/ipc";
import { fuzzyIndices } from "@/lib/highlight";
import { basename, relativeDir } from "@/lib/paths";
import { useWorkspace } from "@/store/workspace";

/**
 * Ctrl+P : ouverture rapide d'un fichier. La liste vient de l'index Rust
 * (`find_files`), qui classe par sous-séquence — taper « ap » remonte
 * `src/App.tsx` avant `docs/appendix.md`. Seuls les 80 meilleurs résultats
 * traversent l'IPC à chaque frappe.
 */
export function QuickOpen({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<ipc.FileHit[]>([]);
  const [loading, setLoading] = useState(false);
  const project = useWorkspace((state) => state.project);
  const openFile = useWorkspace((state) => state.openFile);
  const sequence = useRef(0);

  // Chaque ouverture repart d'une liste vierge : le premier écran montre les
  // fichiers les plus accessibles (chemins courts) de tout le projet.
  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  useEffect(() => {
    if (!open || !project) {
      setHits([]);
      return;
    }
    const ticket = ++sequence.current;
    setLoading(true);
    const timer = setTimeout(() => {
      ipc
        .findFiles(query, 80)
        .then((result) => {
          if (sequence.current !== ticket) return;
          setHits(result);
          setLoading(false);
        })
        .catch((error) => {
          if (sequence.current !== ticket) return;
          setHits([]);
          setLoading(false);
          useWorkspace.getState().notify("error", String(error));
        });
    }, 45);
    return () => clearTimeout(timer);
  }, [query, open, project]);

  const items: PaletteItem[] = hits.map((hit) => {
    const name = basename(hit.rel);
    return {
      id: hit.path,
      icon: <FileIcon path={name} size={14} />,
      label: <Highlighted text={name} query={query} />,
      hint: relativeDir(hit.rel),
      run: () => void openFile(hit.path),
    };
  });

  return (
    <Palette
      open={open}
      onClose={onClose}
      placeholder="Aller à un fichier…"
      query={query}
      onQueryChange={setQuery}
      items={items}
      loading={loading}
      empty={
        project
          ? hits.length === 0 && !loading
            ? "Aucun fichier ne correspond."
            : "Aucun fichier."
          : "Ouvrez d'abord un dossier."
      }
      status={project ? `${project.files.toLocaleString("fr-FR")}` : undefined}
      footer={
        project
          ? project.truncated
            ? "Index partiel — les dossiers ignorés sont exclus"
            : project.root
          : undefined
      }
    />
  );
}

/**
 * Surlignage des caractères trouvés dans un nom de fichier. Les indices
 * viennent de la même règle de sous-séquence que Rust, mais recalculés ici : le
 * serveur ne renvoie que le chemin, pas les positions.
 */
function Highlighted({ text, query }: { text: string; query: string }) {
  const indices = fuzzyIndices(query.trim(), text);
  if (!indices || indices.length === 0) return <>{text}</>;
  const marked = new Set(indices);
  return (
    <>
      {Array.from({ length: text.length }, (_, index) =>
        marked.has(index) ? (
          <span key={index} className="font-semibold text-accent">
            {text[index]}
          </span>
        ) : (
          <span key={index}>{text[index]}</span>
        ),
      )}
    </>
  );
}
