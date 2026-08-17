"use client";

import { useFormState, useFormStatus } from "react-dom";
import { sendMoneyAction, type FormState } from "@/app/actions/wallet";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";

const initialState: FormState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">
      {pending ? "Sending..." : "Send money"}
    </button>
  );
}

export default function SendMoneyPage() {
  const [state, formAction] = useFormState(sendMoneyAction, initialState);

  return (
    <div className="max-w-md">
      <h1 className="text-xl font-bold text-ink-900 mb-1">Send Money</h1>
      <p className="text-sm text-ink-800/60 mb-6">Send to any SawaPay account number. Fees are calculated automatically.</p>

      <form action={formAction} className="card p-6 space-y-4">
        <div>
          <label className="text-sm font-medium text-ink-800">Recipient account number</label>
          <input name="recipientAccountNumber" placeholder="SP100042" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm font-mono" />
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
        <label className="flex items-center gap-2 text-sm text-ink-800/70">
          <input type="checkbox" name="isCrossBorder" /> This is a cross-border transfer (4.5% fee)
        </label>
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
