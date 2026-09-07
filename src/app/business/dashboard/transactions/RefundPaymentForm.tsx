"use client";
import { useFormState, useFormStatus } from "react-dom";
import { refundMerchantPaymentAction, type FormState } from "@/app/actions/business";

function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="rounded-lg bg-ink-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">{pending ? "Refunding…" : "Refund"}</button>;
}

export default function RefundPaymentForm({
  transactionId, currencyCode, maxAmount, attemptId
}: {
  transactionId: string; currencyCode: string; maxAmount: string; attemptId: string;
}) {
  const [state, action] = useFormState<FormState, FormData>(refundMerchantPaymentAction, {});
  return (
    <form action={action} className="min-w-[260px] space-y-2">
      <input type="hidden" name="originalTransactionId" value={transactionId} />
      <input type="hidden" name="attemptId" value={attemptId} />
      <div className="flex gap-2">
        <input name="amount" type="number" step="any" min="0.01" max={maxAmount} required placeholder={"Max " + maxAmount + " " + currencyCode} className="min-w-0 flex-1 rounded-lg border border-sand-200 px-2 py-1.5 text-xs" />
        <input name="pin" type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required placeholder="PIN" className="w-16 rounded-lg border border-sand-200 px-2 py-1.5 text-xs" />
      </div>
      <input name="reason" maxLength={280} placeholder="Reason (optional)" className="w-full rounded-lg border border-sand-200 px-2 py-1.5 text-xs" />
      {state.error && <p className="text-xs text-red-600">{state.error}</p>}
      {state.success && <p className="text-xs text-green-700">{state.success}</p>}
      {!state.success && <Submit />}
    </form>
  );
}
