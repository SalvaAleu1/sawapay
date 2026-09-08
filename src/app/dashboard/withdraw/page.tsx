import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { getWithdrawalMethods } from "@/lib/paymentMethods";
import WithdrawForm from "./WithdrawForm";

export default async function WithdrawPage(){
 const user=await requireCurrentUserOrRedirect();
 const methods=await getWithdrawalMethods(user.id);
 const available=methods.mobileProviders.length>0||methods.bankCurrencies.length>0;
 return <div className="max-w-xl"><h1 className="text-2xl font-extrabold tracking-tight text-ink-950">Withdraw</h1><p className="mb-6 mt-2 text-sm leading-6 text-ink-800/55">Choose an available destination for this account.</p>{available?<WithdrawForm {...methods}/>:<section className="card p-6"><h2 className="font-bold text-ink-950">Withdrawal methods unavailable</h2><p className="mt-2 text-sm leading-6 text-ink-800/55">There are no withdrawal methods available for this account right now. Check again later or contact support.</p></section>}</div>;
}
