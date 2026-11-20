import { vi } from "vitest";

// `server-only` throws outside a React Server environment; tests run server code directly.
vi.mock("server-only", () => ({}));
