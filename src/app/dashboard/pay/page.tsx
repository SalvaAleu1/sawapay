"use client";

import { useFormState, useFormStatus } from "react-dom";
import { payMerchantAction, type FormState } from "@/app/actions/wallet";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";

const initialState: FormState = {};
const field = "mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-3 text-sm";
function SubmitButton() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending ? "Processing..." : "Review payment"}</button>;
}
export default function PayMerchantPage() {
  const [state, formAction] = useFormState(payMerchantAction, initialState);
  return (
    <div className="max-w-lg">
      <h1 className="text-2xl font-extrabold tracking-tight text-ink-950">Pay a business</h1>
      <p className="mb-6 mt-2 text-sm leading-6 text-ink-800/55">Enter the merchant code and amount. SawaPay will show the applicable transaction details before confirmation.</p>
      <form action={formAction} className="card space-y-4 p-6">
        <div><label className="text-sm font-semibold text-ink-800">Merchant code</label><input name="merchantCode" required className={field + " font-mono"} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="text-sm font-semibold text-ink-800">Amount</label><input name="amount" type="number" step="0.01" min="0.01" required className={field} /></div>
          <div><label className="text-sm font-semibold text-ink-800">Currency</label><select name="currencyCode" className={field}>{SUPPORTED_CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}</select></div>
        </div>
        <div><label className="text-sm font-semibold text-ink-800">Note <span className="font-normal text-ink-800/40">(optional)</span></label><input name="description" maxLength={280} className={field} /></div>
        <div><label className="text-sm font-semibold text-ink-800">Transaction PIN</label><input name="pin" type="password" inputMode="numeric" maxLength={4} required className={field + " tracking-[0.28em]"} /></div>
        {state.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
        {state.success && <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{state.success}</p>}
        <SubmitButton />
      </form>
    </div>
  );
}
