"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { kycPersonalSchema, kybBusinessSchema } from "@/lib/validation";
import { writeAuditLog } from "@/lib/audit";
import { getVerificationProvider } from "@/lib/compliance/provider";
import { uploadComplianceDocument, deleteComplianceDocuments, validateComplianceFile, ComplianceStorageNotConfiguredError, getComplianceStorageStatus } from "@/lib/storage/complianceDocuments";
import { createNotification } from "@/lib/notifications";

export interface FormState { error?:string; success?:string; }
function requiredFile(formData:FormData,key:string,label:string):File{
  const value=formData.get(key);
  if(!(value instanceof File) || value.size===0) throw new Error(`${label} is required.`);
  validateComplianceFile(value); return value;
}

export async function submitPersonalKycAction(_prev:FormState,formData:FormData):Promise<FormState>{
  const user=await requireUser();
  const parsed=kycPersonalSchema.safeParse({dateOfBirth:formData.get("dateOfBirth"),nationality:formData.get("nationality"),idType:formData.get("idType"),idNumber:formData.get("idNumber"),addressLine:formData.get("addressLine")});
  if(!parsed.success) return {error:parsed.error.errors[0]?.message ?? "Invalid input"};
  if(!getComplianceStorageStatus().configured) return {error:new ComplianceStorageNotConfiguredError().message};
  let identityDocument:File,selfie:File;
  try{ identityDocument=requiredFile(formData,"identityDocument","Identity document"); selfie=requiredFile(formData,"selfie","Selfie/liveness image"); }catch(error){ return {error:error instanceof Error?error.message:"Invalid compliance document."}; }
  const existing=await prisma.kycSubmission.findFirst({where:{userId:user.id,status:{in:["PENDING","UNDER_REVIEW"]}}});
  if(existing) return {error:"You already have a KYC submission under review."};
  const provider=getVerificationProvider("MANUAL");
  const providerResult=await provider.submitPersonal({fullName:user.fullName,dateOfBirth:new Date(parsed.data.dateOfBirth),nationality:parsed.data.nationality,idType:parsed.data.idType,idNumber:parsed.data.idNumber});
  const submission=await prisma.kycSubmission.create({data:{userId:user.id,status:providerResult.status,provider:providerResult.provider,providerReference:providerResult.providerReference,riskLevel:providerResult.riskLevel,dateOfBirth:new Date(parsed.data.dateOfBirth),nationality:parsed.data.nationality,idType:parsed.data.idType,idNumber:parsed.data.idNumber,addressLine:parsed.data.addressLine}});
  const uploaded:Array<{documentType:string;storageKey:string}>=[];
  try{
    uploaded.push({documentType:"IDENTITY_DOCUMENT",storageKey:await uploadComplianceDocument({scope:"kyc",ownerId:user.id,submissionId:submission.id,documentType:"identity",file:identityDocument})});
    uploaded.push({documentType:"SELFIE_LIVENESS",storageKey:await uploadComplianceDocument({scope:"kyc",ownerId:user.id,submissionId:submission.id,documentType:"selfie",file:selfie})});
    await prisma.$transaction(async(tx)=>{
      await tx.kycDocument.createMany({data:uploaded.map(item=>({kycSubmissionId:submission.id,...item}))});
      await tx.complianceCase.create({data:{userId:user.id,caseType:"KYC",title:"Personal identity verification",provider:providerResult.provider,providerReference:providerResult.providerReference,riskLevel:providerResult.riskLevel,metadata:{kycSubmissionId:submission.id,documentCount:uploaded.length}}});
      await tx.user.update({where:{id:user.id},data:{status:"PENDING_VERIFICATION"}});
      await writeAuditLog({actorType:"user",actorId:user.id,action:"kyc.submitted",targetType:"KycSubmission",targetId:submission.id,metadata:{documentCount:uploaded.length}},tx);
    });
  }catch(error){
    await deleteComplianceDocuments(uploaded.map(item=>item.storageKey)).catch(()=>undefined);
    await prisma.kycSubmission.delete({where:{id:submission.id}}).catch(()=>undefined);
    return {error:error instanceof Error?error.message:"Identity verification upload failed."};
  }
  await createNotification({userId:user.id,category:"compliance",title:"Identity verification submitted",body:"Your KYC submission and supporting documents were received securely and are awaiting review.",email:true}).catch(error=>console.error("notification enqueue failed",error));
  revalidatePath("/dashboard/kyc");
  return {success:"Identity verification and documents submitted for review."};
}

