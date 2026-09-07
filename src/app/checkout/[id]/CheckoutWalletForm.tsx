"use client";

import { useFormState, useFormStatus } from "react-dom";
import { payCheckoutSessionAction, type CheckoutState } from "@/app/actions/checkout";

const initialState: CheckoutState = {};

function PayButton() {
  const { pending } = useFormStatus();
  return <button disabled={pending} className="btn-primary w-full" type="submit">{pending ? "Processing…" : "Pay with SawaPay"}</button>;
}

export default function CheckoutWalletForm({ sessionId }: { sessionId: string }) {
  const [state, action] = useFormState(payCheckoutSessionAction, initialState);
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="sessionId" value={sessionId} />
      <label className="block text-sm font-medium text-ink-900">
        Transaction PIN
        <input name="pin" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required type="password" className="input mt-2 w-full" autoComplete="off" />
      </label>
      {state.error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p> : null}
      <PayButton />
    </form>
  );
}
