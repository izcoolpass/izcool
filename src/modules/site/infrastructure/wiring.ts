import "server-only";
import { rateLimiter, securityEvents } from "@/modules/security";
import { isDemoMode } from "@/shared/infrastructure/env";
import type { ContactDeps } from "../application/contact";
import { queueContactNotice } from "./privileged-contact-queue";

/** Production composition of the contact use case. Tests build their own with fakes. */
export function contactDeps(): ContactDeps {
  return { limiter: rateLimiter, events: securityEvents, queue: queueContactNotice, demo: isDemoMode() };
}
