"use client";
import { useFormState, useFormStatus } from "react-dom";
import { createApplicationAction, type FormState } from "@/app/actions/developer";

const initialState: FormState = {};
function SubmitButton(){const {pending}=useFormStatus();return <button type="submit" disabled={pending} className="btn-primary disabled:opacity-60">{pending?"Creating...":"Create application"}</button>;}
export default function CreateApplicationForm(){
  const [state,formAction]=useFormState(createApplicationAction,initialState);
  return (
    <form action={formAction} className="card flex max-w-xl flex-wrap items-end gap-3 p-5">
      <div className="min-w-[220px] flex-1"><label className="text-sm font-semibold text-ink-800">Application name</label><input name="name" required className="mt-1.5 w-full rounded-xl border border-black/10 px-3.5 py-3 text-sm"/></div>
      <SubmitButton/>
      {state.error&&<p className="w-full text-sm text-red-600">{state.error}</p>}
      {state.success&&<p className="w-full text-sm text-brand-700">{state.success}</p>}
    </form>
  );
}
