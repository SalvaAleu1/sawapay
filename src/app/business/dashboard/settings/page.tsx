import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import SecurityForms from "@/app/dashboard/settings/SecurityForms";

function Detail({label,value}:{label:string;value:string|undefined|null}) {
  return <div><p className="text-xs font-semibold uppercase tracking-wide text-ink-800/35">{label}</p><p className="mt-1 text-sm font-semibold text-ink-950">{value||"—"}</p></div>;
}

export default async function BusinessSettingsPage(){
  const user=await requireCurrentUserOrRedirect();
  const business=await prisma.businessAccount.findUniqueOrThrow({where:{userId:user.id}});
  return <div className="space-y-8">
    <section><h1 className="text-2xl font-extrabold tracking-tight text-ink-950">Account & security</h1><p className="mt-2 text-sm text-ink-800/55">Review your business profile and secure the account used to manage it.</p></section>
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-extrabold text-ink-950">Business profile</h2><p className="mt-1 text-xs text-ink-800/45">Details saved with this SawaPay Business account.</p></div><span className="badge badge-available">{business.kybStatus.replaceAll("_"," ")}</span></div>
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <Detail label="Legal name" value={business.legalBusinessName}/>
        <Detail label="Trading name" value={business.tradingName}/>
        <Detail label="Account structure" value={business.accessMode==="LINKED_TO_PERSONAL"?"Linked to personal":"Independent"}/>
        <Detail label="Business email" value={business.businessEmail}/>
        <Detail label="Business phone" value={business.businessPhone}/>
        <Detail label="Industry" value={business.industry}/>
        <Detail label="Business type" value={business.businessType}/>
        <Detail label="Registration country" value={business.registrationCountry}/>
        <Detail label="Registration number" value={business.registrationNumber}/>
        <Detail label="Address" value={business.businessAddress}/>
        <Detail label="City / town" value={business.businessCity}/>
        <Detail label="Website" value={business.website}/>
      </div>
    </section>
    <SecurityForms twoFactorEnabled={user.twoFactorEnabled} pinConfigured={Boolean(user.transactionPinHash)} emailVerified={Boolean(user.emailVerifiedAt)}/>
  </div>;
}
