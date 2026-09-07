"use client";

import { useFormState, useFormStatus } from "react-dom";
import { payMerchantAction, type FormState } from "@/app/actions/wallet";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";

const initialState: FormState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">
      {pending ? "Paying..." : "Pay merchant"}
    </button>
  );
}

export default function PayMerchantPage() {
  const [state, formAction] = useFormState(payMerchantAction, initialState);

  return (
    <div className="max-w-md">
      <h1 className="text-xl font-bold text-ink-900 mb-1">Pay a Merchant</h1>
      <p className="text-sm text-ink-800/60 mb-6">Enter a verified merchant code (starts with SPM). Merchant pricing is calculated automatically from SawaPay's active cost and risk rules and deducted from settlement where applicable.</p>

      <form action={formAction} className="card p-6 space-y-4">
        <div>
          <label className="text-sm font-medium text-ink-800">Merchant code</label>
          <input name="merchantCode" placeholder="SPM10001" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm font-mono" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm font-medium text-ink-800">Amount</label>
            <input name="amount" type="number" step="0.01" min="0.01" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium text-ink-800">Currency</label>
            <select name="currencyCode" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm">
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>{c.code}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Note (optional)</label>
          <input name="description" maxLength={280} className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Transaction PIN</label>
          <input name="pin" type="password" inputMode="numeric" maxLength={4} required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm tracking-widest" />
        </div>

        {state.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state.success && <p className="text-sm text-brand-700">{state.success}</p>}

        <SubmitButton />
      </form>
    </div>
  );
}
