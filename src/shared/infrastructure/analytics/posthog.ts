import { sanitizeEventProps, type Analytics, type AnalyticsEvent, type AnalyticsProps } from "@/shared/domain/analytics";
import { log } from "@/shared/infrastructure/logger";

/** The one posthog-node method used, so tests can inject a fake. */
export interface CaptureClient {
  captureImmediate(message: { distinctId: string; event: string; properties: Record<string, unknown>; disableGeoip: boolean }): Promise<void>;
}

/** Not a person: every event shares it, and person processing is switched off per event. */
export const SERVER_DISTINCT_ID = "server";
export const SEND_TIMEOUT_MS = 1500;

function timeout(ms: number): { promise: Promise<"timeout">; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const promise = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), ms);
  });
  return { promise, cancel: () => clearTimeout(timer) };
}

/** Sends right away (serverless instances freeze after the response), bounded, and never throws. */
export function posthogAnalytics(client: CaptureClient, timeoutMs = SEND_TIMEOUT_MS): Analytics & { settled(): Promise<void> } {
  const pending = new Set<Promise<void>>();

  async function send(event: string, props: Record<string, unknown>): Promise<void> {
    const clean = sanitizeEventProps(event, props);
    if (!clean) {
      log.warn("analytics event refused", { event });
      return;
    }
    const wait = timeout(timeoutMs);
    try {
      const result = await Promise.race([
        client.captureImmediate({ distinctId: SERVER_DISTINCT_ID, event, properties: { ...clean, $process_person_profile: false }, disableGeoip: true }),
        wait.promise,
      ]);
      if (result === "timeout") log.warn("analytics send timed out", { event });
    } catch (error) {
      log.warn("analytics send failed", { event }, error);
    } finally {
      wait.cancel();
    }
  }

  return {
    track<E extends AnalyticsEvent>(event: E, props: AnalyticsProps<E>): void {
      const task = send(event, props as Record<string, unknown>).finally(() => pending.delete(task));
      pending.add(task);
    },
    settled: async () => {
      await Promise.all([...pending]);
    },
  };
}
