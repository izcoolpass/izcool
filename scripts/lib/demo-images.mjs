// Fictitious images for the demo seed (D122): portraits (a flat silhouette, never a real face) and
// logos (a simple geometric mark). No text is drawn, so the output never depends on system fonts.
//
// They go through the SAME sharp calls as the app's server pipeline, because scripts cannot import
// TypeScript: keep these in step with src/shared/infrastructure/image/portrait.ts (`toPortraitWebp`,
// 800x1000 "cover" + attention, WebP quality 82) and logo.ts (`toLogoWebp`, 256x256 "contain" on a
// transparent square, WebP quality 90 / alpha 100). Sizes mirror PHOTO_OUTPUT, LOGO_OUTPUT and
// PARTNER_LOGO_OUTPUT. The drawing is first rendered to PNG, the same kind of upload the app accepts.
import sharp from "sharp";

export const PORTRAIT_OUTPUT = { width: 800, height: 1000 };
export const LOGO_OUTPUT = 256;

const BACKGROUNDS = ["#C9D8EC", "#D6E6D8", "#F0DDC8", "#E3D5EC", "#F2D4D4", "#D3E7E9", "#EBE5C6", "#DDDDE8"];
const SKINS = ["#F1C9A5", "#D9A47A", "#B97C55", "#8D5A3B", "#6B4128", "#E8B993"];
const HAIRS = ["#2B1B12", "#4A2C1A", "#1C1C1C", "#7A4A25", "#A9732F", "#5B5B5B"];
const SHIRTS = ["#1B5FAA", "#117A65", "#8E3B6B", "#C26A1A", "#3B4A6B", "#7A2E2E"];

/** SVG of a head-and-shoulders silhouette; `n` picks the colours and the hair style. */
function portraitSvg(n) {
  const bg = BACKGROUNDS[n % BACKGROUNDS.length];
  const skin = SKINS[(n * 3 + 1) % SKINS.length];
  const hair = HAIRS[(n * 5 + 2) % HAIRS.length];
  const shirt = SHIRTS[(n * 7 + 3) % SHIRTS.length];
  const long = n % 3 === 0;
  const hairShape = long
    ? `<path d="M270 470 C250 250 330 190 400 190 C470 190 550 250 530 470 C520 560 490 600 470 610 L330 610 C310 600 280 560 270 470 Z" fill="${hair}"/>`
    : `<path d="M300 400 C290 270 340 215 400 215 C460 215 510 270 500 400 C470 340 330 340 300 400 Z" fill="${hair}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PORTRAIT_OUTPUT.width}" height="${PORTRAIT_OUTPUT.height}" viewBox="0 0 800 1000">
  <rect width="800" height="1000" fill="${bg}"/>
  ${long ? hairShape : ""}
  <path d="M110 1000 C110 790 250 700 400 700 C550 700 690 790 690 1000 Z" fill="${shirt}"/>
  <rect x="352" y="610" width="96" height="110" rx="40" fill="${skin}"/>
  <ellipse cx="400" cy="470" rx="130" ry="158" fill="${skin}"/>
  ${long ? "" : hairShape}
</svg>`;
}

