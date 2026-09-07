"use client";

import { useFormState, useFormStatus } from "react-dom";
import { createRiskRuleAction, toggleRiskRuleAction, type FormState } from "@/app/actions/admin";
const initialState: FormState = {};
function Submit(){ const {pending}=useFormStatus(); return <button disabled={pending} className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold disabled:opacity-50">{pending?"Saving...":"Create rule"}</button>; }

export function RiskRuleForm(){
  const [state,action]=useFormState(createRiskRuleAction,initialState);
  return <form action={action} className="rounded-xl2 border border-white/10 bg-white/5 p-5">
    <h2 className="font-semibold">Create risk rule</h2>
    <div className="mt-4 grid gap-3 md:grid-cols-3">
      <input name="key" required placeholder="unique_rule_key" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
      <input name="name" required placeholder="Rule name" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
      <select name="metric" className="rounded-lg bg-ink-950 border border-white/10 px-3 py-2 text-sm">{["SINGLE_AMOUNT_USD","WINDOW_VOLUME_USD","WINDOW_COUNT","FAILED_PIN_ATTEMPTS","OPEN_HIGH_RISK_CASES"].map(v=><option key={v}>{v}</option>)}</select>
      <input name="threshold" type="number" min="0" step="0.01" required placeholder="Threshold" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
      <input name="windowSeconds" type="number" min="1" placeholder="Window seconds (optional)" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
      <select name="action" className="rounded-lg bg-ink-950 border border-white/10 px-3 py-2 text-sm"><option>REVIEW</option><option>BLOCK</option><option>ALLOW</option></select>
      <input name="scoreImpact" type="number" min="0" max="100" defaultValue="20" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
      <input name="priority" type="number" defaultValue="0" className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm"/>
    </div>
    {state.error&&<p className="mt-3 text-sm text-red-300">{state.error}</p>}{state.success&&<p className="mt-3 text-sm text-brand-300">{state.success}</p>}
    <div className="mt-4"><Submit/></div>
  </form>;
}

export function RiskToggle({id,active}:{id:string;active:boolean}){
  const [state,action]=useFormState(toggleRiskRuleAction,initialState);
  return <form action={action}><input type="hidden" name="id" value={id}/><button className="rounded border border-white/20 px-2 py-1 text-xs">{active?"Disable":"Enable"}</button>{state.error&&<p className="text-xs text-red-300">{state.error}</p>}</form>;
}
