import type { FormEvent, TransitionStartFunction } from "react";

/**
 * Submit handler for a form driven by `useActionState`. A plain `<form action={fn}>` makes React
 * reset every field once the action ends, so a refused submit would wipe what the person typed.
 * This sends the same FormData from `onSubmit` instead, and the fields stay as they are.
 */
export function keepFormSubmit(submit: (data: FormData) => void, startTransition: TransitionStartFunction) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => submit(data));
  };
}
