import { redirect } from "next/navigation";
import Link from "next/link";
import Brand from "@/components/Brand";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/db";
import LinkedBusinessForm from "./LinkedBusinessForm";

export default async function CreateLinkedBusinessPage(){
  const user=await getCurrentUser();
  if(!user) redirect("/login?next="+encodeURIComponent("/business/create"));
  const profile=await prisma.user.findUnique({where:{id:user.id},include:{personalAccount:true,businessAccount:true}});
  if(!profile) redirect("/login");
  if(profile.accountType==="BUSINESS") redirect("/business/dashboard");
  if(profile.businessAccount) redirect("/business/dashboard");
  const ready=profile.status==="ACTIVE" && Boolean(profile.emailVerifiedAt) && Boolean(profile.personalAccount);
  return <main className="min-h-screen bg-[#f6f8f7]">
    <div className="container-page max-w-5xl py-7 sm:py-10">
      <Brand/>
      <div className="mt-10 max-w-3xl"><p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand-700">Linked business</p><h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink-950 sm:text-4xl">Add a business to your personal SawaPay account.</h1><p className="mt-3 text-sm leading-6 text-ink-800/55">Your personal account remains separate. After the business is created, you can switch between personal and business dashboards.</p></div>
      {!ready?<section className="card mt-8 max-w-2xl p-6"><h2 className="font-extrabold text-ink-950">Finish personal verification first</h2><p className="mt-2 text-sm leading-6 text-ink-800/55">A linked business can be added after your personal account and email are verified.</p><Link href="/dashboard/kyc" className="btn-primary mt-5">Continue verification</Link></section>:<div className="mt-8"><LinkedBusinessForm/></div>}
    </div>
  </main>;
}
