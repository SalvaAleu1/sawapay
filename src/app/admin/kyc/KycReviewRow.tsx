"use client";
import { useFormState,useFormStatus } from "react-dom";
import { reviewKycAction,type FormState } from "@/app/actions/admin";
const initialState:FormState={};
function DecisionButton({decision,label,className}:{decision:string;label:string;className:string}){const {pending}=useFormStatus();return <button name="decision" value={decision} type="submit" disabled={pending} className={className}>{label}</button>;}
export default function KycReviewRow({submission}:{submission:{id:string;userFullName:string;userEmail:string;idType:string|null;idNumber:string|null;nationality:string|null;submittedAt:string;documents:Array<{id:string;documentType:string}>}}){
 const [state,formAction]=useFormState(reviewKycAction,initialState);
 return <form action={formAction} className="rounded-xl2 bg-white/5 border border-white/10 p-5"><input type="hidden" name="kycSubmissionId" value={submission.id}/>
 <div className="flex flex-wrap items-start justify-between gap-4"><div><div className="font-semibold">{submission.userFullName}</div><div className="text-sm text-white/50">{submission.userEmail}</div><div className="mt-2 text-xs text-white/60 space-x-3"><span>{submission.idType??"—"}</span><span>{submission.idNumber??"—"}</span><span>{submission.nationality??"—"}</span></div><div className="mt-1 text-xs text-white/30">Submitted {submission.submittedAt}</div><div className="mt-3 flex flex-wrap gap-2">{submission.documents.map(document=><a key={document.id} href={\`/api/admin/compliance-documents/kyc/\${document.id}\`} target="_blank" rel="noreferrer" className="rounded-lg border border-white/15 px-2.5 py-1 text-xs font-semibold hover:border-white/40">{document.documentType.replaceAll("_"," ")}</a>)}</div></div>
 <div className="flex gap-2"><DecisionButton decision="APPROVED" label="Approve" className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-semibold"/><DecisionButton decision="REQUIRES_MORE_INFO" label="Request info" className="rounded-lg border border-white/20 px-3 py-1.5 text-sm font-semibold"/><DecisionButton decision="REJECTED" label="Reject" className="rounded-lg border border-red-400/40 text-red-300 px-3 py-1.5 text-sm font-semibold"/></div></div>
 <textarea name="notes" maxLength={500} placeholder="Review notes" className="mt-4 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm"/>
 {state.error&&<p className="mt-2 text-sm text-red-400">{state.error}</p>}{state.success&&<p className="mt-2 text-sm text-brand-400">{state.success}</p>}</form>;
}
