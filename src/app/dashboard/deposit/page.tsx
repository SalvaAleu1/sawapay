import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { getDepositMethods } from "@/lib/paymentMethods";
import DepositForm from "./DepositForm";

export default async function DepositPage(){
 const user=await requireCurrentUserOrRedirect();
 const methods=await getDepositMethods(user.id);
 const available=methods.mobileProviders.length>0||methods.bankCurrencies.length>0;
 return <div className="max-w-xl"><h1 className="text-2xl font-extrabold tracking-tight text-ink-950">Add money</h1><p className="mb-6 mt-2 text-sm leading-6 text-ink-800/55">Choose an available funding method for your account.</p>{available?<DepositForm {...methods}/>:<section className="card p-6"><h2 className="font-bold text-ink-950">Funding methods unavailable</h2><p className="mt-2 text-sm leading-6 text-ink-800/55">There are no funding methods available for this account right now. Check again later or contact support.</p></section>}</div>;
}
