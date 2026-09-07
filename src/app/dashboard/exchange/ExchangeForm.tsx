"use client";
import { useFormState, useFormStatus } from "react-dom";
import { exchangeCurrencyAction, type FormState } from "@/app/actions/wallet";
const initialState:FormState={};
function ExchangeButton(){const {pending}=useFormStatus();return <button className="btn-primary w-full" disabled={pending} type="submit">{pending?"Converting…":"Convert currency"}</button>;}
export default function ExchangeForm({currencies}:{currencies:string[]}){
  const [state,action]=useFormState(exchangeCurrencyAction,initialState);
  return <form action={action} className="card p-6">
    <div className="grid gap-4 md:grid-cols-2">
      <label className="text-sm font-medium text-ink-800">From<select name="fromCurrencyCode" defaultValue="SSP" className="mt-2 w-full rounded-xl border border-sand-200 bg-white px-3 py-3">{currencies.map(code=><option key={code} value={code}>{code}</option>)}</select></label>
      <label className="text-sm font-medium text-ink-800">To<select name="toCurrencyCode" defaultValue="USD" className="mt-2 w-full rounded-xl border border-sand-200 bg-white px-3 py-3">{currencies.map(code=><option key={code} value={code}>{code}</option>)}</select></label>
      <label className="text-sm font-medium text-ink-800">Amount<input name="amount" required inputMode="decimal" placeholder="0.00" className="mt-2 w-full rounded-xl border border-sand-200 px-3 py-3"/></label>
      <label className="text-sm font-medium text-ink-800">Transaction PIN<input name="pin" required type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" className="mt-2 w-full rounded-xl border border-sand-200 px-3 py-3"/></label>
    </div>
    <p className="mt-4 text-xs leading-5 text-ink-800/50">The server locks the active SawaPay rate when you authorize. No client-supplied rate is accepted.</p>
    {state.error&&<p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
    {state.success&&<p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">{state.success}</p>}
    <div className="mt-5"><ExchangeButton/></div>
  </form>;
}