const mark = (body, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect x="16" y="16" width="480" height="480" rx="104" fill="${bg}"/>${body}</svg>`;

/** Simple marks, one per fictitious school or store (keys match DEMO_STORES and the school keys). */
const LOGO_MARKS = {
  centro: (c) => mark(`<path d="M256 120 L416 200 L256 280 L96 200 Z" fill="#fff"/><path d="M168 250 V318 C168 350 344 350 344 318 V250 L256 296 Z" fill="#fff"/><rect x="404" y="204" width="14" height="116" rx="7" fill="#fff"/>`, c),
  jardins: (c) => mark(`<path d="M256 380 V230" stroke="#fff" stroke-width="22" stroke-linecap="round"/><path d="M256 250 C190 250 150 200 150 140 C220 140 256 190 256 250 Z" fill="#fff"/><path d="M256 290 C320 290 362 244 362 190 C296 190 256 236 256 290 Z" fill="#fff"/>`, c),
  cafe: (c) => mark(`<path d="M120 200 H340 V300 C340 350 300 390 250 390 H210 C160 390 120 350 120 300 Z" fill="#fff"/><path d="M340 230 H372 C398 230 398 320 366 320 H340" fill="none" stroke="#fff" stroke-width="24"/><path d="M190 160 C170 130 210 120 190 90 M250 160 C230 130 270 120 250 90" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round"/>`, c),
  livraria: (c) => mark(`<path d="M256 150 C210 120 150 120 110 140 V370 C150 350 210 350 256 380 C302 350 362 350 402 370 V140 C362 120 302 120 256 150 Z" fill="#fff"/><path d="M256 150 V380" stroke="${c}" stroke-width="14"/>`, c),
  burger: (c) => mark(`<path d="M120 250 C120 170 190 130 256 130 C322 130 392 170 392 250 Z" fill="#fff"/><rect x="110" y="276" width="292" height="36" rx="18" fill="#fff"/><path d="M120 340 H392 C392 380 360 392 330 392 H182 C152 392 120 380 120 340 Z" fill="#fff"/>`, c),
  academia: (c) => mark(`<rect x="150" y="238" width="212" height="36" rx="12" fill="#fff"/><rect x="110" y="190" width="48" height="132" rx="14" fill="#fff"/><rect x="354" y="190" width="48" height="132" rx="14" fill="#fff"/><rect x="72" y="222" width="40" height="68" rx="12" fill="#fff"/><rect x="400" y="222" width="40" height="68" rx="12" fill="#fff"/>`, c),
  studio: (c) => mark(`<circle cx="190" cy="340" r="52" fill="none" stroke="#fff" stroke-width="24"/><circle cx="322" cy="340" r="52" fill="none" stroke="#fff" stroke-width="24"/><path d="M214 296 L352 120 M298 296 L160 120" stroke="#fff" stroke-width="24" stroke-linecap="round"/>`, c),
  cinema: (c) => mark(`<rect x="110" y="200" width="292" height="190" rx="22" fill="#fff"/><path d="M110 200 L150 120 H210 L170 200 Z M230 200 L270 120 H330 L290 200 Z M350 200 L390 120 H402 V200 Z" fill="#fff"/><path d="M226 262 L306 296 L226 330 Z" fill="${c}"/>`, c),
};

export const LOGO_COLORS = { centro: "#1B5FAA", jardins: "#117A65", cafe: "#8A4B2A", livraria: "#7A2E4E", burger: "#B5472A", academia: "#2F4A7A", studio: "#8E3B6B", cinema: "#3B3A8A" };

const SOURCE_LIMIT = { limitInputPixels: 16_000_000, failOn: "error", autoOrient: true, animated: false };

/** A fictitious portrait as WebP bytes, produced exactly like `toPortraitWebp` does. */
export async function portraitWebp(n) {
  const png = await sharp(Buffer.from(portraitSvg(n))).png().toBuffer();
  return sharp(png, SOURCE_LIMIT)
    .resize(PORTRAIT_OUTPUT.width, PORTRAIT_OUTPUT.height, { fit: "cover", position: sharp.strategy.attention })
    .webp({ quality: 82 })
    .toBuffer();
}

/** A fictitious logo as WebP bytes (256x256, transparent corners), produced exactly like `toLogoWebp` does. */
export async function logoWebp(key) {
  const draw = LOGO_MARKS[key];
  if (!draw) throw new Error(`no demo logo for ${key}`);
  const png = await sharp(Buffer.from(draw(LOGO_COLORS[key]))).png().toBuffer();
  return sharp(png, SOURCE_LIMIT)
    .resize(LOGO_OUTPUT, LOGO_OUTPUT, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 90, alphaQuality: 100 })
    .toBuffer();
}
