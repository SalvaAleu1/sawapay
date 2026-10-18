"use client";

import { Suspense, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Brand from "@/components/Brand";
import { registerAction, type FormState } from "@/app/actions/auth";
import { SAWAPAY_COUNTRIES } from "@/lib/countries";

const initialState: FormState = {};
const field = "mt-1.5 w-full rounded-xl border border-black/10 bg-white px-3.5 py-3 text-sm";
function SubmitButton(){const {pending}=useFormStatus();return <button type="submit" disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending?"Creating account...":"Create account"}</button>;}

function PhoneField({prefix="",defaultCode="+211"}:{prefix?:string;defaultCode?:string}) {
  const countryCodeName = prefix ? prefix + "PhoneCountryCode" : "phoneCountryCode";
  const phoneNumberName = prefix ? prefix + "PhoneNumber" : "phoneNumber";
  return <div>
    <label className="text-sm font-semibold text-ink-800">Phone number</label>
    <div className="mt-1.5 grid grid-cols-[112px_1fr] gap-2">
      <select name={countryCodeName} defaultValue={defaultCode} className="w-full rounded-xl border border-black/10 bg-white px-2.5 py-3 text-sm" aria-label="Calling code">
        {SAWAPAY_COUNTRIES.map(c=><option key={c.code} value={c.dialCode}>{c.dialCode} {c.code}</option>)}
      </select>
      <input name={phoneNumberName} type="tel" inputMode="tel" autoComplete="tel" required className="w-full rounded-xl border border-black/10 bg-white px-3.5 py-3 text-sm" />
    </div>
  </div>;
}

function CountrySelect({name,label,defaultValue="SS"}:{name:string;label:string;defaultValue?:string}) {
  return <div><label className="text-sm font-semibold text-ink-800">{label}</label><select name={name} defaultValue={defaultValue} required className={field}>{SAWAPAY_COUNTRIES.map(c=><option key={c.code} value={c.code}>{c.name}</option>)}</select></div>;
}

