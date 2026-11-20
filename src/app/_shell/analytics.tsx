"use client";

import { useEffect } from "react";
import { sanitizeAnalyticsProperties } from "@/shared/domain/analytics";

/**
 * Product metrics (PostHog EU), cookieless and anonymous: nothing is stored in the browser, no person
 * profile exists, `identify` is never called, and every URL is stripped of query and ids before it is
 * sent. Traffic goes through our own origin (/ingest, next.config.ts), so the CSP is unchanged.
 * Inert unless NEXT_PUBLIC_POSTHOG_KEY is set (inlined at build; client code cannot call serverEnv).
 */
export function Analytics() {
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    if (!key) return;
    let cancelled = false;
    void import("posthog-js").then(({ default: posthog }) => {
      if (cancelled || posthog.__loaded) return;
      posthog.init(key, {
        api_host: "/ingest",
        ui_host: "https://eu.posthog.com",
        cookieless_mode: "always",
        persistence: "memory",
        person_profiles: "identified_only",
        autocapture: false,
        capture_pageview: "history_change",
        capture_pageleave: false,
        capture_dead_clicks: false,
        capture_heatmaps: false,
        capture_exceptions: false,
        capture_performance: false,
        rageclick: false,
        disable_session_recording: true,
        disable_surveys: true,
        disable_conversations: true,
        disable_web_experiments: true,
        disable_external_dependency_loading: true,
        advanced_disable_flags: true,
        // `sanitize_properties` is deprecated in this version; `before_send` sees the final event.
        before_send: (event) => ({ ...event, properties: sanitizeAnalyticsProperties(event.properties) }),
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return null;
}
