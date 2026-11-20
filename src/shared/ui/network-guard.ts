import { unstable_rethrow } from "next/navigation";
import type { FormState } from "./form-status";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/** A request that never reached the server: the browser is offline, or fetch threw a TypeError. */
export const isNetworkFailure = (error: unknown, online: boolean): boolean => !online || error instanceof TypeError;

/**
 * Wraps a server action so a network failure becomes `message` instead of the generic error.
 * Anything else (a Next redirect from an expired session, a server error) is rethrown untouched.
 */
export const withNetworkGuard = (action: Action, message: string, isOnline: () => boolean = () => navigator.onLine): Action => async (previous, data) => {
  try {
    return await action(previous, data);
  } catch (error) {
    if (!isNetworkFailure(error, isOnline())) {
      unstable_rethrow(error);
      throw error;
    }
    return { success: false, error: { code: "UNAVAILABLE", message } };
  }
};
