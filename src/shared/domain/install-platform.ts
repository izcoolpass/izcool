/**
 * Pure rules for the "save to the phone" experience (D109). No DOM access: the caller passes the
 * user agent and the browser flags, so every branch is unit-testable.
 */
export type InstallPlatform = "ios-safari" | "ios-other" | "android" | "desktop" | "unknown";

export interface PlatformInput {
  userAgent: string;
  /** `navigator.maxTouchPoints`: iPadOS reports a Mac user agent but has a touch screen. */
  maxTouchPoints?: number;
}

/** After "Agora não" the card stays hidden for this long. */
export const INSTALL_DISMISS_DAYS = 30;
const DAY_MS = 86_400_000;

/** In-app browsers: no home-screen option at all. */
const IN_APP = /FBAN|FBAV|Instagram|Line\//i;
/** iOS Chrome/Edge/Firefox/Opera/Google app: WebKit shells without Safari's own UI. */
const IOS_OTHER_BROWSER = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|DuckDuckGo|YaBrowser/i;

function isIos(userAgent: string, maxTouchPoints: number): boolean {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return true;
  return /Macintosh/i.test(userAgent) && maxTouchPoints > 1;
}

export function detectPlatform({ userAgent, maxTouchPoints = 0 }: PlatformInput): InstallPlatform {
  const ua = userAgent.trim();
  if (!ua) return "unknown";
  if (isIos(ua, maxTouchPoints)) {
    // A WebView has no "Safari/" token either, and cannot add to the home screen.
    const safari = !IOS_OTHER_BROWSER.test(ua) && !IN_APP.test(ua) && /Safari\//i.test(ua);
    return safari ? "ios-safari" : "ios-other";
  }
  if (/Android/i.test(ua)) return "android";
  if (/Windows NT|Macintosh|X11|CrOS|Linux/i.test(ua)) return "desktop";
  return "unknown";
}

/** iOS version from "OS 16_4" (iPhone) or "Version/16.4"; null when the user agent hides it. */
export function iosVersion(userAgent: string): { major: number; minor: number } | null {
  const match = /OS (\d+)[_.](\d+)/i.exec(userAgent) ?? /Version\/(\d+)\.(\d+)/i.exec(userAgent);
  if (!match) return null;
  return { major: Number(match[1]), minor: Number(match[2]) };
}

/**
 * Only Safari could add to the home screen before iOS 16.4. A non-Safari iOS browser on an older
 * (or unknown) version, or an in-app browser, must send the person to Safari.
 */
export function iosNeedsSafari(platform: InstallPlatform, userAgent: string): boolean {
  if (platform !== "ios-other") return false;
  if (IN_APP.test(userAgent)) return true;
  const version = iosVersion(userAgent);
  if (!version) return true;
  return version.major < 16 || (version.major === 16 && version.minor < 4);
}

/** Already running from the home screen: `display-mode: standalone` or iOS `navigator.standalone`. */
export function isInstalled(flags: { standaloneMedia?: boolean; navigatorStandalone?: boolean }): boolean {
  return flags.standaloneMedia === true || flags.navigatorStandalone === true;
}

/** Reads the stored dismissal timestamp (ms since epoch); anything that is not a positive integer is ignored. */
export function parseDismissedAt(raw: string | null | undefined): number | null {
  if (!raw || !/^\d{1,15}$/.test(raw)) return null;
  const value = Number(raw);
  return value > 0 ? value : null;
}

/** True while the dismissal is recent. A timestamp from the future (clock change) is ignored. */
export function isDismissed(dismissedAt: number | null, now: number): boolean {
  if (dismissedAt === null || dismissedAt > now) return false;
  return now - dismissedAt < INSTALL_DISMISS_DAYS * DAY_MS;
}

export interface OfferInput {
  platform: InstallPlatform;
  installed: boolean;
  dismissedAt: number | null;
  now: number;
  /** Android and desktop Chrome/Edge only offer install after `beforeinstallprompt` fired. */
  hasInstallEvent: boolean;
}

export function shouldOfferInstall({ platform, installed, dismissedAt, now, hasInstallEvent }: OfferInput): boolean {
  if (installed || platform === "unknown") return false;
  if (isDismissed(dismissedAt, now)) return false;
  if (platform === "ios-safari" || platform === "ios-other") return true;
  return hasInstallEvent;
}
