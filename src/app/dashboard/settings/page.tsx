import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import SecurityForms from "./SecurityForms";

function Detail({label,value}:{label:string;value:string|undefined|null}) {
 return <div><p className="text-xs font-semibold uppercase tracking-wide text-ink-800/35">{label}</p><p className="mt-1 text-sm font-semibold text-ink-950">{value||"—"}</p></div>;
}

export default async function SettingsPage() {
  const user = await requireCurrentUserOrRedirect();
  return <div className="space-y-8">
    <section><h1 className="text-2xl font-extrabold tracking-tight text-ink-950">Account settings</h1><p className="mt-2 text-sm text-ink-800/55">Review your profile and manage account security.</p></section>
    <section className="card p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-extrabold text-ink-950">Profile</h2><p className="mt-1 text-xs text-ink-800/45">Details saved with your SawaPay account.</p></div><span className="badge badge-available">{user.status.replaceAll("_"," ")}</span></div>
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <Detail label="Name" value={user.fullName}/><Detail label="Email" value={user.email}/><Detail label="Phone" value={user.phone}/>
        <Detail label="Country" value={user.countryCode}/><Detail label="Nationality" value={user.nationality}/><Detail label="Date of birth" value={user.dateOfBirth?.toLocaleDateString()}/>
        <Detail label="Address" value={user.addressLine1}/><Detail label="City / town" value={user.city}/><Detail label="State / region" value={user.stateRegion}/>
      </div>
    </section>
    <SecurityForms twoFactorEnabled={user.twoFactorEnabled} pinConfigured={Boolean(user.transactionPinHash)} emailVerified={Boolean(user.emailVerifiedAt)}/>
  </div>;
}
