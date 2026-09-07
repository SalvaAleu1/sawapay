"use client";

import { useFormState, useFormStatus } from "react-dom";
import { resetUserPinAction, type FormState } from "@/app/actions/admin";

const initialState: FormState = {};

function Button() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="rounded border border-white/20 px-2 py-1 text-xs hover:border-white/40 disabled:opacity-50">
      {pending ? "Resetting..." : "Reset PIN"}
    </button>
  );
}

export default function PinResetButton({ userId, configured }: { userId: string; configured: boolean }) {
  const [state, action] = useFormState(resetUserPinAction, initialState);
  if (!configured) return <span className="text-xs text-white/30">PIN not set</span>;
  return (
    <form action={action}>
      <input type="hidden" name="userId" value={userId} />
      <Button />
      {state.error && <p className="mt-1 max-w-48 text-xs text-red-300">{state.error}</p>}
      {state.success && <p className="mt-1 max-w-48 text-xs text-brand-300">{state.success}</p>}
    </form>
  );
}
