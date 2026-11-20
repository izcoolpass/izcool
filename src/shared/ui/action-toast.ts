import type { FormState } from "./form-status";
import { toast } from "./toast-store";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/**
 * Wraps a form action so a successful run toasts `message` (a fixed sentence or one built from the
 * submitted data). The result passes through untouched, so inline field errors keep working.
 */
export function withSuccessToast(action: Action, message: string | ((data: FormData) => string)): Action {
  return async (previous, data) => {
    const result = await action(previous, data);
    if (result?.success) toast.success(typeof message === "function" ? message(data) : message);
    return result;
  };
}
