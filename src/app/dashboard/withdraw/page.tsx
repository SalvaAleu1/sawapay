"use client";

import { useFormState, useFormStatus } from "react-dom";
import { withdrawAction, type FormState } from "@/app/actions/wallet";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";

const initialState: FormState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">
      {pending ? "Processing..." : "Withdraw"}
    </button>
  );
}

export default function WithdrawPage() {
  const [state, formAction] = useFormState(withdrawAction, initialState);

  return (
    <div className="max-w-md">
      <h1 className="text-xl font-bold text-ink-900 mb-1">Withdraw</h1>
      <p className="text-sm text-ink-800/60 mb-6">Withdrawal pricing is calculated automatically from the selected rail's cost, SawaPay operating cost, risk and margin guardrails.</p>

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
            <option value="mobile_money_vendor">Mobile Money Vendor</option>
            <option value="bank">Bank</option>
            <option value="agent">Authorized Agent</option>
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Destination account / phone number</label>
          <input name="destinationDetail" required minLength={3} className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm font-medium text-ink-800">Beneficiary name (bank only)</label>
            <input name="beneficiaryName" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium text-ink-800">Bank name (bank only)</label>
            <input name="bankName" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
          </div>
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Bank code (optional)</label>
          <input name="bankCode" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Preferred provider (optional)</label>
          <select name="providerKey" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm">
            <option value="">Manual / bank settlement where applicable</option>
            <option value="mtn_momo">MTN Mobile Money</option>
          </select>
          <p className="mt-1 text-xs text-ink-800/50">MTN applies to mobile-money withdrawals. Bank withdrawals use the encrypted settlement workflow.</p>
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
