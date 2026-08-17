"use client";

import { useFormState, useFormStatus } from "react-dom";
import { updateExchangeRateAction, type FormState } from "@/app/actions/admin";

const initialState: FormState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold hover:bg-brand-700 disabled:opacity-60">
      {pending ? "Saving..." : "Update rate"}
    </button>
  );
}

export default function ExchangeRateForm({ currencies }: { currencies: string[] }) {
  const [state, formAction] = useFormState(updateExchangeRateAction, initialState);

  return (
    <form action={formAction} className="rounded-xl2 bg-white/5 border border-white/10 p-5 grid sm:grid-cols-5 gap-3 items-end">
      <div>
        <label className="text-xs text-white/50">Base currency</label>
        <select name="baseCurrencyCode" className="mt-1 w-full rounded-lg bg-ink-900 border border-white/10 px-2 py-2 text-sm">
          {currencies.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div>
        <label className="text-xs text-white/50">Quote currency</label>
        <select name="quoteCurrencyCode" defaultValue="USD" className="mt-1 w-full rounded-lg bg-ink-900 border border-white/10 px-2 py-2 text-sm">
          {currencies.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div>
        <label className="text-xs text-white/50">Buy rate</label>
        <input name="buyRate" type="number" step="0.00000001" required className="mt-1 w-full rounded-lg bg-ink-900 border border-white/10 px-2 py-2 text-sm" />
      </div>
      <div>
        <label className="text-xs text-white/50">Sell rate</label>
        <input name="sellRate" type="number" step="0.00000001" required className="mt-1 w-full rounded-lg bg-ink-900 border border-white/10 px-2 py-2 text-sm" />
      </div>
      <SubmitButton />
      {state.error && <p className="sm:col-span-5 text-sm text-red-400">{state.error}</p>}
      {state.success && <p className="sm:col-span-5 text-sm text-brand-400">{state.success}</p>}
    </form>
  );
}
