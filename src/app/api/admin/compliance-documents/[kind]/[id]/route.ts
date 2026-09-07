import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { createComplianceDocumentSignedUrl } from "@/lib/storage/complianceDocuments";
export async function GET(_request:Request,{params}:{params:{kind:string;id:string}}){
 await requireAdmin(["SUPER_ADMIN","COMPLIANCE_ADMIN"]);
 let storageKey:string|null=null;
 if(params.kind==="kyc"){const document=await prisma.kycDocument.findUnique({where:{id:params.id}});storageKey=document?.storageKey??null;}
 else if(params.kind==="kyb"){const document=await prisma.kybDocument.findUnique({where:{id:params.id}});storageKey=document?.storageKey??null;}
 else return NextResponse.json({error:"Unknown compliance document type."},{status:404});
 if(!storageKey) return NextResponse.json({error:"Document not found."},{status:404});
 return NextResponse.redirect(await createComplianceDocumentSignedUrl(storageKey,300),302);
}
