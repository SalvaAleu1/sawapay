"use client";

import { useFormState, useFormStatus } from "react-dom";
import { createWebhookAction, type FormState } from "@/app/actions/developer";

const initialState: FormState = {};
function SubmitButton(){const {pending}=useFormStatus();return <button type="submit" disabled={pending} className="btn-secondary disabled:opacity-60">{pending?"Adding...":"Add webhook"}</button>;}
export default function WebhookPanel({applicationId,endpoints}:{applicationId:string;endpoints:{id:string;url:string;isActive:boolean;createdAt:string}[]}){
  const [state,formAction]=useFormState(createWebhookAction,initialState);
  return (
    <section>
      <h2 className="mb-2 text-lg font-bold text-ink-950">Webhooks</h2>
      <form action={formAction} className="card flex flex-wrap items-end gap-3 p-5">
        <input type="hidden" name="applicationId" value={applicationId}/>
        <div className="min-w-[240px] flex-1"><label className="text-sm font-semibold text-ink-800">Endpoint URL</label><input name="url" type="url" required className="mt-1.5 w-full rounded-xl border border-black/10 px-3.5 py-3 text-sm"/></div>
        <SubmitButton/>
      </form>
      {state.error&&<p className="mt-2 text-sm text-red-600">{state.error}</p>}
      {state.success&&<p className="mt-2 break-all text-sm text-brand-700">{state.success}</p>}
      <div className="mt-4 space-y-2">
        {endpoints.map((e)=><div key={e.id} className="card flex items-center justify-between gap-4 p-4"><span className="truncate font-mono text-sm">{e.url}</span><span className={`badge ${e.isActive?"badge-available":"badge-unsupported"}`}>{e.isActive?"Active":"Disabled"}</span></div>)}
        {endpoints.length===0&&<p className="text-sm text-ink-800/40">No webhook endpoints yet.</p>}
      </div>
    </section>
  );
}
