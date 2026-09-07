"use client";
import { useFormState, useFormStatus } from "react-dom";
import { exchangeCurrencyAction, type FormState } from "@/app/actions/wallet";

const initialState: FormState = {};
const field = "mt-2 w-full rounded-xl border border-black/10 bg-white px-3.5 py-3";
function ExchangeButton(){const {pending}=useFormStatus();return <button className="btn-primary w-full" disabled={pending} type="submit">{pending?"Converting...":"Review exchange"}</button>;}
export default function ExchangeForm({currencies}:{currencies:string[]}){
  const [state,action]=useFormState(exchangeCurrencyAction,initialState);
  return (
    <form action={action} className="card p-6">
      <div className="grid gap-4 md:grid-cols-2">
        <label className="text-sm font-semibold text-ink-800">From<select name="fromCurrencyCode" defaultValue="SSP" className={field}>{currencies.map(code=><option key={code} value={code}>{code}</option>)}</select></label>
        <label className="text-sm font-semibold text-ink-800">To<select name="toCurrencyCode" defaultValue="USD" className={field}>{currencies.map(code=><option key={code} value={code}>{code}</option>)}</select></label>
        <label className="text-sm font-semibold text-ink-800">Amount<input name="amount" required inputMode="decimal" className={field}/></label>
        <label className="text-sm font-semibold text-ink-800">Transaction PIN<input name="pin" required type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" className={field + " tracking-[0.28em]"}/></label>
      </div>
      <p className="mt-4 text-xs leading-5 text-ink-800/45">You will receive the current SawaPay exchange details when the transaction is processed.</p>
      {state.error&&<p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      {state.success&&<p className="mt-4 rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{state.success}</p>}
      <div className="mt-5"><ExchangeButton/></div>
    </form>
  );
}
