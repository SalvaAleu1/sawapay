"use client";
import { useMemo, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { withdrawAction, type FormState } from "@/app/actions/wallet";
import type { AvailableProvider } from "@/lib/paymentMethods";

const initialState:FormState={};
const field="mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-3 text-sm";
function Submit(){const {pending}=useFormStatus();return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending?"Processing...":"Withdraw"}</button>;}

export default function WithdrawForm({mobileProviders,bankCurrencies}:{mobileProviders:AvailableProvider[];bankCurrencies:string[]}){
 const initialMethod=mobileProviders.length?"mobile_money_vendor":"bank";
 const [method,setMethod]=useState<"mobile_money_vendor"|"bank">(initialMethod);
 const [providerKey,setProviderKey]=useState(mobileProviders[0]?.key??"");
 const [state,action]=useFormState(withdrawAction,initialState);
 const provider=mobileProviders.find(item=>item.key===providerKey)??mobileProviders[0];
 const currencies=useMemo(()=>method==="bank"?bankCurrencies:(provider?.currencies??[]),[method,bankCurrencies,provider]);
 return <form action={action} className="card space-y-5 p-5 sm:p-6">
  <div><label className="text-sm font-semibold text-ink-800">Withdraw to</label><select name="channel" value={method} onChange={e=>setMethod(e.target.value as "mobile_money_vendor"|"bank")} className={field}>{mobileProviders.length>0&&<option value="mobile_money_vendor">Mobile money</option>}{bankCurrencies.length>0&&<option value="bank">Bank account</option>}</select></div>
  {method==="mobile_money_vendor"?<div><label className="text-sm font-semibold text-ink-800">Mobile money service</label><select name="providerKey" value={providerKey} onChange={e=>setProviderKey(e.target.value)} required className={field}>{mobileProviders.map(item=><option key={item.key} value={item.key}>{item.displayName}</option>)}</select></div>:<input type="hidden" name="providerKey" value=""/>}
  <div className="grid gap-3 sm:grid-cols-2"><div><label className="text-sm font-semibold text-ink-800">Amount</label><input name="amount" type="number" step="0.01" min="0.01" required className={field}/></div><div><label className="text-sm font-semibold text-ink-800">Currency</label><select name="currencyCode" required className={field}>{currencies.map(code=><option key={code} value={code}>{code}</option>)}</select></div></div>
  {method==="mobile_money_vendor"?<div><label className="text-sm font-semibold text-ink-800">Mobile money number</label><input name="destinationDetail" type="tel" inputMode="tel" required className={field}/></div>:<>
   <div><label className="text-sm font-semibold text-ink-800">Account number</label><input name="destinationDetail" required className={field}/></div>
   <div className="grid gap-3 sm:grid-cols-2"><div><label className="text-sm font-semibold text-ink-800">Beneficiary name</label><input name="beneficiaryName" required className={field}/></div><div><label className="text-sm font-semibold text-ink-800">Bank name</label><input name="bankName" required className={field}/></div></div>
   <div><label className="text-sm font-semibold text-ink-800">Bank code <span className="font-normal text-ink-800/40">(optional)</span></label><input name="bankCode" className={field}/></div>
  </>}
  <div><label className="text-sm font-semibold text-ink-800">Transaction PIN</label><input name="pin" type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required className={field+" tracking-[0.28em]"}/></div>
  {state.error&&<p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}{state.success&&<p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{state.success}</p>}
  <Submit/>
 </form>;
}
