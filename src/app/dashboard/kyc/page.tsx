import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import KycForm from "./KycForm";

export default async function KycPage(){
 const user=await requireCurrentUserOrRedirect();
 const dob=user.dateOfBirth?user.dateOfBirth.toISOString().slice(0,10):undefined;
 const address=[user.addressLine1,user.addressLine2,user.city,user.stateRegion].filter(Boolean).join(", ");
 return <div className="max-w-2xl"><h1 className="text-2xl font-extrabold tracking-tight text-ink-950">Identity verification</h1><p className="mb-6 mt-2 text-sm leading-6 text-ink-800/55">Confirm your identity details and upload the requested documents.</p><KycForm dateOfBirth={dob} nationality={user.nationality??undefined} address={address||undefined}/></div>;
}
