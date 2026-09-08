"use client";
import { useFormState, useFormStatus } from "react-dom";
import { createLinkedBusinessAction, type FormState } from "@/app/actions/business";
import { SAWAPAY_COUNTRIES } from "@/lib/countries";

const initialState:FormState={};
const field="mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-3 text-sm";
function Submit(){const {pending}=useFormStatus();return <button disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending?"Creating business...":"Create linked business"}</button>;}
export default function LinkedBusinessForm(){
 const [state,action]=useFormState(createLinkedBusinessAction,initialState);
 return <form action={action} className="space-y-6">
  <section className="card p-5 sm:p-6"><h2 className="font-extrabold text-ink-950">Business details</h2><div className="mt-5 grid gap-4 sm:grid-cols-2">
   <div><label className="text-sm font-semibold text-ink-800">Legal business name</label><input name="legalBusinessName" required className={field}/></div>
   <div><label className="text-sm font-semibold text-ink-800">Trading name <span className="font-normal text-ink-800/40">(optional)</span></label><input name="tradingName" className={field}/></div>
   <div><label className="text-sm font-semibold text-ink-800">Business type</label><select name="businessType" required className={field}><option value="">Choose type</option><option>Company</option><option>Sole proprietorship</option><option>Partnership</option><option>Nonprofit / NGO</option><option>Cooperative</option><option>Other</option></select></div>
   <div><label className="text-sm font-semibold text-ink-800">Industry</label><input name="industry" required className={field}/></div>
   <div><label className="text-sm font-semibold text-ink-800">Business email</label><input name="businessEmail" type="email" required className={field}/></div>
   <div><label className="text-sm font-semibold text-ink-800">Business phone</label><div className="mt-1.5 grid grid-cols-[112px_1fr] gap-2"><select name="businessPhoneCountryCode" defaultValue="+211" className="rounded-xl border border-black/10 px-2.5 py-3 text-sm">{SAWAPAY_COUNTRIES.map(c=><option key={c.code} value={c.dialCode}>{c.dialCode} {c.code}</option>)}</select><input name="businessPhoneNumber" type="tel" required className="rounded-xl border border-black/10 px-3.5 py-3 text-sm"/></div></div>
   <div><label className="text-sm font-semibold text-ink-800">Registration country</label><select name="registrationCountry" defaultValue="SS" className={field}>{SAWAPAY_COUNTRIES.map(c=><option key={c.code} value={c.code}>{c.name}</option>)}</select></div>
   <div><label className="text-sm font-semibold text-ink-800">Registration number <span className="font-normal text-ink-800/40">(if issued)</span></label><input name="registrationNumber" className={field}/></div>
   <div className="sm:col-span-2"><label className="text-sm font-semibold text-ink-800">Business address</label><input name="businessAddress" required className={field}/></div>
   <div><label className="text-sm font-semibold text-ink-800">City / town</label><input name="businessCity" required className={field}/></div>
   <div><label className="text-sm font-semibold text-ink-800">State / region <span className="font-normal text-ink-800/40">(optional)</span></label><input name="businessStateRegion" className={field}/></div>
   <div><label className="text-sm font-semibold text-ink-800">Postal code <span className="font-normal text-ink-800/40">(optional)</span></label><input name="businessPostalCode" className={field}/></div>
   <div><label className="text-sm font-semibold text-ink-800">Website <span className="font-normal text-ink-800/40">(optional)</span></label><input name="website" type="url" className={field}/></div>
  </div></section>
  <section className="card p-5 sm:p-6"><h2 className="font-extrabold text-ink-950">Your role and confirmation</h2><div className="mt-5 grid gap-4 sm:grid-cols-2">
   <div><label className="text-sm font-semibold text-ink-800">Your role</label><select name="representativeRole" defaultValue="DIRECTOR" className={field}><option value="DIRECTOR">Director</option><option value="BENEFICIAL_OWNER">Beneficial owner</option><option value="AUTHORIZED_SIGNATORY">Authorized signatory</option></select></div>
   <div><label className="text-sm font-semibold text-ink-800">Ownership % <span className="font-normal text-ink-800/40">(optional)</span></label><input name="ownershipPercentage" type="number" min="0" max="100" step="0.01" className={field}/></div>
   <div className="sm:col-span-2"><label className="text-sm font-semibold text-ink-800">Confirm your SawaPay password</label><input name="currentPassword" type="password" autoComplete="current-password" required className={field}/><p className="mt-1.5 text-xs text-ink-800/40">This confirms that the signed-in account owner is creating the business link.</p></div>
  </div>
  <label className="mt-5 flex items-start gap-3 rounded-xl bg-sand-50 p-4 text-sm leading-6 text-ink-800/65"><input name="confirmation" type="checkbox" required className="mt-1 h-4 w-4"/><span>I confirm I am authorized to create and manage this business account.</span></label>
  </section>
  {state.error&&<p className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">{state.error}</p>}
  <div className="max-w-md"><Submit/></div>
 </form>;
}
