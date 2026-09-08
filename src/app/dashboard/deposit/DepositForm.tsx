"use client";
import { useMemo, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { depositAction, type FormState } from "@/app/actions/wallet";
import type { AvailableProvider } from "@/lib/paymentMethods";

const initialState:FormState={};
const field="mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-3 text-sm";
function Submit(){const {pending}=useFormStatus();return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending?"Processing...":"Add money"}</button>;}

export default function DepositForm({mobileProviders,bankCurrencies}:{mobileProviders:AvailableProvider[];bankCurrencies:string[]}){
 const initialMethod=mobileProviders.length?"mobile_money":"bank";
 const [method,setMethod]=useState<"mobile_money"|"bank">(initialMethod);
 const [providerKey,setProviderKey]=useState(mobileProviders[0]?.key??"");
 const [state,action]=useFormState(depositAction,initialState);
 const provider=mobileProviders.find((item)=>item.key===providerKey)??mobileProviders[0];
 const currencies=useMemo(()=>method==="bank"?bankCurrencies:(provider?.currencies??[]),[method,bankCurrencies,provider]);
 return <form action={action} className="card space-y-5 p-5 sm:p-6">
  <div><label className="text-sm font-semibold text-ink-800">Add money with</label><select name="channel" value={method} onChange={e=>setMethod(e.target.value as "mobile_money"|"bank")} className={field}>{mobileProviders.length>0&&<option value="mobile_money">Mobile money</option>}{bankCurrencies.length>0&&<option value="bank">Bank transfer</option>}</select></div>
  {method==="mobile_money"&&<div><label className="text-sm font-semibold text-ink-800">Mobile money service</label><select name="providerKey" value={providerKey} onChange={e=>setProviderKey(e.target.value)} required className={field}>{mobileProviders.map(item=><option key={item.key} value={item.key}>{item.displayName}</option>)}</select></div>}
  {method==="bank"&&<input type="hidden" name="providerKey" value=""/>}
  <div className="grid gap-3 sm:grid-cols-2">
   <div><label className="text-sm font-semibold text-ink-800">Amount</label><input name="amount" type="number" step="0.01" min="0.01" required className={field}/></div>
   <div><label className="text-sm font-semibold text-ink-800">Currency</label><select name="currencyCode" required className={field}>{currencies.map(code=><option key={code} value={code}>{code}</option>)}</select></div>
  </div>
  {method==="mobile_money"&&<div><label className="text-sm font-semibold text-ink-800">Mobile money number</label><input name="payerMsisdnOrAccount" type="tel" inputMode="tel" required className={field}/></div>}
  {state.error&&<p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
  {state.success&&<p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{state.success}</p>}
  <Submit/>
 </form>;
}