function RegistrationForm(){
  const params=useSearchParams();
  const requestedBusiness=params.get("type")==="business";
  const [accountType,setAccountType]=useState<"PERSONAL"|"BUSINESS">(requestedBusiness?"BUSINESS":"PERSONAL");
  const [state,action]=useFormState(registerAction,initialState);
  const [showPassword,setShowPassword]=useState(false);
  const [showConfirmPassword,setShowConfirmPassword]=useState(false);

  return <div className="w-full">
    <div className="grid gap-3 sm:grid-cols-2">
      <button type="button" onClick={()=>setAccountType("PERSONAL")} className={`rounded-2xl border p-4 text-left transition ${accountType==="PERSONAL"?"border-brand-400 bg-brand-50":"border-black/10 bg-white"}`}>
        <span className="block text-sm font-extrabold text-ink-950">Personal</span><span className="mt-1 block text-xs text-ink-800/50">For your own SawaPay account.</span>
      </button>
      <button type="button" onClick={()=>setAccountType("BUSINESS")} className={`rounded-2xl border p-4 text-left transition ${accountType==="BUSINESS"?"border-brand-400 bg-brand-50":"border-black/10 bg-white"}`}>
        <span className="block text-sm font-extrabold text-ink-950">Business</span><span className="mt-1 block text-xs text-ink-800/50">For an organization, company or enterprise.</span>
      </button>
    </div>

    {accountType==="BUSINESS" && (
      <div className="mt-5 rounded-2xl border border-black/5 bg-white p-5">
        <h2 className="font-extrabold text-ink-950">How should this business account work?</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-brand-200 bg-brand-50 p-4"><p className="text-sm font-bold text-brand-900">Independent account</p><p className="mt-1 text-xs leading-5 text-brand-900/60">Create a separate business sign-in below.</p></div>
          <Link href="/business/create" className="rounded-xl border border-black/10 p-4 hover:border-brand-300"><p className="text-sm font-bold text-ink-950">Link to personal account</p><p className="mt-1 text-xs leading-5 text-ink-800/50">Sign in with a verified personal SawaPay account and add the business there.</p></Link>
        </div>
      </div>
    )}

    <form action={action} className="mt-6 space-y-6">
      <input type="hidden" name="accountType" value={accountType}/>
      {accountType==="BUSINESS" && <input type="hidden" name="businessAccessMode" value="INDEPENDENT"/>}

      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-extrabold text-ink-950">{accountType==="BUSINESS"?"Account administrator":"Personal details"}</h2>
        <p className="mt-1 text-xs leading-5 text-ink-800/45">{accountType==="BUSINESS"?"Enter the details of the person responsible for this SawaPay business login.":"Use the same legal details you will use for identity verification."}</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div><label className="text-sm font-semibold text-ink-800">First name</label><input name="firstName" autoComplete="given-name" required className={field}/></div>
          <div><label className="text-sm font-semibold text-ink-800">Middle name <span className="font-normal text-ink-800/40">(optional)</span></label><input name="middleName" autoComplete="additional-name" className={field}/></div>
          <div><label className="text-sm font-semibold text-ink-800">Last name</label><input name="lastName" autoComplete="family-name" required className={field}/></div>
          <div><label className="text-sm font-semibold text-ink-800">Date of birth</label><input name="dateOfBirth" type="date" autoComplete="bday" required className={field}/></div>
          <CountrySelect name="nationalityCountryCode" label="Nationality"/>
          <CountrySelect name="countryCode" label="Country of residence"/>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-extrabold text-ink-950">Contact and address</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div><label className="text-sm font-semibold text-ink-800">Email</label><input name="email" type="email" autoComplete="email" required className={field}/></div>
          <PhoneField/>
          <div className="sm:col-span-2"><label className="text-sm font-semibold text-ink-800">Street address</label><input name="addressLine1" autoComplete="address-line1" required className={field}/></div>
          <div className="sm:col-span-2"><label className="text-sm font-semibold text-ink-800">Address line 2 <span className="font-normal text-ink-800/40">(optional)</span></label><input name="addressLine2" autoComplete="address-line2" className={field}/></div>
          <div><label className="text-sm font-semibold text-ink-800">City / town</label><input name="city" autoComplete="address-level2" required className={field}/></div>
          <div><label className="text-sm font-semibold text-ink-800">State / region</label><input name="stateRegion" autoComplete="address-level1" required className={field}/></div>
          <div><label className="text-sm font-semibold text-ink-800">Postal code <span className="font-normal text-ink-800/40">(optional)</span></label><input name="postalCode" autoComplete="postal-code" className={field}/></div>
        </div>
      </section>

      {accountType==="BUSINESS" && <section className="card p-5 sm:p-6">
        <h2 className="text-base font-extrabold text-ink-950">Business profile</h2>
        <p className="mt-1 text-xs leading-5 text-ink-800/45">Business verification and supporting documents are completed after account creation.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div><label className="text-sm font-semibold text-ink-800">Legal business name</label><input name="businessName" required className={field}/></div>
          <div><label className="text-sm font-semibold text-ink-800">Trading name <span className="font-normal text-ink-800/40">(optional)</span></label><input name="tradingName" className={field}/></div>
          <div><label className="text-sm font-semibold text-ink-800">Business type</label><select name="businessType" required className={field}><option value="">Choose type</option><option>Company</option><option>Sole proprietorship</option><option>Partnership</option><option>Nonprofit / NGO</option><option>Cooperative</option><option>Other</option></select></div>
          <div><label className="text-sm font-semibold text-ink-800">Industry</label><input name="industry" required className={field}/></div>
          <div><label className="text-sm font-semibold text-ink-800">Business email</label><input name="businessEmail" type="email" autoComplete="organization-email" required className={field}/></div>
          <PhoneField prefix="business"/>
          <CountrySelect name="registrationCountry" label="Registration country"/>
          <div><label className="text-sm font-semibold text-ink-800">Registration number <span className="font-normal text-ink-800/40">(if issued)</span></label><input name="registrationNumber" className={field}/></div>
          <div className="sm:col-span-2"><label className="text-sm font-semibold text-ink-800">Business address</label><input name="businessAddress" autoComplete="organization" required className={field}/></div>
          <div><label className="text-sm font-semibold text-ink-800">Business city / town</label><input name="businessCity" required className={field}/></div>
          <div><label className="text-sm font-semibold text-ink-800">Website <span className="font-normal text-ink-800/40">(optional)</span></label><input name="website" type="url" inputMode="url" className={field}/></div>
        </div>
      </section>}

      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-extrabold text-ink-950">Account security</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div><label htmlFor="register-password" className="text-sm font-semibold text-ink-800">Password</label><div className="relative mt-1.5"><input id="register-password" name="password" type={showPassword?"text":"password"} minLength={12} autoComplete="new-password" required className={field+" pr-16"}/><button type="button" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?"Hide password":"Show password"} aria-pressed={showPassword} className="absolute inset-y-0 right-2 my-auto min-h-10 px-2 text-xs font-bold text-brand-700">{showPassword?"Hide":"Show"}</button></div><p className="mt-1.5 text-xs text-ink-800/40">At least 12 characters with a letter and a number.</p></div>
          <div><label htmlFor="register-confirm-password" className="text-sm font-semibold text-ink-800">Confirm password</label><div className="relative mt-1.5"><input id="register-confirm-password" name="confirmPassword" type={showConfirmPassword?"text":"password"} minLength={12} autoComplete="new-password" required className={field+" pr-16"}/><button type="button" onClick={()=>setShowConfirmPassword(v=>!v)} aria-label={showConfirmPassword?"Hide confirmation password":"Show confirmation password"} aria-pressed={showConfirmPassword} className="absolute inset-y-0 right-2 my-auto min-h-10 px-2 text-xs font-bold text-brand-700">{showConfirmPassword?"Hide":"Show"}</button></div></div>
        </div>
        <label className="mt-5 flex items-start gap-3 rounded-xl bg-sand-50 p-4 text-sm leading-6 text-ink-800/65"><input name="registrationConsent" type="checkbox" required className="mt-1 h-4 w-4 shrink-0"/><span>I confirm these details are accurate and I am authorized to create this account. I understand SawaPay may require verification before financial features become available.</span></label>
      </section>
      {state.error&&<p className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">{state.error}</p>}
      <div className="max-w-md"><SubmitButton/></div>
    </form>
  </div>;
}

export default function RegisterPage(){
  return <main className="min-h-screen bg-[#f6f8f7]">
    <div className="container-page py-7 sm:py-10">
      <Brand/>
      <div className="mt-10 max-w-3xl"><p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand-700">Account registration</p><h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink-950 sm:text-4xl">Create the SawaPay account that fits you.</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-ink-800/55">Your registration details become part of your account profile and are checked again during verification where required.</p></div>
      <div className="mt-8 max-w-5xl"><Suspense fallback={<p className="text-sm text-ink-800/50">Loading registration...</p>}><RegistrationForm/></Suspense></div>
      <p className="mt-8 text-sm text-ink-800/55">Already have an account? <Link href="/login" className="font-bold text-brand-700">Sign in</Link></p>
    </div>
  </main>;
}
