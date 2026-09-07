"use client";

import { useFormState, useFormStatus } from "react-dom";
import { createPaymentRouteAction, updateRouteHealthAction, type FormState } from "@/app/actions/admin";
const initialState: FormState = {};
function Submit(){const {pending}=useFormStatus();return <button disabled={pending} className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold disabled:opacity-50">{pending?"Saving...":"Create route"}</button>;}

export function RouteForm({providers}:{providers:string[]}){
  const [state,action]=useFormState(createPaymentRouteAction,initialState);
  return <form action={action} className="rounded-xl2 border border-white/10 bg-white/5 p-5"><h2 className="font-semibold">Create payment route</h2><div className="mt-4 grid gap-3 md:grid-cols-3">
    <select name="providerKey" className="rounded-lg bg-ink-950 border border-white/10 px-3 py-2 text-sm">{providers.map(v=><option key={v}>{v}</option>)}</select>
    <select name="flow" className="rounded-lg bg-ink-950 border border-white/10 px-3 py-2 text-sm"><option>COLLECTION</option><option>PAYOUT</option></select>
    <input name="currencyCode" required defaultValue="SSP" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm uppercase"/>
    <input name="countryCode" defaultValue="SS" maxLength={2} className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm uppercase"/>
    <input name="minAmount" type="number" min="0" step="0.01" placeholder="Minimum amount" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
    <input name="maxAmount" type="number" min="0" step="0.01" placeholder="Maximum amount" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
    <input name="providerCostBps" type="number" min="0" defaultValue="0" placeholder="Provider bps" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
    <input name="providerCostFlat" type="number" min="0" step="0.00000001" defaultValue="0" placeholder="Provider flat cost" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
    <input name="priority" type="number" defaultValue="0" placeholder="Priority" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
    <input name="successRateBps" type="number" min="0" max="10000" defaultValue="10000" placeholder="Success bps" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
    <input name="averageLatencyMs" type="number" min="0" placeholder="Latency ms" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
  </div>{state.error&&<p className="mt-3 text-sm text-red-300">{state.error}</p>}{state.success&&<p className="mt-3 text-sm text-brand-300">{state.success}</p>}<div className="mt-4"><Submit/></div></form>;
}

export function HealthForm({id,health}:{id:string;health:string}){
  const [state,action]=useFormState(updateRouteHealthAction,initialState);
  return <form action={action} className="flex items-center gap-2"><input type="hidden" name="id" value={id}/><select name="health" defaultValue={health} className="rounded bg-ink-950 border border-white/10 px-2 py-1 text-xs">{["UNKNOWN","HEALTHY","DEGRADED","DOWN"].map(v=><option key={v}>{v}</option>)}</select><button className="rounded border border-white/20 px-2 py-1 text-xs">Save</button>{state.error&&<span className="text-xs text-red-300">{state.error}</span>}</form>;
}
