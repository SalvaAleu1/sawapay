"use client";
import { useFormState,useFormStatus } from "react-dom";
import { submitBusinessKybAction,type FormState } from "@/app/actions/kyc";

const initialState:FormState={};
const field="mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-3 text-sm";
function SubmitButton(){const {pending}=useFormStatus();return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending?"Submitting...":"Submit for review"}</button>;}
export default function KybPage(){
 const [state,formAction]=useFormState(submitBusinessKybAction,initialState);
 return <div className="max-w-2xl"><h1 className="text-2xl font-extrabold tracking-tight text-ink-950">Business verification</h1><p className="mb-6 mt-2 text-sm leading-6 text-ink-800/55">Tell us about the business and the representative completing this verification.</p>
 <form action={formAction} className="card grid gap-4 p-6 sm:grid-cols-2">
  <div className="sm:col-span-2"><label className="text-sm font-semibold text-ink-800">Legal business name</label><input name="legalBusinessName" required className={field}/></div>
  <div><label className="text-sm font-semibold text-ink-800">Trading name <span className="font-normal text-ink-800/40">(optional)</span></label><input name="tradingName" className={field}/></div>
  <div><label className="text-sm font-semibold text-ink-800">Registration number</label><input name="registrationNumber" required className={field}/></div>
  <div><label className="text-sm font-semibold text-ink-800">Registration country</label><select name="registrationCountry" defaultValue="SS" required className={field}><option value="SS">South Sudan</option><option value="KE">Kenya</option><option value="UG">Uganda</option><option value="TZ">Tanzania</option><option value="RW">Rwanda</option><option value="BI">Burundi</option><option value="CD">DR Congo</option><option value="SO">Somalia</option></select></div>
  <div><label className="text-sm font-semibold text-ink-800">Business type</label><input name="businessType" required className={field}/></div>
  <div><label className="text-sm font-semibold text-ink-800">Industry</label><input name="industry" required className={field}/></div>
  <div><label className="text-sm font-semibold text-ink-800">Website <span className="font-normal text-ink-800/40">(optional)</span></label><input name="website" type="url" className={field}/></div>
  <div className="sm:col-span-2"><label className="text-sm font-semibold text-ink-800">Business address</label><input name="businessAddress" required className={field}/></div>
  <div className="sm:col-span-2 border-t border-black/5 pt-4"><h2 className="font-bold text-ink-950">Authorized representative</h2></div>
  <div><label className="text-sm font-semibold text-ink-800">Full name</label><input name="representativeName" required className={field}/></div>
  <div><label className="text-sm font-semibold text-ink-800">Role</label><select name="representativeRole" defaultValue="DIRECTOR" className={field}><option value="DIRECTOR">Director</option><option value="BENEFICIAL_OWNER">Beneficial owner</option><option value="AUTHORIZED_SIGNATORY">Authorized signatory</option></select></div>
  <div><label className="text-sm font-semibold text-ink-800">Ownership %</label><input name="ownershipPercentage" type="number" min="0" max="100" step="0.01" className={field}/></div>
  <div className="sm:col-span-2"><label className="text-sm font-semibold text-ink-800">Business registration document</label><input name="registrationDocument" type="file" accept=".pdf,image/jpeg,image/png" required className="mt-1.5 block w-full text-sm"/></div>
  <div className="sm:col-span-2"><label className="text-sm font-semibold text-ink-800">Representative identity document</label><input name="representativeId" type="file" accept=".pdf,image/jpeg,image/png" required className="mt-1.5 block w-full text-sm"/></div>
  <p className="sm:col-span-2 text-xs leading-5 text-ink-800/45">Upload PDF, JPEG or PNG files up to 10 MB each. Documents are limited to authorized compliance review.</p>
  {state.error&&<p className="sm:col-span-2 rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}{state.success&&<p className="sm:col-span-2 rounded-xl bg-brand-50 p-3 text-sm text-brand-800">{state.success}</p>}<div className="sm:col-span-2"><SubmitButton/></div>
 </form></div>;
}
