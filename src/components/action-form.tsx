"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";

export type ActionState = { ok: boolean; message: string; at?: number } | null;

export function SubmitButton({
  children,
  className = "",
  pendingText = "Saving…",
}: {
  children: React.ReactNode;
  className?: string;
  pendingText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={
        className ||
        "inline-flex h-12 w-full items-center justify-center rounded-xl bg-accent px-5 text-[15px] font-bold text-side hover:bg-accent-dark disabled:opacity-60"
      }
    >
      {pending ? pendingText : children}
    </button>
  );
}

/** A form that calls a server action, shows its message, and clears itself after success. */
export function ActionForm({
  action,
  children,
  className = "",
  resetOnSuccess = true,
  onSuccess,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
      {state?.message && (
        <p role="status" className={`text-sm font-semibold ${state.ok ? "text-gain" : "text-loss"}`}>
          {state.message}
        </p>
      )}
    </form>
  );
}

/** One-button form for quick actions (mark paid, delete…). */
export function QuickAction({
  action,
  children,
  className,
  confirm,
  hidden,
}: {
  action: (fd: FormData) => Promise<void>;
  children: React.ReactNode;
  className?: string;
  confirm?: string;
  hidden?: Record<string, string | number>;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className="contents"
    >
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <QuickButton className={className}>{children}</QuickButton>
    </form>
  );
}

function QuickButton({ children, className }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? "…" : children}
    </button>
  );
}
