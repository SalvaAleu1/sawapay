"use client";
import { useFormState,useFormStatus } from "react-dom";
import { submitPersonalKycAction,type FormState } from "@/app/actions/kyc";
import { SAWAPAY_COUNTRIES } from "@/lib/countries";
const initialState:FormState={};
const field="mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-3 text-sm";
function Submit(){const {pending}=useFormStatus();return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending?"Submitting...":"Submit for review"}</button>;}
export default function KycForm({dateOfBirth,nationality,address}:{dateOfBirth?:string;nationality?:string;address?:string}){
 const [state,action]=useFormState(submitPersonalKycAction,initialState);
 return <form action={action} className="card space-y-4 p-5 sm:p-6">
  <div className="grid gap-4 sm:grid-cols-2">
   <div><label className="text-sm font-semibold text-ink-800">Date of birth</label><input name="dateOfBirth" type="date" defaultValue={dateOfBirth} required className={field}/></div>
   <div><label className="text-sm font-semibold text-ink-800">Nationality</label><select name="nationality" defaultValue={nationality||"SS"} required className={field}>{SAWAPAY_COUNTRIES.map(c=><option key={c.code} value={c.code}>{c.name}</option>)}</select></div>
  </div>
  <div className="grid gap-4 sm:grid-cols-2"><div><label className="text-sm font-semibold text-ink-800">ID type</label><select name="idType" className={field}><option value="national_id">National ID</option><option value="passport">Passport</option><option value="drivers_license">Driver&apos;s licence</option><option value="resident_card">Resident card</option></select></div><div><label className="text-sm font-semibold text-ink-800">ID number</label><input name="idNumber" required className={field}/></div></div>
  <div><label className="text-sm font-semibold text-ink-800">Residential address</label><input name="addressLine" defaultValue={address} required className={field}/></div>
  <div><label className="text-sm font-semibold text-ink-800">Identity document</label><input name="identityDocument" type="file" accept=".pdf,image/jpeg,image/png" required className="mt-1.5 block w-full text-sm"/><p className="mt-1.5 text-xs text-ink-800/40">PDF, JPEG or PNG, up to 10 MB.</p></div>
  <div><label className="text-sm font-semibold text-ink-800">Selfie</label><input name="selfie" type="file" accept="image/jpeg,image/png" required className="mt-1.5 block w-full text-sm"/><p className="mt-1.5 text-xs text-ink-800/40">Use a clear, recent image of your face.</p></div>
  {state.error&&<p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}{state.success&&<p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{state.success}</p>}<Submit/>
 </form>;
}
