"use client";

import { useFormState, useFormStatus } from "react-dom";
import { payCheckoutSessionAction, type CheckoutState } from "@/app/actions/checkout";

const initialState: CheckoutState = {};
function PayButton() {
  const { pending } = useFormStatus();
  return <button disabled={pending} className="btn-primary w-full disabled:opacity-60" type="submit">{pending ? "Processing..." : "Pay with SawaPay"}</button>;
}
export default function CheckoutWalletForm({ sessionId }: { sessionId: string }) {
  const [state, action] = useFormState(payCheckoutSessionAction, initialState);
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="sessionId" value={sessionId} />
      <div>
        <label className="text-sm font-semibold text-ink-800">Transaction PIN</label>
        <input name="pin" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required type="password" className="mt-1.5 w-full rounded-xl border border-black/10 px-3.5 py-3 text-sm tracking-[0.28em]" autoComplete="off" />
      </div>
      {state.error ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p> : null}
      <PayButton />
    </form>
  );
}
