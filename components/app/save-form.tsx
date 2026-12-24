"use client";

import { unstable_rethrow } from "next/navigation";
import * as React from "react";

type FormResult = { error?: string; ok?: string } | undefined;

export const OFFLINE = "Não deu para falar com o servidor. Confira a internet e tente de novo.";

/** useActionState for the forms of the app: without a connection it is a message, not a broken page. */
export function useSave<S extends FormResult>(action: (state: S, formData: FormData) => Promise<S>) {
  return React.useActionState<S, FormData>(async (state, formData) => {
    try {
      return await action(state as Awaited<S>, formData);
    } catch (error) {
      unstable_rethrow(error); // redirect() of the action
      return { error: OFFLINE } as S;
    }
  }, undefined as Awaited<S>);
}

/**
 * Form over useSave. React empties a form after every action; here only a success does, so an error
 * never takes away what was typed. `keep`: neither does the success (forms that edit in place).
 */
export function SaveForm({ state, action, keep, ref, children, ...props }: { state: FormResult; action: (formData: FormData) => void; keep?: boolean } & Omit<React.ComponentProps<"form">, "action" | "onSubmit">) {
  const own = React.useRef<HTMLFormElement>(null);
  React.useImperativeHandle(ref, () => own.current!);
  React.useEffect(() => {
    if (state?.ok && !keep) own.current?.reset();
  }, [state, keep]);
  return (
    <form
      ref={own}
      action={action}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
        React.startTransition(() => action(data));
      }}
      {...props}
    >
      {children}
    </form>
  );
}
