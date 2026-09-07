"use client";
import { useFormState, useFormStatus } from "react-dom";
import { payPaymentLinkAction, type FormState } from "@/app/actions/business";

function Submit() {
  const { pending } = useFormStatus();
  return <button disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending ? "Processing securely…" : "Pay now"}</button>;
}

export default function PaymentLinkCheckout({ slug, attemptId }: { slug: string; attemptId: string }) {
  const [state, action] = useFormState<FormState, FormData>(payPaymentLinkAction, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="attemptId" value={attemptId} />
      <div>
        <label className="text-sm font-medium text-ink-800">Transaction PIN</label>
        <input name="pin" required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} type="password" autoComplete="off" className="mt-1 w-full rounded-xl border border-sand-200 px-4 py-3" placeholder="••••" />
      </div>
      {state.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      {state.success && <p className="rounded-xl bg-green-50 p-3 text-sm text-green-800">{state.success}</p>}
      {!state.success && <Submit />}
      <p className="text-center text-xs text-ink-800/45">Retries from this payment screen reuse the same attempt ID, preventing accidental double charges.</p>
    </form>
  );
}
