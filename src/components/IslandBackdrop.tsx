import { useEffect, useRef } from "react";
import { themeById } from "@/lib/themes";
import { useSettings } from "@/store/settings";

// Décor de l'écran d'accueil : un atoll dessiné puis **tramé** en 1 bit, comme
// le fond de la console d'Atoll. Le calcul se fait sur une grille de 4 px CSS
// (quelques dizaines de milliers de cellules), pas sur la résolution réelle :
// le canvas est ensuite étiré sans lissage, ce qui donne la trame.

const BAYER = [
  [0, 32, 8, 40, 2, 34, 10, 42],
  [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38],
  [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41],
  [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37],
  [63, 31, 55, 23, 61, 29, 53, 21],
];

const CELL = 4;

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "").trim();
  const full =
    value.length === 3
      ? value
          .split("")
          .map((char) => char + char)
          .join("")
      : value.slice(0, 6);
  const int = Number.parseInt(full, 16);
  if (Number.isNaN(int)) return [87, 214, 200];
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

/**
 * Lumière de la scène en un point normalisé (0..1). La forme est déterministe :
 * aucun tirage au hasard, donc aucun scintillement d'un rendu à l'autre.
 */
function luminance(nx: number, ny: number): number {
  // Eau : plus sombre en bas, avec une ondulation lente.
  let value = 0.14 + 0.2 * (1 - ny) + 0.025 * Math.sin(nx * 9 + ny * 4);

  // L'anneau de récif, vue de dessus : un cercle un peu écrasé.
  const dx = (nx - 0.5) * 2.1;
  const dy = ny - 0.5;
  const radius = Math.hypot(dx, dy);
  if (radius < 0.3) {
    value = 0.07 + 0.06 * (1 - radius / 0.3); // lagon
  } else if (radius < 0.375) {
    // Récif : la lumière baisse vers l'extérieur, la crête est plus dense.
    const t = (radius - 0.3) / 0.075;
    value = 0.55 + 0.34 * Math.sin(Math.PI * t);
  }

  // Les motus : deux îlots posés sur le récif.
  const isletA = Math.hypot((nx - 0.665) * 3.4, (ny - 0.405) * 2.6);
  if (isletA < 0.075) value = 0.95;
  const isletB = Math.hypot((nx - 0.345) * 4.6, (ny - 0.665) * 3.4);
  if (isletB < 0.055) value = 0.8;

  // Traînée d'écume au-dessus du récif.
  const wake = Math.hypot((nx - 0.5) * 6, ny - 0.18);
  if (wake < 0.08) value = Math.max(value, 0.45);

  return Math.min(1, Math.max(0, value));
}

/**
 * Fond tramé de l'écran d'accueil. Il suit la teinte d'accent du thème et se
 * redessine au redimensionnement (avec un délai, pour ne pas recalculer à chaque
 * pixel de glissement).
 */
export function IslandBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useSettings((state) => state.theme);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const draw = () => {
      const width = Math.max(1, Math.ceil(window.innerWidth / CELL));
      const height = Math.max(1, Math.ceil(window.innerHeight / CELL));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;

      const context = canvas.getContext("2d");
      if (!context) return;
      const image = context.createImageData(width, height);
      const data = image.data;
      const [red, green, blue] = hexToRgb(themeById(theme).ui.accent);

      for (let y = 0; y < height; y += 1) {
        const ny = y / height;
        for (let x = 0; x < width; x += 1) {
          const nx = x / width;
          const value = luminance(nx, ny);
          // Seuil de Bayer : la densité de points suit la lumière.
          const on = value * 63 > BAYER[y % 8][x % 8];
          if (!on) continue;
          const offset = (y * width + x) * 4;
          data[offset] = red;
          data[offset + 1] = green;
          data[offset + 2] = blue;
          data[offset + 3] = Math.round(10 + 46 * value);
        }
      }
      context.putImageData(image, 0, 0);
    };

    draw();
    const onResize = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(draw, 180);
    };
    window.addEventListener("resize", onResize);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-80"
      style={{ imageRendering: "pixelated" }}
    />
  );
}
