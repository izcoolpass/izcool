import { describe, expect, it } from "vitest";
import {
  detectPlatform,
  INSTALL_DISMISS_DAYS,
  iosNeedsSafari,
  iosVersion,
  isDismissed,
  isInstalled,
  parseDismissedAt,
  shouldOfferInstall,
} from "@/shared/domain/install-platform";

const UA = {
  iphoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  iphoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.88 Mobile/15E148 Safari/604.1",
  iphoneChromeOld: "Mozilla/5.0 (iPhone; CPU iPhone OS 15_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/110.0 Mobile/15E148 Safari/604.1",
  iphoneEdge: "Mozilla/5.0 (iPhone; CPU iPhone OS 16_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) EdgiOS/120.0 Version/16.0 Mobile/15E148 Safari/604.1",
  iphoneInstagram: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 320.0",
  ipadDesktopMode: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
  androidChrome: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
  windowsEdge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0",
};
const DAY = 86_400_000;
const NOW = 1_800_000_000_000;

describe("detectPlatform", () => {
  it("tells iOS Safari from other iOS browsers", () => {
    expect(detectPlatform({ userAgent: UA.iphoneSafari })).toBe("ios-safari");
    expect(detectPlatform({ userAgent: UA.iphoneChrome })).toBe("ios-other");
    expect(detectPlatform({ userAgent: UA.iphoneEdge })).toBe("ios-other");
    expect(detectPlatform({ userAgent: UA.iphoneInstagram })).toBe("ios-other");
  });
  it("treats a Mac user agent with touch as iPadOS", () => {
    expect(detectPlatform({ userAgent: UA.ipadDesktopMode, maxTouchPoints: 5 })).toBe("ios-safari");
    expect(detectPlatform({ userAgent: UA.ipadDesktopMode, maxTouchPoints: 0 })).toBe("desktop");
    expect(detectPlatform({ userAgent: UA.ipadDesktopMode, maxTouchPoints: 1 })).toBe("desktop");
  });
  it("detects Android and desktop", () => {
    expect(detectPlatform({ userAgent: UA.androidChrome, maxTouchPoints: 5 })).toBe("android");
    expect(detectPlatform({ userAgent: UA.windowsEdge })).toBe("desktop");
  });
  it("returns unknown for an empty or unrecognised agent", () => {
    expect(detectPlatform({ userAgent: "" })).toBe("unknown");
    expect(detectPlatform({ userAgent: "   " })).toBe("unknown");
    expect(detectPlatform({ userAgent: "curl/8.0" })).toBe("unknown");
  });
});

describe("iosVersion and iosNeedsSafari", () => {
  it("parses the version", () => {
    expect(iosVersion(UA.iphoneChrome)).toEqual({ major: 17, minor: 4 });
    expect(iosVersion(UA.ipadDesktopMode)).toEqual({ major: 17, minor: 4 });
    expect(iosVersion("nothing")).toBeNull();
  });
  it("lets iOS 16.4+ non-Safari browsers add to the home screen", () => {
    expect(iosNeedsSafari("ios-other", UA.iphoneChrome)).toBe(false);
    expect(iosNeedsSafari("ios-other", UA.iphoneEdge)).toBe(false);
  });
  it("sends old iOS, unknown versions and in-app browsers to Safari", () => {
    expect(iosNeedsSafari("ios-other", UA.iphoneChromeOld)).toBe(true);
    expect(iosNeedsSafari("ios-other", "CriOS/1 iPhone")).toBe(true);
    expect(iosNeedsSafari("ios-other", UA.iphoneInstagram)).toBe(true);
  });
  it("never asks Safari or other platforms to switch", () => {
    expect(iosNeedsSafari("ios-safari", UA.iphoneSafari)).toBe(false);
    expect(iosNeedsSafari("android", UA.androidChrome)).toBe(false);
  });
});

describe("isInstalled", () => {
  it("is true for standalone media or navigator.standalone", () => {
    expect(isInstalled({ standaloneMedia: true })).toBe(true);
    expect(isInstalled({ navigatorStandalone: true })).toBe(true);
    expect(isInstalled({ standaloneMedia: false, navigatorStandalone: false })).toBe(false);
    expect(isInstalled({})).toBe(false);
  });
});

describe("dismissal", () => {
  it("parses only positive integers", () => {
    expect(parseDismissedAt(String(NOW))).toBe(NOW);
    for (const bad of [null, undefined, "", "abc", "-5", "0", "1.5", "99999999999999999"]) expect(parseDismissedAt(bad)).toBeNull();
  });
  it("hides for 30 days and then offers again", () => {
    expect(INSTALL_DISMISS_DAYS).toBe(30);
    expect(isDismissed(NOW - 29 * DAY, NOW)).toBe(true);
    expect(isDismissed(NOW - 30 * DAY, NOW)).toBe(false);
    expect(isDismissed(null, NOW)).toBe(false);
  });
  it("ignores a timestamp from the future", () => {
    expect(isDismissed(NOW + DAY, NOW)).toBe(false);
  });
});

describe("shouldOfferInstall", () => {
  const base = { installed: false, dismissedAt: null, now: NOW, hasInstallEvent: false } as const;
  it("offers on iOS without an install event", () => {
    expect(shouldOfferInstall({ ...base, platform: "ios-safari" })).toBe(true);
    expect(shouldOfferInstall({ ...base, platform: "ios-other" })).toBe(true);
  });
  it("waits for beforeinstallprompt on Android and desktop", () => {
    expect(shouldOfferInstall({ ...base, platform: "android" })).toBe(false);
    expect(shouldOfferInstall({ ...base, platform: "android", hasInstallEvent: true })).toBe(true);
    expect(shouldOfferInstall({ ...base, platform: "desktop", hasInstallEvent: true })).toBe(true);
  });
  it("never offers when installed or on an unknown platform", () => {
    expect(shouldOfferInstall({ ...base, platform: "ios-safari", installed: true })).toBe(false);
    expect(shouldOfferInstall({ ...base, platform: "android", hasInstallEvent: true, installed: true })).toBe(false);
    expect(shouldOfferInstall({ ...base, platform: "unknown", hasInstallEvent: true })).toBe(false);
  });
  it("respects the 30-day dismissal", () => {
    expect(shouldOfferInstall({ ...base, platform: "ios-safari", dismissedAt: NOW - 5 * DAY })).toBe(false);
    expect(shouldOfferInstall({ ...base, platform: "android", hasInstallEvent: true, dismissedAt: NOW - 31 * DAY })).toBe(true);
  });
});
