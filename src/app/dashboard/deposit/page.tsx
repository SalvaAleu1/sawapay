"use client";

import { useFormState, useFormStatus } from "react-dom";
import { depositAction, type FormState } from "@/app/actions/wallet";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";

const initialState: FormState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">
      {pending ? "Processing..." : "Add money"}
    </button>
  );
}

export default function DepositPage() {
  const [state, formAction] = useFormState(depositAction, initialState);

  return (
    <div className="max-w-md">
      <h1 className="text-xl font-bold text-ink-900 mb-1">Add Money</h1>
      <p className="text-sm text-ink-800/60 mb-6">
        Fund your wallet via mobile money or bank. Mobile-money funding completes only after provider confirmation; bank funding completes only after SawaPay reconciles the bank credit.
      </p>

      <form action={formAction} className="card p-6 space-y-4">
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
          <label className="text-sm font-medium text-ink-800">Channel</label>
          <select name="channel" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm">
            <option value="mobile_money">Mobile Money</option>
            <option value="bank">Bank</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Provider</label>
          <select name="providerKey" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm">
            <option value="">Select a provider</option>
            <option value="mtn_momo">MTN Mobile Money</option>
          </select>
          <p className="mt-1 text-xs text-ink-800/50">
            Select MTN only for mobile-money funding. Bank funding uses SawaPay bank instructions and reconciliation instead of this provider selector.
          </p>
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Mobile money number (if applicable)</label>
          <input name="payerMsisdnOrAccount" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>

        {state.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state.success && <p className="text-sm text-brand-700">{state.success}</p>}

        <SubmitButton />
      </form>
    </div>
  );
}