export async function submitBusinessKybAction(_prev:FormState,formData:FormData):Promise<FormState>{
  const user=await requireUser();
  const parsed=kybBusinessSchema.safeParse({legalBusinessName:formData.get("legalBusinessName"),tradingName:formData.get("tradingName")||undefined,registrationNumber:formData.get("registrationNumber"),registrationCountry:formData.get("registrationCountry"),businessAddress:formData.get("businessAddress"),businessType:formData.get("businessType"),industry:formData.get("industry"),website:formData.get("website")||undefined,representativeName:formData.get("representativeName"),representativeRole:formData.get("representativeRole"),ownershipPercentage:formData.get("ownershipPercentage")||undefined});
  if(!parsed.success) return {error:parsed.error.errors[0]?.message ?? "Invalid input"};
  if(!getComplianceStorageStatus().configured) return {error:new ComplianceStorageNotConfiguredError().message};
  let registrationDocument:File,representativeId:File;
  try{ registrationDocument=requiredFile(formData,"registrationDocument","Business registration document"); representativeId=requiredFile(formData,"representativeId","Representative identity document"); }catch(error){ return {error:error instanceof Error?error.message:"Invalid compliance document."}; }
  const business=await prisma.businessAccount.findUnique({where:{userId:user.id}});
  if(!business) return {error:"No business account found."};
  const existing=await prisma.kybSubmission.findFirst({where:{businessAccountId:business.id,status:{in:["PENDING","UNDER_REVIEW"]}}});
  if(existing) return {error:"Your business already has a verification submission under review."};
  const provider=getVerificationProvider("MANUAL");
  const providerResult=await provider.submitBusiness({legalBusinessName:parsed.data.legalBusinessName,registrationNumber:parsed.data.registrationNumber,registrationCountry:parsed.data.registrationCountry});
  const submission=await prisma.kybSubmission.create({data:{businessAccountId:business.id,status:providerResult.status,provider:providerResult.provider,providerReference:providerResult.providerReference,riskLevel:providerResult.riskLevel,legalBusinessName:parsed.data.legalBusinessName,registrationNumber:parsed.data.registrationNumber,registrationCountry:parsed.data.registrationCountry,businessAddress:parsed.data.businessAddress}});
  const uploaded:Array<{documentType:string;storageKey:string}>=[];
  try{
    uploaded.push({documentType:"BUSINESS_REGISTRATION",storageKey:await uploadComplianceDocument({scope:"kyb",ownerId:business.id,submissionId:submission.id,documentType:"registration",file:registrationDocument})});
    uploaded.push({documentType:"REPRESENTATIVE_ID",storageKey:await uploadComplianceDocument({scope:"kyb",ownerId:business.id,submissionId:submission.id,documentType:"representative-id",file:representativeId})});
    await prisma.$transaction(async(tx)=>{
      await tx.kybDocument.createMany({data:uploaded.map(item=>({kybSubmissionId:submission.id,...item}))});
      await tx.businessAccount.update({where:{id:business.id},data:{legalBusinessName:parsed.data.legalBusinessName,tradingName:parsed.data.tradingName,registrationNumber:parsed.data.registrationNumber,registrationCountry:parsed.data.registrationCountry,businessAddress:parsed.data.businessAddress,businessType:parsed.data.businessType,industry:parsed.data.industry,website:parsed.data.website||null,kybStatus:providerResult.status}});
      const existingRepresentative=await tx.businessRepresentative.findFirst({where:{businessAccountId:business.id},orderBy:{createdAt:"asc"}});
      const representativeData={fullName:parsed.data.representativeName,role:parsed.data.representativeRole,ownershipPercentage:typeof parsed.data.ownershipPercentage==="number"&&!Number.isNaN(parsed.data.ownershipPercentage)?parsed.data.ownershipPercentage:undefined};
      if(existingRepresentative){
        await tx.businessRepresentative.update({where:{id:existingRepresentative.id},data:representativeData});
      }else{
        await tx.businessRepresentative.create({data:{businessAccountId:business.id,...representativeData}});
      }
      await tx.complianceCase.create({data:{userId:user.id,businessAccountId:business.id,caseType:"KYB",title:"Business verification",provider:providerResult.provider,providerReference:providerResult.providerReference,riskLevel:providerResult.riskLevel,metadata:{kybSubmissionId:submission.id,documentCount:uploaded.length}}});
      await writeAuditLog({actorType:"user",actorId:user.id,action:"kyb.submitted",targetType:"KybSubmission",targetId:submission.id,metadata:{documentCount:uploaded.length}},tx);
    });
  }catch(error){
    await deleteComplianceDocuments(uploaded.map(item=>item.storageKey)).catch(()=>undefined);
    await prisma.kybSubmission.delete({where:{id:submission.id}}).catch(()=>undefined);
    return {error:error instanceof Error?error.message:"Business verification upload failed."};
  }
  await createNotification({userId:user.id,category:"compliance",title:"Business verification submitted",body:"Your KYB submission and supporting documents were received securely and are awaiting review.",email:true}).catch(error=>console.error("notification enqueue failed",error));
  revalidatePath("/business/dashboard/kyb"); revalidatePath("/business/dashboard");
  return {success:"Business verification and documents submitted for review."};
}
