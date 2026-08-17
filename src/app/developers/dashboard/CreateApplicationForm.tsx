"use client";

import { useFormState, useFormStatus } from "react-dom";
import { createApplicationAction, type FormState } from "@/app/actions/developer";

const initialState: FormState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary disabled:opacity-60">
      {pending ? "Creating..." : "Create application"}
    </button>
  );
}

export default function CreateApplicationForm() {
  const [state, formAction] = useFormState(createApplicationAction, initialState);

  return (
    <form action={formAction} className="card p-5 flex flex-wrap gap-3 items-end max-w-lg">
      <div className="flex-1 min-w-[200px]">
        <label className="text-sm font-medium text-ink-800">Application name</label>
        <input name="name" required className="mt-1 w-full rounded-lg border border-sand-100 px-3 py-2 text-sm" placeholder="My Storefront" />
      </div>
      <SubmitButton />
      {state.error && <p className="w-full text-sm text-red-600">{state.error}</p>}
      {state.success && <p className="w-full text-sm text-brand-700">{state.success}</p>}
    </form>
  );
}
