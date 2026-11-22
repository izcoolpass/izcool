import localFont from "next/font/local";

// Vendored latin variable fonts (SIL OFL, see _fonts/): the build never fetches from Google, so a
// Google Fonts hiccup cannot fail CI, and nothing is requested at runtime (CSP font-src 'self').
export const inter = localFont({
  src: "./_fonts/inter-latin.woff2",
  weight: "400 800",
  style: "normal",
  display: "swap",
  variable: "--font-inter",
});

export const jetbrainsMono = localFont({
  src: "./_fonts/jetbrains-mono-latin.woff2",
  weight: "400 700",
  style: "normal",
  display: "swap",
  variable: "--font-jetbrains",
});

// Brand display face (SIL OFL, Outfit by The Outfit Project Authors): headings, numbers and buttons.
export const outfit = localFont({
  src: "./_fonts/outfit-variable.ttf",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-outfit",
});
