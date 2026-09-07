"use client";
import { useFormState, useFormStatus } from "react-dom";
import { payMerchantQrAction, type FormState } from "@/app/actions/business";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";

function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending ? "Processing..." : "Review payment"}</button>;
}
export default function MerchantQrCheckout({ merchantCode, attemptId }: { merchantCode: string; attemptId: string }) {
  const [state, action] = useFormState<FormState, FormData>(payMerchantQrAction, {});
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="merchantCode" value={merchantCode} />
      <input type="hidden" name="attemptId" value={attemptId} />
      <div className="grid grid-cols-[1fr_120px] gap-3">
        <div>
          <label className="text-sm font-semibold text-ink-800">Amount</label>
          <input name="amount" type="number" step="any" min="0.01" required className="mt-1.5 w-full rounded-xl border border-black/10 px-4 py-3" />
        </div>
        <div>
          <label className="text-sm font-semibold text-ink-800">Currency</label>
          <select name="currencyCode" defaultValue="SSP" className="mt-1.5 w-full rounded-xl border border-black/10 px-3 py-3">
            {SUPPORTED_CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label className="text-sm font-semibold text-ink-800">Transaction PIN</label>
        <input name="pin" required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} type="password" autoComplete="off" className="mt-1.5 w-full rounded-xl border border-black/10 px-4 py-3 tracking-[0.28em]" />
      </div>
      {state.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      {state.success && <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{state.success}</p>}
      {!state.success && <Submit />}
    </form>
  );
}
