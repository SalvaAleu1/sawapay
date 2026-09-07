"use client";
import { useFormState, useFormStatus } from "react-dom";
import { createPaymentLinkAction, type FormState } from "@/app/actions/business";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";

const initialState: FormState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary disabled:opacity-60">
      {pending ? "Creating..." : "Create link"}
    </button>
  );
}

export default function PaymentLinkForm() {
  const [state, formAction] = useFormState(createPaymentLinkAction, initialState);
  return (
    <form action={formAction} className="card p-6 grid sm:grid-cols-2 gap-4 items-end max-w-3xl">
      <div>
        <label className="text-sm font-medium text-ink-800">Title</label>
        <input name="title" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" placeholder="Product or invoice" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-sm font-medium text-ink-800">Amount</label>
          <input name="amount" type="number" step="any" min="0.01" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-sm font-medium text-ink-800">Currency</label>
          <select name="currencyCode" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm">
            {SUPPORTED_CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
          </select>
        </div>
      </div>
      <div className="sm:col-span-2">
        <label className="text-sm font-medium text-ink-800">Description (optional)</label>
        <input name="description" maxLength={280} className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
      </div>
      <div className="sm:col-span-2">
        <label className="text-sm font-medium text-ink-800">Expires at (optional)</label>
        <input name="expiresAt" type="datetime-local" className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" />
        <p className="mt-1 text-xs text-ink-800/45">Leave blank for a reusable link with no expiry. You can deactivate it at any time.</p>
      </div>
      {state.error && <p className="text-sm text-red-600 sm:col-span-2">{state.error}</p>}
      {state.success && <p className="text-sm text-brand-700 sm:col-span-2">{state.success}</p>}
      <SubmitButton />
    </form>
  );
}
