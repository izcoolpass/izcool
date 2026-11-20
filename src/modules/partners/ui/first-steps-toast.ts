/** Pure decision for the "first steps done" toast, so it can be tested without a browser. */
export const firstStepsKey = (partnerId: string) => `izcool:first-steps-toast:${partnerId}`;

/** Show once: only when every step is done and this browser has not announced it for this store yet. */
export const shouldAnnounceFirstSteps = (allDone: boolean, alreadyShown: boolean) => allDone && !alreadyShown;
