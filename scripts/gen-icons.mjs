// Generates the PWA icons in public/icons from the platform mark (brand blue tile with a white "i",
// the same mark as the panel sidebar). Shapes only, no font, so the output is identical everywhere.
// Usage: node scripts/gen-icons.mjs
import { mkdirSync } from "node:fs";
import sharp from "sharp";

const BRAND = "#007AFF";
const OUT = "public/icons";
mkdirSync(OUT, { recursive: true });

/** The "i" on a 100×100 grid; `scale` < 1 keeps it inside the maskable safe zone. */
function svg({ rounded, scale }) {
  const g = (v) => 50 + (v - 50) * scale;
  const s = (v) => v * scale;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="${rounded ? 22 : 0}" fill="${BRAND}"/>
  <circle cx="50" cy="${g(29)}" r="${s(8)}" fill="#fff"/>
  <rect x="${g(42.5)}" y="${g(43)}" width="${s(15)}" height="${s(36)}" rx="${s(4)}" fill="#fff"/>
</svg>`);
}

const jobs = [
  { file: "icon-192.png", size: 192, rounded: true, scale: 1 },
  { file: "icon-512.png", size: 512, rounded: true, scale: 1 },
  // Maskable: full-bleed background, mark inside the central 80% (the launcher crops the rest).
  { file: "maskable-512.png", size: 512, rounded: false, scale: 0.72 },
  // iOS rounds the corners itself.
  { file: "apple-touch-icon.png", size: 180, rounded: false, scale: 0.9 },
  { file: "favicon-32.png", size: 32, rounded: true, scale: 1 },
];

for (const job of jobs) {
  await sharp(svg(job)).resize(job.size, job.size).png({ compressionLevel: 9 }).toFile(`${OUT}/${job.file}`);
  console.log(`${OUT}/${job.file}`);
}
